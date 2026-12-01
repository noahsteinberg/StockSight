"""Bounded public ranking reuse, invalidated by committed series revisions."""

from collections import OrderedDict
from threading import RLock

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import PriceSeries

_entries = OrderedDict()
_lock = RLock()


def public_snapshot(engine, key, calculate):
    if engine is None:
        return calculate()
    # The updater changes updated_at in the same transaction as its bars.
    # A correction can keep the same session date, so dates alone are insufficient.
    with Session(engine) as session:
        revision = tuple(
            session.execute(
                select(
                    PriceSeries.id,
                    PriceSeries.fixture_sha256,
                    PriceSeries.imported_at,
                    PriceSeries.updated_at,
                ).order_by(PriceSeries.id)
            ).all()
        )
    cache_key = (engine, revision, key)
    with _lock:
        if cache_key in _entries:
            _entries.move_to_end(cache_key)
            return _entries[cache_key].model_copy(deep=True)
        result = calculate()
        _entries[cache_key] = result.model_copy(deep=True)
        while len(_entries) > 32:
            _entries.popitem(last=False)
        return result
