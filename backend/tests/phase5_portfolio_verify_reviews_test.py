"""
Phase 5 · Portfolio, Verifications, Reviews, Public Profile · pytest suite
"""
import io
import os
import uuid
import pytest
import requests
from pathlib import Path

if not os.environ.get("REACT_APP_BACKEND_URL"):
    env_path = Path("/app/frontend/.env")
    if env_path.exists():
        for line in env_path.read_text().splitlines():
            if line.startswith("REACT_APP_BACKEND_URL="):
                os.environ["REACT_APP_BACKEND_URL"] = line.split("=", 1)[1].strip().strip('"')
                break

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"

DEMO_PW = "Demo@123"
CUSTOMER_EMAIL = "customer@rachivo.com"
DESIGNER_EMAIL = "designer@rachivo.com"
CONTRACTOR_EMAIL = "contractor@rachivo.com"


def login(email, password=DEMO_PW):
    r = requests.post(f"{API}/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, f"login failed {email}: {r.text}"
    return r.json()["token"], r.json()["user"]["id"]


def h(t):
    return {"Authorization": f"Bearer {t}", "Content-Type": "application/json"}


def hauth(t):
    return {"Authorization": f"Bearer {t}"}


def register(role):
    email = f"test.p5.{role}.{uuid.uuid4().hex[:8]}@example.com"
    payload = {
        "full_name": f"TEST P5 {role}", "email": email,
        "phone": f"+91{uuid.uuid4().int % 10000000000:010d}",
        "password": "Test@1234", "confirm_password": "Test@1234",
        "primary_role": role,
    }
    r = requests.post(f"{API}/auth/register", json=payload)
    assert r.status_code == 200, r.text
    return r.json()["token"], r.json()["user"]["id"], email


@pytest.fixture(scope="session")
def demo():
    ct, cid = login(CUSTOMER_EMAIL)
    dt, did = login(DESIGNER_EMAIL)
    kt, kid = login(CONTRACTOR_EMAIL)
    return {"customer": (ct, cid), "designer": (dt, did), "contractor": (kt, kid)}


# ==================== REGRESSION SMOKE ====================
class TestRegression:
    def test_logins(self, demo):
        assert demo["customer"][0] and demo["designer"][0] and demo["contractor"][0]

    def test_services(self):
        r = requests.get(f"{API}/services")
        assert r.status_code == 200
        assert isinstance(r.json(), (list, dict))

    def test_marketplace_still_works(self, demo):
        r = requests.get(f"{API}/marketplace/projects", headers=h(demo["designer"][0]))
        assert r.status_code == 200

    def test_customer_can_create_and_publish(self, demo):
        body = {
            "title": f"TEST P5 Reg {uuid.uuid4().hex[:4]}",
            "description": "TEST P5 regression project creation",
            "scope": {"category": "single_room", "room_type": "Bedroom"},
            "services": ["Interior Design"],
            "city": "Mumbai", "state": "MH", "locality": "Test",
            "budget_range": "1L_3L",
            "preferences": {"quality": "standard", "timeline_preference": "standard"},
        }
        r = requests.post(f"{API}/projects", headers=h(demo["customer"][0]), json=body)
        assert r.status_code == 200
        pid = r.json()["project"]["id"]
        rp = requests.post(f"{API}/projects/{pid}/publish", headers=h(demo["customer"][0]))
        assert rp.status_code == 200


# ==================== PORTFOLIO ====================
class TestPortfolio:
    @pytest.fixture(scope="class")
    def pf(self, demo):
        body = {
            "title": "TEST P5 Portfolio Modern Kitchen",
            "category": "Kitchen",
            "description": "Modern kitchen with modular design",
            "location": "Bengaluru",
            "completion_year": 2024,
            "services_provided": ["Interior Design"],
            "is_featured": True,
        }
        r = requests.post(f"{API}/portfolio", headers=h(demo["designer"][0]), json=body)
        assert r.status_code == 200, r.text
        pf = r.json()["portfolio"]
        assert pf["source"] == "self_reported"
        assert pf["is_featured"] is True
        return pf

    def test_customer_cannot_create(self, demo):
        r = requests.post(f"{API}/portfolio", headers=h(demo["customer"][0]),
                          json={"title": "TEST P5 fail"})
        assert r.status_code == 403

    def test_list_mine_returns_it(self, demo, pf):
        r = requests.get(f"{API}/portfolio/mine", headers=h(demo["designer"][0]))
        assert r.status_code == 200
        ids = [p["id"] for p in r.json()["portfolio"]]
        assert pf["id"] in ids

    def test_public_get_no_auth(self, pf):
        r = requests.get(f"{API}/portfolio/{pf['id']}")
        assert r.status_code == 200
        assert r.json()["portfolio"]["source"] == "self_reported"

    def test_patch_by_owner(self, demo, pf):
        r = requests.patch(f"{API}/portfolio/{pf['id']}", headers=h(demo["designer"][0]),
                           json={"title": "TEST P5 Portfolio UPDATED"})
        assert r.status_code == 200
        assert r.json()["portfolio"]["title"] == "TEST P5 Portfolio UPDATED"

    def test_patch_by_non_owner_forbidden(self, demo, pf):
        r = requests.patch(f"{API}/portfolio/{pf['id']}", headers=h(demo["contractor"][0]),
                           json={"title": "hax"})
        assert r.status_code == 403

    def test_media_upload_by_owner(self, demo, pf):
        # small PNG bytes
        files = {"file": ("img.png", io.BytesIO(b"\x89PNG\r\n\x1a\ntest"), "image/png")}
        r = requests.post(f"{API}/portfolio/{pf['id']}/media",
                          headers=hauth(demo["designer"][0]), files=files)
        assert r.status_code == 200, r.text
        item = r.json()
        assert item["media_type"] == "image"
        assert "data_url" in item
        pf["_media_id"] = item["id"]

    def test_media_upload_non_owner_forbidden(self, demo, pf):
        files = {"file": ("x.png", io.BytesIO(b"\x89PNG\r\n\x1a\n"), "image/png")}
        r = requests.post(f"{API}/portfolio/{pf['id']}/media",
                          headers=hauth(demo["contractor"][0]), files=files)
        assert r.status_code == 403

    def test_media_over_5mb_rejected(self, demo, pf):
        big = b"x" * (5 * 1024 * 1024 + 100)
        files = {"file": ("big.bin", io.BytesIO(big), "image/png")}
        r = requests.post(f"{API}/portfolio/{pf['id']}/media",
                          headers=hauth(demo["designer"][0]), files=files)
        assert r.status_code == 400

    def test_delete_media_by_owner(self, demo, pf):
        mid = pf.get("_media_id")
        if not mid:
            pytest.skip("no media created")
        r = requests.delete(f"{API}/portfolio/{pf['id']}/media/{mid}",
                            headers=hauth(demo["designer"][0]))
        assert r.status_code == 200

    def test_delete_non_owner_forbidden(self, demo, pf):
        r = requests.delete(f"{API}/portfolio/{pf['id']}", headers=hauth(demo["contractor"][0]))
        assert r.status_code == 403

    def test_featured_sorts_first(self, demo):
        # create a non-featured after featured
        r = requests.post(f"{API}/portfolio", headers=h(demo["designer"][0]),
                          json={"title": "TEST P5 non-featured", "is_featured": False})
        assert r.status_code == 200
        lr = requests.get(f"{API}/portfolio/mine", headers=h(demo["designer"][0]))
        items = lr.json()["portfolio"]
        # first item must have is_featured True if any featured exists
        featured_flags = [p["is_featured"] for p in items]
        if any(featured_flags):
            assert items[0]["is_featured"] is True


# ==================== VERIFICATIONS ====================
class TestVerifications:
    @pytest.fixture(scope="class")
    def fresh_designer(self):
        tok, uid, _ = register("designer")
        return {"token": tok, "id": uid}

    def test_customer_cannot_submit(self, demo):
        r = requests.post(f"{API}/verifications", headers=h(demo["customer"][0]),
                          json={"verification_type": "identity"})
        assert r.status_code == 403

    def test_submit_identity(self, fresh_designer):
        r = requests.post(f"{API}/verifications", headers=h(fresh_designer["token"]),
                          json={"verification_type": "identity", "note": "aadhaar"})
        assert r.status_code == 200, r.text
        v = r.json()["verification"]
        assert v["status"] == "verification_pending"
        assert v["verification_type"] == "identity"
        fresh_designer["vid"] = v["id"]

    def test_duplicate_pending_409(self, fresh_designer):
        r = requests.post(f"{API}/verifications", headers=h(fresh_designer["token"]),
                          json={"verification_type": "identity"})
        assert r.status_code == 409

    def test_upload_doc_owner(self, fresh_designer):
        vid = fresh_designer["vid"]
        files = {"file": ("aadhaar.png", io.BytesIO(b"\x89PNG\r\n\x1a\ntest"), "image/png")}
        r = requests.post(f"{API}/verifications/{vid}/documents",
                          params={"document_type": "Aadhaar"},
                          headers=hauth(fresh_designer["token"]), files=files)
        assert r.status_code == 200, r.text
        body = r.json()
        assert "data_url" not in body
        assert "data_b64" not in body
        assert body["document_type"] == "Aadhaar"

    def test_upload_doc_non_owner_forbidden(self, demo, fresh_designer):
        vid = fresh_designer["vid"]
        files = {"file": ("hack.png", io.BytesIO(b"\x89PNG\r\n\x1a\n"), "image/png")}
        r = requests.post(f"{API}/verifications/{vid}/documents",
                          params={"document_type": "Aadhaar"},
                          headers=hauth(demo["contractor"][0]), files=files)
        assert r.status_code == 403

    def test_list_documents_no_bytes(self, fresh_designer):
        vid = fresh_designer["vid"]
        r = requests.get(f"{API}/verifications/{vid}/documents",
                         headers=h(fresh_designer["token"]))
        assert r.status_code == 200
        for d in r.json()["documents"]:
            assert "data_b64" not in d
            assert "data_url" not in d

    def test_list_documents_non_owner_forbidden(self, demo, fresh_designer):
        vid = fresh_designer["vid"]
        r = requests.get(f"{API}/verifications/{vid}/documents",
                         headers=h(demo["contractor"][0]))
        assert r.status_code == 403

    def test_verifications_mine_shape(self, fresh_designer):
        r = requests.get(f"{API}/verifications/mine", headers=h(fresh_designer["token"]))
        assert r.status_code == 200
        body = r.json()
        assert "verifications" in body and "trust" in body
        for v in body["verifications"]:
            assert "document_count" in v
        trust = body["trust"]
        for k in ("identity_verified", "business_verified", "rachivo_verified",
                  "verification_pending", "completed_projects", "portfolio_count",
                  "review_count", "average_rating"):
            assert k in trust


# ==================== REVIEWS ====================
def _create_completed_project(demo):
    """Publish + register two pros + accept + drive to completed."""
    ct = demo["customer"][0]
    body = {
        "title": f"TEST P5 Review {uuid.uuid4().hex[:4]}",
        "description": "TEST P5 project for review flow",
        "scope": {"category": "single_room", "room_type": "Bedroom"},
        "services": ["Interior Design"],
        "city": "Mumbai", "state": "MH", "locality": "Test",
        "budget_range": "1L_3L",
        "preferences": {"quality": "standard", "timeline_preference": "standard"},
    }
    pr = requests.post(f"{API}/projects", headers=h(ct), json=body)
    pid = pr.json()["project"]["id"]
    requests.post(f"{API}/projects/{pid}/publish", headers=h(ct))
    # fresh designer
    dtok, did, _ = register("designer")
    prop = requests.post(f"{API}/proposals", headers=h(dtok), json={
        "project_id": pid, "estimated_timeline": "3 weeks",
        "message": "TEST P5 proposal for review flow test.", "proposed_amount": 100000
    })
    assert prop.status_code == 200, prop.text
    prop_id = prop.json()["proposal"]["id"]
    ar = requests.post(f"{API}/proposals/{prop_id}/accept", headers=h(ct))
    assert ar.status_code == 200
    # message to bump discussion
    requests.post(f"{API}/projects/{pid}/messages", headers=h(ct), json={"text": "let's start together"})
    # pro drives status
    requests.post(f"{API}/projects/{pid}/status", headers=h(dtok), json={"status": "in_progress"})
    requests.post(f"{API}/projects/{pid}/status", headers=h(dtok), json={"status": "awaiting_customer_review"})
    requests.post(f"{API}/projects/{pid}/status", headers=h(ct), json={"status": "completed"})
    proj = requests.get(f"{API}/projects/{pid}", headers=h(ct)).json()["project"]
    assert proj["status"] == "completed"
    return {"pid": pid, "pro_id": did, "pro_token": dtok}


class TestReviews:
    @pytest.fixture(scope="class")
    def completed(self, demo):
        return _create_completed_project(demo)

    def test_review_by_customer(self, demo, completed):
        r = requests.post(f"{API}/reviews", headers=h(demo["customer"][0]),
                          json={"project_id": completed["pid"], "rating": 5,
                                "review_text": "Excellent work delivered on time and beyond expectations!"})
        assert r.status_code == 200, r.text
        rev = r.json()["review"]
        assert rev["rating"] == 5
        assert rev["professional_id"] == completed["pro_id"]

    def test_duplicate_review_409(self, demo, completed):
        r = requests.post(f"{API}/reviews", headers=h(demo["customer"][0]),
                          json={"project_id": completed["pid"], "rating": 4,
                                "review_text": "second try should fail here"})
        assert r.status_code == 409

    def test_non_customer_forbidden(self, completed):
        # designer of the project tries to review
        r = requests.post(f"{API}/reviews", headers=h(completed["pro_token"]),
                          json={"project_id": completed["pid"], "rating": 5,
                                "review_text": "self review attempt here should fail"})
        assert r.status_code == 403

    def test_review_non_completed_400(self, demo):
        # create fresh published project, no completion
        body = {
            "title": f"TEST P5 NotDone {uuid.uuid4().hex[:4]}",
            "description": "TEST P5 not completed project",
            "scope": {"category": "single_room", "room_type": "Bedroom"},
            "services": ["Interior Design"],
            "city": "M", "state": "M", "locality": "T",
            "budget_range": "1L_3L",
            "preferences": {"quality": "standard", "timeline_preference": "standard"},
        }
        pr = requests.post(f"{API}/projects", headers=h(demo["customer"][0]), json=body)
        pid = pr.json()["project"]["id"]
        r = requests.post(f"{API}/reviews", headers=h(demo["customer"][0]),
                          json={"project_id": pid, "rating": 5,
                                "review_text": "review too early, project draft only"})
        assert r.status_code == 400

    def test_pro_reviews_public(self, completed):
        r = requests.get(f"{API}/pros/{completed['pro_id']}/reviews")
        assert r.status_code == 200
        revs = r.json()["reviews"]
        assert len(revs) >= 1
        for rv in revs:
            assert "customer_initials" in rv and "customer_first_name" in rv
            # PRIVACY
            raw = str(rv)
            assert "email" not in rv
            assert "phone" not in rv

    def test_trust_updates_avg_rating(self, completed):
        r = requests.get(f"{API}/pros/{completed['pro_id']}")
        assert r.status_code == 200
        trust = r.json()["trust"]
        assert trust["review_count"] >= 1
        assert trust["average_rating"] == 5.0 or trust["average_rating"] == 5
        assert trust["rachivo_verified"] is True
        assert trust["completed_projects"] >= 1


# ==================== PUBLIC PROFILE PRIVACY ====================
class TestPublicProfile:
    def test_public_pro_no_auth(self, demo):
        # designer demo has no completed projects necessarily -- but endpoint should still return
        did = demo["designer"][1]
        r = requests.get(f"{API}/pros/{did}")
        assert r.status_code == 200, r.text
        body = r.json()
        assert "professional" in body and "trust" in body and "portfolio" in body
        prof = body["professional"]
        assert "email" not in prof
        assert "phone" not in prof
        # password hash must never leak
        assert "password_hash" not in prof

    def test_public_pro_404_customer(self, demo):
        cid = demo["customer"][1]
        r = requests.get(f"{API}/pros/{cid}")
        assert r.status_code == 404

    def test_public_pro_reviews_no_auth(self, demo):
        r = requests.get(f"{API}/pros/{demo['designer'][1]}/reviews")
        assert r.status_code == 200

    def test_identity_verified_only_when_approved(self, demo):
        # fresh designer with pending identity should NOT show identity_verified=True
        tok, uid, _ = register("designer")
        requests.post(f"{API}/verifications", headers=h(tok),
                      json={"verification_type": "identity"})
        r = requests.get(f"{API}/pros/{uid}")
        assert r.status_code == 200
        trust = r.json()["trust"]
        assert trust["identity_verified"] is False
        assert trust["verification_pending"] is True
        assert trust["rachivo_verified"] is False


# ==================== PROFILE EXPERIENCE LEVEL ====================
class TestProfileExperienceLevel:
    def test_patch_experience_level(self, demo):
        r = requests.patch(f"{API}/profile", headers=h(demo["designer"][0]),
                           json={"experience_level": "intermediate"})
        assert r.status_code == 200, r.text
        # verify via public pro endpoint
        pr = requests.get(f"{API}/pros/{demo['designer'][1]}")
        assert pr.status_code == 200
        assert pr.json()["professional"].get("experience_level") == "intermediate"


# ==================== INDEXES ====================
class TestIndexes:
    def test_new_indexes(self):
        from pymongo import MongoClient
        mc = MongoClient(os.environ.get("MONGO_URL", "mongodb://localhost:27017"))
        db = mc[os.environ.get("DB_NAME", "test_database")]

        def has(coll, keys, unique=None):
            for spec in coll.index_information().values():
                k = [x[0] for x in spec.get("key", [])]
                if k == keys:
                    if unique is None:
                        return True
                    if bool(spec.get("unique")) == unique:
                        return True
            return False

        assert has(db.portfolio_projects, ["id"], unique=True)
        assert has(db.portfolio_projects, ["professional_id"])
        assert has(db.portfolio_media, ["id"], unique=True)
        assert has(db.portfolio_media, ["portfolio_project_id"])
        assert has(db.professional_verifications, ["id"], unique=True)
        assert has(db.professional_verifications, ["professional_id"])
        assert has(db.verification_documents, ["id"], unique=True)
        assert has(db.verification_documents, ["verification_id"])
        assert has(db.reviews, ["id"], unique=True)
        assert has(db.reviews, ["project_id"], unique=True)
        assert has(db.reviews, ["professional_id"])
        mc.close()
