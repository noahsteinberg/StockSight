# Explainable stock recommendations

Parth approved full implementation and GitHub publication on November 29, 2026,
after reviewing Noah's request and the proposed comparison layout. Built on
Noah's PR #28 head `3cd2bc6`, this preserves Research ideas and Analysis patterns.
Merge/deployment still require release approval. No model training, provider,
dependency, schema change or ingestion is part of the increment.

## User experience

Recommendations is a sidebar destination with search, sector filters, six-item
pages, watchlist/Compare actions, stored price/date, source and 5/21-session
example links. Users choose stronger recent momentum or smaller historical
swings. An explicit Use my saved sectors checkbox personalizes the candidates;
an empty profile/no match stays empty, rather than silently showing all stocks.

The existing Compare page adds a top-pick panel and compact metric table above
its unchanged indexed chart. It considers the selected 2–4 stocks. Equal displayed
scores are joint leaders. If only one stock matches the profile, the UI says so.
Any stale/short/invalid/event history among the in-scope stocks, or different
21-date windows, prevents a winner. A negative momentum leader is explicitly a
relative result; the UI warns when all eligible comparison momentum is nonpositive.

Following Parth’s November 29 visual review, Predictions is restored as the
sidebar page for historical analysis. All 5/21-session candidate links open it
with the selected ticker and horizon. Analysis also provides direct links; its
existing expandable results and old deep links remain supported. Performance
opens Methodology. The backend unavailable-model contract and offline research
evidence remain intact. Recommendation metrics and profile rules are unchanged.

## Rules and limitations

Version `historical-recommendations-v1` reuses Research ideas' metric function:

- Momentum: `100 × (last close / first close - 1)` over 20 stored sessions;
  higher first.
- Variability: sample standard deviation (ddof=1) of 20 daily percentage close
  changes; lower first.

Both need 21 positive valid closes through the newest stored date, with recorded
split/distribution windows excluded. No observations are filled forward. Source
adjustment limitations remain; changes exclude dividends. Stored sessions do not
necessarily mean consecutive exchange sessions. Ranking uses 0.01 percentage
point precision, half-up; tied values use ticker order for stable presentation.
Pagination slices the full ranking, not a separate ranking of each visible page.

Top means first by the chosen historical rule, not best future investment,
valuation, confidence, suitability or probability of profit. The negative/weak
pattern diagnostic did not approve analogue outcomes for prediction; their
median is not used as a forecasting score here. This is a rules-based research
recommendation, not a trained AI model or an instruction to buy/sell/hold. No
holdings are collected and no trades are placed. No paid LLM key is required.

Saved sectors are the only profile input used. Purpose and weeks/months/years
settings do not feed a forecast. The 5/21-session examples and chart range are
independent of the 20-session ranking window, explained in the UI.

## API, consistency and ownership

Public `GET /api/recommendations` accepts method (`momentum` default or
`variability`), page (1–1000), query (up to 40 characters), a GICS sector, and
optional comma-separated symbols (2–4 distinct supported tickers).
`GET /api/me/recommendations` accepts method/page/query/symbols and derives
sectors from the authenticated owner using existing JWT/cookie authorization.
URL identities do not select another account. Private results stay out of
browser storage and are keyed/cancelled by owner and profile revision.

Responses include method/scope, requested stocks, profile/sector context, cutoff,
counts/page, leaders, per-series revisions, ranked items and explicit exclusions.
Items contain both metrics, the selected raw/displayed metric, dated close,
source/adjustment, profile reason and calculation start. Unavailable reasons are
`no_profile_sectors`, `no_candidates`, `incomplete_comparison`. Invalid inputs
return 422, unsupported selected stocks 404, storage failure sanitized 503.
Explicit demo mode serves AAPL only; database failure never falls back to it.

One bounded joined SELECT reads at most 21 bars per candidate with metadata and
cutoff. Private preferences are read through account authorization. No provider
call or market write occurs. The adapter validates dates/prices, ranking/ties,
identity, coverage and revisions. Compare withholds recommendations if their
revisions disagree with its chart and offers a joint refresh.

## Verification and release

Local backend: 226 passed, 3 skipped, including 14 new rule/tie/fairness, private
isolation/reset, HTTP, bounded-read and no-write cases. Ruff lint/format pass.
Eight Node contract/navigation tests, frontend lint/build pass. The pre-existing
large-bundle warning remains. Browser cases cover ranking, ties, retry/revision
recovery, historical links, search, phone layout, legacy routes and two accounts.
Review latest PR CI for Chromium/PostgreSQL evidence; local Playwright's browser
is unavailable on this Mac. Real hosted Auth0 acceptance remains in issue #29.

Read-only live-data acceptance covered all 494 stocks under both methods, all 83
pages each, and 248 small-group comparison requests with revision agreement.
Both methods had 494 eligible stocks through November 27; there were no errors
or unavailable comparisons. This is coverage, not investment accuracy or testing
every possible stock combination. Reports stay outside Git.

Repeat against a running feature backend:
`node scripts/check-recommendation-coverage.mjs http://127.0.0.1:8000 /private/tmp/recommendations.json`.
Return the local UI and PR for Noah's review. Do not merge/deploy as part of this
task. Updating this educational scope does not complete the original predictive
MVP; course/rubric agreement and hosted acceptance remain explicit team tasks.


## Public result reuse

Public recommendation and research-idea responses use a process-local cache
bounded to 32 entries. Each lookup reads series identifiers, fingerprints and
import/update timestamps. The incremental writer commits its updated timestamp
with its bars, so appended sessions and corrected closes invalidate reuse on
the next request. Method, filters, selected symbols and page are part of the
key. Errors are never inserted. Private saved-sector responses bypass this
cache and retain owner-scoped request handling. A server restart or eviction
requires a fresh calculation. This cache is an optimization of stored reads;
no materialized ranking table or daily warm-up job is required.
