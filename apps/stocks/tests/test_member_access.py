"""Exercise the actual route dependencies and per-account SQL without network I/O."""
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from backend.auth import verify_app_access_token
from backend.config.database import get_async_session
from backend.routers import auth, members

HEADERS = {"Authorization": "Bearer session"}
WORKSPACE = "/api/member/workspace"
OWNER = "fe28efb3-c5a4-4caf-86dc-1f08b666ce1b"
USER = {"id": "alice", "email": "alice@example.com", "email_confirmed_at": "2026-01-01",
        "user_metadata": {"role": "owner"}}


@pytest.fixture
def accounts(monkeypatch):
    monkeypatch.setenv("AUTH_PROVIDER", "supabase")
    monkeypatch.setenv("SUPABASE_URL", "https://test.supabase.co")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test")
    monkeypatch.setenv("SUPABASE_ALLOWED_USER_ID", OWNER)
    monkeypatch.setenv("MEMBER_ACCESS_ENABLED", "true")
    app = FastAPI()
    app.include_router(auth.router)
    app.include_router(members.router)
    app.add_api_route("/private", lambda: True, dependencies=[Depends(verify_app_access_token)])
    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    members.workspaces.create(engine)
    members.member_ai.links.create(engine)

    async def session():
        with Session(engine) as db:
            yield AsyncMock(execute=AsyncMock(side_effect=db.execute), commit=AsyncMock(side_effect=db.commit))

    app.dependency_overrides[get_async_session] = session
    with patch("backend.auth.httpx.AsyncClient.get", new_callable=AsyncMock) as get:
        get.return_value = httpx.Response(200, json=USER)
        with TestClient(app, headers=HEADERS) as client:
            yield client, get
    engine.dispose()


def test_isolated_workspaces_and_owner_permissions(accounts):
    client, get = accounts
    assert client.get("/private").status_code == 403
    assert client.get("/api/auth/verify").json()["role"] == "member"
    body = {"watchlist": ["TSLA"], "notes": {"TSLA": "private"}, "version": 0}
    assert client.put(WORKSPACE, json={**body, "user_id": OWNER}).status_code == 422
    assert client.put(WORKSPACE, json=body).json() == {"version": 1}
    assert client.put(WORKSPACE, json=body).status_code == 409
    assert client.put(WORKSPACE, json={**body, "version": 1}).json() == {"version": 2}
    get.return_value = httpx.Response(200, json={**USER, "id": "bob"})
    assert client.get(WORKSPACE).json()["notes"] == {}
    assert client.put(WORKSPACE, json={**body, "version": 2}).status_code == 409
    get.return_value = httpx.Response(200, json=USER)
    assert client.get(WORKSPACE).json() == {**body, "version": 2}
    get.return_value = httpx.Response(200, json={"id": OWNER})
    assert client.get("/private").status_code == 200
    assert client.get(WORKSPACE).status_code == 403


@pytest.mark.parametrize("change", [{"email_confirmed_at": None}, {"email": ""}, {"is_anonymous": True}])
def test_requires_verified_email(accounts, change):
    client, get = accounts
    get.return_value = httpx.Response(200, json={**USER, **change})
    assert client.get(WORKSPACE).status_code == 403
    assert client.get("/api/auth/verify").status_code == 403


def test_members_disabled_by_default(accounts, monkeypatch):
    monkeypatch.delenv("MEMBER_ACCESS_ENABLED")
    assert accounts[0].get(WORKSPACE).status_code == 403


def test_anonymous_or_unverified_users_cannot_fetch_history(accounts):
    client, get = accounts
    get.return_value = httpx.Response(200, json={**USER, "email_confirmed_at": None})
    with patch("backend.routers.members.history", new_callable=AsyncMock) as history:
        assert client.get("/api/member/history/AAPL").status_code == 403
        history.assert_not_awaited()


def test_ai_connection(accounts, monkeypatch):
    import base64
    import hashlib
    from urllib.parse import parse_qs, urlsplit
    from cryptography.fernet import Fernet

    client, get = accounts
    api = "/api/member/ai"
    monkeypatch.delenv("MEMBER_OPENROUTER_SECRET", raising=False)
    assert not client.get(api).json()["enabled"]
    assert client.post(api + "/start").status_code == 503
    monkeypatch.setenv("MEMBER_OPENROUTER_SECRET", Fernet.generate_key().decode())
    start = client.post(api + "/start").json()
    params = parse_qs(urlsplit(start["url"]).query)
    callback = {"state": start["state"], "code": "mock-code"}
    prices = {"symbol": "AAPL", "closes": list(range(1, 8))}
    with patch("httpx.AsyncClient.post", new_callable=AsyncMock) as post:
        get.return_value = httpx.Response(200, json={**USER, "id": "bob"})
        assert client.post(api + "/finish", json=callback).status_code == 409
        get.return_value = httpx.Response(200, json=USER)
        assert client.post(api + "/finish", json={**callback, "state": "z"*43}).status_code == 409
        post.assert_not_called()
        post.return_value = httpx.Response(200, json={"key": "secret"})
        assert client.post(api + "/finish", json=callback).json() == {"connected": True}
        verifier = post.call_args.kwargs["json"]["code_verifier"]
        challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
        assert params["code_challenge"] == [challenge]
        assert client.post(api + "/finish", json=callback).status_code == 409
        assert client.get(api).json()["connected"]
        assert client.post(api + "/analyze", json={**prices, "prompt": "extra"}).status_code == 422
        get.return_value = httpx.Response(200, json={**USER, "id": "bob"})
        assert client.post(api + "/analyze", json=prices).status_code == 409
        get.return_value = httpx.Response(200, json=USER)
        post.return_value = httpx.Response(200, json={"choices": [{"message": {"content": "summary"}}]})
        assert client.post(api + "/analyze", json=prices).json() == {"answer": "summary"}
        assert post.call_args.kwargs["headers"]["Authorization"] == "Bearer secret"
        assert client.post(api + "/analyze", json=prices).status_code == 409
        assert not client.delete(api).json()["connected"]
        assert not client.get(api).json()["connected"]
        assert client.post(api + "/analyze", json=prices).status_code == 409
        assert post.call_count == 2
