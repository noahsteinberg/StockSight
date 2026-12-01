"""Recommendation rules, fair comparisons, read-only storage and private sectors."""

from datetime import UTC, date, datetime, timedelta
from statistics import stdev

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event, func, insert, select
from test_accounts import account_app as account_app
from test_accounts import accounts_database as accounts_database
from test_accounts import headers
from test_accounts import keys as keys
from test_accounts import token as token
from test_explore import explore_client as explore_client

from app.config import Settings
from app.db import DailyBar, PriceSeries, StockRecord
from app.factory import create_app
from app.recommendations import Series, build_recommendations, displayed

END = date(2026, 11, 25)


def series(symbol, slope=1):
    return Series(
        symbol,
        symbol,
        f"revision-{symbol}",
        "Synthetic test only",
        "https://example.test",
        "test",
        [(END - timedelta(days=20 - i), 100 + slope * i, False) for i in range(21)],
    )


def result(groups, method="momentum", **kwargs):
    return build_recommendations(
        groups, END, method, kwargs.pop("sectors", []), **kwargs
    )


def test_rules_use_observed_values_and_switch_the_leader():
    groups = [series("AAPL"), series("MSFT", 2)]
    momentum = result(groups, symbols=["AAPL", "MSFT"])
    assert momentum.status == "available" and momentum.leader_symbols == ["MSFT"]
    assert momentum.items[0].momentum_pct == pytest.approx(40)
    assert momentum.items[0].latest_close == 140
    assert momentum.items[0].calculation_start == END - timedelta(days=20)
    variability = result(groups, "variability", symbols=["AAPL", "MSFT"])
    assert variability.leader_symbols == ["AAPL"]
    closes = [b[1] for b in groups[0].bars]
    independent = stdev(
        100 * (b / a - 1) for a, b in zip(closes, closes[1:], strict=False)
    )
    assert variability.items[0].variability_pct == pytest.approx(independent)
    assert "probability" not in momentum.model_dump()


def test_ties_use_visible_precision_and_do_not_invent_a_unique_winner():
    groups = [series("MSFT", 0.500004), series("AAPL", 0.500001)]
    body = result(groups, symbols=["MSFT", "AAPL"])
    assert displayed(1.005) == 1.01
    assert body.leading_count == 2 and body.leader_symbols == ["AAPL", "MSFT"]
    assert [i.display_metric_pct for i in body.items] == [10, 10]


@pytest.mark.parametrize("failure", ["short", "stale", "event", "bad", "dates"])
def test_one_bad_candidate_prevents_a_comparison_winner(failure):
    groups = [series("AAPL"), series("MSFT", 2)]
    if failure == "short":
        groups[1].bars = groups[1].bars[1:]
    if failure == "stale":
        groups[1].bars = groups[1].bars[:-1]
    if failure == "event":
        groups[1].bars[5] = (*groups[1].bars[5][:2], True)
    if failure == "bad":
        groups[1].bars[5] = (groups[1].bars[5][0], float("nan"), False)
    if failure == "dates":
        groups[1].bars[0] = (groups[1].bars[0][0] - timedelta(days=1), 100, False)
    body = result(groups, symbols=["AAPL", "MSFT"])
    assert body.status == "unavailable" and body.reason == "incomplete_comparison"
    assert body.leader_symbols == [] and body.leading_count == 0
    assert body.exclusions


def test_profile_filter_is_explicit_and_has_no_silent_fallback():
    groups = [series("AAPL"), series("XOM", 2)]
    selected = result(
        groups,
        sectors=["Information Technology"],
        private=True,
        symbols=["AAPL", "XOM"],
    )
    assert selected.leader_symbols == ["AAPL"]
    assert selected.items[0].profile_match is True
    assert selected.exclusions[0].reason == "profile_mismatch"
    assert "saved Information Technology" in selected.items[0].reason
    empty = result(groups, sectors=["Utilities"], private=True)
    assert empty.status == "unavailable" and empty.items == []
    assert result(groups, private=True).reason == "no_profile_sectors"


def test_pagination_does_not_rerank_only_the_visible_page():
    groups = [series(f"T{i}", i / 5) for i in range(15)]
    first, second = result(groups), result(groups, page=2)
    assert len(first.items) == len(second.items) == 6
    assert first.eligible_count == second.eligible_count == 15
    assert first.leader_symbols == second.leader_symbols == ["T14"]
    assert set(i.symbol for i in first.items).isdisjoint(i.symbol for i in second.items)
    assert result(groups, page=4).items == []


def test_declining_stock_can_be_relative_leader_without_a_buy_claim():
    body = result([series("AAPL", -1), series("MSFT", -2)], symbols=["AAPL", "MSFT"])
    assert body.items[0].momentum_pct == pytest.approx(-20)
    assert body.leader_symbols == ["AAPL"]
    assert "buy" not in body.items[0].reason.lower()


def test_fixture_http_errors_and_price_revision_anchor():
    with TestClient(create_app(Settings(_env_file=None, database_url=None))) as client:
        body = client.get("/api/recommendations").json()
        history = client.get("/api/stocks/AAPL/prices").json()
        assert body["status"] == "available" and body["leader_symbols"] == ["AAPL"]
        assert body["items"][0]["series_revision"] == history["snapshot_id"]
        assert body["items"][0]["as_of"] == history["as_of"]
        for query in ("method=bad", "page=0", "symbols=AAPL", "symbols=A,B,C,D,E"):
            assert client.get(f"/api/recommendations?{query}").status_code == 422
        assert client.get("/api/recommendations?symbols=AAPL,MSFT").status_code == 404
        assert client.get("/api/me/recommendations").status_code == 401


def test_bounded_snapshot_reads_and_reuse_without_writes(explore_client):
    engine = explore_client.app.state.engine
    groups = [series("META"), series("NVDA", 2)]
    with engine.begin() as connection:
        for group in groups:
            connection.execute(
                insert(StockRecord).values(
                    symbol=group.symbol,
                    name=group.symbol,
                    exchange="TEST",
                    currency="USD",
                )
            )
            connection.execute(
                insert(PriceSeries).values(
                    id=f"rec-{group.symbol}",
                    symbol=group.symbol,
                    source="test",
                    source_url="https://example.test",
                    mode="historical_snapshot",
                    adjustment="test",
                    fixture_sha256="b" * 64,
                    imported_at=datetime(2026, 1, 1, tzinfo=UTC),
                )
            )
            connection.execute(
                insert(DailyBar),
                [
                    dict(
                        series_id=f"rec-{group.symbol}",
                        session_date=d,
                        open=c,
                        high=c,
                        low=c,
                        close=c,
                        volume=1,
                    )
                    for d, c, _ in group.bars
                ],
            )
        before = connection.scalar(select(func.count()).select_from(DailyBar))
    statements = []

    def capture(conn, cursor, statement, parameters, context, many):
        statements.append(statement)

    event.listen(engine, "before_cursor_execute", capture)
    try:
        response = explore_client.get("/api/recommendations?symbols=META,NVDA")
        first_count = len(statements)
        repeated = explore_client.get("/api/recommendations?symbols=META,NVDA")
        assert repeated.json() == response.json()
        assert len(statements) == first_count + 1  # revision check only
        assert "daily_bars" not in statements[-1]
    finally:
        event.remove(engine, "before_cursor_execute", capture)
    assert response.status_code == 200
    body = response.json()
    assert body["leader_symbols"] == ["NVDA"] and body["matching_count"] == 2
    assert first_count == 2 and all(s.lstrip().startswith("SELECT") for s in statements)
    chart = explore_client.get("/api/compare?symbols=META,NVDA").json()
    assert body["series_revisions"] == {
        s["symbol"]: s["series_revision"] for s in chart["stocks"]
    }
    with engine.connect() as connection:
        assert connection.scalar(select(func.count()).select_from(DailyBar)) == before


def test_private_sector_matching_cannot_read_another_account(account_app, token):
    with TestClient(account_app) as client:
        alice, bob = headers(token()), headers(token("auth0|bob"))
        assert (
            client.put(
                "/api/me/preferences",
                headers=alice,
                json={"sectors": ["Information Technology"]},
            ).status_code
            == 200
        )
        assert (
            client.put(
                "/api/me/preferences", headers=bob, json={"sectors": ["Energy"]}
            ).status_code
            == 200
        )
        a = client.get("/api/me/recommendations", headers=alice).json()
        b = client.get(
            "/api/me/recommendations?user_id=auth0%7Calice", headers=bob
        ).json()
        assert (
            a["leader_symbols"] == ["AAPL"] and a["items"][0]["profile_match"] is True
        )
        assert b["leader_symbols"] == [] and b["sectors"] == ["Energy"]
        client.delete("/api/me/preferences", headers=bob)
        reset = client.get("/api/me/recommendations", headers=bob).json()
        assert reset["reason"] == "no_profile_sectors" and reset["items"] == []


def test_storage_failure_is_sanitized(tmp_path):
    client = TestClient(
        create_app(
            Settings(
                _env_file=None, database_url=f"sqlite:///{tmp_path / 'empty.sqlite'}"
            )
        )
    )
    response = client.get("/api/recommendations")
    assert (
        response.status_code == 503
        and response.json()["detail"]["code"] == "DATA_UNAVAILABLE"
    )
