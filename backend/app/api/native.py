"""First-party credentials. Never match an Auth0 subject by email."""

import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from uuid import uuid4

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from email_validator import EmailNotValidError, validate_email
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import AliasChoices, BaseModel, ConfigDict, Field, SecretStr
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.exc import SQLAlchemyError

from app.api.accounts import account_engine
from app.api.sessions import SessionState, issue_session
from app.auth import Principal
from app.db import AuthAttempt, NativeAccount, UserIdentity
from app.sessions import NATIVE, require_origin, session_storage_error

router = APIRouter(prefix="/auth", tags=["sessions"])
hasher = PasswordHasher()
dummy = hasher.hash(secrets.token_urlsafe(32))


class PasswordForm(BaseModel):
    model_config = ConfigDict(extra="forbid")
    password: SecretStr = Field(min_length=1, max_length=128)


class Credentials(PasswordForm):
    identifier: str = Field(
        max_length=254, validation_alias=AliasChoices("identifier", "email", "username")
    )


class Registration(PasswordForm):
    username: str | None = Field(default=None, max_length=128)
    email: str | None = Field(default=None, max_length=254)
    # Old clients send display name and email only.
    name: str | None = Field(default=None, max_length=80)


def invalid():
    return HTTPException(401, "Invalid username, email, or password.")


def normalize_email(value, registering=False):
    try:
        email = validate_email(value, check_deliverability=False).normalized.casefold()
        if len(email) > 254:
            raise EmailNotValidError("Too long")
        return email
    except EmailNotValidError:
        if registering:
            raise HTTPException(422, "Enter a valid email address.") from None
        raise invalid() from None


def prepare(request, *identifiers):
    engine = account_engine(request)
    insert = postgres_insert if engine.dialect.name == "postgresql" else sqlite_insert
    now = datetime.now(UTC)
    # Share limits across instances without trusting forwarded headers.
    client = request.client.host if request.client else "unknown"
    window = int(now.timestamp()) // 300
    limited = False
    try:
        with engine.begin() as conn:
            conn.execute(delete(AuthAttempt).where(AuthAttempt.expires_at <= now))
            limits = [(f"ip:{client}", 60)]
            limits.extend(
                (f"id:{value.casefold()}", 10) for value in identifiers if value
            )
            for key, limit in limits:
                bucket = hashlib.sha256(f"{window}:{key}".encode()).hexdigest()
                stmt = insert(AuthAttempt).values(
                    bucket=bucket, attempts=1, expires_at=now + timedelta(minutes=5)
                )
                count = conn.scalar(
                    stmt.on_conflict_do_update(
                        index_elements=["bucket"],
                        set_={"attempts": AuthAttempt.attempts + 1},
                    ).returning(AuthAttempt.attempts)
                )
                if count > limit:
                    limited = True
                    break
    except SQLAlchemyError:
        raise session_storage_error() from None
    if limited:
        raise HTTPException(429, "Too many attempts. Try again in five minutes.")
    return engine, insert


@router.post("/register", response_model=SessionState, status_code=201)
def register(request: Request, response: Response, body: Registration):
    require_origin(request)
    raw = (body.email or "").strip()
    email = normalize_email(raw, registering=True) if raw else None
    username = (body.username or "").strip()
    _, insert = prepare(request, username, email)
    if body.username is not None or not (email and body.name):
        if (
            not username
            or "@" in username
            or any(c.isspace() for c in username)
            or not username.isprintable()
        ):
            raise HTTPException(422, "Enter a username without spaces or @.")
    name = username[:80] if username else (body.name or "").strip()
    username = username or None
    password = body.password.get_secret_value()
    if not name:
        raise HTTPException(422, "Enter your name.")
    if len(password) < 15 or not password.strip():
        raise HTTPException(422, "Use at least 15 characters for your password.")
    encoded = hasher.hash(password)
    uid = str(uuid4())
    principal = Principal(NATIVE, f"native|{uid}")

    def create(conn):
        conn.execute(
            UserIdentity.__table__.insert().values(
                id=uid,
                issuer=NATIVE,
                subject=principal.subject,
                created_at=datetime.now(UTC),
            )
        )
        stmt = insert(NativeAccount).values(
            user_id=uid,
            username=username,
            email=email,
            name=name,
            password_hash=encoded,
        )
        if not conn.scalar(
            stmt.on_conflict_do_nothing().returning(NativeAccount.user_id)
        ):
            raise HTTPException(
                409, "Username or email already registered. Try signing in."
            )

    return issue_session(
        request,
        response,
        principal,
        uid,
        {"username": username, "email": email, "name": name},
        create,
    )


@router.post("/login", response_model=SessionState)
def login(request: Request, response: Response, body: Credentials):
    require_origin(request)
    value = body.identifier.strip()
    if "@" in value:
        value = normalize_email(value)
        match = NativeAccount.email == value
    else:
        if not value or len(value) > 128:
            raise invalid()
        match = func.lower(NativeAccount.username) == func.lower(value)
    engine, _ = prepare(request, value)
    try:
        with engine.connect() as conn:
            row = conn.execute(select(NativeAccount).where(match)).mappings().first()
    except SQLAlchemyError:
        raise session_storage_error() from None
    try:
        hasher.verify(
            row["password_hash"] if row else dummy, body.password.get_secret_value()
        )
    except VerifyMismatchError:
        raise invalid() from None
    if not row:
        raise invalid()
    uid = row["user_id"]
    return issue_session(
        request,
        response,
        Principal(NATIVE, f"native|{uid}"),
        uid,
        {"email": row["email"], "name": row["name"], "username": row["username"]},
    )
