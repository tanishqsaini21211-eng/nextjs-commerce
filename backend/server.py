from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import uuid
import base64
import logging
import secrets
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Literal

import bcrypt
import jwt
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, UploadFile, File
from fastapi.responses import Response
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
    experience_level: Optional[Literal["beginner", "intermediate", "experienced", "professional"]] = None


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
    experience_level: Optional[Literal["beginner", "intermediate", "experienced", "professional"]] = None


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
        # Live counts from projects
        active_statuses = list(IN_FLIGHT_PROJECT_STATUSES)
        active_projects = await db.projects.count_documents({"customer_id": user["id"], "status": {"$in": active_statuses}})
        drafts = await db.projects.count_documents({"customer_id": user["id"], "status": "draft"})
        total_projects = await db.projects.count_documents({"customer_id": user["id"]})
        proposals_received = await db.proposals.count_documents(
            {"customer_id": user["id"], "status": {"$ne": "withdrawn"}}
        )
        active_workspaces = await db.projects.count_documents(
            {"customer_id": user["id"], "selected_professional_id": {"$ne": None},
             "status": {"$in": list(WORKSPACE_STATUSES[:5])}},
        )
        summary = {
            "active_projects": active_projects,
            "draft_projects": drafts,
            "total_projects": total_projects,
            "proposals_received": proposals_received,
            "active_workspaces": active_workspaces,
            "saved_professionals": 0,
        }
    elif role == "designer":
        role_set = relevant_services_for_role("designer")
        available = await db.projects.count_documents({
            "status": {"$in": list(DISCOVERABLE_PROJECT_STATUSES)},
            "services": {"$in": list(role_set)},
        })
        submitted = await db.proposals.count_documents({"professional_id": user["id"]})
        active_projects = await db.proposals.count_documents({"professional_id": user["id"], "status": "accepted"})
        summary = {
            "available_projects": available,
            "submitted_proposals": submitted,
            "active_projects": active_projects,
            "profile_views": 0,
        }
    elif role == "contractor":
        role_set = relevant_services_for_role("contractor")
        matching = await db.projects.count_documents({
            "status": {"$in": list(DISCOVERABLE_PROJECT_STATUSES)},
            "services": {"$in": list(role_set)},
        })
        submitted = await db.proposals.count_documents({"professional_id": user["id"]})
        active_projects = await db.proposals.count_documents({"professional_id": user["id"], "status": "accepted"})
        summary = {
            "matching_projects": matching,
            "submitted_quotations": submitted,
            "active_projects": active_projects,
            "profile_views": 0,
        }
    else:
        summary = {}
    return {"role": role, "summary": summary, "completion": completion, "recent_activity": recent}


# ---------- PROJECTS (Phase 2) ----------
PROJECT_STATUS_VALUES = ("draft", "published", "under_review", "matching", "active", "completed", "cancelled")
MAX_FILES_PER_PROJECT = 8
MAX_FILE_BYTES = 5 * 1024 * 1024  # 5 MB


class ProjectScope(BaseModel):
    category: Literal["single_item", "single_room", "multi_room", "complete_property", "custom"]
    item_type: Optional[str] = None
    room_type: Optional[str] = None
    rooms: List[str] = Field(default_factory=list)
    property_type: Optional[str] = None
    custom_note: Optional[str] = None


class ProjectDimensions(BaseModel):
    wall_length: Optional[float] = None
    wall_height: Optional[float] = None
    ceiling_area: Optional[float] = None
    room_length: Optional[float] = None
    room_width: Optional[float] = None
    estimated_area: Optional[float] = None
    unit: Literal["ft", "m"] = "ft"
    unknown: bool = False
    note: Optional[str] = None


class ProjectPreferences(BaseModel):
    style: Optional[str] = None
    materials: Optional[str] = None
    quality: Optional[Literal["basic", "standard", "premium"]] = None
    timeline_preference: Optional[Literal["urgent", "standard", "flexible"]] = None
    other: Optional[str] = None


class ProjectCreateOrUpdate(BaseModel):
    model_config = ConfigDict(extra="ignore")
    title: Optional[str] = Field(default=None, max_length=140)
    description: Optional[str] = Field(default=None, max_length=4000)
    scope: Optional[ProjectScope] = None
    services: Optional[List[str]] = None
    city: Optional[str] = None
    state: Optional[str] = None
    locality: Optional[str] = None
    dimensions: Optional[ProjectDimensions] = None
    budget_range: Optional[str] = None
    custom_budget: Optional[float] = Field(default=None, ge=0)
    preferred_start_date: Optional[str] = None
    expected_timeline: Optional[str] = None
    preferences: Optional[ProjectPreferences] = None


ALLOWED_BUDGET_RANGES = {
    "unknown", "under_25k", "25k_50k", "50k_1L", "1L_3L",
    "3L_5L", "5L_10L", "above_10L", "custom",
}


def project_to_client(doc: dict) -> dict:
    if not doc:
        return doc
    out = {k: v for k, v in doc.items() if k != "_id"}
    return out


async def _get_owned_project(pid: str, user: dict) -> dict:
    proj = await db.projects.find_one({"id": pid}, {"_id": 0})
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    if proj.get("customer_id") != user["id"]:
        raise HTTPException(status_code=403, detail="You don't have access to this project.")
    return proj


async def _list_project_files(pid: str, include_data_url: bool = True) -> List[dict]:
    files = []
    async for f in db.project_files.find({"project_id": pid}, {"_id": 0}):
        item = {
            "id": f["id"],
            "file_name": f["file_name"],
            "file_type": f.get("file_type"),
            "file_size": f.get("file_size"),
            "uploaded_at": f.get("uploaded_at"),
        }
        if include_data_url and (f.get("file_type", "") or "").startswith("image/"):
            item["data_url"] = f"data:{f['file_type']};base64,{f['data_b64']}"
        files.append(item)
    return files


@api.post("/projects")
async def create_project(body: ProjectCreateOrUpdate, publish: bool = False, user: dict = Depends(require_role("customer"))):
    if body.budget_range and body.budget_range not in ALLOWED_BUDGET_RANGES:
        raise HTTPException(status_code=422, detail="Invalid budget_range")
    pid = str(uuid.uuid4())
    doc = {
        "id": pid,
        "customer_id": user["id"],
        "title": (body.title.strip() if body.title else None) or "Untitled project",
        "description": body.description,
        "scope": body.scope.model_dump() if body.scope else None,
        "services": body.services or [],
        "city": body.city,
        "state": body.state,
        "locality": body.locality,
        "dimensions": body.dimensions.model_dump() if body.dimensions else None,
        "budget_range": body.budget_range,
        "custom_budget": body.custom_budget,
        "preferred_start_date": body.preferred_start_date,
        "expected_timeline": body.expected_timeline,
        "preferences": body.preferences.model_dump() if body.preferences else None,
        "status": "published" if publish else "draft",
        "created_at": now_iso(),
        "updated_at": now_iso(),
        "published_at": now_iso() if publish else None,
    }
    await db.projects.insert_one(doc)
    return {"project": project_to_client(doc), "files": []}


@api.get("/projects")
async def list_projects(user: dict = Depends(require_role("customer"))):
    projects = []
    async for p in db.projects.find({"customer_id": user["id"]}, {"_id": 0}).sort("created_at", -1):
        file_count = await db.project_files.count_documents({"project_id": p["id"]})
        p["file_count"] = file_count
        projects.append(p)
    return {"projects": projects, "count": len(projects)}


@api.get("/projects/{pid}")
async def get_project(pid: str, user: dict = Depends(get_current_user)):
    proj = await db.projects.find_one({"id": pid}, {"_id": 0})
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    if proj.get("customer_id") != user["id"]:
        raise HTTPException(status_code=403, detail="You don't have access to this project.")
    files = await _list_project_files(pid, include_data_url=True)
    return {"project": project_to_client(proj), "files": files}


@api.patch("/projects/{pid}")
async def update_project(pid: str, body: ProjectCreateOrUpdate, user: dict = Depends(require_role("customer"))):
    proj = await _get_owned_project(pid, user)
    if proj.get("status") not in ("draft", "published", "under_review"):
        raise HTTPException(status_code=400, detail=f"Project in status '{proj.get('status')}' can't be edited.")
    if body.budget_range and body.budget_range not in ALLOWED_BUDGET_RANGES:
        raise HTTPException(status_code=422, detail="Invalid budget_range")
    data = body.model_dump(exclude_none=True)
    # nested BaseModels dumped as dicts already
    if "scope" in data and isinstance(body.scope, ProjectScope):
        data["scope"] = body.scope.model_dump()
    if "dimensions" in data and isinstance(body.dimensions, ProjectDimensions):
        data["dimensions"] = body.dimensions.model_dump()
    if "preferences" in data and isinstance(body.preferences, ProjectPreferences):
        data["preferences"] = body.preferences.model_dump()
    if body.title is not None:
        stripped = body.title.strip()
        data["title"] = stripped if stripped else None
    data["updated_at"] = now_iso()
    await db.projects.update_one({"id": pid}, {"$set": data})
    fresh = await db.projects.find_one({"id": pid}, {"_id": 0})
    files = await _list_project_files(pid, include_data_url=True)
    return {"project": project_to_client(fresh), "files": files}


@api.post("/projects/{pid}/publish")
async def publish_project(pid: str, user: dict = Depends(require_role("customer"))):
    proj = await _get_owned_project(pid, user)
    if not proj.get("scope"):
        raise HTTPException(status_code=400, detail="Add a project scope before publishing.")
    if not proj.get("services"):
        raise HTTPException(status_code=400, detail="Select at least one service before publishing.")
    if not proj.get("title"):
        raise HTTPException(status_code=400, detail="Add a project title before publishing.")
    await db.projects.update_one(
        {"id": pid},
        {"$set": {"status": "published", "published_at": now_iso(), "updated_at": now_iso()}},
    )
    fresh = await db.projects.find_one({"id": pid}, {"_id": 0})
    return {"project": project_to_client(fresh)}


@api.post("/projects/{pid}/archive")
async def archive_project(pid: str, user: dict = Depends(require_role("customer"))):
    await _get_owned_project(pid, user)
    await db.projects.update_one({"id": pid}, {"$set": {"status": "cancelled", "updated_at": now_iso()}})
    fresh = await db.projects.find_one({"id": pid}, {"_id": 0})
    return {"project": project_to_client(fresh)}


@api.delete("/projects/{pid}")
async def delete_project(pid: str, user: dict = Depends(require_role("customer"))):
    proj = await _get_owned_project(pid, user)
    if proj.get("status") != "draft":
        raise HTTPException(status_code=400, detail="Only draft projects can be deleted.")
    await db.project_files.delete_many({"project_id": pid})
    await db.projects.delete_one({"id": pid})
    return {"ok": True}


@api.post("/projects/{pid}/files")
async def upload_project_file(pid: str, file: UploadFile = File(...), user: dict = Depends(require_role("customer"))):
    await _get_owned_project(pid, user)
    existing = await db.project_files.count_documents({"project_id": pid})
    if existing >= MAX_FILES_PER_PROJECT:
        raise HTTPException(status_code=400, detail=f"Max {MAX_FILES_PER_PROJECT} files per project.")
    content = await file.read()
    if len(content) > MAX_FILE_BYTES:
        raise HTTPException(status_code=400, detail="File too large (max 5MB).")
    fid = str(uuid.uuid4())
    doc = {
        "id": fid,
        "project_id": pid,
        "customer_id": user["id"],
        "file_name": file.filename or "file",
        "file_type": file.content_type or "application/octet-stream",
        "file_size": len(content),
        "data_b64": base64.b64encode(content).decode("ascii"),
        "storage": "inline",
        "uploaded_at": now_iso(),
    }
    await db.project_files.insert_one(doc)
    item = {
        "id": fid,
        "file_name": doc["file_name"],
        "file_type": doc["file_type"],
        "file_size": doc["file_size"],
        "uploaded_at": doc["uploaded_at"],
    }
    if doc["file_type"].startswith("image/"):
        item["data_url"] = f"data:{doc['file_type']};base64,{doc['data_b64']}"
    return item


@api.delete("/projects/{pid}/files/{fid}")
async def delete_project_file(pid: str, fid: str, user: dict = Depends(require_role("customer"))):
    await _get_owned_project(pid, user)
    res = await db.project_files.delete_one({"id": fid, "project_id": pid})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="File not found")
    return {"ok": True}


@api.get("/projects/{pid}/files/{fid}/raw")
async def get_project_file_raw(pid: str, fid: str, user: dict = Depends(get_current_user)):
    proj = await db.projects.find_one({"id": pid}, {"_id": 0, "customer_id": 1})
    if not proj or proj.get("customer_id") != user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    f = await db.project_files.find_one({"id": fid, "project_id": pid}, {"_id": 0})
    if not f:
        raise HTTPException(status_code=404, detail="File not found")
    return Response(
        content=base64.b64decode(f["data_b64"]),
        media_type=f.get("file_type") or "application/octet-stream",
        headers={"Content-Disposition": f'inline; filename="{f["file_name"]}"'},
    )


# ---------- PHASE 3 · MARKETPLACE + PROPOSALS ----------
DESIGN_SERVICES_SET = set(SERVICE_CATALOGUE["DESIGN"])
CONTRACTOR_SERVICES_SET = set(
    SERVICE_CATALOGUE["CEILING"] + SERVICE_CATALOGUE["WALL"]
    + SERVICE_CATALOGUE["FLOORING"] + SERVICE_CATALOGUE["EXECUTION"]
)
DISCOVERABLE_PROJECT_STATUSES = ("published", "receiving_proposals", "matching")
PROPOSAL_STATUS_VALUES = ("submitted", "under_review", "shortlisted", "accepted", "rejected", "withdrawn")


def relevant_services_for_role(role: str) -> set:
    if role == "designer":
        return DESIGN_SERVICES_SET
    if role == "contractor":
        return CONTRACTOR_SERVICES_SET
    return set()


def customer_summary(user: Optional[dict], profile: Optional[dict]) -> dict:
    if not user:
        return {"name": "Rachivo Customer", "initials": "R", "city": None, "state": None, "member_since": None}
    name = user.get("full_name") or "Customer"
    parts = [p for p in name.split() if p]
    initials = "".join(p[0] for p in parts[:2]).upper() or "R"
    first_name = parts[0] if parts else "Customer"
    return {
        "name": first_name,
        "initials": initials,
        "city": (profile or {}).get("city"),
        "state": (profile or {}).get("state"),
        "member_since": user.get("created_at"),
    }


class ProposalCreateInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    project_id: str
    proposed_amount: Optional[float] = Field(default=None, ge=0)
    proposed_amount_min: Optional[float] = Field(default=None, ge=0)
    proposed_amount_max: Optional[float] = Field(default=None, ge=0)
    estimated_timeline: str = Field(min_length=1, max_length=200)
    message: str = Field(min_length=10, max_length=4000)
    experience_summary: Optional[str] = Field(default=None, max_length=2000)
    deliverables: List[str] = Field(default_factory=list)
    terms: Optional[str] = Field(default=None, max_length=2000)


class ProposalUpdateInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    proposed_amount: Optional[float] = Field(default=None, ge=0)
    proposed_amount_min: Optional[float] = Field(default=None, ge=0)
    proposed_amount_max: Optional[float] = Field(default=None, ge=0)
    estimated_timeline: Optional[str] = Field(default=None, min_length=1, max_length=200)
    message: Optional[str] = Field(default=None, min_length=10, max_length=4000)
    experience_summary: Optional[str] = Field(default=None, max_length=2000)
    deliverables: Optional[List[str]] = None
    terms: Optional[str] = Field(default=None, max_length=2000)


def _professional_public(user: dict, prof: dict) -> dict:
    role = user["primary_role"]
    return {
        "user_id": user["id"],
        "role": role,
        "full_name": user["full_name"],
        "profile_photo": user.get("profile_photo"),
        "business_name": prof.get("business_name"),
        "city": prof.get("city"),
        "state": prof.get("state"),
        "years_experience": prof.get("years_experience"),
        "services": prof.get("services") if role == "designer" else prof.get("specializations"),
        "starting_price": prof.get("starting_price") if role == "designer" else None,
        "verification_status": prof.get("verification_status", "unverified"),
        "availability_status": prof.get("availability_status", "available"),
        "rating": prof.get("rating"),
        "bio": prof.get("bio"),
    }


async def _proposal_professional(user_id: str) -> Optional[dict]:
    u = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not u:
        return None
    role = u.get("primary_role")
    if role not in ("designer", "contractor"):
        return None
    prof = await db[f"{role}_profiles"].find_one({"user_id": user_id}, {"_id": 0}) or {}
    return _professional_public(u, prof)


def _publicize_project(proj: dict, files: List[dict], proposals_count: int, customer_pub: dict, my_proposal_id: Optional[str], is_relevant: bool) -> dict:
    return {
        "id": proj["id"],
        "title": proj.get("title"),
        "description": proj.get("description"),
        "scope": proj.get("scope"),
        "services": proj.get("services", []),
        "city": proj.get("city"),
        "state": proj.get("state"),
        "locality": proj.get("locality"),
        "dimensions": proj.get("dimensions"),
        "budget_range": proj.get("budget_range"),
        "custom_budget": proj.get("custom_budget"),
        "preferred_start_date": proj.get("preferred_start_date"),
        "expected_timeline": proj.get("expected_timeline"),
        "preferences": proj.get("preferences"),
        "status": proj.get("status"),
        "created_at": proj.get("created_at"),
        "published_at": proj.get("published_at"),
        "files": files,
        "proposals_count": proposals_count,
        "customer": customer_pub,
        "my_proposal_id": my_proposal_id,
        "is_relevant": is_relevant,
    }


@api.get("/marketplace/projects")
async def marketplace_list(
    only_relevant: bool = False,
    city: Optional[str] = None,
    service: Optional[str] = None,
    scope: Optional[str] = None,
    budget_range: Optional[str] = None,
    posted_within_days: Optional[int] = None,
    q: Optional[str] = None,
    sort: str = "newest",
    user: dict = Depends(require_role("designer", "contractor")),
):
    role = user["primary_role"]
    query: dict = {"status": {"$in": list(DISCOVERABLE_PROJECT_STATUSES)}}
    if city:
        query["city"] = {"$regex": f"^{city}$", "$options": "i"}
    if scope:
        query["scope.category"] = scope
    if budget_range:
        query["budget_range"] = budget_range
    if service:
        query["services"] = service
    if q:
        query["$or"] = [
            {"title": {"$regex": q, "$options": "i"}},
            {"description": {"$regex": q, "$options": "i"}},
        ]
    if posted_within_days and posted_within_days > 0:
        cutoff = (datetime.now(timezone.utc) - timedelta(days=posted_within_days)).isoformat()
        query["published_at"] = {"$gte": cutoff}

    role_set = relevant_services_for_role(role)
    if only_relevant and role_set:
        query["services"] = {"$in": list(role_set)} if not service else service

    sort_field = "published_at"
    sort_dir = -1
    if sort == "oldest":
        sort_dir = 1
    cursor = db.projects.find(query, {"_id": 0}).sort(sort_field, sort_dir).limit(120)
    items = []
    async for proj in cursor:
        # customer summary (redacted)
        cust_user = await db.users.find_one({"id": proj["customer_id"]}, {"_id": 0})
        cust_profile = await db.customer_profiles.find_one({"user_id": proj["customer_id"]}, {"_id": 0}) or {}
        proposals_count = await db.proposals.count_documents(
            {"project_id": proj["id"], "status": {"$ne": "withdrawn"}}
        )
        file_count = await db.project_files.count_documents({"project_id": proj["id"]})
        my_prop = await db.proposals.find_one(
            {"project_id": proj["id"], "professional_id": user["id"]},
            {"_id": 0, "id": 1, "status": 1},
        )
        proj_svcs = set(proj.get("services") or [])
        is_relevant = bool(role_set & proj_svcs) if role_set else True
        items.append({
            "id": proj["id"],
            "title": proj.get("title"),
            "scope": proj.get("scope"),
            "services": proj.get("services", []),
            "city": proj.get("city"),
            "state": proj.get("state"),
            "locality": proj.get("locality"),
            "budget_range": proj.get("budget_range"),
            "custom_budget": proj.get("custom_budget"),
            "expected_timeline": proj.get("expected_timeline"),
            "published_at": proj.get("published_at"),
            "status": proj.get("status"),
            "proposals_count": proposals_count,
            "file_count": file_count,
            "customer": customer_summary(cust_user, cust_profile),
            "my_proposal": my_prop,
            "is_relevant": is_relevant,
        })
    return {"projects": items, "count": len(items), "role": role}


@api.get("/marketplace/projects/{pid}")
async def marketplace_detail(pid: str, user: dict = Depends(require_role("designer", "contractor"))):
    proj = await db.projects.find_one({"id": pid}, {"_id": 0})
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    if proj.get("status") not in DISCOVERABLE_PROJECT_STATUSES + ("active", "completed"):
        # allow access to active/completed if this pro submitted a proposal
        pass
    if proj.get("status") not in DISCOVERABLE_PROJECT_STATUSES:
        mine = await db.proposals.find_one({"project_id": pid, "professional_id": user["id"]}, {"_id": 0, "id": 1})
        if not mine:
            raise HTTPException(status_code=403, detail="Project not available to browse.")
    cust_user = await db.users.find_one({"id": proj["customer_id"]}, {"_id": 0})
    cust_profile = await db.customer_profiles.find_one({"user_id": proj["customer_id"]}, {"_id": 0}) or {}
    files = await _list_project_files(pid, include_data_url=True)
    proposals_count = await db.proposals.count_documents({"project_id": pid, "status": {"$ne": "withdrawn"}})
    my_prop = await db.proposals.find_one({"project_id": pid, "professional_id": user["id"]}, {"_id": 0})
    role_set = relevant_services_for_role(user["primary_role"])
    is_relevant = bool(role_set & set(proj.get("services") or []))
    detail = _publicize_project(
        proj, files, proposals_count, customer_summary(cust_user, cust_profile),
        (my_prop or {}).get("id"), is_relevant,
    )
    detail["my_proposal"] = my_prop
    return {"project": detail}


# ---------- PROPOSALS ----------
def _proposal_to_client(doc: dict) -> dict:
    return {k: v for k, v in doc.items() if k != "_id"}


async def _bump_project_status_on_proposal(project_id: str):
    """Mark project as receiving_proposals once first proposal is present."""
    proj = await db.projects.find_one({"id": project_id}, {"_id": 0, "status": 1})
    if proj and proj.get("status") == "published":
        await db.projects.update_one(
            {"id": project_id},
            {"$set": {"status": "receiving_proposals", "updated_at": now_iso()}},
        )


@api.post("/proposals")
async def create_proposal(body: ProposalCreateInput, user: dict = Depends(require_role("designer", "contractor"))):
    proj = await db.projects.find_one({"id": body.project_id}, {"_id": 0})
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    if proj.get("status") not in DISCOVERABLE_PROJECT_STATUSES:
        raise HTTPException(status_code=400, detail="This project is not accepting proposals right now.")
    existing = await db.proposals.find_one({"project_id": body.project_id, "professional_id": user["id"]}, {"_id": 0})
    if existing and existing.get("status") != "withdrawn":
        raise HTTPException(status_code=409, detail="You have already submitted a proposal for this project. Edit or withdraw the existing one.")
    prop_id = str(uuid.uuid4())
    doc = {
        "id": prop_id,
        "project_id": body.project_id,
        "customer_id": proj["customer_id"],
        "professional_id": user["id"],
        "professional_role": user["primary_role"],
        "proposed_amount": body.proposed_amount,
        "proposed_amount_min": body.proposed_amount_min,
        "proposed_amount_max": body.proposed_amount_max,
        "estimated_timeline": body.estimated_timeline.strip(),
        "message": body.message.strip(),
        "experience_summary": body.experience_summary,
        "deliverables": body.deliverables or [],
        "terms": body.terms,
        "status": "submitted",
        "created_at": now_iso(),
        "updated_at": now_iso(),
    }
    await db.proposals.insert_one(doc)
    await _bump_project_status_on_proposal(body.project_id)
    await _record_activity(
        body.project_id, user["id"], "proposal_submitted",
        f"{user['primary_role'].capitalize()} submitted a proposal.",
        {"proposal_id": prop_id, "amount": body.proposed_amount},
    )
    # Notify the customer
    await _create_notification(
        proj["customer_id"], body.project_id, "proposal_received",
        f"You received a new proposal for '{proj.get('title')}'.",
    )
    return {"proposal": _proposal_to_client(doc)}


@api.get("/proposals/mine")
async def list_my_proposals(user: dict = Depends(require_role("designer", "contractor"))):
    items = []
    async for p in db.proposals.find({"professional_id": user["id"]}, {"_id": 0}).sort("created_at", -1):
        proj = await db.projects.find_one({"id": p["project_id"]}, {"_id": 0, "title": 1, "scope": 1, "city": 1, "budget_range": 1, "status": 1})
        p["project"] = proj
        items.append(_proposal_to_client(p))
    return {"proposals": items, "count": len(items)}


@api.get("/proposals/{pid}")
async def get_proposal(pid: str, user: dict = Depends(get_current_user)):
    p = await db.proposals.find_one({"id": pid}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Proposal not found")
    if user["id"] not in (p.get("professional_id"), p.get("customer_id")):
        raise HTTPException(status_code=403, detail="Access denied")
    proj = await db.projects.find_one({"id": p["project_id"]}, {"_id": 0})
    professional = await _proposal_professional(p["professional_id"])
    return {"proposal": _proposal_to_client(p), "project": proj, "professional": professional}


@api.patch("/proposals/{pid}")
async def update_proposal(pid: str, body: ProposalUpdateInput, user: dict = Depends(require_role("designer", "contractor"))):
    p = await db.proposals.find_one({"id": pid}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Proposal not found")
    if p["professional_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="You cannot edit this proposal.")
    if p["status"] not in ("submitted", "under_review"):
        raise HTTPException(status_code=400, detail=f"Proposal in status '{p['status']}' can't be edited.")
    data = body.model_dump(exclude_none=True)
    if data:
        data["updated_at"] = now_iso()
        await db.proposals.update_one({"id": pid}, {"$set": data})
    fresh = await db.proposals.find_one({"id": pid}, {"_id": 0})
    return {"proposal": _proposal_to_client(fresh)}


@api.post("/proposals/{pid}/withdraw")
async def withdraw_proposal(pid: str, user: dict = Depends(require_role("designer", "contractor"))):
    p = await db.proposals.find_one({"id": pid}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Proposal not found")
    if p["professional_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="You cannot withdraw this proposal.")
    if p["status"] in ("accepted", "rejected", "withdrawn"):
        raise HTTPException(status_code=400, detail=f"Proposal is already {p['status']}.")
    await db.proposals.update_one({"id": pid}, {"$set": {"status": "withdrawn", "updated_at": now_iso()}})
    fresh = await db.proposals.find_one({"id": pid}, {"_id": 0})
    return {"proposal": _proposal_to_client(fresh)}


@api.get("/projects/{pid}/proposals")
async def project_proposals(pid: str, user: dict = Depends(require_role("customer"))):
    proj = await db.projects.find_one({"id": pid}, {"_id": 0})
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    if proj.get("customer_id") != user["id"]:
        raise HTTPException(status_code=403, detail="You cannot view these proposals.")
    items = []
    async for p in db.proposals.find({"project_id": pid}, {"_id": 0}).sort("created_at", -1):
        professional = await _proposal_professional(p["professional_id"])
        items.append({**_proposal_to_client(p), "professional": professional})
    return {"proposals": items, "count": len(items)}


async def _customer_proposal_action(pid: str, user: dict, new_status: str) -> dict:
    p = await db.proposals.find_one({"id": pid}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Proposal not found")
    if p["customer_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="You cannot act on this proposal.")
    if p["status"] in ("withdrawn",):
        raise HTTPException(status_code=400, detail="Proposal has been withdrawn.")
    if new_status == "accepted" and p["status"] in ("rejected",):
        raise HTTPException(status_code=400, detail="Proposal is already rejected.")
    prev_status = p["status"]
    await db.proposals.update_one({"id": pid}, {"$set": {"status": new_status, "updated_at": now_iso()}})
    if new_status == "accepted":
        # Set project → professional_selected + selected_professional_id
        await db.projects.update_one(
            {"id": p["project_id"]},
            {"$set": {
                "status": "professional_selected",
                "selected_proposal_id": pid,
                "selected_professional_id": p["professional_id"],
                "professional_selected_at": now_iso(),
                "updated_at": now_iso(),
            }},
        )
        # Auto-reject all other pending proposals on this project
        await db.proposals.update_many(
            {
                "project_id": p["project_id"],
                "id": {"$ne": pid},
                "status": {"$in": ["submitted", "under_review", "shortlisted"]},
            },
            {"$set": {"status": "rejected", "auto_rejected": True, "updated_at": now_iso()}},
        )
        # Notify the accepted pro
        await _create_notification(
            p["professional_id"], p["project_id"], "proposal_accepted",
            "Your proposal has been accepted — the project workspace is now open.",
        )
        # Notify auto-rejected pros
        async for other in db.proposals.find(
            {"project_id": p["project_id"], "id": {"$ne": pid}, "auto_rejected": True},
            {"_id": 0, "professional_id": 1},
        ):
            await _create_notification(
                other["professional_id"], p["project_id"], "proposal_rejected",
                "The customer selected another professional. Better luck next time!",
            )
        await _record_activity(
            p["project_id"], user["id"], "proposal_accepted",
            f"Customer accepted a proposal for ₹{p.get('proposed_amount') or 'quoted amount'}.",
            {"proposal_id": pid, "professional_id": p["professional_id"]},
        )
    elif new_status == "rejected":
        await _create_notification(
            p["professional_id"], p["project_id"], "proposal_rejected",
            "The customer marked your proposal as rejected.",
        )
    elif new_status == "shortlisted":
        await _create_notification(
            p["professional_id"], p["project_id"], "proposal_shortlisted",
            "Great news — the customer shortlisted your proposal.",
        )
    fresh = await db.proposals.find_one({"id": pid}, {"_id": 0})
    return _proposal_to_client(fresh)


@api.post("/proposals/{pid}/shortlist")
async def shortlist_proposal(pid: str, user: dict = Depends(require_role("customer"))):
    return {"proposal": await _customer_proposal_action(pid, user, "shortlisted")}


@api.post("/proposals/{pid}/accept")
async def accept_proposal(pid: str, user: dict = Depends(require_role("customer"))):
    return {"proposal": await _customer_proposal_action(pid, user, "accepted")}


@api.post("/proposals/{pid}/reject")
async def reject_proposal(pid: str, user: dict = Depends(require_role("customer"))):
    return {"proposal": await _customer_proposal_action(pid, user, "rejected")}


# ---------- PHASE 4 · WORKSPACE, MESSAGING, ACTIVITY, NOTIFICATIONS ----------
IN_FLIGHT_PROJECT_STATUSES = (
    "published", "receiving_proposals", "professional_selected",
    "discussion", "in_progress", "awaiting_customer_review", "revision_required",
)
WORKSPACE_STATUSES = (
    "professional_selected", "discussion", "in_progress",
    "awaiting_customer_review", "revision_required", "completed", "cancelled",
)

# Role → allowed status transitions
STATUS_TRANSITIONS = {
    "customer": {
        "professional_selected": ["discussion", "cancelled"],
        "discussion": ["cancelled"],
        "in_progress": ["cancelled"],
        "awaiting_customer_review": ["revision_required", "completed", "cancelled"],
        "revision_required": ["cancelled"],
    },
    "designer": {
        "professional_selected": ["discussion"],
        "discussion": ["in_progress"],
        "in_progress": ["awaiting_customer_review"],
        "revision_required": ["in_progress", "awaiting_customer_review"],
    },
    "contractor": {
        "professional_selected": ["discussion"],
        "discussion": ["in_progress"],
        "in_progress": ["awaiting_customer_review"],
        "revision_required": ["in_progress", "awaiting_customer_review"],
    },
}
STATUS_LABEL_MAP = {
    "professional_selected": "Professional Selected",
    "discussion": "Discussion",
    "in_progress": "In Progress",
    "awaiting_customer_review": "Awaiting Customer Review",
    "revision_required": "Revision Required",
    "completed": "Completed",
    "cancelled": "Cancelled",
}


class MessageInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: str = Field(min_length=1, max_length=4000)
    attachment_ids: List[str] = Field(default_factory=list)


class StatusChangeInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal[
        "professional_selected", "discussion", "in_progress",
        "awaiting_customer_review", "revision_required", "completed", "cancelled",
    ]
    note: Optional[str] = Field(default=None, max_length=2000)


async def _record_activity(project_id: str, user_id: Optional[str], kind: str, description: str, meta: Optional[dict] = None):
    doc = {
        "id": str(uuid.uuid4()),
        "project_id": project_id,
        "user_id": user_id,
        "kind": kind,
        "description": description,
        "meta": meta or {},
        "created_at": now_iso(),
    }
    await db.project_activity.insert_one(doc)


async def _create_notification(user_id: str, project_id: Optional[str], kind: str, message: str):
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "project_id": project_id,
        "kind": kind,
        "message": message,
        "read_at": None,
        "created_at": now_iso(),
    }
    await db.notifications.insert_one(doc)


async def _get_workspace_project(pid: str, user: dict) -> dict:
    proj = await db.projects.find_one({"id": pid}, {"_id": 0})
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    if user["id"] not in (proj.get("customer_id"), proj.get("selected_professional_id")):
        raise HTTPException(status_code=403, detail="You don't have access to this project workspace.")
    if not proj.get("selected_professional_id"):
        raise HTTPException(status_code=400, detail="Workspace opens after a professional is selected.")
    return proj


@api.get("/workspace/{pid}")
async def get_workspace(pid: str, user: dict = Depends(get_current_user)):
    proj = await _get_workspace_project(pid, user)
    caller_role = "customer" if user["id"] == proj["customer_id"] else user["primary_role"]
    # Selected professional public info
    professional = await _proposal_professional(proj["selected_professional_id"])
    # Accepted proposal
    accepted = await db.proposals.find_one(
        {"project_id": pid, "professional_id": proj["selected_professional_id"], "status": "accepted"},
        {"_id": 0},
    )
    # Customer public info (name only — email stays private)
    cust_user = await db.users.find_one({"id": proj["customer_id"]}, {"_id": 0})
    cust_profile = await db.customer_profiles.find_one({"user_id": proj["customer_id"]}, {"_id": 0}) or {}
    customer_public = {
        "user_id": proj["customer_id"],
        "full_name": (cust_user or {}).get("full_name"),
        "profile_photo": (cust_user or {}).get("profile_photo"),
        "city": cust_profile.get("city"),
        "state": cust_profile.get("state"),
    }
    files = await _list_workspace_files(pid)
    unread = await db.messages.count_documents({"project_id": pid, "sender_id": {"$ne": user["id"]}, "read_by": {"$ne": user["id"]}})
    counts = {
        "messages": await db.messages.count_documents({"project_id": pid}),
        "unread_messages": unread,
        "files": len(files),
        "activity": await db.project_activity.count_documents({"project_id": pid}),
    }
    return {
        "role": caller_role,
        "project": {k: v for k, v in proj.items() if k != "_id"},
        "professional": professional,
        "customer": customer_public,
        "accepted_proposal": accepted and _proposal_to_client(accepted),
        "counts": counts,
        "files": files,
        "allowed_transitions": STATUS_TRANSITIONS.get(caller_role, {}).get(proj.get("status"), []),
    }


async def _list_workspace_files(pid: str) -> List[dict]:
    files = []
    async for f in db.project_files.find({"project_id": pid}, {"_id": 0}).sort("uploaded_at", -1):
        item = {
            "id": f["id"],
            "file_name": f["file_name"],
            "file_type": f.get("file_type"),
            "file_size": f.get("file_size"),
            "uploaded_at": f.get("uploaded_at"),
            "uploaded_by": f.get("uploaded_by") or f.get("customer_id"),
            "uploaded_by_role": f.get("uploaded_by_role") or "customer",
        }
        if (f.get("file_type", "") or "").startswith("image/"):
            item["data_url"] = f"data:{f['file_type']};base64,{f['data_b64']}"
        files.append(item)
    return files


@api.get("/projects/{pid}/messages")
async def list_messages(pid: str, user: dict = Depends(get_current_user)):
    proj = await _get_workspace_project(pid, user)
    items = []
    async for m in db.messages.find({"project_id": pid}, {"_id": 0}).sort("created_at", 1):
        items.append({k: v for k, v in m.items() if k != "_id"})
    # Mark all as read for this user
    await db.messages.update_many(
        {"project_id": pid, "sender_id": {"$ne": user["id"]}, "read_by": {"$ne": user["id"]}},
        {"$addToSet": {"read_by": user["id"]}},
    )
    return {"messages": items, "count": len(items)}


@api.post("/projects/{pid}/messages")
async def send_message(pid: str, body: MessageInput, user: dict = Depends(get_current_user)):
    proj = await _get_workspace_project(pid, user)
    caller_role = "customer" if user["id"] == proj["customer_id"] else user["primary_role"]
    text = body.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Message cannot be empty.")
    mid = str(uuid.uuid4())
    doc = {
        "id": mid,
        "project_id": pid,
        "sender_id": user["id"],
        "sender_role": caller_role,
        "text": text,
        "attachment_ids": body.attachment_ids or [],
        "read_by": [user["id"]],
        "created_at": now_iso(),
    }
    await db.messages.insert_one(doc)
    # Auto-bump status professional_selected → discussion on first message
    if proj.get("status") == "professional_selected":
        await db.projects.update_one(
            {"id": pid},
            {"$set": {"status": "discussion", "updated_at": now_iso()}},
        )
        await _record_activity(pid, user["id"], "status_changed",
                               "Discussion started.", {"from": "professional_selected", "to": "discussion"})
    # Notify the other participant
    other_id = proj["selected_professional_id"] if user["id"] == proj["customer_id"] else proj["customer_id"]
    await _create_notification(other_id, pid, "new_message", f"New message: {text[:80]}")
    return {"message": {k: v for k, v in doc.items() if k != "_id"}}


@api.get("/projects/{pid}/activity")
async def get_project_activity(pid: str, user: dict = Depends(get_current_user)):
    proj = await db.projects.find_one({"id": pid}, {"_id": 0})
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    if user["id"] not in (proj.get("customer_id"), proj.get("selected_professional_id")):
        raise HTTPException(status_code=403, detail="Access denied")
    items = []
    async for a in db.project_activity.find({"project_id": pid}, {"_id": 0}).sort("created_at", -1).limit(200):
        items.append({k: v for k, v in a.items() if k != "_id"})
    return {"activity": items, "count": len(items)}


@api.post("/projects/{pid}/status")
async def change_status(pid: str, body: StatusChangeInput, user: dict = Depends(get_current_user)):
    proj = await _get_workspace_project(pid, user)
    caller_role = "customer" if user["id"] == proj["customer_id"] else user["primary_role"]
    current = proj.get("status")
    allowed = STATUS_TRANSITIONS.get(caller_role, {}).get(current, [])
    if body.status not in allowed:
        raise HTTPException(status_code=400, detail=f"You can't move a '{current}' project to '{body.status}'.")
    updates = {"status": body.status, "updated_at": now_iso()}
    if body.status == "completed":
        updates["completed_at"] = now_iso()
    await db.projects.update_one({"id": pid}, {"$set": updates})
    await _record_activity(
        pid, user["id"], "status_changed",
        f"Status: {STATUS_LABEL_MAP.get(current, current)} → {STATUS_LABEL_MAP.get(body.status, body.status)}",
        {"from": current, "to": body.status, "note": body.note},
    )
    # Notify the other participant
    other_id = proj["selected_professional_id"] if user["id"] == proj["customer_id"] else proj["customer_id"]
    kind_map = {
        "revision_required": "revision_requested",
        "completed": "project_completed",
        "awaiting_customer_review": "review_requested",
        "in_progress": "work_started",
        "cancelled": "project_cancelled",
        "discussion": "discussion_started",
    }
    await _create_notification(
        other_id, pid, kind_map.get(body.status, "status_changed"),
        f"Project '{proj.get('title')}' is now: {STATUS_LABEL_MAP.get(body.status, body.status)}",
    )
    fresh = await db.projects.find_one({"id": pid}, {"_id": 0})
    return {"project": {k: v for k, v in fresh.items() if k != "_id"}}


# ---------- Workspace file access ----------
@api.get("/projects/{pid}/files")
async def list_project_files(pid: str, user: dict = Depends(get_current_user)):
    proj = await db.projects.find_one({"id": pid}, {"_id": 0, "customer_id": 1, "selected_professional_id": 1})
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    if user["id"] not in (proj.get("customer_id"), proj.get("selected_professional_id")):
        raise HTTPException(status_code=403, detail="Access denied")
    files = await _list_workspace_files(pid)
    return {"files": files, "count": len(files)}


# Replace previous single-role file upload with a workspace-aware version
@api.post("/projects/{pid}/files/upload")
async def upload_workspace_file(pid: str, file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    proj = await db.projects.find_one({"id": pid}, {"_id": 0})
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    if user["id"] not in (proj.get("customer_id"), proj.get("selected_professional_id")):
        raise HTTPException(status_code=403, detail="You can't upload files to this project.")
    existing = await db.project_files.count_documents({"project_id": pid})
    if existing >= MAX_FILES_PER_PROJECT * 4:  # allow more once workspace opens
        raise HTTPException(status_code=400, detail="Too many files on this project.")
    content = await file.read()
    if len(content) > MAX_FILE_BYTES:
        raise HTTPException(status_code=400, detail="File too large (max 5MB).")
    fid = str(uuid.uuid4())
    caller_role = "customer" if user["id"] == proj["customer_id"] else user["primary_role"]
    doc = {
        "id": fid,
        "project_id": pid,
        "customer_id": proj["customer_id"],
        "uploaded_by": user["id"],
        "uploaded_by_role": caller_role,
        "file_name": file.filename or "file",
        "file_type": file.content_type or "application/octet-stream",
        "file_size": len(content),
        "data_b64": base64.b64encode(content).decode("ascii"),
        "storage": "inline",
        "uploaded_at": now_iso(),
    }
    await db.project_files.insert_one(doc)
    await _record_activity(pid, user["id"], "file_uploaded",
                           f"{caller_role.capitalize()} uploaded '{doc['file_name']}'",
                           {"file_id": fid, "file_name": doc["file_name"]})
    # Notify other participant if workspace open
    if proj.get("selected_professional_id"):
        other = proj["selected_professional_id"] if user["id"] == proj["customer_id"] else proj["customer_id"]
        await _create_notification(other, pid, "file_uploaded",
                                   f"New file uploaded: {doc['file_name']}")
    item = {
        "id": fid,
        "file_name": doc["file_name"],
        "file_type": doc["file_type"],
        "file_size": doc["file_size"],
        "uploaded_at": doc["uploaded_at"],
        "uploaded_by": user["id"],
        "uploaded_by_role": caller_role,
    }
    if doc["file_type"].startswith("image/"):
        item["data_url"] = f"data:{doc['file_type']};base64,{doc['data_b64']}"
    return item


# ---------- Notifications ----------
@api.get("/notifications")
async def list_notifications(only_unread: bool = False, user: dict = Depends(get_current_user)):
    query: dict = {"user_id": user["id"]}
    if only_unread:
        query["read_at"] = None
    items = []
    async for n in db.notifications.find(query, {"_id": 0}).sort("created_at", -1).limit(100):
        items.append({k: v for k, v in n.items() if k != "_id"})
    unread = await db.notifications.count_documents({"user_id": user["id"], "read_at": None})
    return {"notifications": items, "unread_count": unread, "count": len(items)}


@api.post("/notifications/{nid}/read")
async def mark_notification_read(nid: str, user: dict = Depends(get_current_user)):
    res = await db.notifications.update_one(
        {"id": nid, "user_id": user["id"]},
        {"$set": {"read_at": now_iso()}},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Notification not found")
    return {"ok": True}


@api.post("/notifications/read-all")
async def mark_all_notifications_read(user: dict = Depends(get_current_user)):
    await db.notifications.update_many(
        {"user_id": user["id"], "read_at": None},
        {"$set": {"read_at": now_iso()}},
    )
    return {"ok": True}


# ---------- PHASE 5 · PORTFOLIO, VERIFICATIONS, REVIEWS, PUBLIC PROFILE ----------
PORTFOLIO_CATEGORIES_DESIGN = [
    "Living Room", "Bedroom", "Kitchen", "Bathroom",
    "Complete Home", "Office", "Commercial Interior",
]
PORTFOLIO_CATEGORIES_CONTRACTOR = [
    "False Ceiling", "Wallpaper", "Flooring", "Modular Kitchen",
    "Wardrobe", "Wall Panels", "Interior Execution", "Commercial Execution",
]
VERIFICATION_TYPES = ("identity", "business", "experience", "rachivo_history")
VERIFICATION_STATUSES = ("not_verified", "verification_pending", "verified", "rejected")
EXPERIENCE_LEVELS = ("beginner", "intermediate", "experienced", "professional")


class PortfolioCreateOrUpdate(BaseModel):
    model_config = ConfigDict(extra="ignore")
    title: Optional[str] = Field(default=None, max_length=140)
    category: Optional[str] = Field(default=None, max_length=80)
    description: Optional[str] = Field(default=None, max_length=4000)
    location: Optional[str] = Field(default=None, max_length=120)
    completion_year: Optional[int] = Field(default=None, ge=1970, le=2100)
    project_size: Optional[str] = Field(default=None, max_length=120)
    services_provided: Optional[List[str]] = None
    is_featured: Optional[bool] = None


class VerificationSubmit(BaseModel):
    verification_type: Literal["identity", "business", "experience"]
    note: Optional[str] = Field(default=None, max_length=1000)


class ReviewSubmit(BaseModel):
    model_config = ConfigDict(extra="forbid")
    project_id: str
    rating: int = Field(ge=1, le=5)
    review_text: str = Field(min_length=10, max_length=4000)


def _require_pro(user: dict):
    if user["primary_role"] not in ("designer", "contractor"):
        raise HTTPException(status_code=403, detail="Only professionals can perform this action.")


async def _portfolio_media(portfolio_id: str) -> List[dict]:
    items = []
    async for m in db.portfolio_media.find({"portfolio_project_id": portfolio_id}, {"_id": 0}).sort("uploaded_at", 1):
        entry = {
            "id": m["id"], "file_name": m["file_name"], "file_type": m.get("file_type"),
            "file_size": m.get("file_size"), "uploaded_at": m.get("uploaded_at"),
            "media_type": "image" if (m.get("file_type", "") or "").startswith("image/") else "file",
        }
        if entry["media_type"] == "image":
            entry["data_url"] = f"data:{m['file_type']};base64,{m['data_b64']}"
        items.append(entry)
    return items


async def _portfolio_view(doc: dict, include_media: bool = True) -> dict:
    out = {k: v for k, v in doc.items() if k != "_id"}
    if include_media:
        out["media"] = await _portfolio_media(doc["id"])
    return out


async def _compute_pro_trust(user_id: str) -> dict:
    # Aggregated verification flags from professional_verifications
    identity = await db.professional_verifications.find_one(
        {"professional_id": user_id, "verification_type": "identity", "status": "verified"}, {"_id": 0, "id": 1})
    business = await db.professional_verifications.find_one(
        {"professional_id": user_id, "verification_type": "business", "status": "verified"}, {"_id": 0, "id": 1})
    any_pending = await db.professional_verifications.find_one(
        {"professional_id": user_id, "status": "verification_pending"}, {"_id": 0, "id": 1})
    completed = await db.projects.count_documents(
        {"selected_professional_id": user_id, "status": "completed"})
    portfolio_count = await db.portfolio_projects.count_documents({"professional_id": user_id})
    review_count = await db.reviews.count_documents({"professional_id": user_id})
    avg_rating = None
    if review_count > 0:
        cursor = db.reviews.aggregate([
            {"$match": {"professional_id": user_id}},
            {"$group": {"_id": None, "avg": {"$avg": "$rating"}}},
        ])
        async for row in cursor:
            avg_rating = round(row.get("avg", 0), 2)
    return {
        "identity_verified": bool(identity),
        "business_verified": bool(business),
        "rachivo_verified": completed >= 1,
        "verification_pending": bool(any_pending),
        "completed_projects": completed,
        "portfolio_count": portfolio_count,
        "review_count": review_count,
        "average_rating": avg_rating,
    }


@api.get("/pros/{user_id}")
async def public_professional_profile(user_id: str):
    u = await db.users.find_one({"id": user_id, "account_status": "ACTIVE"}, {"_id": 0, "password_hash": 0})
    if not u or u["primary_role"] not in ("designer", "contractor"):
        raise HTTPException(status_code=404, detail="Professional not found")
    role = u["primary_role"]
    prof = await db[f"{role}_profiles"].find_one({"user_id": user_id}, {"_id": 0}) or {}
    trust = await _compute_pro_trust(user_id)
    # Only PUBLIC info — omit email/phone.
    portfolio = []
    async for p in db.portfolio_projects.find({"professional_id": user_id, "status": {"$ne": "hidden"}}, {"_id": 0}).sort("is_featured", -1):
        portfolio.append(await _portfolio_view(p, include_media=True))
    return {
        "professional": {
            "user_id": u["id"],
            "role": role,
            "full_name": u["full_name"],
            "profile_photo": u.get("profile_photo"),
            "business_name": prof.get("business_name"),
            "bio": prof.get("bio"),
            "years_experience": prof.get("years_experience"),
            "experience_level": prof.get("experience_level"),
            "city": prof.get("city"),
            "state": prof.get("state"),
            "service_areas": prof.get("service_areas", []),
            "services": prof.get("services", []) if role == "designer" else prof.get("specializations", []),
            "starting_price": prof.get("starting_price") if role == "designer" else None,
            "availability_status": prof.get("availability_status", "available"),
        },
        "trust": trust,
        "portfolio": portfolio,
    }


@api.get("/pros/{user_id}/reviews")
async def public_pro_reviews(user_id: str):
    items = []
    async for r in db.reviews.find({"professional_id": user_id}, {"_id": 0}).sort("created_at", -1):
        cust = await db.users.find_one({"id": r["customer_id"]}, {"_id": 0, "full_name": 1})
        proj = await db.projects.find_one({"id": r["project_id"]}, {"_id": 0, "title": 1, "scope": 1})
        parts = ((cust or {}).get("full_name", "R")).split()
        initials = "".join(p[0] for p in parts[:2]).upper() or "R"
        items.append({
            **{k: v for k, v in r.items() if k != "_id"},
            "customer_initials": initials,
            "customer_first_name": parts[0] if parts else "Customer",
            "project": proj,
        })
    return {"reviews": items, "count": len(items)}


# ---------- Portfolio management ----------
@api.get("/portfolio/mine")
async def list_my_portfolio(user: dict = Depends(get_current_user)):
    _require_pro(user)
    items = []
    async for p in db.portfolio_projects.find({"professional_id": user["id"]}, {"_id": 0}).sort([("is_featured", -1), ("created_at", -1)]):
        items.append(await _portfolio_view(p, include_media=True))
    return {"portfolio": items, "count": len(items)}


@api.post("/portfolio")
async def create_portfolio(body: PortfolioCreateOrUpdate, user: dict = Depends(get_current_user)):
    _require_pro(user)
    pid = str(uuid.uuid4())
    doc = {
        "id": pid,
        "professional_id": user["id"],
        "title": (body.title or "Untitled portfolio project").strip(),
        "category": body.category,
        "description": body.description,
        "location": body.location,
        "completion_year": body.completion_year,
        "project_size": body.project_size,
        "services_provided": body.services_provided or [],
        "is_featured": bool(body.is_featured),
        "status": "published",
        "source": "self_reported",  # explicit trust label per spec
        "created_at": now_iso(),
        "updated_at": now_iso(),
    }
    await db.portfolio_projects.insert_one(doc)
    return {"portfolio": await _portfolio_view(doc)}


@api.get("/portfolio/{pid}")
async def get_portfolio(pid: str):
    p = await db.portfolio_projects.find_one({"id": pid}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Portfolio project not found")
    return {"portfolio": await _portfolio_view(p, include_media=True)}


@api.patch("/portfolio/{pid}")
async def update_portfolio(pid: str, body: PortfolioCreateOrUpdate, user: dict = Depends(get_current_user)):
    _require_pro(user)
    p = await db.portfolio_projects.find_one({"id": pid}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Portfolio project not found")
    if p["professional_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="You don't own this portfolio project.")
    data = body.model_dump(exclude_none=True)
    if not data:
        return {"portfolio": await _portfolio_view(p, include_media=True)}
    if "title" in data:
        stripped = (data["title"] or "").strip()
        data["title"] = stripped if stripped else "Untitled portfolio project"
    data["updated_at"] = now_iso()
    await db.portfolio_projects.update_one({"id": pid}, {"$set": data})
    fresh = await db.portfolio_projects.find_one({"id": pid}, {"_id": 0})
    return {"portfolio": await _portfolio_view(fresh, include_media=True)}


@api.delete("/portfolio/{pid}")
async def delete_portfolio(pid: str, user: dict = Depends(get_current_user)):
    _require_pro(user)
    p = await db.portfolio_projects.find_one({"id": pid}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Portfolio project not found")
    if p["professional_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="You don't own this portfolio project.")
    await db.portfolio_media.delete_many({"portfolio_project_id": pid})
    await db.portfolio_projects.delete_one({"id": pid})
    return {"ok": True}


@api.post("/portfolio/{pid}/media")
async def upload_portfolio_media(pid: str, file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    _require_pro(user)
    p = await db.portfolio_projects.find_one({"id": pid}, {"_id": 0, "professional_id": 1})
    if not p:
        raise HTTPException(status_code=404, detail="Portfolio project not found")
    if p["professional_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="You don't own this portfolio project.")
    existing = await db.portfolio_media.count_documents({"portfolio_project_id": pid})
    if existing >= 12:
        raise HTTPException(status_code=400, detail="Max 12 media items per portfolio project.")
    content = await file.read()
    if len(content) > MAX_FILE_BYTES:
        raise HTTPException(status_code=400, detail="File too large (max 5MB).")
    mid = str(uuid.uuid4())
    doc = {
        "id": mid,
        "portfolio_project_id": pid,
        "professional_id": user["id"],
        "file_name": file.filename or "media",
        "file_type": file.content_type or "application/octet-stream",
        "file_size": len(content),
        "data_b64": base64.b64encode(content).decode("ascii"),
        "storage": "inline",
        "uploaded_at": now_iso(),
    }
    await db.portfolio_media.insert_one(doc)
    item = {
        "id": mid, "file_name": doc["file_name"], "file_type": doc["file_type"],
        "file_size": doc["file_size"], "uploaded_at": doc["uploaded_at"],
        "media_type": "image" if doc["file_type"].startswith("image/") else "file",
    }
    if item["media_type"] == "image":
        item["data_url"] = f"data:{doc['file_type']};base64,{doc['data_b64']}"
    return item


@api.delete("/portfolio/{pid}/media/{mid}")
async def delete_portfolio_media(pid: str, mid: str, user: dict = Depends(get_current_user)):
    _require_pro(user)
    p = await db.portfolio_projects.find_one({"id": pid}, {"_id": 0, "professional_id": 1})
    if not p or p["professional_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Not allowed")
    res = await db.portfolio_media.delete_one({"id": mid, "portfolio_project_id": pid})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Media not found")
    return {"ok": True}


# ---------- Verifications ----------
@api.get("/verifications/mine")
async def list_my_verifications(user: dict = Depends(get_current_user)):
    _require_pro(user)
    items = []
    async for v in db.professional_verifications.find({"professional_id": user["id"]}, {"_id": 0}).sort("submitted_at", -1):
        docs_count = await db.verification_documents.count_documents({"verification_id": v["id"]})
        items.append({**{k: val for k, val in v.items() if k != "_id"}, "document_count": docs_count})
    return {"verifications": items, "trust": await _compute_pro_trust(user["id"])}


@api.post("/verifications")
async def submit_verification(body: VerificationSubmit, user: dict = Depends(get_current_user)):
    _require_pro(user)
    # Prevent duplicate pending of same type
    existing = await db.professional_verifications.find_one(
        {"professional_id": user["id"], "verification_type": body.verification_type,
         "status": {"$in": ["verification_pending", "verified"]}},
        {"_id": 0, "id": 1, "status": 1},
    )
    if existing:
        raise HTTPException(status_code=409, detail=f"You already have a {existing['status'].replace('_', ' ')} {body.verification_type} verification.")
    vid = str(uuid.uuid4())
    doc = {
        "id": vid,
        "professional_id": user["id"],
        "verification_type": body.verification_type,
        "status": "verification_pending",
        "note": body.note,
        "submitted_at": now_iso(),
        "reviewed_at": None,
        "reviewed_by": None,
    }
    await db.professional_verifications.insert_one(doc)
    return {"verification": {k: v for k, v in doc.items() if k != "_id"}}


@api.post("/verifications/{vid}/documents")
async def upload_verification_document(
    vid: str, document_type: str, file: UploadFile = File(...),
    user: dict = Depends(get_current_user),
):
    _require_pro(user)
    v = await db.professional_verifications.find_one({"id": vid}, {"_id": 0})
    if not v:
        raise HTTPException(status_code=404, detail="Verification not found")
    if v["professional_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Not allowed")
    content = await file.read()
    if len(content) > MAX_FILE_BYTES:
        raise HTTPException(status_code=400, detail="File too large (max 5MB).")
    did = str(uuid.uuid4())
    doc = {
        "id": did,
        "professional_id": user["id"],
        "verification_id": vid,
        "document_type": document_type,
        "file_name": file.filename or "document",
        "file_type": file.content_type or "application/octet-stream",
        "file_size": len(content),
        "data_b64": base64.b64encode(content).decode("ascii"),
        "storage": "inline",
        "uploaded_at": now_iso(),
    }
    await db.verification_documents.insert_one(doc)
    # NEVER return data_url or bytes here — sensitive
    return {
        "id": did, "document_type": document_type,
        "file_name": doc["file_name"], "file_size": doc["file_size"],
        "uploaded_at": doc["uploaded_at"],
    }


@api.get("/verifications/{vid}/documents")
async def list_verification_documents(vid: str, user: dict = Depends(get_current_user)):
    _require_pro(user)
    v = await db.professional_verifications.find_one({"id": vid}, {"_id": 0, "professional_id": 1})
    if not v or v["professional_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Not allowed")
    items = []
    async for d in db.verification_documents.find({"verification_id": vid}, {"_id": 0, "data_b64": 0}):
        items.append({k: v for k, v in d.items() if k != "_id"})
    return {"documents": items, "count": len(items)}


# ---------- Reviews ----------
@api.post("/reviews")
async def submit_review(body: ReviewSubmit, user: dict = Depends(require_role("customer"))):
    proj = await db.projects.find_one({"id": body.project_id}, {"_id": 0})
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    if proj.get("customer_id") != user["id"]:
        raise HTTPException(status_code=403, detail="Only the customer of this project can leave a review.")
    if proj.get("status") != "completed":
        raise HTTPException(status_code=400, detail="You can only review completed projects.")
    if not proj.get("selected_professional_id"):
        raise HTTPException(status_code=400, detail="This project has no selected professional to review.")
    dup = await db.reviews.find_one(
        {"project_id": body.project_id, "customer_id": user["id"]},
        {"_id": 0, "id": 1},
    )
    if dup:
        raise HTTPException(status_code=409, detail="You have already reviewed this project.")
    rid = str(uuid.uuid4())
    doc = {
        "id": rid,
        "project_id": body.project_id,
        "customer_id": user["id"],
        "professional_id": proj["selected_professional_id"],
        "rating": body.rating,
        "review_text": body.review_text.strip(),
        "created_at": now_iso(),
        "updated_at": now_iso(),
    }
    await db.reviews.insert_one(doc)
    # Update pro's cached average rating on their profile
    trust = await _compute_pro_trust(proj["selected_professional_id"])
    coll = f"{(await db.users.find_one({'id': proj['selected_professional_id']}, {'_id': 0, 'primary_role': 1}))['primary_role']}_profiles"
    await db[coll].update_one(
        {"user_id": proj["selected_professional_id"]},
        {"$set": {"rating": trust["average_rating"]}},
    )
    await _record_activity(
        body.project_id, user["id"], "review_left",
        f"Customer left a {body.rating}-star review.",
        {"rating": body.rating, "review_id": rid},
    )
    await _create_notification(
        proj["selected_professional_id"], body.project_id, "review_received",
        f"You received a {body.rating}-star review from the customer.",
    )
    return {"review": {k: v for k, v in doc.items() if k != "_id"}}


@api.get("/reviews/for-project/{pid}")
async def review_for_project(pid: str, user: dict = Depends(get_current_user)):
    proj = await db.projects.find_one({"id": pid}, {"_id": 0, "customer_id": 1, "selected_professional_id": 1})
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    if user["id"] not in (proj.get("customer_id"), proj.get("selected_professional_id")):
        raise HTTPException(status_code=403, detail="Access denied")
    r = await db.reviews.find_one({"project_id": pid}, {"_id": 0})
    return {"review": r and {k: v for k, v in r.items() if k != "_id"}}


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
    await db.projects.create_index("id", unique=True)
    await db.projects.create_index("customer_id")
    await db.projects.create_index([("customer_id", 1), ("status", 1)])
    await db.project_files.create_index("id", unique=True)
    await db.project_files.create_index("project_id")
    await db.proposals.create_index("id", unique=True)
    await db.proposals.create_index("project_id")
    await db.proposals.create_index("professional_id")
    await db.proposals.create_index("customer_id")
    await db.proposals.create_index([("project_id", 1), ("professional_id", 1)])
    await db.messages.create_index("id", unique=True)
    await db.messages.create_index([("project_id", 1), ("created_at", 1)])
    await db.project_activity.create_index("id", unique=True)
    await db.project_activity.create_index([("project_id", 1), ("created_at", -1)])
    await db.notifications.create_index("id", unique=True)
    await db.notifications.create_index([("user_id", 1), ("created_at", -1)])
    await db.portfolio_projects.create_index("id", unique=True)
    await db.portfolio_projects.create_index("professional_id")
    await db.portfolio_media.create_index("id", unique=True)
    await db.portfolio_media.create_index("portfolio_project_id")
    await db.professional_verifications.create_index("id", unique=True)
    await db.professional_verifications.create_index("professional_id")
    await db.verification_documents.create_index("id", unique=True)
    await db.verification_documents.create_index("verification_id")
    await db.reviews.create_index("id", unique=True)
    await db.reviews.create_index("project_id", unique=True)
    await db.reviews.create_index("professional_id")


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
