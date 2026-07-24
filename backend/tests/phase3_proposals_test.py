"""
Phase 3 · Marketplace + Proposals · pytest suite

Covers:
- Phase 1/2 regression smoke (login, services, professionals, dashboards, customer publish)
- GET /api/marketplace/projects (RBAC, filters, sort, relevant/non-relevant, redaction)
- GET /api/marketplace/projects/{id} (redaction, non-discoverable rules)
- POST /api/proposals (validation, 409 duplicate, 400 not accepting)
- receiving_proposals auto-bump after first proposal
- GET /api/proposals/mine, GET /api/proposals/{id}
- PATCH /api/proposals/{id}, POST /api/proposals/{id}/withdraw
- GET /api/projects/{id}/proposals (customer)
- POST /api/proposals/{id}/{shortlist,accept,reject}
- Post-accept: project→active, new pro submitting → 400
- Dashboard summary live counts
- Mongo indexes for proposals

BASE_URL comes from REACT_APP_BACKEND_URL (frontend/.env) via env.
"""
import os
import uuid
import pytest
import requests
from pathlib import Path

# Bootstrap BASE_URL from frontend/.env if not exported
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


# ---------------- helpers ----------------
def login(email: str, password: str = DEMO_PW) -> str:
    r = requests.post(f"{API}/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, f"login failed for {email}: {r.status_code} {r.text}"
    return r.json()["token"]


def h(token: str) -> dict:
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


def register(email: str, role: str, full_name: str = "TEST User", password: str = "Test@1234") -> str:
    payload = {
        "full_name": full_name,
        "email": email,
        "phone": f"+91{uuid.uuid4().int % 10000000000:010d}",
        "password": password,
        "confirm_password": password,
        "primary_role": role,
    }
    r = requests.post(f"{API}/auth/register", json=payload)
    assert r.status_code == 200, f"register {email}: {r.status_code} {r.text}"
    return r.json()["token"]


def make_customer_project(token: str, *, title="TEST P3 Project", services=None,
                          scope_cat="single_room", room_type="Bedroom",
                          city="Mumbai", state="Maharashtra", budget="1L_3L",
                          publish=True) -> dict:
    body = {
        "title": title,
        "description": "TEST P3 description - please help us design and execute this room end-to-end.",
        "scope": {"category": scope_cat, "room_type": room_type},
        "services": services or ["Interior Design", "Painting"],
        "city": city, "state": state, "locality": "Test Locality",
        "budget_range": budget,
        "preferences": {"quality": "standard", "timeline_preference": "standard"},
    }
    r = requests.post(f"{API}/projects", headers=h(token), json=body)
    assert r.status_code == 200, r.text
    pid = r.json()["project"]["id"]
    if publish:
        pr = requests.post(f"{API}/projects/{pid}/publish", headers=h(token))
        assert pr.status_code == 200, pr.text
    return {"id": pid, "response": r.json()}


# ---------------- fixtures ----------------
@pytest.fixture(scope="session")
def tokens():
    return {
        "customer": login(CUSTOMER_EMAIL),
        "designer": login(DESIGNER_EMAIL),
        "contractor": login(CONTRACTOR_EMAIL),
    }


@pytest.fixture(scope="session")
def extra_pros():
    """Fresh designer + contractor for duplicate/dupe-tests."""
    d_email = f"test.p3.designer.{uuid.uuid4().hex[:8]}@example.com"
    c_email = f"test.p3.contractor.{uuid.uuid4().hex[:8]}@example.com"
    return {
        "designer2": {"email": d_email, "token": register(d_email, "designer", "TEST Designer2")},
        "contractor2": {"email": c_email, "token": register(c_email, "contractor", "TEST Contractor2")},
    }


@pytest.fixture(scope="session")
def seed_project(tokens):
    """A published project owned by demo customer, mixing DESIGN + WALL services."""
    return make_customer_project(
        tokens["customer"],
        title=f"TEST P3 Seed {uuid.uuid4().hex[:6]}",
        services=["Interior Design", "Painting"],
    )


@pytest.fixture(scope="session")
def flow_state():
    """Shared mutable dict for cross-class flow (project_id, proposal_id)."""
    return {}


# ---------------- Phase 1 & 2 regression smoke ----------------
class TestRegressionSmoke:
    def test_login_all_three(self, tokens):
        assert tokens["customer"] and tokens["designer"] and tokens["contractor"]

    def test_services_catalogue(self):
        r = requests.get(f"{API}/services")
        assert r.status_code == 200
        data = r.json()
        assert "catalogue" in data or "categories" in data or "DESIGN" in data or "services" in data

    def test_professionals_list(self):
        r = requests.get(f"{API}/professionals?role=designer")
        assert r.status_code == 200
        assert isinstance(r.json().get("professionals"), list)
        r2 = requests.get(f"{API}/professionals?role=contractor")
        assert r2.status_code == 200

    def test_dashboard_summary_all_roles(self, tokens):
        for role, tok in tokens.items():
            r = requests.get(f"{API}/dashboard/summary", headers=h(tok))
            assert r.status_code == 200, f"{role}: {r.text}"
            body = r.json()
            assert body["role"] == role
            assert "summary" in body

    def test_customer_can_publish_project(self, tokens):
        p = make_customer_project(tokens["customer"], title=f"TEST P3 Regression {uuid.uuid4().hex[:4]}")
        assert p["id"]


# ---------------- Marketplace list ----------------
class TestMarketplaceList:
    def test_designer_can_list(self, tokens, seed_project):
        r = requests.get(f"{API}/marketplace/projects", headers=h(tokens["designer"]))
        assert r.status_code == 200
        body = r.json()
        assert body["role"] == "designer"
        assert any(p["id"] == seed_project["id"] for p in body["projects"])

    def test_contractor_can_list(self, tokens, seed_project):
        r = requests.get(f"{API}/marketplace/projects", headers=h(tokens["contractor"]))
        assert r.status_code == 200

    def test_customer_forbidden(self, tokens):
        r = requests.get(f"{API}/marketplace/projects", headers=h(tokens["customer"]))
        assert r.status_code == 403

    def test_anonymous_unauthorized(self):
        r = requests.get(f"{API}/marketplace/projects")
        assert r.status_code == 401

    def test_only_relevant_designer(self, tokens):
        # Make a WALL-only project — designer should NOT see it as relevant
        wall_proj = make_customer_project(
            tokens["customer"], title=f"TEST P3 WALL {uuid.uuid4().hex[:4]}",
            services=["Painting", "Wallpaper"],
        )
        r = requests.get(f"{API}/marketplace/projects?only_relevant=true", headers=h(tokens["designer"]))
        assert r.status_code == 200
        ids = [p["id"] for p in r.json()["projects"]]
        assert wall_proj["id"] not in ids, "wall-only project must not appear in designer relevant feed"

    def test_only_relevant_false_shows_all(self, tokens):
        wall_proj = make_customer_project(
            tokens["customer"], title=f"TEST P3 WALL2 {uuid.uuid4().hex[:4]}",
            services=["Painting"],
        )
        r = requests.get(f"{API}/marketplace/projects", headers=h(tokens["designer"]))
        assert r.status_code == 200
        ids = [p["id"] for p in r.json()["projects"]]
        assert wall_proj["id"] in ids

    def test_filter_by_city(self, tokens):
        r = requests.get(f"{API}/marketplace/projects?city=Mumbai", headers=h(tokens["designer"]))
        assert r.status_code == 200
        for p in r.json()["projects"]:
            assert (p.get("city") or "").lower() == "mumbai"

    def test_filter_by_service(self, tokens):
        r = requests.get(f"{API}/marketplace/projects?service=Painting", headers=h(tokens["designer"]))
        assert r.status_code == 200
        for p in r.json()["projects"]:
            assert "Painting" in (p.get("services") or [])

    def test_filter_by_budget(self, tokens):
        r = requests.get(f"{API}/marketplace/projects?budget_range=1L_3L", headers=h(tokens["designer"]))
        assert r.status_code == 200
        for p in r.json()["projects"]:
            assert p.get("budget_range") == "1L_3L"

    def test_search_q(self, tokens, seed_project):
        # seed project title starts with "TEST P3 Seed"
        r = requests.get(f"{API}/marketplace/projects?q=TEST P3 Seed", headers=h(tokens["designer"]))
        assert r.status_code == 200
        assert any(p["id"] == seed_project["id"] for p in r.json()["projects"])

    def test_sort_oldest(self, tokens):
        r = requests.get(f"{API}/marketplace/projects?sort=oldest", headers=h(tokens["designer"]))
        assert r.status_code == 200
        pubs = [p.get("published_at") for p in r.json()["projects"] if p.get("published_at")]
        assert pubs == sorted(pubs)

    def test_customer_redacted_in_list(self, tokens, seed_project):
        r = requests.get(f"{API}/marketplace/projects", headers=h(tokens["designer"]))
        found = next(p for p in r.json()["projects"] if p["id"] == seed_project["id"])
        assert "customer" in found
        c = found["customer"]
        assert "email" not in c and "phone" not in c


# ---------------- Marketplace detail ----------------
class TestMarketplaceDetail:
    def test_designer_view(self, tokens, seed_project):
        r = requests.get(f"{API}/marketplace/projects/{seed_project['id']}", headers=h(tokens["designer"]))
        assert r.status_code == 200
        proj = r.json()["project"]
        assert proj["id"] == seed_project["id"]
        assert "customer" in proj
        assert "email" not in proj["customer"]
        assert "phone" not in proj["customer"]

    def test_customer_forbidden(self, tokens, seed_project):
        r = requests.get(f"{API}/marketplace/projects/{seed_project['id']}", headers=h(tokens["customer"]))
        assert r.status_code == 403

    def test_anonymous_401(self, seed_project):
        r = requests.get(f"{API}/marketplace/projects/{seed_project['id']}")
        assert r.status_code == 401

    def test_non_discoverable_forbidden(self, tokens):
        # draft project (not published)
        p = make_customer_project(tokens["customer"], title="TEST P3 Draft", publish=False)
        r = requests.get(f"{API}/marketplace/projects/{p['id']}", headers=h(tokens["designer"]))
        assert r.status_code == 403


# ---------------- Proposal creation ----------------
class TestProposalCreate:
    def test_missing_message_422(self, tokens, seed_project):
        r = requests.post(f"{API}/proposals", headers=h(tokens["designer"]), json={
            "project_id": seed_project["id"],
            "estimated_timeline": "3 weeks",
            "message": "short",
        })
        assert r.status_code == 422

    def test_designer_can_submit(self, extra_pros, tokens, flow_state):
        proj = make_customer_project(tokens["customer"], title=f"TEST P3 SubmitFlow {uuid.uuid4().hex[:4]}")
        r = requests.post(f"{API}/proposals", headers=h(extra_pros["designer2"]["token"]), json={
            "project_id": proj["id"],
            "estimated_timeline": "4 weeks",
            "message": "I would love to work on this project and can start next Monday.",
            "proposed_amount": 150000,
            "deliverables": ["2D floor plan", "3D rendering"],
        })
        assert r.status_code == 200, r.text
        p = r.json()["proposal"]
        assert p["status"] == "submitted"
        assert p["proposed_amount"] == 150000
        # project auto-bumped
        gr = requests.get(f"{API}/projects/{proj['id']}", headers=h(tokens["customer"]))
        assert gr.status_code == 200
        assert gr.json()["project"]["status"] == "receiving_proposals"
        # store for next tests
        flow_state["project_id"] = proj["id"]; flow_state["proposal_id"] = p["id"]

    def test_duplicate_409(self, extra_pros, flow_state):
        cf = flow_state
        r = requests.post(f"{API}/proposals", headers=h(extra_pros["designer2"]["token"]), json={
            "project_id": cf["project_id"],
            "estimated_timeline": "5 weeks",
            "message": "Trying to submit again, should conflict.",
        })
        assert r.status_code == 409

    def test_customer_cannot_submit(self, tokens, seed_project):
        r = requests.post(f"{API}/proposals", headers=h(tokens["customer"]), json={
            "project_id": seed_project["id"],
            "estimated_timeline": "2 weeks",
            "message": "customer trying to submit — should be forbidden.",
        })
        assert r.status_code == 403

    def test_draft_project_400(self, tokens, extra_pros):
        draft = make_customer_project(tokens["customer"], title="TEST P3 DraftReject", publish=False)
        r = requests.post(f"{API}/proposals", headers=h(extra_pros["contractor2"]["token"]), json={
            "project_id": draft["id"],
            "estimated_timeline": "2 weeks",
            "message": "This project is not accepting proposals right now expected.",
        })
        assert r.status_code == 400


# ---------------- Proposal retrieval / mine / by id ----------------
class TestProposalReadPatchWithdraw:
    def test_list_mine(self, extra_pros, flow_state):
        r = requests.get(f"{API}/proposals/mine", headers=h(extra_pros["designer2"]["token"]))
        assert r.status_code == 200
        body = r.json()
        assert body["count"] >= 1
        # embedded project summary
        assert body["proposals"][0].get("project") is not None

    def test_get_by_id_submitter(self, extra_pros, flow_state):
        pid = flow_state["proposal_id"]
        r = requests.get(f"{API}/proposals/{pid}", headers=h(extra_pros["designer2"]["token"]))
        assert r.status_code == 200
        assert r.json()["proposal"]["id"] == pid

    def test_get_by_id_owner_customer(self, tokens, flow_state):
        pid = flow_state["proposal_id"]
        r = requests.get(f"{API}/proposals/{pid}", headers=h(tokens["customer"]))
        assert r.status_code == 200

    def test_get_by_id_other_pro_forbidden(self, extra_pros, flow_state):
        pid = flow_state["proposal_id"]
        r = requests.get(f"{API}/proposals/{pid}", headers=h(extra_pros["contractor2"]["token"]))
        assert r.status_code == 403

    def test_patch_by_submitter(self, extra_pros, flow_state):
        pid = flow_state["proposal_id"]
        r = requests.patch(f"{API}/proposals/{pid}", headers=h(extra_pros["designer2"]["token"]),
                           json={"message": "Updated message with more than ten characters."})
        assert r.status_code == 200
        assert r.json()["proposal"]["message"].startswith("Updated message")

    def test_patch_non_submitter_forbidden(self, extra_pros, flow_state):
        pid = flow_state["proposal_id"]
        r = requests.patch(f"{API}/proposals/{pid}", headers=h(extra_pros["contractor2"]["token"]),
                           json={"message": "Someone else trying to edit."})
        assert r.status_code == 403


# ---------------- Customer views + actions ----------------
class TestCustomerActions:
    def test_list_project_proposals_owner(self, tokens, flow_state):
        proj_id = flow_state["project_id"]
        r = requests.get(f"{API}/projects/{proj_id}/proposals", headers=h(tokens["customer"]))
        assert r.status_code == 200
        body = r.json()
        assert body["count"] >= 1
        assert body["proposals"][0].get("professional") is not None
        prof = body["proposals"][0]["professional"]
        assert "business_name" in prof
        assert "verification_status" in prof

    def test_list_project_proposals_non_owner_customer(self, tokens, flow_state):
        proj_id = flow_state["project_id"]
        # create a fresh customer to attempt cross-access
        other_email = f"test.p3.cust.{uuid.uuid4().hex[:6]}@example.com"
        tok = register(other_email, "customer", "TEST Cust")
        r = requests.get(f"{API}/projects/{proj_id}/proposals", headers=h(tok))
        assert r.status_code == 403

    def test_list_project_proposals_designer_forbidden(self, tokens, flow_state):
        proj_id = flow_state["project_id"]
        r = requests.get(f"{API}/projects/{proj_id}/proposals", headers=h(tokens["designer"]))
        assert r.status_code == 403

    def test_shortlist(self, tokens, flow_state):
        pid = flow_state["proposal_id"]
        r = requests.post(f"{API}/proposals/{pid}/shortlist", headers=h(tokens["customer"]))
        assert r.status_code == 200
        assert r.json()["proposal"]["status"] == "shortlisted"

    def test_accept_makes_project_active(self, tokens, flow_state):
        pid = flow_state["proposal_id"]
        proj_id = flow_state["project_id"]
        r = requests.post(f"{API}/proposals/{pid}/accept", headers=h(tokens["customer"]))
        assert r.status_code == 200
        assert r.json()["proposal"]["status"] == "accepted"
        pr = requests.get(f"{API}/projects/{proj_id}", headers=h(tokens["customer"]))
        assert pr.status_code == 200
        proj = pr.json()["project"]
        # Phase 4 spec change: accept now sets project to 'professional_selected'
        assert proj["status"] == "professional_selected"
        assert proj.get("selected_proposal_id") == pid
        assert proj.get("selected_professional_id")

    def test_new_pro_cannot_submit_on_active(self, extra_pros, flow_state):
        proj_id = flow_state["project_id"]
        r = requests.post(f"{API}/proposals", headers=h(extra_pros["contractor2"]["token"]), json={
            "project_id": proj_id,
            "estimated_timeline": "1 week",
            "message": "Attempting to submit on active project — must fail 400.",
        })
        assert r.status_code == 400


# ---------------- Withdraw / reject on separate flow ----------------
class TestWithdrawReject:
    @pytest.fixture(scope="class")
    def flow(self, tokens, extra_pros):
        proj = make_customer_project(tokens["customer"], title=f"TEST P3 WithdrawFlow {uuid.uuid4().hex[:4]}")
        r = requests.post(f"{API}/proposals", headers=h(extra_pros["contractor2"]["token"]), json={
            "project_id": proj["id"],
            "estimated_timeline": "2 weeks",
            "message": "Please consider my quotation for your project scope.",
            "proposed_amount_min": 80000, "proposed_amount_max": 120000,
        })
        assert r.status_code == 200
        return {"project_id": proj["id"], "proposal_id": r.json()["proposal"]["id"]}

    def test_withdraw_ok(self, extra_pros, flow):
        r = requests.post(f"{API}/proposals/{flow['proposal_id']}/withdraw",
                          headers=h(extra_pros["contractor2"]["token"]))
        assert r.status_code == 200
        assert r.json()["proposal"]["status"] == "withdrawn"

    def test_withdraw_again_400(self, extra_pros, flow):
        r = requests.post(f"{API}/proposals/{flow['proposal_id']}/withdraw",
                          headers=h(extra_pros["contractor2"]["token"]))
        assert r.status_code == 400

    def test_patch_on_withdrawn_400(self, extra_pros, flow):
        r = requests.patch(f"{API}/proposals/{flow['proposal_id']}",
                           headers=h(extra_pros["contractor2"]["token"]),
                           json={"message": "trying to edit withdrawn proposal"})
        assert r.status_code == 400

    def test_reject_flow(self, tokens, extra_pros):
        proj = make_customer_project(tokens["customer"], title=f"TEST P3 RejectFlow {uuid.uuid4().hex[:4]}")
        cr = requests.post(f"{API}/proposals", headers=h(extra_pros["designer2"]["token"]), json={
            "project_id": proj["id"],
            "estimated_timeline": "3 weeks",
            "message": "Rejection test proposal with sufficient message length.",
        })
        assert cr.status_code == 200
        pid = cr.json()["proposal"]["id"]
        rr = requests.post(f"{API}/proposals/{pid}/reject", headers=h(tokens["customer"]))
        assert rr.status_code == 200
        assert rr.json()["proposal"]["status"] == "rejected"


# ---------------- Dashboard summaries with live counts ----------------
class TestDashboardCounts:
    def test_customer_proposals_received(self, tokens):
        r = requests.get(f"{API}/dashboard/summary", headers=h(tokens["customer"]))
        assert r.status_code == 200
        s = r.json()["summary"]
        assert "proposals_received" in s
        assert isinstance(s["proposals_received"], int)

    def test_designer_summary_shape(self, tokens):
        r = requests.get(f"{API}/dashboard/summary", headers=h(tokens["designer"]))
        assert r.status_code == 200
        s = r.json()["summary"]
        for k in ("submitted_proposals", "active_projects", "available_projects"):
            assert k in s, f"missing key {k}"

    def test_contractor_summary_shape(self, tokens):
        r = requests.get(f"{API}/dashboard/summary", headers=h(tokens["contractor"]))
        assert r.status_code == 200
        s = r.json()["summary"]
        for k in ("submitted_quotations", "active_projects", "matching_projects"):
            assert k in s, f"missing key {k}"


# ---------------- Indexes ----------------
class TestMongoIndexes:
    def test_proposals_indexes(self):
        # Use pymongo directly to inspect
        from pymongo import MongoClient
        mc = MongoClient(os.environ.get("MONGO_URL", "mongodb://localhost:27017"))
        db = mc[os.environ.get("DB_NAME", "test_database")]
        idx = db.proposals.index_information()
        names = list(idx.keys())
        # id unique
        assert any("id" in n for n in names)
        # look for compound (project_id, professional_id)
        found_compound = False
        for spec in idx.values():
            keys = spec.get("key", [])
            key_names = [k[0] for k in keys]
            if key_names == ["project_id", "professional_id"]:
                found_compound = True
                break
        assert found_compound, f"compound index not found. indexes: {idx}"
        mc.close()
