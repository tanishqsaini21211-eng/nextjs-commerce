"""Regression test after code-quality refactor (iteration_10).

Covers:
- Auth login for all 3 demo roles + /auth/me
- Dashboard summary shape for each role
"""
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://pro-interior.preview.emergentagent.com").rstrip("/")

DEMO_USERS = [
    ("customer@rachivo.com", "Demo@123", "customer"),
    ("designer@rachivo.com", "Demo@123", "designer"),
    ("contractor@rachivo.com", "Demo@123", "contractor"),
]


@pytest.fixture(scope="module")
def sessions():
    out = {}
    for email, pwd, role in DEMO_USERS:
        r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": email, "password": pwd}, timeout=30)
        assert r.status_code == 200, f"login {role} failed: {r.status_code} {r.text[:200]}"
        data = r.json()
        assert "token" in data and data["user"]["primary_role"] == role
        s = requests.Session()
        s.headers.update({"Authorization": f"Bearer {data['token']}"})
        out[role] = s
    return out


@pytest.mark.parametrize("role", ["customer", "designer", "contractor"])
def test_auth_me(sessions, role):
    r = sessions[role].get(f"{BASE_URL}/api/auth/me", timeout=15)
    assert r.status_code == 200
    body = r.json()
    user = body.get("user", body)
    assert user["email"].startswith(role)
    assert user["primary_role"] == role


@pytest.mark.parametrize("role", ["customer", "designer", "contractor"])
def test_dashboard_summary(sessions, role):
    r = sessions[role].get(f"{BASE_URL}/api/dashboard/summary", timeout=15)
    assert r.status_code == 200, r.text[:300]
    body = r.json()
    assert "summary" in body, f"missing summary key: {body}"
    assert isinstance(body["summary"], dict)
    # recent activity should be a list (may be empty)
    if "recent" in body:
        assert isinstance(body["recent"], list)


def test_marketplace_projects_designer(sessions):
    r = sessions["designer"].get(f"{BASE_URL}/api/marketplace/projects", timeout=15)
    assert r.status_code == 200
    body = r.json()
    # Accept either list or {items:[...]}
    assert isinstance(body, (list, dict))


def test_marketplace_projects_filter(sessions):
    r = sessions["designer"].get(
        f"{BASE_URL}/api/marketplace/projects",
        params={"posted_within_days": 30},
        timeout=15,
    )
    assert r.status_code == 200


def test_logout(sessions):
    # Fresh login to avoid killing shared session
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": "customer@rachivo.com", "password": "Demo@123"}, timeout=15)
    token = r.json()["token"]
    lo = requests.post(f"{BASE_URL}/api/auth/logout", headers={"Authorization": f"Bearer {token}"}, timeout=15)
    assert lo.status_code in (200, 204)
