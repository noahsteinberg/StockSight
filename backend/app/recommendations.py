"""Explainable research recommendations. No forecasts, model or provider calls."""

from dataclasses import dataclass
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from math import isfinite
from typing import Literal

from fastapi import HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import and_, func, select
from sqlalchemy.orm import Session, aliased

from app.db import DailyBar, PriceSeries, StockRecord, series_revision
from app.explore import _matches, catalog_latest_session
from app.market import ADJUSTMENT, SOURCE, SOURCE_URL, fixture_snapshot_id, load_bars
from app.patterns import recorded_event
from app.public_snapshot import public_snapshot
from app.research_ideas import IdeaMethod, metric
from app.stock_metadata import company_name, profile_for, symbols_in_sector


class Recommendation(BaseModel):
    symbol: str
    name: str
    sector: str | None
    as_of: date
    calculation_start: date
    series_revision: str
    latest_close: float
    source: str
    source_url: str
    adjustment: str
    momentum_pct: float
    variability_pct: float
    metric_pct: float
    display_metric_pct: float
    reason: str
    profile_match: bool


class Exclusion(BaseModel):
    symbol: str
    reason: Literal[
        "profile_mismatch",
        "stale_history",
        "short_history",
        "invalid_history",
        "recorded_event",
        "unaligned_history",
    ]


class Recommendations(BaseModel):
    calculation_version: Literal["historical-recommendations-v1"] = (
        "historical-recommendations-v1"
    )
    method: IdeaMethod
    scope: Literal["catalog", "comparison"]
    requested_symbols: list[str] = Field(default_factory=list)
    profile_applied: bool
    sectors: list[str]
    latest_session: date | None
    status: Literal["available", "unavailable"] = "unavailable"
    reason: (
        Literal["no_profile_sectors", "no_candidates", "incomplete_comparison"] | None
    ) = "no_candidates"
    matching_count: int = 0
    eligible_count: int = 0
    page: int = 1
    page_size: int = 6
    leading_count: int = 0
    leader_symbols: list[str] = Field(default_factory=list)
    series_revisions: dict[str, str] = Field(default_factory=dict)
    items: list[Recommendation] = Field(default_factory=list)
    exclusions: list[Exclusion] = Field(default_factory=list)


@dataclass
class Series:
    symbol: str
    name: str
    revision: str
    source: str
    source_url: str
    adjustment: str
    bars: list[tuple[date, float, bool]]


def displayed(value: float) -> float:
    """Ties use the displayed 0.01 percentage point, never a hidden decimal."""
    return float(Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def build_recommendations(
    groups, latest, method, sectors, *, symbols=None, private=False, page=1
):
    comparison = symbols is not None
    result = Recommendations(
        method=method,
        scope="comparison" if comparison else "catalog",
        requested_symbols=symbols or [],
        profile_applied=private,
        sectors=sectors,
        latest_session=latest,
        matching_count=len(groups),
        page=page,
        series_revisions={g.symbol: g.revision for g in groups},
    )
    if private and not sectors:
        return result.model_copy(update={"reason": "no_profile_sectors"})
    items, excluded, date_windows = [], [], []
    for group in groups:
        profile = profile_for(group.symbol)
        sector = profile.sector if profile else None
        if sectors and sector not in sectors:
            excluded.append(Exclusion(symbol=group.symbol, reason="profile_mismatch"))
            continue
        bars = group.bars
        reason = None
        if not bars or bars[-1][0] != latest:
            reason = "stale_history"
        elif len(bars) < 21:
            reason = "short_history"
        elif any(not isfinite(b[1]) or b[1] <= 0 for b in bars) or any(
            a[0] >= b[0] for a, b in zip(bars, bars[1:], strict=False)
        ):
            reason = "invalid_history"
        elif any(b[2] for b in bars):
            reason = "recorded_event"
        if reason:
            excluded.append(Exclusion(symbol=group.symbol, reason=reason))
            continue
        closes, events = [b[1] for b in bars], [b[2] for b in bars]
        momentum, variability = (
            metric(closes, events, "momentum"),
            metric(closes, events, "variability"),
        )
        value = momentum if method == "momentum" else variability
        match = private and sector in sectors
        explanation = (
            f"{momentum:+.2f}% price change over 20 stored sessions."
            if method == "momentum"
            else f"{variability:.2f}% daily variability over 20 stored changes."
        )
        if match:
            explanation += f" Matches your saved {sector} interest."
        items.append(
            Recommendation(
                symbol=group.symbol,
                name=company_name(group.symbol, group.name) or group.name,
                sector=sector,
                as_of=bars[-1][0],
                calculation_start=bars[0][0],
                series_revision=group.revision,
                latest_close=closes[-1],
                source=group.source,
                source_url=group.source_url,
                adjustment=group.adjustment,
                momentum_pct=momentum,
                variability_pct=variability,
                metric_pct=value,
                display_metric_pct=displayed(value),
                reason=explanation,
                profile_match=match,
            )
        )
        date_windows.append(tuple(b[0] for b in bars))
    incomplete = comparison and any(e.reason != "profile_mismatch" for e in excluded)
    if comparison and len(set(date_windows)) > 1:
        incomplete = True
        excluded.extend(
            Exclusion(symbol=item.symbol, reason="unaligned_history") for item in items
        )
    items.sort(
        key=lambda i: (
            -i.display_metric_pct if method == "momentum" else i.display_metric_pct,
            i.symbol,
        )
    )
    available = bool(items) and not incomplete
    leaders = (
        [i.symbol for i in items if i.display_metric_pct == items[0].display_metric_pct]
        if available
        else []
    )
    return result.model_copy(
        update={
            "status": "available" if available else "unavailable",
            "reason": None
            if available
            else "incomplete_comparison"
            if incomplete
            else "no_candidates",
            "eligible_count": len(items),
            "leading_count": len(leaders),
            "leader_symbols": leaders,
            "items": items[(page - 1) * 6 : page * 6],
            "exclusions": excluded,
        }
    )


def recommendations(
    engine, query, sectors, method, *, symbols=None, private=False, page=1
):
    def calculate():
        return _recommendations(
            engine, query, sectors, method, symbols=symbols, private=private, page=page
        )

    if private:
        return calculate()
    return public_snapshot(
        engine,
        (
            "recommendations",
            (
                query,
                tuple(sectors),
                method,
                page,
                tuple(symbols) if symbols is not None else None,
            ),
        ),
        calculate,
    )


def _recommendations(
    engine, query, sectors, method, *, symbols=None, private=False, page=1
):
    """One bounded snapshot; compare reads only its selected stocks, not all bars."""
    if private and not sectors:
        return build_recommendations(
            [], None, method, sectors, symbols=symbols, private=True, page=page
        )
    if engine is None:
        if symbols and any(s != "AAPL" for s in symbols):
            raise unsupported([s for s in symbols if s != "AAPL"])
        bars = load_bars()
        groups = [
            Series(
                "AAPL",
                "Apple Inc.",
                fixture_snapshot_id(),
                SOURCE,
                SOURCE_URL,
                ADJUSTMENT,
                [(b.date, b.close, False) for b in bars[-21:]],
            )
        ]
        if query and query not in "AAPL APPLE INC.":
            groups = []
        return build_recommendations(
            groups,
            bars[-1].date,
            method,
            sectors,
            symbols=symbols,
            private=private,
            page=page,
        )
    recent = aliased(DailyBar)
    lower = (
        select(recent.session_date)
        .where(recent.series_id == PriceSeries.id)
        .order_by(recent.session_date.desc())
        .offset(20)
        .limit(1)
        .correlate(PriceSeries)
        .scalar_subquery()
    )
    statement = (
        select(
            PriceSeries,
            StockRecord.name,
            DailyBar.session_date,
            DailyBar.close,
            DailyBar.source_values,
            catalog_latest_session().scalar_subquery().label("latest"),
        )
        .select_from(PriceSeries)
        .join(StockRecord, StockRecord.symbol == PriceSeries.symbol)
        .join(
            DailyBar,
            and_(
                DailyBar.series_id == PriceSeries.id,
                DailyBar.session_date >= func.coalesce(lower, date.min),
            ),
        )
        .order_by(PriceSeries.symbol, DailyBar.session_date)
    )
    if symbols is not None:
        statement = statement.where(PriceSeries.symbol.in_(symbols))
    elif query:
        statement = statement.where(_matches(query))
    if sectors and symbols is None:
        statement = statement.where(
            PriceSeries.symbol.in_(
                [s for sector in sectors for s in symbols_in_sector(sector)]
            )
        )
    with Session(engine) as session:
        rows = session.execute(statement).all()
        latest = rows[0].latest if rows else session.scalar(catalog_latest_session())
        grouped = {}
        for row in rows:
            series = row[0]
            if series.symbol not in grouped:
                grouped[series.symbol] = Series(
                    series.symbol,
                    row[1],
                    series_revision(series),
                    series.source,
                    series.source_url,
                    series.adjustment,
                    [],
                )
            grouped[series.symbol].bars.append(
                (row.session_date, float(row.close), recorded_event(row.source_values))
            )
    if symbols is not None:
        missing = [s for s in symbols if s not in grouped]
        if missing:
            raise unsupported(missing)
    return build_recommendations(
        list(grouped.values()),
        latest,
        method,
        sectors,
        symbols=symbols,
        private=private,
        page=page,
    )


def unsupported(symbols):
    return HTTPException(
        404,
        detail={
            "code": "UNSUPPORTED_SYMBOL",
            "symbols": symbols,
            "message": "A selected stock has no stored history.",
        },
    )
