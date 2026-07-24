from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import uuid
import logging
import secrets
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Literal

import bcrypt
import jwt
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr, Field, ConfigDict, field_validator


# ---------- CONFIG ----------
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_HOURS = 24 * 7
RESET_TOKEN_EXPIRE_HOURS = 1

MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ["JWT_SECRET"]

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

logger = logging.getLogger("rachivo")
logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")

security = HTTPBearer(auto_error=False)


# ---------- SERVICE CATALOGUE ----------
SERVICE_CATALOGUE = {
    "DESIGN": [
        "Interior Design", "2D Planning", "3D Visualization", "Room Design",
        "Complete Home Design", "Commercial Interior Design",
        "Modular Kitchen Design", "Wardrobe Design",
    ],
    "CEILING": ["False Ceiling", "POP Work", "Gypsum Work", "PVC Ceiling"],
    "WALL": ["Wallpaper", "Wall Panels", "Louvers", "PU Stone Panels", "Painting"],
    "FLOORING": ["Vinyl Flooring", "SPC Flooring", "Wooden Flooring", "Tiles"],
    "EXECUTION": ["General Interior Execution", "Carpentry", "Electrical Work", "Plumbing Work"],
}

DESIGNER_SERVICES = SERVICE_CATALOGUE["DESIGN"]

CONTRACTOR_SPECIALIZATIONS = [
    "General Interior Execution", "False Ceiling", "POP Work", "Gypsum Work",
    "PVC Panels", "Wallpaper Installation", "Louvers", "Flooring",
    "Modular Kitchen Installation", "Wardrobe", "Carpentry", "Painting",
    "Electrical Work", "Plumbing Work",
]


# ---------- MODELS ----------
class RegisterInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field(min_length=6, max_length=20)
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str
    primary_role: Literal["customer", "designer", "contractor"]

    @field_validator("confirm_password")
    @classmethod
    def match_password(cls, v, info):
        if v != info.data.get("password"):
            raise ValueError("Passwords do not match")
        return v


class LoginInput(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordInput(BaseModel):
    email: EmailStr


class ResetPasswordInput(BaseModel):
    token: str
    new_password: str = Field(min_length=8, max_length=128)


class CustomerProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    phone: Optional[str] = None
    profile_photo: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    service_area: Optional[str] = None
    bio: Optional[str] = None


class DesignerProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    phone: Optional[str] = None
    profile_photo: Optional[str] = None
    business_name: Optional[str] = None
    bio: Optional[str] = None
    years_experience: Optional[int] = Field(default=None, ge=0, le=80)
    city: Optional[str] = None
    state: Optional[str] = None
    service_areas: Optional[List[str]] = None
    services: Optional[List[str]] = None
    starting_price: Optional[float] = Field(default=None, ge=0)
    availability_status: Optional[Literal["available", "busy", "unavailable"]] = None


class ContractorProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    phone: Optional[str] = None
    profile_photo: Optional[str] = None
    business_name: Optional[str] = None
    bio: Optional[str] = None
    years_experience: Optional[int] = Field(default=None, ge=0, le=80)
    city: Optional[str] = None
    state: Optional[str] = None
    service_areas: Optional[List[str]] = None
    specializations: Optional[List[str]] = None
    project_size_range: Optional[str] = None
    availability_status: Optional[Literal["available", "busy", "unavailable"]] = None


# ---------- HELPERS ----------
def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_access_token(user_id: str, email: str, primary_role: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "role": primary_role,
        "type": "access",
        "exp": datetime.now(timezone.utc) + timedelta(hours=ACCESS_TOKEN_EXPIRE_HOURS),
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def sanitize_user(u: dict) -> dict:
    return {
        "id": u["id"],
        "full_name": u["full_name"],
        "email": u["email"],
        "phone": u["phone"],
        "primary_role": u["primary_role"],
        "roles": u.get("roles", [u["primary_role"]]),
        "account_status": u.get("account_status", "ACTIVE"),
        "email_verified": u.get("email_verified", False),
        "phone_verified": u.get("phone_verified", False),
        "profile_photo": u.get("profile_photo"),
        "created_at": u.get("created_at"),
        "last_login": u.get("last_login"),
    }


async def get_current_user(
    request: Request,
    creds: Optional[HTTPAuthorizationCredentials] = Depends(security),
) -> dict:
    token = None
    if creds and creds.scheme.lower() == "bearer":
        token = creds.credentials
    if not token:
        token = request.cookies.get("access_token")
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        if user.get("account_status") != "ACTIVE":
            raise HTTPException(status_code=403, detail="Account is not active")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Session expired. Please log in again.")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


def require_role(*allowed: str):
    async def _dep(user: dict = Depends(get_current_user)) -> dict:
        user_roles = set(user.get("roles", [user["primary_role"]]))
        if not user_roles.intersection(allowed):
            raise HTTPException(status_code=403, detail="You don't have access to this resource.")
        return user
    return _dep


def calc_completion(role: str, profile: dict, user: dict) -> int:
    common = ["full_name", "phone", "profile_photo", "city", "state", "bio"]
    role_extra = {
        "customer": ["service_area"],
        "designer": ["business_name", "years_experience", "services", "starting_price"],
        "contractor": ["business_name", "years_experience", "specializations", "project_size_range"],
    }.get(role, [])
    total = 0
    filled = 0
    for f in common:
        total += 1
        val = user.get(f) if f in ("full_name", "phone", "profile_photo") else profile.get(f)
        if val:
            filled += 1
    for f in role_extra:
        total += 1
        val = profile.get(f)
        if isinstance(val, list):
            if len(val) > 0:
                filled += 1
        elif val not in (None, "", 0):
            filled += 1
    return int(round((filled / total) * 100)) if total else 0


async def get_or_create_profile(user: dict) -> dict:
    role = user["primary_role"]
    if role not in ("customer", "designer", "contractor"):
        return {}
    coll = f"{role}_profiles"
    prof = await db[coll].find_one({"user_id": user["id"]}, {"_id": 0})
    if not prof:
        prof = {
            "user_id": user["id"],
            "created_at": now_iso(),
            "updated_at": now_iso(),
        }
        if role == "designer":
            prof.update({"services": [], "service_areas": [], "verification_status": "unverified",
                         "availability_status": "available", "rating": None})
        elif role == "contractor":
            prof.update({"specializations": [], "service_areas": [], "verification_status": "unverified",
                         "availability_status": "available", "rating": None})
        await db[coll].insert_one(dict(prof))
    return prof


# ---------- APP ----------
app = FastAPI(title="Rachivo API")
api = APIRouter(prefix="/api")


@api.get("/")
async def root():
    return {"service": "Rachivo API", "status": "ok"}


@api.get("/services")
async def get_services():
    return {
        "catalogue": SERVICE_CATALOGUE,
        "designer_services": DESIGNER_SERVICES,
        "contractor_specializations": CONTRACTOR_SPECIALIZATIONS,
    }


@api.get("/roles")
async def get_roles():
    return {
        "roles": [
            {"key": "customer", "label": "Customer", "tagline": "I need interior or renovation work"},
            {"key": "designer", "label": "Designer", "tagline": "I provide interior design services"},
            {"key": "contractor", "label": "Contractor", "tagline": "I provide execution or contracting services"},
        ]
    }


# ---------- AUTH ----------
@api.post("/auth/register")
async def register(body: RegisterInput):
    email = body.email.lower().strip()
    existing = await db.users.find_one({"email": email}, {"_id": 0, "id": 1})
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")
    user_id = str(uuid.uuid4())
    user_doc = {
        "id": user_id,
        "full_name": body.full_name.strip(),
        "email": email,
        "phone": body.phone.strip(),
        "password_hash": hash_password(body.password),
        "primary_role": body.primary_role,
        "roles": [body.primary_role],
        "account_status": "ACTIVE",
        "email_verified": False,
        "phone_verified": False,
        "profile_photo": None,
        "created_at": now_iso(),
        "updated_at": now_iso(),
        "last_login": now_iso(),
    }
    await db.users.insert_one(user_doc)
    await get_or_create_profile(user_doc)
    token = create_access_token(user_id, email, body.primary_role)
    return {"token": token, "user": sanitize_user(user_doc)}


@api.post("/auth/login")
async def login(body: LoginInput):
    email = body.email.lower().strip()
    user = await db.users.find_one({"email": email}, {"_id": 0})
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    if user.get("account_status") != "ACTIVE":
        raise HTTPException(status_code=403, detail="Your account is not active.")
    await db.users.update_one({"id": user["id"]}, {"$set": {"last_login": now_iso()}})
    user["last_login"] = now_iso()
    token = create_access_token(user["id"], user["email"], user["primary_role"])
    return {"token": token, "user": sanitize_user(user)}


@api.post("/auth/logout")
async def logout(_: dict = Depends(get_current_user)):
    return {"ok": True}


@api.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return {"user": sanitize_user(user)}


@api.post("/auth/forgot-password")
async def forgot_password(body: ForgotPasswordInput):
    email = body.email.lower().strip()
    user = await db.users.find_one({"email": email}, {"_id": 0, "id": 1})
    if not user:
        return {"ok": True, "message": "If an account exists, a reset link has been generated.", "reset_token": None}
    token = secrets.token_urlsafe(32)
    await db.password_reset_tokens.insert_one({
        "token": token,
        "user_id": user["id"],
        "expires_at": (datetime.now(timezone.utc) + timedelta(hours=RESET_TOKEN_EXPIRE_HOURS)).isoformat(),
        "used": False,
        "created_at": now_iso(),
    })
    logger.info(f"[PHASE1] Password reset link for {email}: /reset-password?token={token}")
    return {
        "ok": True,
        "message": "Reset link generated. Use the token below to reset your password.",
        "reset_token": token,
    }


@api.post("/auth/reset-password")
async def reset_password(body: ResetPasswordInput):
    doc = await db.password_reset_tokens.find_one({"token": body.token}, {"_id": 0})
    if not doc or doc.get("used"):
        raise HTTPException(status_code=400, detail="Invalid or already used reset token.")
    expires_at = datetime.fromisoformat(doc["expires_at"])
    if expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Reset token has expired.")
    new_hash = hash_password(body.new_password)
    await db.users.update_one({"id": doc["user_id"]}, {"$set": {"password_hash": new_hash, "updated_at": now_iso()}})
    await db.password_reset_tokens.update_one({"token": body.token}, {"$set": {"used": True}})
    return {"ok": True, "message": "Password has been reset. Please log in."}


# ---------- PROFILE ----------
@api.get("/profile")
async def get_profile(user: dict = Depends(get_current_user)):
    prof = await get_or_create_profile(user)
    completion = calc_completion(user["primary_role"], prof, user)
    return {"user": sanitize_user(user), "profile": prof, "completion": completion}


@api.patch("/profile")
async def update_profile(payload: dict, user: dict = Depends(get_current_user)):
    role = user["primary_role"]
    model_cls = {
        "customer": CustomerProfileUpdate,
        "designer": DesignerProfileUpdate,
        "contractor": ContractorProfileUpdate,
    }.get(role)
    if not model_cls:
        raise HTTPException(status_code=400, detail="Unsupported role")
    try:
        parsed = model_cls(**payload)
    except Exception as e:
        raise HTTPException(status_code=422, detail=str(e))
    data = parsed.model_dump(exclude_none=True)

    user_updates = {}
    for k in ("full_name", "phone", "profile_photo"):
        if k in data:
            user_updates[k] = data.pop(k)
    if user_updates:
        user_updates["updated_at"] = now_iso()
        await db.users.update_one({"id": user["id"]}, {"$set": user_updates})

    if data:
        data["updated_at"] = now_iso()
        coll = f"{role}_profiles"
        await db[coll].update_one({"user_id": user["id"]}, {"$set": data}, upsert=True)

    fresh_user = await db.users.find_one({"id": user["id"]}, {"_id": 0})
    fresh_prof = await get_or_create_profile(fresh_user)
    completion = calc_completion(role, fresh_prof, fresh_user)
    return {"user": sanitize_user(fresh_user), "profile": fresh_prof, "completion": completion}


# ---------- PROFESSIONALS DIRECTORY ----------
@api.get("/professionals")
async def list_professionals(role: Optional[str] = None, city: Optional[str] = None, service: Optional[str] = None):
    results = []
    role_filter = ["designer", "contractor"] if not role else [role]
    for r in role_filter:
        if r not in ("designer", "contractor"):
            continue
        coll = f"{r}_profiles"
        query = {}
        if city:
            query["city"] = {"$regex": f"^{city}$", "$options": "i"}
        if service:
            key = "services" if r == "designer" else "specializations"
            query[key] = service
        cursor = db[coll].find(query, {"_id": 0}).limit(60)
        async for p in cursor:
            u = await db.users.find_one({"id": p["user_id"], "account_status": "ACTIVE"}, {"_id": 0})
            if not u:
                continue
            results.append({
                "user_id": u["id"],
                "role": r,
                "full_name": u["full_name"],
                "profile_photo": u.get("profile_photo"),
                "business_name": p.get("business_name"),
                "bio": p.get("bio"),
                "city": p.get("city"),
                "state": p.get("state"),
                "years_experience": p.get("years_experience"),
                "services": p.get("services", []) if r == "designer" else p.get("specializations", []),
                "starting_price": p.get("starting_price") if r == "designer" else None,
                "availability_status": p.get("availability_status", "available"),
                "verification_status": p.get("verification_status", "unverified"),
                "rating": p.get("rating"),
            })
    return {"professionals": results, "count": len(results)}


# ---------- DASHBOARD SUMMARY ----------
@api.get("/dashboard/summary")
async def dashboard_summary(user: dict = Depends(get_current_user)):
    role = user["primary_role"]
    prof = await get_or_create_profile(user)
    completion = calc_completion(role, prof, user)
    recent = [
        {"kind": "account_created", "label": "Account created", "at": user.get("created_at")},
        {"kind": "profile_view", "label": "Profile page available", "at": now_iso()},
        {"kind": "feature_available", "label": "Explore the Rachivo service catalogue", "at": now_iso()},
    ]
    if role == "customer":
        summary = {"active_projects": 0, "proposals_received": 0, "saved_professionals": 0}
    elif role == "designer":
        summary = {"available_projects": 0, "submitted_proposals": 0, "active_projects": 0, "profile_views": 0}
    elif role == "contractor":
        summary = {"matching_projects": 0, "submitted_quotations": 0, "active_projects": 0, "profile_views": 0}
    else:
        summary = {}
    return {"role": role, "summary": summary, "completion": completion, "recent_activity": recent}


# ---------- APP WIRING ----------
app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------- STARTUP / SEED ----------
async def ensure_indexes():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("id", unique=True)
    await db.customer_profiles.create_index("user_id", unique=True)
    await db.designer_profiles.create_index("user_id", unique=True)
    await db.contractor_profiles.create_index("user_id", unique=True)
    await db.password_reset_tokens.create_index("token", unique=True)


async def seed_user(email: str, password: str, full_name: str, phone: str, role: str, extras: Optional[dict] = None):
    existing = await db.users.find_one({"email": email}, {"_id": 0})
    if existing:
        if not verify_password(password, existing["password_hash"]):
            await db.users.update_one({"email": email}, {"$set": {"password_hash": hash_password(password)}})
        user = existing
    else:
        user_id = str(uuid.uuid4())
        user = {
            "id": user_id,
            "full_name": full_name,
            "email": email,
            "phone": phone,
            "password_hash": hash_password(password),
            "primary_role": role,
            "roles": [role],
            "account_status": "ACTIVE",
            "email_verified": True,
            "phone_verified": False,
            "profile_photo": None,
            "created_at": now_iso(),
            "updated_at": now_iso(),
            "last_login": None,
        }
        await db.users.insert_one(user)
    if role in ("customer", "designer", "contractor"):
        await get_or_create_profile(user)
        if extras:
            coll = f"{role}_profiles"
            await db[coll].update_one({"user_id": user["id"]}, {"$set": extras})
    return user


@app.on_event("startup")
async def on_startup():
    await ensure_indexes()
    await seed_user(
        os.environ.get("ADMIN_EMAIL", "admin@rachivo.com"),
        os.environ.get("ADMIN_PASSWORD", "Admin@123"),
        "Rachivo Admin", "+910000000000", "admin",
    )
    demo_pw = os.environ.get("DEMO_PASSWORD", "Demo@123")
    await seed_user(
        os.environ.get("DEMO_CUSTOMER_EMAIL", "customer@rachivo.com"), demo_pw,
        "Ananya Sharma", "+919000000001", "customer",
        {"city": "Bengaluru", "state": "Karnataka", "service_area": "Whitefield",
         "bio": "Renovating a 3BHK apartment. Looking for ceiling and flooring work."},
    )
    await seed_user(
        os.environ.get("DEMO_DESIGNER_EMAIL", "designer@rachivo.com"), demo_pw,
        "Rohan Mehta", "+919000000002", "designer",
        {"business_name": "Studio Mehta", "years_experience": 8, "city": "Mumbai", "state": "Maharashtra",
         "service_areas": ["Mumbai", "Pune"], "services": ["Interior Design", "3D Visualization", "Modular Kitchen Design"],
         "starting_price": 75000, "availability_status": "available",
         "bio": "Award-winning residential interior designer with a focus on modern minimalism."},
    )
    await seed_user(
        os.environ.get("DEMO_CONTRACTOR_EMAIL", "contractor@rachivo.com"), demo_pw,
        "Vikram Singh", "+919000000003", "contractor",
        {"business_name": "Singh Interiors", "years_experience": 12, "city": "Delhi", "state": "Delhi",
         "service_areas": ["Delhi NCR", "Gurugram"],
         "specializations": ["False Ceiling", "POP Work", "Painting", "Carpentry", "Flooring"],
         "project_size_range": "Rs 2L - Rs 25L", "availability_status": "available",
         "bio": "Delivering premium execution across 200+ homes and offices in Delhi NCR."},
    )
    logger.info("Startup seed complete.")


@app.on_event("shutdown")
async def on_shutdown():
    client.close()
