"""
Phase 4 · Workspace + Messaging + Files + Activity + Notifications · pytest suite

Covers:
- Accept flow: project -> professional_selected, selected_professional_id set, other pending proposals auto-rejected, notifications emitted
- GET /api/workspace/{pid} (RBAC, shape, privacy)
- POST/GET /api/projects/{pid}/messages (auto-bump to discussion, notifications, read_by)
- GET /api/projects/{pid}/activity
- POST /api/projects/{pid}/status (role-based matrix, illegal transitions -> 400)
- POST /api/projects/{pid}/files/upload + GET /files (RBAC, size limit)
- GET /api/notifications + read + read-all + privacy
- Mongo indexes (messages, project_activity, notifications)
- Privacy: workspace / messages do NOT leak customer email or phone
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


# ---------------- helpers ----------------
def login(email: str, password: str = DEMO_PW) -> str:
    r = requests.post(f"{API}/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, f"login failed for {email}: {r.status_code} {r.text}"
    return r.json()["token"]


def h(token: str) -> dict:
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


def hauth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def register(email: str, role: str, full_name: str = "TEST User", password: str = "Test@1234") -> dict:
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
    return {"token": r.json()["token"], "user_id": r.json()["user"]["id"], "email": email}


def make_customer_project(token: str, *, title="TEST P4 Project", publish=True) -> str:
    body = {
        "title": title,
        "description": "TEST P4 description - full workspace flow test with plenty of scope.",
        "scope": {"category": "single_room", "room_type": "Bedroom"},
        "services": ["Interior Design", "Painting"],
        "city": "Mumbai", "state": "Maharashtra", "locality": "Test",
        "budget_range": "1L_3L",
        "preferences": {"quality": "standard", "timeline_preference": "standard"},
    }
    r = requests.post(f"{API}/projects", headers=h(token), json=body)
    assert r.status_code == 200, r.text
    pid = r.json()["project"]["id"]
    if publish:
        rp = requests.post(f"{API}/projects/{pid}/publish", headers=h(token))
        assert rp.status_code == 200, rp.text
    return pid


def submit_proposal(pro_token: str, pid: str, msg: str = "TEST P4 proposal message here.") -> str:
    r = requests.post(f"{API}/proposals", headers=h(pro_token), json={
        "project_id": pid,
        "estimated_timeline": "3 weeks",
        "message": msg,
        "proposed_amount": 120000,
    })
    assert r.status_code == 200, r.text
    return r.json()["proposal"]["id"]


# ---------------- fixtures ----------------
@pytest.fixture(scope="session")
def tokens():
    return {
        "customer": login(CUSTOMER_EMAIL),
        "designer": login(DESIGNER_EMAIL),
        "contractor": login(CONTRACTOR_EMAIL),
    }


@pytest.fixture(scope="session")
def extras():
    d = register(f"test.p4.designer.{uuid.uuid4().hex[:8]}@example.com", "designer", "TEST P4 Designer")
    c = register(f"test.p4.contractor.{uuid.uuid4().hex[:8]}@example.com", "contractor", "TEST P4 Contractor")
    d2 = register(f"test.p4.designer2.{uuid.uuid4().hex[:8]}@example.com", "designer", "TEST P4 Designer2")
    return {"designer": d, "contractor": c, "designer2": d2}


@pytest.fixture(scope="session")
def accepted_flow(tokens, extras):
    """
    Publish a project, get proposals from designer + contractor + designer2 (3 total),
    accept designer's proposal. Verify:
      - project.status='professional_selected'
      - selected_professional_id + selected_proposal_id set
      - OTHER pending proposals auto-rejected with auto_rejected=True
    """
    pid = make_customer_project(tokens["customer"], title=f"TEST P4 Accept {uuid.uuid4().hex[:4]}")
    d_prop = submit_proposal(extras["designer"]["token"], pid, "Designer proposal for accept flow test.")
    c_prop = submit_proposal(extras["contractor"]["token"], pid, "Contractor proposal for accept flow test.")
    d2_prop = submit_proposal(extras["designer2"]["token"], pid, "Designer2 proposal for accept flow test.")
    ar = requests.post(f"{API}/proposals/{d_prop}/accept", headers=h(tokens["customer"]))
    assert ar.status_code == 200, ar.text
    return {
        "project_id": pid,
        "accepted_pro_token": extras["designer"]["token"],
        "accepted_pro_id": extras["designer"]["user_id"],
        "accepted_proposal_id": d_prop,
        "other_pro_tokens": [extras["contractor"]["token"], extras["designer2"]["token"]],
        "other_proposal_ids": [c_prop, d2_prop],
        "other_pro_ids": [extras["contractor"]["user_id"], extras["designer2"]["user_id"]],
    }


# ---------------- Regression Smoke ----------------
class TestRegressionSmoke:
    def test_login_three_demo(self, tokens):
        assert tokens["customer"] and tokens["designer"] and tokens["contractor"]

    def test_services(self):
        r = requests.get(f"{API}/services")
        assert r.status_code == 200

    def test_marketplace(self, tokens):
        r = requests.get(f"{API}/marketplace/projects", headers=h(tokens["designer"]))
        assert r.status_code == 200

    def test_customer_publish(self, tokens):
        pid = make_customer_project(tokens["customer"], title=f"TEST P4 Reg {uuid.uuid4().hex[:4]}")
        assert pid


# ---------------- Accept flow (Phase 4 spec change) ----------------
class TestAcceptFlow:
    def test_project_moves_to_professional_selected(self, tokens, accepted_flow):
        r = requests.get(f"{API}/projects/{accepted_flow['project_id']}", headers=h(tokens["customer"]))
        assert r.status_code == 200
        proj = r.json()["project"]
        assert proj["status"] == "professional_selected"
        assert proj["selected_professional_id"] == accepted_flow["accepted_pro_id"]
        assert proj["selected_proposal_id"] == accepted_flow["accepted_proposal_id"]

    def test_other_proposals_auto_rejected(self, accepted_flow, extras):
        # each other proposal must now be rejected with auto_rejected=True
        for tok, pid_prop in zip(accepted_flow["other_pro_tokens"], accepted_flow["other_proposal_ids"]):
            r = requests.get(f"{API}/proposals/{pid_prop}", headers=h(tok))
            assert r.status_code == 200
            prop = r.json()["proposal"]
            assert prop["status"] == "rejected", f"proposal {pid_prop} status={prop['status']}"
            assert prop.get("auto_rejected") is True

    def test_notifications_created_for_accepted_pro(self, accepted_flow):
        r = requests.get(f"{API}/notifications", headers=h(accepted_flow["accepted_pro_token"]))
        assert r.status_code == 200
        kinds = [n["kind"] for n in r.json()["notifications"]]
        assert "proposal_accepted" in kinds

    def test_notifications_created_for_rejected_pros(self, accepted_flow):
        for tok in accepted_flow["other_pro_tokens"]:
            r = requests.get(f"{API}/notifications", headers=h(tok))
            assert r.status_code == 200
            kinds = [n["kind"] for n in r.json()["notifications"]]
            assert "proposal_rejected" in kinds, f"kinds seen: {kinds}"


# ---------------- Workspace ----------------
class TestWorkspace:
    def test_customer_can_open(self, tokens, accepted_flow):
        r = requests.get(f"{API}/workspace/{accepted_flow['project_id']}", headers=h(tokens["customer"]))
        assert r.status_code == 200
        body = r.json()
        for k in ("role", "project", "professional", "customer", "accepted_proposal", "counts", "files", "allowed_transitions"):
            assert k in body, f"missing key {k}"
        assert body["role"] == "customer"
        assert body["project"]["id"] == accepted_flow["project_id"]

    def test_accepted_pro_can_open(self, accepted_flow):
        r = requests.get(f"{API}/workspace/{accepted_flow['project_id']}", headers=h(accepted_flow["accepted_pro_token"]))
        assert r.status_code == 200
        body = r.json()
        assert body["role"] in ("designer", "contractor")

    def test_privacy_customer_email_not_leaked(self, accepted_flow):
        r = requests.get(f"{API}/workspace/{accepted_flow['project_id']}", headers=h(accepted_flow["accepted_pro_token"]))
        cust = r.json()["customer"]
        assert "email" not in cust
        assert "phone" not in cust
        # public fields only
        assert "full_name" in cust

    def test_non_selected_pro_403(self, accepted_flow):
        other_tok = accepted_flow["other_pro_tokens"][0]
        r = requests.get(f"{API}/workspace/{accepted_flow['project_id']}", headers=h(other_tok))
        assert r.status_code == 403

    def test_anonymous_401(self, accepted_flow):
        r = requests.get(f"{API}/workspace/{accepted_flow['project_id']}")
        assert r.status_code == 401

    def test_published_no_selected_pro_400(self, tokens):
        pid = make_customer_project(tokens["customer"], title=f"TEST P4 NoPro {uuid.uuid4().hex[:4]}")
        r = requests.get(f"{API}/workspace/{pid}", headers=h(tokens["customer"]))
        assert r.status_code == 400


# ---------------- Messages ----------------
class TestMessages:
    def test_first_message_auto_bumps_to_discussion(self, tokens, accepted_flow):
        # ensure clean status before this test (professional_selected)
        r0 = requests.get(f"{API}/projects/{accepted_flow['project_id']}", headers=h(tokens["customer"]))
        starting = r0.json()["project"]["status"]
        assert starting in ("professional_selected", "discussion")

        r = requests.post(f"{API}/projects/{accepted_flow['project_id']}/messages",
                          headers=h(tokens["customer"]),
                          json={"text": "Hello, excited to start!"})
        assert r.status_code == 200, r.text
        m = r.json()["message"]
        assert m["sender_role"] == "customer"
        assert m["text"].startswith("Hello")
        assert accepted_flow["accepted_pro_id"] != m["sender_id"]
        assert m["sender_id"] in m["read_by"]
        # project should now be discussion
        rp = requests.get(f"{API}/projects/{accepted_flow['project_id']}", headers=h(tokens["customer"]))
        assert rp.json()["project"]["status"] == "discussion"

    def test_activity_has_status_changed(self, tokens, accepted_flow):
        r = requests.get(f"{API}/projects/{accepted_flow['project_id']}/activity", headers=h(tokens["customer"]))
        assert r.status_code == 200
        kinds = [a["kind"] for a in r.json()["activity"]]
        assert "status_changed" in kinds
        assert "proposal_accepted" in kinds

    def test_recipient_notification_new_message(self, accepted_flow):
        r = requests.get(f"{API}/notifications", headers=h(accepted_flow["accepted_pro_token"]))
        kinds = [n["kind"] for n in r.json()["notifications"]]
        assert "new_message" in kinds

    def test_non_participant_forbidden(self, accepted_flow):
        other_tok = accepted_flow["other_pro_tokens"][0]
        r = requests.post(f"{API}/projects/{accepted_flow['project_id']}/messages",
                          headers=h(other_tok), json={"text": "should not be allowed"})
        assert r.status_code == 403

    def test_get_messages_marks_read(self, tokens, accepted_flow):
        # pro sends a message
        rs = requests.post(f"{API}/projects/{accepted_flow['project_id']}/messages",
                           headers=h(accepted_flow["accepted_pro_token"]),
                           json={"text": "Thanks for choosing me!"})
        assert rs.status_code == 200
        # customer reads
        rr = requests.get(f"{API}/projects/{accepted_flow['project_id']}/messages",
                          headers=h(tokens["customer"]))
        assert rr.status_code == 200
        msgs = rr.json()["messages"]
        assert msgs == sorted(msgs, key=lambda x: x["created_at"])
        # the pro-sent message should now include the customer in read_by (from prior mark-read)
        # re-fetch to see effect
        rr2 = requests.get(f"{API}/projects/{accepted_flow['project_id']}/messages",
                           headers=h(tokens["customer"]))
        pro_msg = [m for m in rr2.json()["messages"] if m["sender_role"] != "customer"][-1]
        # find customer id via workspace
        ws = requests.get(f"{API}/workspace/{accepted_flow['project_id']}", headers=h(tokens["customer"]))
        cust_id = ws.json()["customer"]["user_id"]
        assert cust_id in pro_msg["read_by"]

    def test_messages_no_customer_email_leak(self, accepted_flow):
        r = requests.get(f"{API}/projects/{accepted_flow['project_id']}/messages",
                         headers=h(accepted_flow["accepted_pro_token"]))
        assert r.status_code == 200
        raw = r.text
        assert CUSTOMER_EMAIL not in raw


# ---------------- Status transitions ----------------
class TestStatusTransitions:
    @pytest.fixture(scope="class")
    def workflow_pid(self, tokens, extras):
        """Fresh project moved into discussion state (msg auto-bumps)."""
        pid = make_customer_project(tokens["customer"], title=f"TEST P4 Status {uuid.uuid4().hex[:4]}")
        prop_id = submit_proposal(extras["designer2"]["token"], pid, "TEST P4 status flow proposal.")
        ar = requests.post(f"{API}/proposals/{prop_id}/accept", headers=h(tokens["customer"]))
        assert ar.status_code == 200
        # Send message from customer -> auto-bump to discussion
        requests.post(f"{API}/projects/{pid}/messages", headers=h(tokens["customer"]),
                      json={"text": "let's start now with the discussion"})
        return {"pid": pid, "pro_token": extras["designer2"]["token"]}

    def test_customer_illegal_discussion_to_completed(self, tokens, workflow_pid):
        r = requests.post(f"{API}/projects/{workflow_pid['pid']}/status",
                          headers=h(tokens["customer"]), json={"status": "completed"})
        assert r.status_code == 400
        assert "can" in r.json()["detail"].lower() or "cannot" in r.json()["detail"].lower() or "'" in r.json()["detail"]

    def test_pro_discussion_to_in_progress(self, workflow_pid):
        r = requests.post(f"{API}/projects/{workflow_pid['pid']}/status",
                          headers=h(workflow_pid["pro_token"]), json={"status": "in_progress"})
        assert r.status_code == 200, r.text
        assert r.json()["project"]["status"] == "in_progress"

    def test_pro_in_progress_to_awaiting_review(self, workflow_pid):
        r = requests.post(f"{API}/projects/{workflow_pid['pid']}/status",
                          headers=h(workflow_pid["pro_token"]), json={"status": "awaiting_customer_review"})
        assert r.status_code == 200
        assert r.json()["project"]["status"] == "awaiting_customer_review"

    def test_customer_awaiting_to_revision(self, tokens, workflow_pid):
        r = requests.post(f"{API}/projects/{workflow_pid['pid']}/status",
                          headers=h(tokens["customer"]), json={"status": "revision_required", "note": "please adjust"})
        assert r.status_code == 200
        assert r.json()["project"]["status"] == "revision_required"

    def test_pro_revision_to_in_progress(self, workflow_pid):
        r = requests.post(f"{API}/projects/{workflow_pid['pid']}/status",
                          headers=h(workflow_pid["pro_token"]), json={"status": "in_progress"})
        assert r.status_code == 200

    def test_customer_completed_from_awaiting(self, tokens, workflow_pid):
        # move back to awaiting review
        requests.post(f"{API}/projects/{workflow_pid['pid']}/status",
                      headers=h(workflow_pid["pro_token"]), json={"status": "awaiting_customer_review"})
        r = requests.post(f"{API}/projects/{workflow_pid['pid']}/status",
                          headers=h(tokens["customer"]), json={"status": "completed"})
        assert r.status_code == 200
        assert r.json()["project"]["status"] == "completed"

    def test_activity_and_notifications_on_transition(self, tokens, workflow_pid):
        r = requests.get(f"{API}/projects/{workflow_pid['pid']}/activity", headers=h(tokens["customer"]))
        assert r.status_code == 200
        kinds = [a["kind"] for a in r.json()["activity"]]
        assert kinds.count("status_changed") >= 3


# ---------------- Files ----------------
class TestFiles:
    def test_pro_upload_and_list(self, accepted_flow):
        files = {"file": ("hello.txt", io.BytesIO(b"TEST P4 file content"), "text/plain")}
        r = requests.post(f"{API}/projects/{accepted_flow['project_id']}/files/upload",
                          headers=hauth(accepted_flow["accepted_pro_token"]),
                          files=files)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["uploaded_by_role"] in ("designer", "contractor")

        lr = requests.get(f"{API}/projects/{accepted_flow['project_id']}/files",
                          headers=h(accepted_flow["accepted_pro_token"]))
        assert lr.status_code == 200
        assert lr.json()["count"] >= 1

    def test_customer_upload(self, tokens, accepted_flow):
        files = {"file": ("plan.txt", io.BytesIO(b"Customer file"), "text/plain")}
        r = requests.post(f"{API}/projects/{accepted_flow['project_id']}/files/upload",
                          headers=hauth(tokens["customer"]), files=files)
        assert r.status_code == 200
        assert r.json()["uploaded_by_role"] == "customer"

    def test_non_participant_forbidden(self, accepted_flow):
        other = accepted_flow["other_pro_tokens"][0]
        files = {"file": ("no.txt", io.BytesIO(b"nope"), "text/plain")}
        r = requests.post(f"{API}/projects/{accepted_flow['project_id']}/files/upload",
                          headers=hauth(other), files=files)
        assert r.status_code == 403

    def test_over_5mb_rejected(self, accepted_flow):
        big = b"x" * (5 * 1024 * 1024 + 128)
        files = {"file": ("big.bin", io.BytesIO(big), "application/octet-stream")}
        r = requests.post(f"{API}/projects/{accepted_flow['project_id']}/files/upload",
                          headers=hauth(accepted_flow["accepted_pro_token"]), files=files)
        assert r.status_code == 400

    def test_file_upload_creates_activity(self, tokens, accepted_flow):
        r = requests.get(f"{API}/projects/{accepted_flow['project_id']}/activity",
                         headers=h(tokens["customer"]))
        kinds = [a["kind"] for a in r.json()["activity"]]
        assert "file_uploaded" in kinds


# ---------------- Notifications ----------------
class TestNotifications:
    def test_only_unread_filter(self, accepted_flow):
        r = requests.get(f"{API}/notifications?only_unread=true",
                         headers=h(accepted_flow["accepted_pro_token"]))
        assert r.status_code == 200
        body = r.json()
        for n in body["notifications"]:
            assert n.get("read_at") is None

    def test_no_leak_across_users(self, tokens, accepted_flow):
        # customer notifications should NOT contain 'proposal_accepted' targeted at pro
        r = requests.get(f"{API}/notifications", headers=h(tokens["customer"]))
        assert r.status_code == 200
        for n in r.json()["notifications"]:
            # The kind proposal_accepted is fired for the PRO; the customer shouldn't own that notification.
            # But customer's own notifications may contain new_message (from pro).
            assert n["user_id"] not in accepted_flow["other_pro_ids"]
            assert n["user_id"] != accepted_flow["accepted_pro_id"]

    def test_mark_one_read_only_owner(self, tokens, accepted_flow):
        # Grab a customer-owned notification
        r = requests.get(f"{API}/notifications", headers=h(tokens["customer"]))
        notes = r.json()["notifications"]
        if not notes:
            pytest.skip("No notifications for customer")
        nid = notes[0]["id"]
        # someone else (designer2 - other pro) attempts to mark it read -> 404
        other = accepted_flow["other_pro_tokens"][1] if len(accepted_flow["other_pro_tokens"]) > 1 else accepted_flow["other_pro_tokens"][0]
        rx = requests.post(f"{API}/notifications/{nid}/read", headers=h(other))
        assert rx.status_code == 404
        # owner can
        ro = requests.post(f"{API}/notifications/{nid}/read", headers=h(tokens["customer"]))
        assert ro.status_code == 200

    def test_mark_all_read(self, accepted_flow):
        r = requests.post(f"{API}/notifications/read-all",
                         headers=h(accepted_flow["accepted_pro_token"]))
        assert r.status_code == 200
        chk = requests.get(f"{API}/notifications?only_unread=true",
                          headers=h(accepted_flow["accepted_pro_token"]))
        assert chk.json()["unread_count"] == 0


# ---------------- Mongo Indexes ----------------
class TestIndexes:
    def test_indexes(self):
        from pymongo import MongoClient
        mc = MongoClient(os.environ.get("MONGO_URL", "mongodb://localhost:27017"))
        db = mc[os.environ.get("DB_NAME", "test_database")]

        def has_key(coll, expected_keys):
            for spec in coll.index_information().values():
                keys = [k[0] for k in spec.get("key", [])]
                if keys == expected_keys:
                    return True
            return False

        assert has_key(db.messages, ["id"])
        assert has_key(db.messages, ["project_id", "created_at"])
        assert has_key(db.project_activity, ["id"])
        assert has_key(db.project_activity, ["project_id", "created_at"])
        assert has_key(db.notifications, ["id"])
        assert has_key(db.notifications, ["user_id", "created_at"])
        mc.close()
