"""Private, bounded watchlists."""

from datetime import UTC, date, datetime
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator
from sqlalchemy import Float, cast, delete, func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.exc import SQLAlchemyError

from app.auth import Principal, current_principal
from app.db import (
    DailyBar,
    NativeAccount,
    PriceSeries,
    StockRecord,
    UserIdentity,
    WatchlistEntry,
)
from app.sessions import NATIVE
from app.stock_metadata import company_name

router = APIRouter(tags=["accounts"])
WATCHLIST_LIMIT = 100


def storage_unavailable():
    return HTTPException(
        503,
        detail={
            "code": "ACCOUNT_STORAGE_UNAVAILABLE",
            "message": "Your watchlist is temporarily unavailable. Try again.",
        },
    )


def account_engine(request):
    engine = request.app.state.engine
    if engine is None:
        raise storage_unavailable()
    return engine


class CurrentUser(BaseModel):
    id: str


class Profile(CurrentUser):
    sub: str | None = None
    email: str | None = None
    username: str | None = None
    name: str | None = None
    csrf_token: str | None = None
    expires_at: datetime | None = None


class SavedStock(BaseModel):
    symbol: str
    name: str
    added_at: datetime
    last_close: float | None = None
    as_of: date | None = None
    daily_change_pct: float | None = None

    @field_validator("added_at")
    @classmethod
    def utc_timestamp(cls, value):
        return value.replace(tzinfo=UTC) if value.tzinfo is None else value


class Watchlist(BaseModel):
    items: list[SavedStock]
    limit: int = WATCHLIST_LIMIT


class AddStock(BaseModel):
    model_config = ConfigDict(extra="forbid")
    symbol: str = Field(pattern=r"^[A-Z][A-Z0-9.\^=\-]{0,15}$")

    @field_validator("symbol", mode="before")
    @classmethod
    def normalized_symbol(cls, value):
        return value.strip().upper() if isinstance(value, str) else value


def current_user(
    request: Request, principal: Annotated[Principal, Depends(current_principal)]
) -> CurrentUser:
    if hasattr(request.state, "session"):
        return CurrentUser(id=request.state.session["user_id"])
    engine = account_engine(request)
    try:
        with engine.begin() as connection:
            identity_query = select(UserIdentity.id).where(
                UserIdentity.issuer == principal.issuer,
                UserIdentity.subject == principal.subject,
            )
            identity = connection.scalar(identity_query)
            if identity is None:
                insert = (
                    pg_insert if engine.dialect.name == "postgresql" else sqlite_insert
                )
                connection.execute(
                    insert(UserIdentity)
                    .values(
                        id=str(uuid4()),
                        issuer=principal.issuer,
                        subject=principal.subject,
                        created_at=datetime.now(UTC),
                    )
                    .on_conflict_do_nothing(index_elements=["issuer", "subject"])
                )
                identity = connection.scalar(identity_query)
        return CurrentUser(id=identity)
    except SQLAlchemyError:
        raise storage_unavailable() from None


def saved_query(user_id):
    # Index-backed lookups use the same session ordering for the close and date.
    recent_close = (
        select(DailyBar.close)
        .where(DailyBar.series_id == PriceSeries.id)
        .order_by(DailyBar.session_date.desc())
        .limit(1)
        .correlate(PriceSeries)
    )
    latest = cast(recent_close.scalar_subquery(), Float)
    as_of = recent_close.with_only_columns(DailyBar.session_date).scalar_subquery()
    previous = cast(recent_close.offset(1).scalar_subquery(), Float)
    change = ((latest / func.nullif(previous, 0) - 1) * 100).label("daily_change_pct")
    return (
        select(
            WatchlistEntry.symbol,
            StockRecord.name,
            WatchlistEntry.added_at,
            latest.label("last_close"),
            as_of.label("as_of"),
            change,
        )
        .join(StockRecord, WatchlistEntry.symbol == StockRecord.symbol)
        .outerjoin(PriceSeries, WatchlistEntry.symbol == PriceSeries.symbol)
        .where(WatchlistEntry.user_id == user_id)
    )


def saved_stock(row) -> SavedStock:
    # Prefer the reviewed company name over the importer's ticker placeholder.
    return SavedStock(
        **{**row, "name": company_name(row["symbol"], row["name"]) or row["name"]}
    )


@router.get("/me", response_model=Profile, response_model_exclude_none=True)
def me(request: Request, user: Annotated[CurrentUser, Depends(current_user)]):
    if "authorization" in request.headers:
        return user
    row = request.state.session
    profile = {}
    if row["issuer"] == NATIVE:
        try:
            with account_engine(request).connect() as conn:
                profile = (
                    conn.execute(
                        select(
                            NativeAccount.email,
                            NativeAccount.name,
                            NativeAccount.username,
                        ).where(NativeAccount.user_id == user.id)
                    )
                    .mappings()
                    .one()
                )
        except SQLAlchemyError:
            raise storage_unavailable() from None
    return Profile(
        id=user.id,
        sub=row["subject"],
        csrf_token=row["csrf_token"],
        expires_at=row["expires_at"],
        **profile,
    )


@router.get("/watchlist", response_model=Watchlist)
def list_watchlist(
    request: Request, user: Annotated[CurrentUser, Depends(current_user)]
):
    try:
        with account_engine(request).connect() as connection:
            rows = connection.execute(
                saved_query(user.id)
                .order_by(WatchlistEntry.added_at.desc(), WatchlistEntry.symbol)
                .limit(WATCHLIST_LIMIT)
            ).mappings()
            return Watchlist(items=[saved_stock(row) for row in rows])
    except SQLAlchemyError:
        raise storage_unavailable() from None


@router.post("/watchlist", response_model=SavedStock, status_code=201)
def add_stock(
    payload: AddStock,
    request: Request,
    response: Response,
    user: Annotated[CurrentUser, Depends(current_user)],
):
    engine = account_engine(request)
    try:
        with engine.begin() as connection:
            # Serialize capacity checks and writes per account on PostgreSQL.
            connection.execute(
                select(UserIdentity.id)
                .where(UserIdentity.id == user.id)
                .with_for_update()
            )
            existing = (
                connection.execute(
                    saved_query(user.id).where(WatchlistEntry.symbol == payload.symbol)
                )
                .mappings()
                .first()
            )
            if existing:
                response.status_code = 200
                return saved_stock(existing)
            available = connection.scalar(
                select(PriceSeries.symbol).where(PriceSeries.symbol == payload.symbol)
            )
            if available is None:
                raise HTTPException(
                    404,
                    detail={
                        "code": "UNSUPPORTED_SYMBOL",
                        "message": "Choose a supported stock.",
                    },
                )
            count = connection.scalar(
                select(func.count())
                .select_from(WatchlistEntry)
                .where(WatchlistEntry.user_id == user.id)
            )
            if count >= WATCHLIST_LIMIT:
                raise HTTPException(
                    409,
                    detail={
                        "code": "WATCHLIST_FULL",
                        "message": "Remove a stock before saving another. Limit: 100.",
                    },
                )
            connection.execute(
                WatchlistEntry.__table__.insert().values(
                    user_id=user.id, symbol=payload.symbol, added_at=datetime.now(UTC)
                )
            )
            row = (
                connection.execute(
                    saved_query(user.id).where(WatchlistEntry.symbol == payload.symbol)
                )
                .mappings()
                .one()
            )
            return saved_stock(row)
    except SQLAlchemyError:
        raise storage_unavailable() from None


@router.delete("/watchlist/{symbol}", status_code=204)
def remove_stock(
    symbol: str, request: Request, user: Annotated[CurrentUser, Depends(current_user)]
):
    try:
        symbol = AddStock(symbol=symbol).symbol
    except ValidationError:
        raise HTTPException(
            422, detail={"code": "INVALID_SYMBOL", "message": "Enter a valid ticker."}
        ) from None
    try:
        with account_engine(request).begin() as connection:
            connection.execute(
                delete(WatchlistEntry).where(
                    WatchlistEntry.user_id == user.id, WatchlistEntry.symbol == symbol
                )
            )
        return Response(status_code=204)
    except SQLAlchemyError:
        raise storage_unavailable() from None
