"""Rachivo Phase 2 — Projects backend tests.

Covers CRUD, RBAC, publish/archive, file uploads (5MB/8 files limits),
dashboard summary counts and Mongo indexes.

Run:
  pytest /app/backend/tests/phase2_projects_test.py -v --tb=short \
    --junitxml=/app/test_reports/pytest/phase2_projects_results.xml
"""

import io
import os
import struct
import uuid
import zlib
import pytest
import requests
from pymongo import MongoClient

from dotenv import load_dotenv
load_dotenv("/app/backend/.env")

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL",
                          "https://pro-interior.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"
MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "test_database")

DEMO_PW = "Demo@123"
CUSTOMER_EMAIL = "customer@rachivo.com"
DESIGNER_EMAIL = "designer@rachivo.com"
CONTRACTOR_EMAIL = "contractor@rachivo.com"


# ---------- helpers ----------
def _login(email, password):
    r = requests.post(f"{API}/auth/login",
                      json={"email": email, "password": password},
                      headers={"Content-Type": "application/json"})
    assert r.status_code == 200, f"login {email}: {r.status_code} {r.text}"
    return r.json()["token"], r.json()["user"]


def _hdr(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


def _hdr_no_ct(token):
    return {"Authorization": f"Bearer {token}"}


def _register(role, tag=""):
    email = f"TEST_p2_{role}_{tag}{uuid.uuid4().hex[:8]}@ex.com"
    body = {
        "full_name": f"Test {role}",
        "email": email,
        "phone": "+919000009999",
        "password": "Phase2Pass@123",
        "confirm_password": "Phase2Pass@123",
        "primary_role": role,
    }
    r = requests.post(f"{API}/auth/register", json=body,
                      headers={"Content-Type": "application/json"})
    assert r.status_code == 200, r.text
    j = r.json()
    return email, j["token"], j["user"]


def _tiny_png_bytes():
    """Return ~10KB PNG bytes (100x100 grey)."""
    # Minimal 1x1 PNG then pad — but let's actually build a 100x100 raw image.
    width = height = 100
    raw = b""
    for y in range(height):
        raw += b"\x00" + bytes([128] * (width * 3))
    def chunk(tag, data):
        return (struct.pack(">I", len(data)) + tag + data +
                struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))
    sig = b"\x89PNG\r\n\x1a\n"
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    idat = zlib.compress(raw, 9)
    png = sig + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")
    return png


# ---------- fixtures ----------
@pytest.fixture(scope="module")
def customer():
    tok, user = _login(CUSTOMER_EMAIL, DEMO_PW)
    return {"token": tok, "user": user}


@pytest.fixture(scope="module")
def designer():
    tok, user = _login(DESIGNER_EMAIL, DEMO_PW)
    return {"token": tok, "user": user}


@pytest.fixture(scope="module")
def contractor():
    tok, user = _login(CONTRACTOR_EMAIL, DEMO_PW)
    return {"token": tok, "user": user}


@pytest.fixture(autouse=True, scope="module")
def cleanup_before_tests(customer):
    """Wipe any pre-existing test drafts for main customer so counts are deterministic."""
    mc = MongoClient(MONGO_URL)
    try:
        db = mc[DB_NAME]
        cid = customer["user"]["id"]
        # Delete all projects and files for demo customer that were created during earlier test runs
        proj_ids = [p["id"] for p in db.projects.find({"customer_id": cid})]
        if proj_ids:
            db.project_files.delete_many({"project_id": {"$in": proj_ids}})
            db.projects.delete_many({"customer_id": cid})
    finally:
        mc.close()
    yield


# ---------- PHASE 1 REGRESSION ----------
class TestPhase1Regression:
    def test_customer_login(self):
        r = requests.post(f"{API}/auth/login", json={"email": CUSTOMER_EMAIL, "password": DEMO_PW})
        assert r.status_code == 200

    def test_designer_login(self):
        r = requests.post(f"{API}/auth/login", json={"email": DESIGNER_EMAIL, "password": DEMO_PW})
        assert r.status_code == 200

    def test_contractor_login(self):
        r = requests.post(f"{API}/auth/login", json={"email": CONTRACTOR_EMAIL, "password": DEMO_PW})
        assert r.status_code == 200

    def test_services_still_ok(self):
        r = requests.get(f"{API}/services")
        assert r.status_code == 200
        assert "catalogue" in r.json()

    def test_professionals_still_ok(self):
        r = requests.get(f"{API}/professionals")
        assert r.status_code == 200
        assert r.json()["count"] >= 2

    def test_designer_profile_patch_still_works(self, designer):
        r = requests.patch(f"{API}/profile", headers=_hdr(designer["token"]),
                           json={"bio": "regression phase2 sanity", "city": "Mumbai"})
        assert r.status_code == 200
        assert r.json()["profile"]["bio"] == "regression phase2 sanity"


# ---------- CREATE PROJECT + RBAC ----------
class TestProjectCreate:
    def test_create_draft(self, customer):
        payload = {
            "title": "TEST_wall_paint",
            "scope": {"category": "single_item", "item_type": "One Wall"},
            "services": ["Painting", "Wallpaper"],
            "city": "Mumbai",
            "budget_range": "25k_50k",
        }
        r = requests.post(f"{API}/projects", json=payload, headers=_hdr(customer["token"]))
        assert r.status_code == 200, r.text
        j = r.json()
        p = j["project"]
        assert p["status"] == "draft"
        assert p["customer_id"] == customer["user"]["id"]
        assert p["id"]
        assert p["title"] == "TEST_wall_paint"
        assert p["scope"]["category"] == "single_item"
        assert p["scope"]["item_type"] == "One Wall"
        assert "Painting" in p["services"]

    def test_designer_forbidden(self, designer):
        r = requests.post(f"{API}/projects", json={"title": "no"}, headers=_hdr(designer["token"]))
        assert r.status_code == 403

    def test_contractor_forbidden(self, contractor):
        r = requests.post(f"{API}/projects", json={"title": "no"}, headers=_hdr(contractor["token"]))
        assert r.status_code == 403

    def test_anonymous_401(self):
        r = requests.post(f"{API}/projects", json={"title": "no"})
        assert r.status_code == 401

    def test_invalid_budget_range_422(self, customer):
        r = requests.post(f"{API}/projects",
                          json={"title": "bad", "budget_range": "foo"},
                          headers=_hdr(customer["token"]))
        assert r.status_code == 422


# ---------- LIST ----------
class TestProjectList:
    def test_list_customer_own_only(self, customer):
        # ensure at least 1 project by creating one
        payload = {"title": "TEST_list_own",
                   "scope": {"category": "single_item", "item_type": "One Ceiling"}}
        r = requests.post(f"{API}/projects", json=payload, headers=_hdr(customer["token"]))
        assert r.status_code == 200
        r = requests.get(f"{API}/projects", headers=_hdr(customer["token"]))
        assert r.status_code == 200
        j = r.json()
        assert "projects" in j and "count" in j
        assert j["count"] >= 1
        for p in j["projects"]:
            assert p["customer_id"] == customer["user"]["id"]
            assert "file_count" in p
        # sorted desc by created_at
        created = [p["created_at"] for p in j["projects"]]
        assert created == sorted(created, reverse=True)

    def test_list_designer_forbidden(self, designer):
        r = requests.get(f"{API}/projects", headers=_hdr(designer["token"]))
        assert r.status_code == 403


# ---------- GET / RBAC ----------
class TestProjectGet:
    def test_get_owner(self, customer):
        payload = {"title": "TEST_get_owner",
                   "scope": {"category": "single_item", "item_type": "One Wall"}}
        r = requests.post(f"{API}/projects", json=payload, headers=_hdr(customer["token"]))
        pid = r.json()["project"]["id"]
        g = requests.get(f"{API}/projects/{pid}", headers=_hdr(customer["token"]))
        assert g.status_code == 200
        j = g.json()
        assert j["project"]["id"] == pid
        assert isinstance(j["files"], list)

    def test_get_other_customer_forbidden(self, customer):
        # create as demo customer
        r = requests.post(f"{API}/projects", json={"title": "TEST_iso",
                                                    "scope": {"category": "single_item",
                                                              "item_type": "One Wall"}},
                          headers=_hdr(customer["token"]))
        pid = r.json()["project"]["id"]
        # new customer B
        _, tok_b, _ = _register("customer", "b_")
        g = requests.get(f"{API}/projects/{pid}", headers=_hdr(tok_b))
        assert g.status_code == 403

    def test_get_designer_forbidden(self, customer, designer):
        r = requests.post(f"{API}/projects", json={"title": "TEST_iso_d",
                                                    "scope": {"category": "single_item",
                                                              "item_type": "One Wall"}},
                          headers=_hdr(customer["token"]))
        pid = r.json()["project"]["id"]
        g = requests.get(f"{API}/projects/{pid}", headers=_hdr(designer["token"]))
        assert g.status_code == 403

    def test_get_anonymous_401(self, customer):
        r = requests.post(f"{API}/projects", json={"title": "TEST_iso_a",
                                                    "scope": {"category": "single_item",
                                                              "item_type": "One Wall"}},
                          headers=_hdr(customer["token"]))
        pid = r.json()["project"]["id"]
        g = requests.get(f"{API}/projects/{pid}")
        assert g.status_code == 401

    def test_get_nonexistent_404(self, customer):
        g = requests.get(f"{API}/projects/does-not-exist-xyz",
                         headers=_hdr(customer["token"]))
        assert g.status_code == 404


# ---------- PATCH ----------
class TestProjectPatch:
    def test_owner_can_update(self, customer):
        r = requests.post(f"{API}/projects",
                          json={"title": "TEST_upd_a",
                                "scope": {"category": "single_item", "item_type": "One Wall"}},
                          headers=_hdr(customer["token"]))
        pid = r.json()["project"]["id"]
        upd = {
            "title": "TEST_upd_updated",
            "description": "new desc",
            "scope": {"category": "single_room", "room_type": "Kitchen"},
            "services": ["Painting"],
            "city": "Pune",
            "state": "Maharashtra",
            "locality": "Kothrud",
            "dimensions": {"unknown": True, "unit": "ft"},
            "budget_range": "50k_1L",
            "preferences": {"quality": "standard"},
        }
        p = requests.patch(f"{API}/projects/{pid}", json=upd, headers=_hdr(customer["token"]))
        assert p.status_code == 200, p.text
        got = p.json()["project"]
        assert got["title"] == "TEST_upd_updated"
        assert got["description"] == "new desc"
        assert got["scope"]["category"] == "single_room"
        assert got["scope"]["room_type"] == "Kitchen"
        assert got["services"] == ["Painting"]
        assert got["city"] == "Pune"
        assert got["locality"] == "Kothrud"
        assert got["dimensions"]["unknown"] is True
        assert got["budget_range"] == "50k_1L"
        assert got["preferences"]["quality"] == "standard"
        # verify persistence via GET
        g = requests.get(f"{API}/projects/{pid}", headers=_hdr(customer["token"]))
        assert g.json()["project"]["title"] == "TEST_upd_updated"

    def test_non_owner_forbidden(self, customer):
        r = requests.post(f"{API}/projects",
                          json={"title": "TEST_upd_b",
                                "scope": {"category": "single_item", "item_type": "One Wall"}},
                          headers=_hdr(customer["token"]))
        pid = r.json()["project"]["id"]
        _, tok_b, _ = _register("customer", "upd_b_")
        p = requests.patch(f"{API}/projects/{pid}", json={"title": "hacked"},
                           headers=_hdr(tok_b))
        assert p.status_code == 403

    def test_cancelled_rejects_edits(self, customer):
        r = requests.post(f"{API}/projects",
                          json={"title": "TEST_cancel",
                                "scope": {"category": "single_item", "item_type": "One Wall"}},
                          headers=_hdr(customer["token"]))
        pid = r.json()["project"]["id"]
        a = requests.post(f"{API}/projects/{pid}/archive", headers=_hdr(customer["token"]))
        assert a.status_code == 200
        p = requests.patch(f"{API}/projects/{pid}", json={"title": "nope"},
                           headers=_hdr(customer["token"]))
        assert p.status_code == 400


# ---------- PUBLISH ----------
class TestProjectPublish:
    def test_publish_ok(self, customer):
        r = requests.post(f"{API}/projects",
                          json={"title": "TEST_pub_ok",
                                "scope": {"category": "single_item", "item_type": "One Wall"},
                                "services": ["Painting"]},
                          headers=_hdr(customer["token"]))
        pid = r.json()["project"]["id"]
        p = requests.post(f"{API}/projects/{pid}/publish", headers=_hdr(customer["token"]))
        assert p.status_code == 200, p.text
        proj = p.json()["project"]
        assert proj["status"] == "published"
        assert proj["published_at"]

    def test_publish_without_scope_400(self, customer):
        # create with no scope
        r = requests.post(f"{API}/projects",
                          json={"title": "TEST_no_scope", "services": ["Painting"]},
                          headers=_hdr(customer["token"]))
        pid = r.json()["project"]["id"]
        p = requests.post(f"{API}/projects/{pid}/publish", headers=_hdr(customer["token"]))
        assert p.status_code == 400
        assert "scope" in p.json().get("detail", "").lower()

    def test_publish_without_services_400(self, customer):
        r = requests.post(f"{API}/projects",
                          json={"title": "TEST_no_svc",
                                "scope": {"category": "single_item", "item_type": "One Wall"}},
                          headers=_hdr(customer["token"]))
        pid = r.json()["project"]["id"]
        p = requests.post(f"{API}/projects/{pid}/publish", headers=_hdr(customer["token"]))
        assert p.status_code == 400
        assert "service" in p.json().get("detail", "").lower()

    def test_publish_without_title_400(self, customer):
        """Server always coerces empty title to 'Untitled project' on both POST and PATCH
        (title = (body.title or 'Untitled project').strip()), so the /publish title guard
        is effectively unreachable via the public API. We simulate a truly-empty title
        by directly clearing it via Mongo to exercise the guard code path."""
        r = requests.post(f"{API}/projects",
                          json={"title": "TEST_will_clear",
                                "scope": {"category": "single_item", "item_type": "One Wall"},
                                "services": ["Painting"]},
                          headers=_hdr(customer["token"]))
        pid = r.json()["project"]["id"]

        # Clear title directly in Mongo to simulate a legacy/empty title record
        mc = MongoClient(MONGO_URL)
        try:
            mc[DB_NAME].projects.update_one({"id": pid}, {"$set": {"title": ""}})
        finally:
            mc.close()

        p = requests.post(f"{API}/projects/{pid}/publish", headers=_hdr(customer["token"]))
        assert p.status_code == 400, p.text
        assert "title" in p.json().get("detail", "").lower()


# ---------- ARCHIVE ----------
class TestProjectArchive:
    def test_archive_sets_cancelled(self, customer):
        r = requests.post(f"{API}/projects",
                          json={"title": "TEST_arch",
                                "scope": {"category": "single_item", "item_type": "One Wall"}},
                          headers=_hdr(customer["token"]))
        pid = r.json()["project"]["id"]
        a = requests.post(f"{API}/projects/{pid}/archive", headers=_hdr(customer["token"]))
        assert a.status_code == 200
        assert a.json()["project"]["status"] == "cancelled"


# ---------- DELETE ----------
class TestProjectDelete:
    def test_delete_draft_ok(self, customer):
        r = requests.post(f"{API}/projects",
                          json={"title": "TEST_del_draft",
                                "scope": {"category": "single_item", "item_type": "One Wall"}},
                          headers=_hdr(customer["token"]))
        pid = r.json()["project"]["id"]
        d = requests.delete(f"{API}/projects/{pid}", headers=_hdr(customer["token"]))
        assert d.status_code == 200
        # Verify deleted
        g = requests.get(f"{API}/projects/{pid}", headers=_hdr(customer["token"]))
        assert g.status_code == 404

    def test_delete_published_400(self, customer):
        r = requests.post(f"{API}/projects",
                          json={"title": "TEST_del_pub",
                                "scope": {"category": "single_item", "item_type": "One Wall"},
                                "services": ["Painting"]},
                          headers=_hdr(customer["token"]))
        pid = r.json()["project"]["id"]
        requests.post(f"{API}/projects/{pid}/publish", headers=_hdr(customer["token"]))
        d = requests.delete(f"{API}/projects/{pid}", headers=_hdr(customer["token"]))
        assert d.status_code == 400


# ---------- FILE UPLOAD ----------
class TestProjectFiles:
    def _new_project(self, token):
        r = requests.post(f"{API}/projects",
                          json={"title": "TEST_files",
                                "scope": {"category": "single_item", "item_type": "One Wall"}},
                          headers=_hdr(token))
        return r.json()["project"]["id"]

    def test_upload_png_returns_data_url(self, customer):
        pid = self._new_project(customer["token"])
        png = _tiny_png_bytes()
        files = {"file": ("ref.png", png, "image/png")}
        u = requests.post(f"{API}/projects/{pid}/files",
                          headers=_hdr_no_ct(customer["token"]),
                          files=files)
        assert u.status_code == 200, u.text
        j = u.json()
        assert j["id"]
        assert j["file_name"] == "ref.png"
        assert j["file_type"].startswith("image/")
        assert j["file_size"] > 100
        assert j["data_url"].startswith("data:image/")

    def test_ninth_file_rejected(self, customer):
        pid = self._new_project(customer["token"])
        png = _tiny_png_bytes()
        for i in range(8):
            files = {"file": (f"r{i}.png", png, "image/png")}
            u = requests.post(f"{API}/projects/{pid}/files",
                              headers=_hdr_no_ct(customer["token"]),
                              files=files)
            assert u.status_code == 200, f"upload {i} failed: {u.text}"
        # 9th
        files = {"file": ("r9.png", png, "image/png")}
        u9 = requests.post(f"{API}/projects/{pid}/files",
                           headers=_hdr_no_ct(customer["token"]),
                           files=files)
        assert u9.status_code == 400
        assert "8" in u9.json().get("detail", "") or "Max" in u9.json().get("detail", "")

    def test_oversize_rejected(self, customer):
        pid = self._new_project(customer["token"])
        big = b"\x00" * (5 * 1024 * 1024 + 100)  # 5MB + 100 bytes
        files = {"file": ("big.bin", big, "application/octet-stream")}
        u = requests.post(f"{API}/projects/{pid}/files",
                          headers=_hdr_no_ct(customer["token"]),
                          files=files)
        assert u.status_code == 400
        assert "large" in u.json().get("detail", "").lower() or "5MB" in u.json().get("detail", "")

    def test_get_project_includes_data_url_after_upload(self, customer):
        pid = self._new_project(customer["token"])
        png = _tiny_png_bytes()
        files = {"file": ("view.png", png, "image/png")}
        requests.post(f"{API}/projects/{pid}/files",
                      headers=_hdr_no_ct(customer["token"]), files=files)
        g = requests.get(f"{API}/projects/{pid}", headers=_hdr(customer["token"]))
        assert g.status_code == 200
        files_out = g.json()["files"]
        assert len(files_out) == 1
        assert files_out[0]["data_url"].startswith("data:image/")

    def test_delete_file_ok_and_nonowner_403(self, customer):
        pid = self._new_project(customer["token"])
        png = _tiny_png_bytes()
        files = {"file": ("d.png", png, "image/png")}
        u = requests.post(f"{API}/projects/{pid}/files",
                         headers=_hdr_no_ct(customer["token"]), files=files)
        fid = u.json()["id"]

        _, tok_b, _ = _register("customer", "delfile_")
        db = requests.delete(f"{API}/projects/{pid}/files/{fid}", headers=_hdr(tok_b))
        # Non-owner is blocked at project level (403)
        assert db.status_code == 403

        d = requests.delete(f"{API}/projects/{pid}/files/{fid}", headers=_hdr(customer["token"]))
        assert d.status_code == 200

    def test_raw_file_bytes(self, customer):
        pid = self._new_project(customer["token"])
        png = _tiny_png_bytes()
        files = {"file": ("raw.png", png, "image/png")}
        u = requests.post(f"{API}/projects/{pid}/files",
                         headers=_hdr_no_ct(customer["token"]), files=files)
        fid = u.json()["id"]

        r = requests.get(f"{API}/projects/{pid}/files/{fid}/raw",
                         headers=_hdr_no_ct(customer["token"]))
        assert r.status_code == 200
        assert r.headers.get("content-type", "").startswith("image/png")
        assert r.content[:8] == b"\x89PNG\r\n\x1a\n"

        _, tok_b, _ = _register("customer", "raw_")
        r2 = requests.get(f"{API}/projects/{pid}/files/{fid}/raw",
                          headers=_hdr_no_ct(tok_b))
        assert r2.status_code == 403


# ---------- DASHBOARD SUMMARY LIVE COUNTS ----------
class TestDashboardCounts:
    def test_customer_counts_after_2_drafts_and_1_publish(self):
        # Use a fresh customer to keep counts clean
        _, tok, _ = _register("customer", "dash_")
        # 2 drafts
        for i in range(2):
            r = requests.post(f"{API}/projects",
                              json={"title": f"TEST_dash_{i}",
                                    "scope": {"category": "single_item", "item_type": "One Wall"},
                                    "services": ["Painting"]},
                              headers=_hdr(tok))
            assert r.status_code == 200, r.text
        # publish one
        r_list = requests.get(f"{API}/projects", headers=_hdr(tok)).json()
        first = r_list["projects"][0]
        p = requests.post(f"{API}/projects/{first['id']}/publish", headers=_hdr(tok))
        assert p.status_code == 200

        s = requests.get(f"{API}/dashboard/summary", headers=_hdr(tok)).json()
        summary = s["summary"]
        assert summary["total_projects"] == 2
        assert summary["active_projects"] == 1
        assert summary["draft_projects"] == 1


# ---------- ISOLATION ----------
class TestDataIsolation:
    def test_new_customer_sees_zero(self):
        _, tok, _ = _register("customer", "iso_zero_")
        r = requests.get(f"{API}/projects", headers=_hdr(tok))
        assert r.status_code == 200
        assert r.json()["count"] == 0


# ---------- MONGO INDEXES ----------
class TestMongoIndexes:
    def test_projects_and_files_indexes(self):
        mc = MongoClient(MONGO_URL)
        try:
            db = mc[DB_NAME]
            p_idx = db.projects.index_information()
            pf_idx = db.project_files.index_information()

            # projects.id unique
            assert any(v.get("unique") and v["key"][0][0] == "id"
                       for v in p_idx.values()), f"projects.id unique missing: {p_idx}"
            # projects.customer_id (non-unique)
            assert any(v["key"][0][0] == "customer_id"
                       for v in p_idx.values()), f"projects.customer_id index missing: {p_idx}"
            # project_files.id unique
            assert any(v.get("unique") and v["key"][0][0] == "id"
                       for v in pf_idx.values()), f"project_files.id unique missing: {pf_idx}"
            # project_files.project_id
            assert any(v["key"][0][0] == "project_id"
                       for v in pf_idx.values()), f"project_files.project_id index missing: {pf_idx}"
        finally:
            mc.close()
