"""Phase 1 Final Audit — additional targeted checks.

Focus areas:
- Service catalogue exact contents
- Password field is bcrypt in db, never exposed in responses
- Garbage / short-password validation and 401s
- Data isolation (two designers, PATCH from A cannot touch B)
- RBAC: customer PATCH cannot introduce designer-only fields into designer_profiles;
  also ensure the write lands in customer_profiles collection.
- Data persistence: register -> patch -> logout -> login -> data still there
- Professionals directory filters
- /api/auth/logout success shape

Run:
  pytest /app/backend/tests/audit_phase1_test.py -v --tb=short \
     --junitxml=/app/test_reports/pytest/audit_phase1_results.xml
"""

import os
import uuid
import time
import pytest
import requests
from pymongo import MongoClient

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL",
                          "https://pro-interior.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

DEMO_PW = "Demo@123"
CUSTOMER_EMAIL = "customer@rachivo.com"
DESIGNER_EMAIL = "designer@rachivo.com"
CONTRACTOR_EMAIL = "contractor@rachivo.com"

from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "test_database")


@pytest.fixture(scope="session")
def sess():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


def _login(sess, email, password):
    r = sess.post(f"{API}/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, f"login failed: {r.status_code} {r.text}"
    return r.json()["token"]


def _hdr(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


def _register(sess, role, extra_email_tag=""):
    email = f"TEST_{role}_{extra_email_tag}{uuid.uuid4().hex[:8]}@example.com"
    body = {
        "full_name": f"Test {role.title()}",
        "email": email,
        "phone": "+919000009999",
        "password": "AuditPass@123",
        "confirm_password": "AuditPass@123",
        "primary_role": role,
    }
    r = sess.post(f"{API}/auth/register", json=body)
    assert r.status_code == 200, r.text
    j = r.json()
    return email, j["token"], j["user"]


# -------- Service catalogue exact match --------
EXPECTED_CATALOGUE = {
    "DESIGN": [
        "Interior Design", "2D Planning", "3D Visualization", "Room Design",
        "Complete Home Design", "Commercial Interior Design",
        "Modular Kitchen Design", "Wardrobe Design",
    ],
    "CEILING": ["False Ceiling", "POP Work", "Gypsum Work", "PVC Ceiling"],
    "WALL": ["Wallpaper", "Wall Panels", "Louvers", "PU Stone Panels", "Painting"],
    "FLOORING": ["Vinyl Flooring", "SPC Flooring", "Wooden Flooring", "Tiles"],
    "EXECUTION": ["General Interior Execution", "Carpentry",
                  "Electrical Work", "Plumbing Work"],
}


class TestServiceCatalogueExact:
    def test_catalogue_exact_contents(self, sess):
        r = sess.get(f"{API}/services")
        assert r.status_code == 200
        j = r.json()
        cat = j["catalogue"]
        assert set(cat.keys()) == set(EXPECTED_CATALOGUE.keys()), \
            f"catalogue keys mismatch: got {list(cat.keys())}"
        for key, expected_items in EXPECTED_CATALOGUE.items():
            assert cat[key] == expected_items, \
                f"{key} mismatch. got {cat[key]} expected {expected_items}"

    def test_designer_services_equals_design(self, sess):
        r = sess.get(f"{API}/services")
        j = r.json()
        assert j["designer_services"] == EXPECTED_CATALOGUE["DESIGN"]

    def test_contractor_specializations_has_14(self, sess):
        r = sess.get(f"{API}/services")
        specs = r.json()["contractor_specializations"]
        # 14 items per server.py
        assert len(specs) == 14
        for must in ["False Ceiling", "POP Work", "Painting",
                     "Carpentry", "Electrical Work", "Plumbing Work",
                     "General Interior Execution"]:
            assert must in specs


# -------- Password storage and response never expose password_hash --------
class TestPasswordSecurity:
    def test_users_have_bcrypt_hashes(self):
        mc = MongoClient(MONGO_URL)
        try:
            db = mc[DB_NAME]
            for email in [CUSTOMER_EMAIL, DESIGNER_EMAIL, CONTRACTOR_EMAIL]:
                u = db.users.find_one({"email": email})
                assert u is not None, f"user {email} missing"
                assert "password_hash" in u
                assert u["password_hash"].startswith("$2"), \
                    f"password for {email} not bcrypt: {u['password_hash'][:6]}"
                # No plaintext echo of "Demo@123"
                assert DEMO_PW not in u["password_hash"]
                assert "password" not in u or u.get("password") in (None, "")
        finally:
            mc.close()

    def test_me_response_never_leaks_password_hash(self, sess):
        tok = _login(sess, CUSTOMER_EMAIL, DEMO_PW)
        r = sess.get(f"{API}/auth/me", headers=_hdr(tok))
        assert r.status_code == 200
        body_text = r.text
        assert "password" not in body_text.lower(), \
            f"password field leaked in /auth/me: {body_text}"

    def test_profile_response_never_leaks_password_hash(self, sess):
        tok = _login(sess, DESIGNER_EMAIL, DEMO_PW)
        r = sess.get(f"{API}/profile", headers=_hdr(tok))
        assert r.status_code == 200
        assert "password_hash" not in r.text
        assert "password" not in r.json().get("user", {})


# -------- Garbage/short password / invalid token --------
class TestAuthValidation:
    def test_garbage_token_401(self, sess):
        r = sess.get(f"{API}/auth/me", headers={"Authorization": "Bearer garbage.token.here"})
        assert r.status_code == 401

    def test_no_bearer_prefix_returns_401(self, sess):
        r = sess.get(f"{API}/auth/me", headers={"Authorization": "garbage"})
        assert r.status_code == 401

    def test_short_password_register_422(self, sess):
        payload = {
            "full_name": "Short",
            "email": f"TEST_short_{uuid.uuid4().hex[:8]}@ex.com",
            "phone": "+911111111111",
            "password": "Ab1@",
            "confirm_password": "Ab1@",
            "primary_role": "customer",
        }
        r = sess.post(f"{API}/auth/register", json=payload)
        assert r.status_code == 422

    def test_unknown_email_login_401(self, sess):
        r = sess.post(f"{API}/auth/login", json={"email": f"nobody_{uuid.uuid4().hex[:6]}@ex.com",
                                                  "password": "AnyPass@123"})
        assert r.status_code == 401
        assert "Invalid" in r.json().get("detail", "")

    def test_logout_shape(self, sess):
        tok = _login(sess, CUSTOMER_EMAIL, DEMO_PW)
        r = sess.post(f"{API}/auth/logout", headers=_hdr(tok))
        assert r.status_code == 200
        assert r.json() == {"ok": True}


# -------- Session persistence after delay --------
class TestSessionPersistence:
    def test_me_still_valid_after_delay(self, sess):
        tok = _login(sess, DESIGNER_EMAIL, DEMO_PW)
        time.sleep(2)
        r = sess.get(f"{API}/auth/me", headers=_hdr(tok))
        assert r.status_code == 200
        assert r.json()["user"]["email"] == DESIGNER_EMAIL


# -------- Data persistence and RBAC/isolation --------
class TestDataPersistenceAndIsolation:
    def test_customer_full_persist_across_relogin(self, sess):
        email, token, user = _register(sess, "customer")
        payload = {
            "full_name": "Persist Customer",
            "phone": "+919000012345",
            "city": "Bengaluru",
            "state": "Karnataka",
            "service_area": "Whitefield",
            "bio": "Renovating a 3BHK",
        }
        r = sess.patch(f"{API}/profile", headers=_hdr(token), json=payload)
        assert r.status_code == 200, r.text
        j = r.json()
        assert j["profile"]["city"] == "Bengaluru"
        assert j["completion"] > 0

        # Re-login
        tok2 = _login(sess, email, "AuditPass@123")
        r2 = sess.get(f"{API}/profile", headers=_hdr(tok2))
        assert r2.status_code == 200
        p2 = r2.json()
        assert p2["profile"]["city"] == "Bengaluru"
        assert p2["profile"]["bio"] == "Renovating a 3BHK"
        assert p2["user"]["full_name"] == "Persist Customer"

        # This customer must NOT appear as a professional
        pros = sess.get(f"{API}/professionals").json()["professionals"]
        for p in pros:
            assert p["user_id"] != user["id"], "Customer leaked into professionals list"

    def test_designer_full_persist_and_directory(self, sess):
        email, token, user = _register(sess, "designer")
        payload = {
            "full_name": "Design A",
            "phone": "+919000000101",
            "business_name": "Alpha Studio",
            "years_experience": 5,
            "city": "Pune",
            "state": "Maharashtra",
            "service_areas": ["Pune", "Kolhapur"],
            "services": ["Interior Design", "2D Planning", "3D Visualization"],
            "starting_price": 25000,
            "availability_status": "available",
            "bio": "Alpha Studio designer",
        }
        r = sess.patch(f"{API}/profile", headers=_hdr(token), json=payload)
        assert r.status_code == 200
        # Directory hit
        pros = sess.get(f"{API}/professionals", params={"role": "designer",
                                                        "city": "Pune"}).json()["professionals"]
        assert any(p["user_id"] == user["id"] for p in pros)

    def test_contractor_persist_and_specialization_filter(self, sess):
        email, token, user = _register(sess, "contractor")
        payload = {
            "full_name": "Contract A",
            "phone": "+919000000202",
            "business_name": "Alpha Works",
            "years_experience": 7,
            "city": "Hyderabad",
            "state": "Telangana",
            "service_areas": ["Hyderabad"],
            "specializations": ["Painting", "Carpentry", "Electrical Work", "Plumbing Work"],
            "project_size_range": "Rs 1L - Rs 10L",
            "availability_status": "available",
            "bio": "Hyderabad-based",
        }
        r = sess.patch(f"{API}/profile", headers=_hdr(token), json=payload)
        assert r.status_code == 200
        pros = sess.get(f"{API}/professionals", params={"role": "contractor",
                                                        "service": "Carpentry"}).json()["professionals"]
        assert any(p["user_id"] == user["id"] for p in pros)

    def test_two_designers_are_isolated(self, sess):
        email_a, tok_a, user_a = _register(sess, "designer", "iso_a_")
        email_b, tok_b, user_b = _register(sess, "designer", "iso_b_")

        sess.patch(f"{API}/profile", headers=_hdr(tok_a), json={
            "business_name": "Iso A", "city": "Chennai",
            "services": ["Interior Design"],
        })
        sess.patch(f"{API}/profile", headers=_hdr(tok_b), json={
            "business_name": "Iso B", "city": "Kolkata",
            "services": ["Wardrobe Design"],
        })

        a = sess.get(f"{API}/profile", headers=_hdr(tok_a)).json()
        b = sess.get(f"{API}/profile", headers=_hdr(tok_b)).json()

        assert a["profile"]["business_name"] == "Iso A"
        assert a["profile"]["city"] == "Chennai"
        assert b["profile"]["business_name"] == "Iso B"
        assert b["profile"]["city"] == "Kolkata"
        # A's user_id must not equal B's
        assert user_a["id"] != user_b["id"]
        # Cross-check that A cannot touch B via PATCH — PATCH is scoped to caller only
        # Verify by re-fetching B after A's writes
        sess.patch(f"{API}/profile", headers=_hdr(tok_a), json={"business_name": "Iso A UPDATED"})
        b2 = sess.get(f"{API}/profile", headers=_hdr(tok_b)).json()
        assert b2["profile"]["business_name"] == "Iso B"

    def test_customer_cannot_write_designer_only_fields_to_designer_collection(self, sess):
        """Customer PATCH containing designer-only fields:
           whitelist should ignore designer-only fields, and no write should land
           in designer_profiles for that customer's user_id."""
        email, tok, user = _register(sess, "customer", "leak_")
        # designer-only fields: services, starting_price, business_name, specializations
        r = sess.patch(f"{API}/profile", headers=_hdr(tok), json={
            "city": "Ahmedabad",
            "services": ["Interior Design"],
            "specializations": ["Carpentry"],
            "starting_price": 99999,
            "business_name": "Sneaky",
        })
        assert r.status_code == 200
        j = r.json()
        # Customer profile must not carry designer fields
        assert "services" not in j["profile"]
        assert "specializations" not in j["profile"]
        assert "starting_price" not in j["profile"]
        assert "business_name" not in j["profile"]
        assert j["profile"].get("city") == "Ahmedabad"

        # Mongo check: designer_profiles must not have a doc for this user_id
        mc = MongoClient(MONGO_URL)
        try:
            db = mc[DB_NAME]
            assert db.designer_profiles.find_one({"user_id": user["id"]}) is None
            assert db.customer_profiles.find_one({"user_id": user["id"]}) is not None
        finally:
            mc.close()


# -------- Profile completion: low then 100% --------
class TestProfileCompletion:
    def test_fresh_designer_low_then_high(self, sess):
        email, tok, user = _register(sess, "designer", "comp_")
        # After registration completion should be low (only full_name+phone filled)
        p = sess.get(f"{API}/profile", headers=_hdr(tok)).json()
        assert p["completion"] < 40, f"expected <40 got {p['completion']}"

        # Fill all designer-relevant fields
        payload = {
            "full_name": "Complete Designer",
            "phone": "+919000009090",
            "profile_photo": "https://example.com/pic.jpg",
            "business_name": "Complete Studio",
            "years_experience": 10,
            "city": "Jaipur",
            "state": "Rajasthan",
            "bio": "Full profile",
            "service_areas": ["Jaipur"],
            "services": ["Interior Design"],
            "starting_price": 40000,
        }
        r = sess.patch(f"{API}/profile", headers=_hdr(tok), json=payload)
        assert r.status_code == 200
        assert r.json()["completion"] == 100

        # dashboard summary matches
        s = sess.get(f"{API}/dashboard/summary", headers=_hdr(tok)).json()
        assert s["completion"] == r.json()["completion"]


# -------- Mongo collections + indexes for scalability --------
class TestScalability:
    def test_expected_collections_exist(self):
        mc = MongoClient(MONGO_URL)
        try:
            db = mc[DB_NAME]
            names = set(db.list_collection_names())
            required = {"users", "customer_profiles", "designer_profiles",
                        "contractor_profiles", "password_reset_tokens"}
            missing = required - names
            assert not missing, f"missing collections: {missing}"
        finally:
            mc.close()

    def test_expected_indexes(self):
        mc = MongoClient(MONGO_URL)
        try:
            db = mc[DB_NAME]
            u_idx = db.users.index_information()
            # email should have a unique index
            assert any(v.get("unique") and v["key"][0][0] == "email"
                       for v in u_idx.values()), f"users unique(email) missing: {u_idx}"

            for coll in ["customer_profiles", "designer_profiles", "contractor_profiles"]:
                idx = db[coll].index_information()
                assert any(v.get("unique") and v["key"][0][0] == "user_id"
                           for v in idx.values()), f"{coll} unique(user_id) missing: {idx}"

            tok_idx = db.password_reset_tokens.index_information()
            assert any(v.get("unique") and v["key"][0][0] == "token"
                       for v in tok_idx.values()), f"reset tokens unique(token) missing: {tok_idx}"
        finally:
            mc.close()


# -------- Restore demo passwords back to Demo@123 --------
class TestZFinalRestoreDemoPasswords:
    """Runs last (Z prefix) — verify demo passwords are Demo@123 and log which one."""
    @pytest.mark.parametrize("email", [CUSTOMER_EMAIL, DESIGNER_EMAIL, CONTRACTOR_EMAIL])
    def test_demo_password_intact(self, sess, email):
        r = sess.post(f"{API}/auth/login", json={"email": email, "password": DEMO_PW})
        assert r.status_code == 200, f"Demo password for {email} not intact: {r.text}"
