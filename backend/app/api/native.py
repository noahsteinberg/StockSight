"""First-party credentials. Never match an Auth0 subject by email."""

import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from uuid import uuid4

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from email_validator import EmailNotValidError, validate_email
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from sqlalchemy import delete, select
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


class Credentials(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(max_length=254)
    password: SecretStr = Field(min_length=1, max_length=128)


class Registration(Credentials):
    name: str = Field(max_length=80)


def invalid():
    return HTTPException(401, "Invalid email or password.")


def prepare(request, body, registering=False):
    require_origin(request)
    try:
        email = validate_email(
            body.email.strip(), check_deliverability=False
        ).normalized.casefold()
        if len(email) > 254:
            raise EmailNotValidError("Too long")
    except EmailNotValidError:
        if registering:
            raise HTTPException(422, "Enter a valid email address.") from None
        raise invalid() from None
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
            for key, limit in ((f"ip:{client}", 60), (f"email:{email}", 10)):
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
    return email, engine, insert


@router.post("/register", response_model=SessionState, status_code=201)
def register(request: Request, response: Response, body: Registration):
    email, _, insert = prepare(request, body, True)
    name = body.name.strip()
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
            user_id=uid, email=email, name=name, password_hash=encoded
        )
        if not conn.scalar(
            stmt.on_conflict_do_nothing(index_elements=["email"]).returning(
                NativeAccount.user_id
            )
        ):
            raise HTTPException(
                409, "This email is already registered. Sign in instead."
            )

    return issue_session(
        request, response, principal, uid, {"email": email, "name": name}, create
    )


@router.post("/login", response_model=SessionState)
def login(request: Request, response: Response, body: Credentials):
    email, engine, _ = prepare(request, body)
    try:
        with engine.connect() as conn:
            row = (
                conn.execute(select(NativeAccount).where(NativeAccount.email == email))
                .mappings()
                .first()
            )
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
        {"email": email, "name": row["name"]},
    )
