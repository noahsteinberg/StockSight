from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select, update
from test_accounts import accounts_database as accounts_database

from app.config import Settings
from app.db import AuthSession, NativeAccount
from app.factory import create_app
from app.sessions import COOKIE

HEADERS = {"Origin": "http://127.0.0.1:5173"}
LOGIN = {"email": "case@example.com", "password": "a synthetic test password"}
REGISTER = {**LOGIN, "name": "Ada", "email": " Case@Example.com "}


def test_native_lifecycle(accounts_database):
    url, engine = accounts_database
    app = create_app(
        Settings(
            _env_file=None, database_url=url, auth0_domain=None, auth0_audience=None
        )
    )
    with TestClient(app) as c:
        assert c.get("/api/me").status_code == 401
        assert c.post("/api/auth/register", json=REGISTER).status_code == 403
        c.headers.update(HEADERS)
        created = c.post("/api/auth/register", json=REGISTER)
        assert created.status_code == 201
        user = created.json()["user"]
        assert user["email"] == LOGIN["email"]
        assert user["name"] == "Ada"
        with engine.connect() as conn:
            assert conn.scalar(select(NativeAccount.password_hash)).startswith(
                "$argon2id$"
            )
        assert (
            c.post("/api/auth/register", json={**REGISTER, **LOGIN}).status_code == 409
        )
        profile = c.get("/api/me").json()
        assert profile["name"] == "Ada"
        assert (
            c.post(
                "/api/watchlist",
                json={"symbol": "AAPL"},
                headers={
                    "X-CSRF-Token": profile["csrf_token"],
                    "X-Session-User": user["id"],
                },
            ).status_code
            == 201
        )
        assert c.post("/api/auth/logout").status_code == 403
        old = c.cookies[COOKIE]
        assert (
            c.post(
                "/api/auth/logout", headers={"X-CSRF-Token": profile["csrf_token"]}
            ).status_code
            == 204
        )
        assert COOKIE not in c.cookies
        c.cookies.set(COOKIE, old)
        assert c.get("/api/me").status_code == 401
        c.cookies.clear()
        bad = c.post("/api/auth/login", json={**LOGIN, "password": "wrong"})
        unknown = c.post(
            "/api/auth/login", json={**LOGIN, "email": "other@example.com"}
        )
        assert bad.status_code == unknown.status_code == 401
        assert bad.json() == unknown.json()
        assert c.post("/api/auth/login", json=LOGIN).json()["user"] == user
        assert c.get("/api/watchlist").json()["items"][0]["symbol"] == "AAPL"
        with engine.begin() as conn:
            conn.execute(
                update(AuthSession).values(
                    expires_at=datetime.now(UTC) - timedelta(seconds=1)
                )
            )
        assert c.get("/api/me").status_code == 401


def test_validation_and_shared_limits(accounts_database):
    url, _ = accounts_database
    app = create_app(Settings(_env_file=None, database_url=url))
    with TestClient(app, headers=HEADERS) as c:
        for fields in [
            {"name": " "},
            {"password": "short"},
            {"email": "bad"},
            {"password": "long" * 50},
        ]:
            response = c.post("/api/auth/register", json={**REGISTER, **fields})
            assert response.status_code == 422
            assert (
                LOGIN["password"] not in response.text
                and "longlong" not in response.text
            )
        for _ in range(10):
            c.post("/api/auth/register", json={**REGISTER, "name": " "})
        assert c.post("/api/auth/login", json=LOGIN).status_code == 429


def test_username_and_email_are_distinct_logins(accounts_database):
    url, engine = accounts_database
    app = create_app(Settings(_env_file=None, database_url=url))
    with TestClient(app, headers=HEADERS) as c:
        password = LOGIN["password"]
        data = {"username": "CaseTest", "password": password}
        for bad in [" ", "a b", "bad@example.org"]:
            assert (
                c.post("/api/auth/register", json={**data, "username": bad}).status_code
                == 422
            )
        created = c.post("/api/auth/register", json=data)
        assert created.status_code == 201
        uid = created.json()["user"]["id"]
        assert created.json()["user"]["email"] is None
        assert c.get("/api/me").json()["username"] == "CaseTest"
        assert (
            c.post(
                "/api/auth/register", json={**data, "username": "casetest"}
            ).status_code
            == 409
        )

        def login(value):
            return c.post(
                "/api/auth/login", json={"identifier": value, "password": password}
            )

        assert login("CASETEST").json()["user"]["id"] == uid
        assert login("unknown").status_code == 401
        second = c.post("/api/auth/register", json={**LOGIN, "username": "Second"})
        assert second.status_code == 201
        assert (
            login("second").json()["user"]["id"]
            == login(LOGIN["email"]).json()["user"]["id"]
            != uid
        )
        assert (
            c.post(
                "/api/auth/register", json={**LOGIN, "username": "Third"}
            ).status_code
            == 409
        )
        # The shared fixture downgrades to 0008, where email was mandatory.
        with engine.begin() as conn:
            conn.execute(
                update(NativeAccount)
                .where(NativeAccount.user_id == uid)
                .values(email="teardown@example.com")
            )
