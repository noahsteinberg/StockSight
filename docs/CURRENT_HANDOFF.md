# StockSight current handoff

## Daily refresh correction repair

The December 14 maintenance branch adds bounded, repeat-download-confirmed
recent OHLC corrections with audit/restore, and marks delisted AES and TECH
inactive in the updater. Read [DAILY_REFRESH.md](DAILY_REFRESH.md). This is
separate from the submitted application commit; verify deployment, scheduled
workflow results and every active series' final cutoff before claiming success.

## December 14 account dialog QA

Gavin approved one account card, separate direct-link and in-page backdrops,
and release after checks. Navigating away dismisses the dialog, including
when opening password recovery. Compact layouts reserve space for Close
and keep the alternate sign-in options accessible. No schema changes.

Local lint, nine unit tests, production build and 65 Playwright checks passed
across Chrome, Edge and WebKit. Checked guest pages at 320, 390 and 1366 px.
Regression coverage lives in frontend/e2e/embedded.spec.js.

## December 14 username signup and account links

Gavin approved username signup with optional email, continued email login,
hosted legacy sign-in, and replacing the old embedded login and signup links.
The database owner reported applying 0009 on Supabase. Do not rerun it.
The Alembic migration matches the SQL in PR #40. Existing display names
remain independent of usernames. Native self-service recovery is unavailable.

Local checks passed for 51 backend cases with two skips, nine unit tests,
47 browser cases across Chrome, WebKit and Edge, lint and the frontend build.
Browser checks used a disposable SQLite database and simulated provider
identities. The build retained its bundle-size warning. Production and CI
results are tracked separately in the release PR.

## December 14 native email accounts

Gavin approved Option A. Use the header dialog for new accounts. Google
and existing Auth0 identities retain their watchlists through hosted sign-in.
The original embedded Auth0 routes remain for direct links and may still
encounter the Safari verifier failure. Native accounts use same-origin requests.
See [Accounts](ACCOUNTS.md) for endpoint, rate-limit and recovery details.

Local review only. Install backend dependencies and apply 0008_native_accounts
before rollout. No production migration, push or deployment has been performed.
Test a disposable PostgreSQL database and verify production proxy client IP
handling before rollout. Verify hosted login on actual iPhone Safari.

Local checks passed for 54 backend tests with two skips, nine frontend
unit tests, Ruff, ESLint and the production build. Playwright passed 39
Chrome cases plus both native tests in Edge and WebKit (43 total). These
used SQLite with the real native API and simulated provider identities.
Vite logged iframe errors during browser checks and the build retained the
large bundle warning. Offline PostgreSQL migration SQL generated successfully.
Docker was offline, so PostgreSQL permissions were not exercised.

## December 5 account flow review

The review started at `1f1d96c`, which includes the earlier duplicate-username
fix. Login now labels the identifier as username or email, rejects empty
trimmed identifiers locally, and gives credential and MFA errors actionable
messages. Signup distinguishes service failures from credential problems.
Signup and reset offer hosted Auth0 when the provider requires verification.
Signup explains optional recovery email, and reset explains what to do
without one. The hosted paths keep the existing connection and PKCE flow.
Lint, the production build, nine unit tests, and all 37 account browser
cases passed their assertions using simulated Auth0 responses and test
identities. The Windows runner stalled during cleanup after those cases.

## December 5 signup rejection messages

The signup form asks users to choose a different username or log in when
Auth0 rejects registration. It says the username is taken when Auth0
explicitly confirms the duplicate and directs email-related rejections to
the email field. Lint, the production build, nine unit tests, and three
browser cases with mocked Auth0 responses passed locally.

## December 5 class demo password guidance

Signup errors now suggest a longer passphrase and explain common-password and
personal-information rejections separately. Sign-in uses the usual credentials
message for an invalid password. The [account guide](ACCOUNTS.md#class-demo-password-policy)
records the separate Auth0 connection change and the hosted acceptance check.
PR #35 merged after frontend, backend, and browser CI passed. The separate
Auth0 connection update lowered the minimum from 15 to eight characters for
the demo. The saved policy was reopened and its dashboard tester accepted
eight lowercase letters. A hosted signup with a new account was not performed.

## December 3 approved wide-screen header alignment

The supervising user approved keeping the application masthead anchored to
consistent responsive viewport margins instead of centering it inside the
shared 1,392px content cap. The StockSight/UConn brand and account actions now
remain 16–48px from the viewport edges as desktop width changes. The existing
phone-specific 10px rule at 360px and below remains unchanged. This is a CSS-only
layout correction; authentication behavior, navigation and page content are
unchanged. Password guidance remains unchanged because the exact Auth0 database
connection policy is not available in the repository and must not be guessed.
Frontend lint and the production build passed. The build retained its existing
large-chunk warning. The required environment check passed using the compatible
environment from the PR #28 review worktree. The explicit AAPL fixture preview
is running at `http://127.0.0.1:5173`; the page returned HTTP 200 and its proxied
`/api/ready` reported `status: ok`, `storage: fixture`. This preview does not
exercise PostgreSQL, the full stock catalog or real account behavior.
During preview review, the supervising user requested moving only the UConn
wordmark down by 1px for better optical alignment with the adjacent divider.
No other masthead dimensions or behavior changed.

## December 1 iPhone menu-link tap correction

After PR #32 deployed, the supervising user confirmed that holding a portrait
menu link shows its valid destination, but a normal tap closes the menu without
navigating in both Safari and Chrome on iPhone. The menu now ignores a blur with
no related focus target, which iPhone WebKit can emit during a tap. Explicit
outside focus, outside pointer taps, Escape, successful hash navigation and
breakpoint changes retain their existing close behavior. The focused mobile
navigation test covers the null-related-target event before link activation.

## December 1 iPhone portrait-menu compatibility

The supervising user reported that the hamburger menu opens on an iPhone but
its destination links do not navigate in either Safari or Chrome. Desktop and
Chromium touch emulation navigate correctly. The mobile-menu effect now uses
the legacy MediaQueryList listener API when `addEventListener` is unavailable,
while retaining the existing path for modern browsers. This is a compatibility
fallback only; routes, layout and desktop behavior are unchanged. Publication
is awaiting the focused navigation check and pull-request review.

## December 1 scroll-regression measurement follow-up

The PR #31 release and production checks passed. Final release commit 50d972a
passed frontend, backend and browser CI. An earlier merge-commit run reported
7px movement in the Research ideas regression before its delayed pagination
response was released. The test now waits for font layout and Playwright's
button actionability scroll before recording the baseline. The threshold is
unchanged. Three consecutive focused runs passed. This follow-up changes test
setup and documentation only; application source is unchanged.

## December 1 PR #31 production release

The supervising user approved the preview, publication, merge after passing
checks and deployment. Published the local stock-picker correction and stale
account assertion fix as dd952e1. Both push and PR workflows passed frontend,
backend, 88 public browser cases and 31 account/embedded/preferences cases.
PR #31 merged as 4ce328e.

Vercel deployment dpl_GZBqVxickc1PS4uCGXwcJP3wwYi7 reached READY and assigned
stocksight-rose.vercel.app to the merge. Production smoke passed frontend/API
delivery, database readiness, AAPL price/indicator agreement and guest/private
boundaries. Latest stored session observed was November 27.

Production Chromium verified six redesigned recommendation cards, the disabled
current-stock View patterns action, ACN-to-MSFT submission retaining 21 sessions,
the keyboard chart readout and Enter pinning, and Compare's verdict below the
chart. Historical patterns and Explore fit at 390/320px. No uncaught page errors
were observed. These checks used public data; real two-account hosted Auth0
acceptance remains separate from the isolated CI account evidence.

The preview at port 5181 uses a dated local copy of 494 stocks with up to 504
sessions each. Its latest prices and daily changes matched production across
all 494 tickers during the preview review. Full Max history and historical
matches can differ from production's longer histories. No migration, dependency,
API or stored-data changes were included in PR #31. Audit issue #30 remains an
optional suggestions backlog assigned to Vlad, with its other proposals deferred.

This documentation follow-up records release evidence. Application source
matches the verified merge.

## December 1 PR #31 release authorization

The supervising user reviewed the preview and authorized publishing the local
account assertion correction and View patterns behavior, merging after fresh
CI passes and verifying production. Existing account test evidence is 31/31;
the stock-picker browser cases, lint and build passed. Release is in progress.

## December 1 approved stock-picker button behavior

The supervising user approved renaming the Historical patterns submit action
to "View patterns" and enabling it only for a different valid ticker. Empty,
invalid and same-symbol inputs (including case/whitespace variants) disable it.
Submitting the current symbol with Enter leaves the route alone. Selecting
an autocomplete suggestion still opens it immediately and preserves the horizon.

Verified live preview ACN to MSFT at 21 sessions, with disabled state restored
after navigation. Lint/build and both predictions browser cases passed,
including the updated picker-state checks and existing autocomplete path.
Committed locally on review/pr31-local for preview at port 5181.

## December 1 PR #31 local account-test correction and data check

Updated the stale preferences assertion from "Profile match" to the approved
"Your sectors" card label. The full isolated account/embedded/preferences
browser suite passed 31/31 locally. This correction is committed locally;
the published PR checks still refer to the earlier head.

Compared all 494 preview stocks with production using Explore pagination.
Latest stored dates, closes and daily-change values agreed for every symbol.
Both stores ended November 27. The preview has at most 504 sessions per stock,
so historical-match examples and Max history can differ from production's
longer histories. The preview UI is the current PR #31 source. The latest
scheduled refresh run visible on GitHub was November 28, successful.

## December 1 local review preview of PR #31

Checked out PR #31 head 0c44a9d on review/pr31-local. Preview is running at
http://127.0.0.1:5181 with the unchanged backend on 8007 and the existing
494-stock public SQLite snapshot through November 27 (up to 504 sessions).
This is a dated review copy. Account actions are outside this preview evidence.

GitHub frontend/backend checks passed. Both browser CI jobs failed in the
account suite: preferences.spec.js:114 still expects "Profile match" while the
new card renders "Your sectors". The inspected PR job passed all 88 public
browser tests and 30 account tests, with this one failure. Update the assertion
to the approved label and rerun the full account suite before merge.

Local Chromium reached Recommendations, Explore, ACN Historical patterns and
two-stock Compare. The interactive chart was focusable and accepted ArrowRight.
At 390px there was no horizontal overflow on the patterns page and no uncaught
page errors. Application source, PR and production were not changed by this
preview task. The local documentation commit records the current review state.

## December 1 readability increment (branch ux/readability-and-patterns-chart, not merged)

Vlad approved these issue #30 items in chat: fix the Watchlist "Saved (UTC)"
header; rename the Predictions navigation label and page title to "Historical
patterns" with a distinct clock icon (route stays `#/predictions`); fix the
Analysis market-quote footer that said the chart was "below"; move Compare's
recommendation panel below the comparison chart. He declined removing Explore's
Research ideas and changing the TradingView box.

He also asked for more readable recommendation cards (Recommendations and
Explore research ideas) and an interactive historical-pattern chart with less
small text. Both lists now share `IdeaCard.jsx`: rank chip, large ticker, one
coloured headline metric, footer actions; the per-card source line became one
"Prices:" line under the grid. `PatternChart.jsx` replaces the inline chart:
labelled axes, hover/tap/keyboard readout of one period beside the median,
middle half and full range at that session, click or Enter to pin a period.
The explorer now leads with one sentence and three stat tiles; setup details
and source moved into "How matching works".

Evidence (local, demo fixture via Playwright): lint clean, unit 9/9, default
e2e 88/88 including a new chart hover/keyboard test. Visual check in Chromium
against the local PostgreSQL copy at 1440x900 and 390x844. Not pushed, not
deployed; awaiting Vlad's review before any PR.

## November 30 production release of PR #28

The supervising user authorized publishing, merging after checks and verifying
deployment. All local review fixes were published as 9ae6397 with a source tree
identical to the reviewed local files. Both PR-head workflows passed frontend,
backend and full public/account browser checks. PR #28 merged as 537f717.

Vercel production deployment dpl_4QAZAYy2G34QtLuyPGuRKTZDWxyZ reached READY and
assigned stocksight-rose.vercel.app to that merge. Read-only production smoke
passed frontend delivery, database readiness, price/indicator revision agreement,
guest session behavior and private-route rejection.

Production coverage passed all 494 stocks under both ranking methods across
83 pages each, plus 248 grouped comparisons with chart/recommendation revision
agreement. No errors or unavailable comparisons. The latest stored session was
November 27. Patterns for AAPL/MSFT/ACN/BRK-B/ABNB/ZTS passed frontend validation
at both horizons with date/revision agreement against their prices.

Production Chromium verified Methodology's two columns and 8px title/subtitle
gap, Financials recommendation pagination with zero scroll movement, ACN's
plain-language historical summary and two-stock Compare. Financials results
fit at 390/320px. No uncaught page errors were observed. The two-account hosted
Auth0 walkthrough remains outstanding; CI account checks use isolated identities.
Local preview remains a dated public-data copy on port 5177, with up to 504
sessions per stock. No data migration or hosted-data write was part of release.

This documentation-only follow-up records release evidence. Application source
matches the verified PR merge.

## November 30 authorized release preparation

The user authorized publishing all local fixes to PR #28, merging after checks
pass, and verifying production. Tightened the Methodology title-to-introduction
gap and added space below the introduction. Release verification is in progress.

## November 30 Research ideas pagination

Applied the recommendation pagination behavior to Research ideas. Settled cards
remain visible only for the same filters, ranking method, account and retry
attempt while a new page loads. The panel retains its minimum height and opts
out of scroll anchoring. Pending pagination disables Next/Previous. Changing
filters or method resets the page and reserved height.
Three Research ideas browser tests passed, including delayed loading and stable
scroll through the short final page. Frontend lint and production build passed.

## November 30 recommendation pagination scroll fix

Next/Previous retain settled cards only for the same filters and account while
the next page loads. The panel keeps its prior minimum height during pagination
and disables browser scroll anchoring within its results, preventing both
loading collapse and shorter-page jumps. Controls show the settled page and
disable paging while pending. Changing filters clears the reserved height.
A delayed-response Chromium regression verifies stable scroll during loading
and after replacement. The five existing recommendation cases passed, and the
new regression passed after its fixture setup correction. Lint/build passed.

## November 30 Methodology layout clarification

The user requested two columns with independently stacked cards to remove
the row gaps caused by unequal card heights. Methodology now uses two CSS
columns on desktop and one on phones. Rank labels name recent momentum or
smaller historical swings. Methodology explicitly explains both formulas,
ordering, opt-in saved sectors, stored-data revision invalidation and when an
open page fetches updates. The local review copy remains a dated snapshot.

## November 30 user walkthrough improvements

The user requested faster Explore ideas, compact recommendation cards, aligned
sector/search filters, clear ranks, Methodology repairs and an understandable
stock-specific historical summary. Analysis now links to the single full
historical-pattern page. Legacy expanded-Analysis links redirect there.
Recommendation cards show bold top labels and numbered positions for the
selected rule. Methodology uses one reading column with matching, ranking and
preference effects explained.

Public ranking reuse is bounded and keyed to series revisions plus request
filters. Private requests bypass it. A new repeat-request test verifies that a
cache hit reads only revisions; the normal-writer regression verifies that
updated prices invalidate the old ranking. Local real-data Research ideas
timings were 0.868/0.017 seconds (first/repeat momentum) and 0.583/0.041 seconds
(variability). These are local SQLite timings, not hosted latency evidence.

The plain-language summary is rendered directly from returned stock metrics,
matched counts, median and quartiles. It states what occurred in selected past
examples and explains how to use the spread. Saved sectors remain opt-in;
default chart range and browser indicator defaults apply in their existing
views. Purpose and research horizon remain clearly labeled future settings.
Five private-preference browser regressions passed. Chromium verified the
Financials filter and cards at 1440/768/390/320 pixels and Methodology at phone
width without horizontal page overflow. Preview remains on port 5177. Backend pytest passed 227 with three skips; Ruff, frontend lint and production build passed. Eleven focused pattern/recommendation browser cases and five account-preference cases passed. The broader page/navigation run passed its 19 other cases; its missing setup in a rewritten pattern test was corrected and that group passed on rerun. Existing bundle-size and third-party iframe warnings remain.

## November 30 approved historical-patterns and recommendations fixes

The supervising user chose **Historical patterns for [ticker]** for the results
heading. Predictions remains in navigation. The tab title follows the ticker.
Recommendations retains the applied method, search, sector selection and page
in the current history entry. Browser Back restores the shortlist. Saved-sector
links carry only the opt-in flag. A guest can explicitly return to public
results. Refresh rankings reads the current stored closes again.

Compare validates that every named leader belongs to the displayed comparison.
Explore, ideas and recommendations now share the indexed per-series latest-date
lookup. SQLite's query plan used the composite bar index for the cutoff and the
21-close window. Production PostgreSQL timings are still outstanding.

The review preview at http://127.0.0.1:5177 uses the feature code and a separate
SQLite copy of public production OHLCV and recorded split events, capped at 504
sessions per stock. The source price and comparison revisions agreed during
copying. It covers 494 stocks through November 27. Port 5173 is the AAPL demo.
Local data and reports live under ignored .local-data. The GitHub Action updates
the production store; the review copy is a dated snapshot. The latest scheduled
run checked was [November 28](https://github.com/noahsteinberg/StockSight/actions/runs/46160416885).

Both recommendation methods returned all 494 stocks exactly once across 83
pages each. All 248 grouped comparisons agreed with the chart revisions. Both
pattern windows passed for every stock (988 available, zero errors). The
ranking sweep initially timed out while the full pattern sweep was also
running on this machine; the complete independent sweep passed. A 390px
Chromium run on real MSFT prices verified refresh, the 21-session graph, Back
and a two-stock verdict with no uncaught page errors or horizontal overflow.

Local verification passed frontend lint and build, nine Node tests, and 21 focused public browser tests. Backend pytest on the declared Python 3.12 runtime passed 227 tests with three skips. The build retains its bundle-size warning, and the public browser suite logged intermittent third-party iframe messages.

A new TestClient regression applies the normal incremental writer to disposable
data and verifies the changed momentum, cutoff and shared price/pattern revision
on the next request. The recommendation adapter regression rejects an unselected
joint winner. Five preference browser tests using isolated identities passed,
including account switching. The real hosted two-account walkthrough and fresh
CI on the local fixes remain release checks. Rankings and matched paths use
observed prices; the existing development evaluation does not support a claim
of predictive accuracy.

## November 30 local review of PR #28

Reviewed candidate 231d32c against main 8237d79 and the merged #26 release.
All six GitHub checks on the candidate succeeded. The local review used the
explicit AAPL fixture and Python 3.13 as in CI. Backend pytest passed 226 with
three skips after creating the pytest cache parent. Frontend lint, production
build and all eight adapter/navigation unit tests passed. Chrome reached the
five-session historical results from Recommendations. Both 5173 and its
proxied readiness endpoint answered, and the 21-session endpoint returned 12
matches. Hosted two-account acceptance and production-sized database latency
remain open. Local preview uses ports 5173/8000 in the separate review worktree.

Before release, address these findings:

- Compare's adapter accepts an extra leader absent from the selected stocks.
  With AAPL/MSFT inputs it accepted MSFT/NVDA as joint leaders in a deliberately
  inconsistent response. Validate the complete leader set for comparisons and
  add that regression to the adapter tests.
- Chrome Back from a five-session AAPL example reset the applied AAPL query
  and variability method to an empty query and momentum. Preserve the
  recommendation method, applied filters and page across stock navigation.
- Both new ranking queries calculate the global maximum date over daily_bars.
  The declared index starts with series_id. Check the production-sized
  PostgreSQL plan and timings, including a two-stock comparison, against
  Explore's existing indexed latest-date-per-series lookup.
- CI exercises Python 3.13 while backend/pyproject.toml declares only 3.12.
  Include the supported runtime in verification.

Review findings only. Product changes require approval. No merge or deployment.

## November 29 follow-up: restore Predictions and fix clipped text

Parth explicitly requested Predictions back as the home for historical analysis,
with 5/21-session hyperlinks, while keeping recommendations unchanged. This
approval supersedes the model-page redirect choice in the preceding increment.

Predictions is again in the sidebar and hosts the existing Historical Pattern
Explorer, graphs, examples, stock picker and shareable stock/horizon URLs.
Recommendation/Research ideas links now open `#/predictions?symbol=...&horizon=5`
or `21`. Analysis has direct 5/21-session links; its existing expandable results
and legacy `analysis?...&patterns=1` links remain supported with their original
chart revision guards. Performance still redirects to Methodology. No forecast
model or recommendation calculation changed.

Fixed missing inner padding on recommendation panels, made method controls fit
the selected text, and wrapped long company/source/link text. Tables retain their
own horizontal scrolling on phones. Added browser regressions for Predictions,
reload, unsupported-stock recovery and panel/text fit at 320/768/1440 pixels.
Frontend lint, eight Node tests and production build passed locally. The updated
85-case public browser suite and account regressions run in PR CI; local
Playwright is unavailable on this Mac. Review the latest PR checks for results.
No backend, schema, data, provider or dependency changes. Publish this correction
on PR #28 for Noah; main and production stay unchanged pending review.

## November 29: approved recommendations and Compare top pick

Parth authorized full implementation and GitHub publication following Noah's
request. Built on Noah's `3cd2bc6`, this adds a Recommendations page and a top-pick
panel on the existing Compare page, preserving Research ideas and Analysis's
5/21-session examples. Users choose momentum or smaller historical swings,
optionally apply their own saved sectors, and inspect dated metrics/prices and
sources. Ties are explicit; incomplete or misaligned data has no winner.

Empty model screens redirect to Recommendations/Methodology; legacy horizon
links still open Analysis. The backend model remains unavailable. No trained AI,
forecast accuracy or buy/sell suitability is claimed. No model fitting, provider,
schema, dependency or ingestion changes are included. Merge/deploy need review.

Local checks: backend 226 passed/3 skipped; eight Node tests, frontend lint/build,
backend Ruff passed. Live-data acceptance passed all 494 stocks and all 83 pages
per method, plus 248 comparison requests with revision agreement; no errors or
unavailable comparisons, through November 27. Browser/profile regression cases
are in PR CI. See [RECOMMENDATIONS.md](RECOMMENDATIONS.md) for exact rules and limits.

Preview: `http://127.0.0.1:5188/#/compare?symbols=AAPL,MSFT` and
`http://127.0.0.1:5188/#/recommendations`. Update PR #28 for Noah; keep main and
production unchanged. Earlier page-scope proposals below are superseded.

## Active continuation and final-stage scope

Read [FINAL_STAGE_HANDOFF.md](FINAL_STAGE_HANDOFF.md) for the remaining release,
acceptance, recommendation/preferences and conditional ML-serving work.
[Issue #29](https://github.com/noahsteinberg/StockSight/issues/29) replaces #27
and carries its unfinished tasks. The six checks passed on PR #28 head fc508f0;
this documentation update creates a newer head requiring its own CI result.
PR #28 still awaits Noah's release approval; no merge, deployment, migration or
new training was performed during this final-stage audit.

Earlier checkpoints below are chronological history. Their proposed page flows
and pending tasks are superseded by the latest sections and final-stage plan.

## Explore review polish

Noah requested the original search-and-stock-list grouping, five stock rows
per page, and Research ideas below the list. Research ideas now uses the
existing dropdown styles and inherited IBM Plex typography, with six candidates
per page, Previous/Next controls and a metric-specific rank for each candidate.
Coverage text describes the visible range and total candidate count.
Open model status selects a stock and scrolls to its availability panel.
These changes are on PR #28 for review and await merge before production.

## Research ideas and Analysis patterns — approved follow-up

Noah approved the two-stage plan after reviewing Parth's #28. The review branch
now adds Research ideas below the full Explore list. Guests can search all
494 stocks, filter sectors and choose recent 20-session momentum or lower
20-change historical variability. Six suggestions follow those filters.
Signed-in users can apply their saved sectors. Every suggestion explains its
metric and links to Analysis, watchlist and Compare.

Historical patterns live in an expandable section below Analysis's chart.
They default to 21 stored sessions, also offer 5, and retain the selection
in the URL. Old Predictions links containing a horizon redirect to Analysis
with patterns open. Predictions is available through the research-signal link
and shows the unavailable model status. The sidebar has no empty model page.
Search suggestions are no longer clipped. The match table includes standardized
distance, and short-history/event states explain why results are unavailable.
Current pattern results are hidden during historical replay.
Both the visible chart revision and the independent recent-price check must
agree with the patterns. A mismatch offers a joint chart/pattern refresh.

The offline ranking diagnostic is complete. It evaluated 26,211 stock/date rows
over 58 monthly cutoffs in 2014–2018, loaded no 2019+ observations, and passed
application/scorer parity checks. Pattern rank IC was 0.02286 and the gross
decile spread was 0.25494 percentage points, below the historical-median
baseline's 0.29450. Illustrative costs erased that pattern spread. Retain the
unavailable model signal. Read the
[diagnostic report](../ml/docs/PATTERN_RANKING_DEVELOPMENT.md).

New read-only public/private ideas endpoints use existing daily history and
account authorization. This release needs no migration or new environment
variables. The updater's next committed data revision appears on the next
request. Full API, account, mobile and browser checks accompany the PR.

Local checks include the full backend run (285 passed, two skipped), the
additional offline scorer causality/parity case, 61 final SQLite/PostgreSQL
Explore/preferences cases, and all 30 account browser cases. Public cases
were covered by the full run and targeted reruns after updating navigation
expectations and waiting for mocked requests at test teardown. Lint, format,
Node contracts and the production build passed. The existing bundle-size
warning remains. GitHub checks on the published head provide the final
release gate.

The local preview is `http://127.0.0.1:5188/#/explore`. Its isolated copy covers
494 stocks through November 25 with 260 sessions each; AAPL, MSFT, NVDA, BRK-B
and JPM include longer verified history. Real production Auth0 acceptance
remains a post-release check. #28 awaits Noah's review before merge/deployment.
Issue #29 tracks remaining work.

### Prior review checkpoints

## Noah's local review follow-up

The local review fixes the Predictions search menu clipping, preserves the
selected horizon when using its sidebar link, and opens the ML disclosure when
following Analysis's research-signal link. These changes await publication and
release review. The matching algorithm is unchanged.

Product recommendation for Noah's review is a dedicated historical-pattern
view linked from Analysis, research ideas within Explore, and a future
Predictions view for evaluated model outputs. Before using analog outcomes to
rank stocks, evaluate a fixed rule on later unseen dates against simple
baselines, including coverage, match distance, costs and stability. The current
nearest-example method has no maximum-distance cutoff and can return distant
matches. Page restructuring and recommendation scoring require an approved
increment.

## Historical Pattern Explorer — GitHub review, November 27

Parth subsequently approved a specific page flow: the 5- and 21-session choices
below Analysis must be real, bright links to Predictions, carrying the ticker
and window. Predictions hosts the full automatically loaded graph, summaries
and examples, with a supported-stock picker and a visible navigation entry.
This supersedes the proposed two-page plan: Compare is not changed by this
follow-up. The existing [PR #28](https://github.com/noahsteinberg/StockSight/pull/28)
is being updated; merge/deployment remain unauthorized.

Shareable route: `/#/predictions?symbol=AAPL&horizon=5` (or 21). A missing/invalid
window uses 21. Back/forward and reload preserve it. Pattern results verify an
independent recent-price snapshot before display. ML status remains separate
in an expandable section. Analysis links hide during historical replay.

Parth reviewed the working local preview and authorized a feature-branch push
and PR for Noah on November 27. **Merge and deployment remain unauthorized.**
Keep the feature off main until Noah reviews it and a release is approved.
Vercel's existing configuration enables deployments only for main; feature
branches are disabled. No deployment configuration was changed.

Branch `feature/historical-pattern-explorer`, based on main `8237d79`, adds an
Analysis entry and a Predictions explorer using existing stored prices. It finds similar historical
setups, offers 5/21-session example outcomes, median/quartiles, counts, a path
plot and inspectable dates. It does not serve an ML prediction. The existing
model-signal unavailable state remains intact. No migration, provider ingestion
or hosted write is part of this change. The separately completed ranking
experiment remains on `research/parth-ranking-pilot` and is not bundled here.

Preview while local servers run: `http://127.0.0.1:5188/#/analysis?symbol=AAPL`.
It reads the existing hosted stock history through a local backend. Local Auth0
is not configured, so account controls say sign-in unavailable. Configuration
and credentials remain ignored. See [PATTERNS.md](PATTERNS.md) for numerical
rules, exact scope, test evidence and remaining release checks.

Full-catalog API acceptance passed all 494 stocks at both horizons: 988/988
available responses, zero unavailable states/errors, with frontend contract
validation and chart revision/date agreement. This read-only check used the
hosted stored prices through the local feature backend. The reusable checker
is `frontend/scripts/check-pattern-coverage.mjs`; reports stay outside Git.

Verification: backend 207 passed/3 skipped; 17 new pattern tests passed;
frontend three contract tests, lint and build passed. Manual browser checks
covered both horizons, keyboard highlight, replay hiding and 320px overflow.
The original PR head passed GitHub CI: 280 backend tests, 75 public browser
cases and 30 account browser cases. The page-flow follow-up adds route/snapshot
unit coverage and updates browser cases for hyperlinks, horizon persistence,
stock selection, retry, mismatch recovery and keyboard/mobile use. Local
Playwright remains unavailable on this Mac; review the latest PR CI for the
follow-up's automated browser result. Hosted release review is Noah's decision.

The production status below describes the deployed main branch, not this local
feature preview.

## Dashboard and Explore integration

[Production](https://stocksight-rose.vercel.app/) is serving the November 27,
2026 release from merge commit `651de1a`.
[Vercel release](https://vercel.com/noah-steinbergs-projects/stocksight/8iHcTTauU2wqRV5Pww2dCNvVqnA9)

[PR #26](https://github.com/noahsteinberg/StockSight/pull/26) combines PRs #20–#24
with the Settings release (#25). Dashboard is the home and watchlist. Explore
has 494 supported stocks, all 11 sectors, search, 10 stocks per page and catalog-wide
daily-change sorting. Analysis has a stock-specific comparison action and a
research-signal link. Compare supports two to four stocks. The separate
TradingView quote panel from Parth's #16 is included in the branch.

Dashboard colors positive and negative daily changes using the same palette as
Explore. Settings keeps browser-local indicator defaults and links signed-in
users to optional private research preferences. Sectors drive Explore matches
and the default chart window drives Analysis and Compare. Purpose and horizon
are saved for future work. The masthead carries the account name and sign-out.
The signal API serves the typed unavailable state because there is no approved
model.

The reviewed PR passed all GitHub checks. Alembic migration
`0007_user_preferences` was applied before merge. Verification confirmed the
new revision, RLS, revoked browser-role privileges and all 494 price series.
Production HTTP and Chromium checks passed for readiness, 11 sectors, Explore
pagination (10 per full page and four on page 50), AAPL and MSFT price/indicator
revision agreement, two-stock Compare, signal navigation and guest rejection
on the watchlist, preferences and private discovery endpoints. The latest
stored session and the shared comparison date were November 25.

Scheduled daily refresh is active. The
[November 27 scheduled run](https://github.com/noahsteinberg/StockSight/actions/runs/46035699596)
passed its updater and deployed API verification steps.

PRs #20–#24 are included in the release history. The TradingView panel from
#16 shipped through the reviewed #22 integration. The original #16 branch and
the superseded stacked PRs are closed.

Noah confirmed that saving works on production. The remaining release acceptance
is the recorded two-account Auth0 walkthrough covering save/reload/reset, sign-out
and account isolation. Automated account tests used test identities. The shared
[team tracker #27](https://github.com/noahsteinberg/StockSight/issues/27) replaces
issue #19. See the
[release and next-increment handoff](NEXT_RELEASE_AND_ML_HANDOFF.md) for the
account walkthrough, assignable product work and ML gates.

The dated sections below record earlier checkpoints. Use the status above for
release decisions.

## Settings page

- Gavin approved chart defaults and account controls, with Settings at the
  bottom of the desktop sidebar and last in the mobile menu. The page is
  available at `/#/settings` on `feature/settings-page` for review.
- SMA 20 and RSI 14 defaults are saved in the browser and initialize Analysis.
  Account settings display the sign-in method, available profile name, and
  sign-out. Password accounts can use the existing Auth0 recovery email flow.
  See [Accounts](ACCOUNTS.md) for cookie-only profile behavior.
- Verification passed lint, production build, 42 public browser cases, and
  26 isolated account browser cases. The local preview uses the AAPL fixture
  on port 5173. Recovery submission used intercepted Auth0 requests in tests.

## Original product planning checkpoint

Read [FRONTEND_PRODUCT_HANDOFF.md](FRONTEND_PRODUCT_HANDOFF.md) for the proposed
stock-exploration product: Explore, preserved Analysis, 2–4-stock Compare, private
Watchlist, optional research preferences and honest future signal integration.
It gives exact user flows/questions, data gaps, proposed APIs/persistence,
incremental acceptance and PR #16 integration precautions. **Before coding,
the next AI must ask its supervising human to review the concrete plan, answer
unresolved UX questions and explicitly approve the increment.** Application code,
schema and PR #16 were not changed by this planning task.

The master implementation tracker is
[issue #19](https://github.com/noahsteinberg/StockSight/issues/19), assigned to
@Hab1yer. It contains the human-approval requirement and copyable agent prompt.

Reviewed main at e9a4620. PR #16 is unmerged and reports merge conflicts; port/rebase
it against current main only after review, preserving daily-refresh changes.
The catalog lacks sectors and imported names/exchanges may be placeholders.
Profiles, discovery, comparison and ML APIs do not exist yet. Do not fabricate
metadata, predictions or recommendation confidence while adding the views.

Noah reports setting STOCKSIGHT_REFRESH_SCHEDULE_ENABLED=true after both manual
Actions modes passed. Daily-history configuration is complete; first scheduled
event observation and failure-email preferences remain follow-ups. No live-price
values should be extracted from TradingView into daily_bars. A widget can be
integrated separately for display without a new backend streaming service.

Fresh checks for issue triage: CI run 45328102380 and both manual refresh runs
passed; frontend npm audit reported zero vulnerabilities. Frozen ML research
remains paused. Issue #19 was created and assigned to @Hab1yer. Issues #1/#2/#7/#11
were closed as completed with evidence; #5/#6/#8/#9 were closed as superseded
(not planned under their old standalone scope), with unfinished work preserved
in #19 and the new plan. Original issue bodies remain intact. PR #16 remains open.
No deferred prediction persistence, saved-ranking research or model serving was
claimed completed. The plan was published in commit 4e13e71; this checkpoint
records the subsequent issue cleanup. No application code or hosted data changed.

## Review fixes after Vlad's walkthrough — November 25

- **Compare crosshair:** pointer positions were measured against the first
  `<svg>` in the card. Once hovering began, that was a readout line sample,
  so the date jumped instead of following the cursor. A chart-wide CSS rule
  also stretched those samples into large bars. Fixed (phase 2 branch); the
  readout now always shows one date in a fixed space, so the chart can't move
  under the pointer.
- **Ticker dropdowns (Analysis and Compare's Add box):** they now use the whole
  supported catalog, from `GET /api/stocks?limit=` (optional; the default is
  still 50, max 1000).
  - On focus the dropdown lists every stock A–Z in a bounded scrolling box,
    and narrows as you type.
  - Compare leaves out stocks already in the comparison.
  - This replaces the old 28-ticker hard-coded list, which included
    unsupported ETFs.
- **Layout (phase 5 branch):**
  - Analysis shows a compact "Model signal" box in the chart header, beside
    the price. Details and history stay on Predictions.
  - Compare lists signal status in the chart card header.
  - The TradingView quote panel moved below the chart.
- **Verification:** backend 151 passed (phase 2); public browser 70/70 and
  accounts 28/28 on the top branch. Checked in the browser with the full local
  data: the crosshair tracks the cursor; the dropdowns list 494/492 stocks
  inside 318–367 px boxes.

## Signal connector (issue #19, Phase 5) — November 25

On local branch `feature/signal-connector`, stacked on `feature/preferences`.
No model, training, prediction table or fixture fallback was added.
- GET /api/stocks/{symbol}/signals?horizon_sessions=1 (app/signals.py) follows
  the FRONTEND_ML_INTEGRATION_SPEC.md §4 schema exactly:
  - A supported stock gets 200 `unavailable`/`model_not_approved`, with every
    signal field null.
  - An unknown stock gets 404; any other horizon gets 422 (no fallback);
    storage failure gets 503.
  - The validator forbids values on unavailable responses and requires dates
    and provenance on available ones. There's no training, no tables and no
    fixture fallback.
- Frontend: signal-api.js (strict adapter), use-signal.js and SignalPanel.jsx.
  - Compact panel under the Analysis chart.
  - Full panel on Predictions, replacing the disabled "Generate prediction"
    button.
  - Per-stock status list on Compare.
- Verification:
  - Backend: 188 passed, 3 skipped (SQLite), including 12 new signal tests.
  - Public browser suite: 69/69, with new signals.spec.js (4 tests) and one
    Compare test. One found bug is fixed: MarketQuote and SignalPanel shared
    the key `symbol`, which left a stale quote panel behind.
  - Sign-in (accounts) browser suite: 28/28 after Phase 5.
- Contract documented in API.md ("Research signal status") and ARCHITECTURE.md.
- Review ask: Noah, on the meaning and wording of "no approved model". Any real
  signal still needs the separately approved model, artifact and persistence
  work described in FRONTEND_ML_INTEGRATION_SPEC.md.

## Preferences increment (issue #19, Phase 4) — November 25

Decisions (the plan's recommendations, accepted by Vlad):
- Browsing never needs an account, and preferences are skippable.
- The form lives at #/preferences, reached from the account menu. A small
  "Not now"-able invitation appears on the Watchlist; logins are never
  redirected.
- Questions:
  - purpose
  - sectors (multi-select from the reviewed GICS list)
  - research horizon (stored only; it doesn't select any forecast)
  - default chart window (1M/3M/1Y/Max, used by Analysis and Compare until a
    range is picked there)
  - fluctuation level, shown disabled with its reason until a reviewed
    variability metric exists
- "Recommendations" are explainable matches only. Explore's "Use my
  preferences" lists stocks in the saved sectors, A–Z, each with "Matches your
  selected sector: X". There's no score or ranking, and no sectors means no
  matches (never everything).

Implemented on local branch `feature/preferences`, stacked on
`feature/metadata-quote`. Not pushed.

- Migration 0007_user_preferences: one additive, backend-only table keyed to
  user_identities.id. It has RLS enabled and revokes PUBLIC/anon/authenticated,
  the same boundary as the other tables. Readiness includes the table, so
  deploying this code before the migration fails closed, as with 0006. **The
  hosted DDL still needs human review and a coordinated release; it was not
  applied to Supabase.** Locally it was applied to the Docker dev database
  (empty table; 2,947,701 bars untouched).
- API: owner-only GET/PUT/DELETE /api/me/preferences and GET /api/me/discovery
  (contract in ACCOUNTS.md).
  - Validation is strict enums with 422 for extra/owner/income fields.
  - Saves use a single upsert.
  - Cookie writes keep the Origin/CSRF checks.
  - Responses send no-store, which now covers all of /api/me/*.
- Frontend:
  - preferences-api.js validators and an owner-keyed use-preferences.js (no
    browser storage).
  - Preferences.jsx.
  - Explore mine=1 mode: the URL holds only `mine=1`, never sectors or IDs;
    rows from another account or from the public list are never shown in
    its place.
  - Default ranges for Analysis and Compare. Compare URLs carry a range only
    when one was picked.

Verification on November 25:
- Backend: 176 passed, 3 skipped on SQLite. With a disposable Docker
  `stocksight_test` database: 243 passed, 2 skipped. That includes the
  PostgreSQL upsert and the RLS test with user_preferences, where browser roles
  can't select or delete. Ruff lint/format pass. The new tests cover:
  - 401 for guests
  - save/read/replace/reset
  - two-account isolation
  - 8 invalid payloads
  - cookie CSRF/origin
  - discovery reasons, query and no-broadening
  - readiness failing closed
- Frontend: lint and build pass.
- Browser suites:
  - Public 64/64.
  - Accounts 28/28, including 4 new preferences cases: guest prompts; save →
    explained matches → 1Y default on Analysis → reload persistence → reset;
    a second account sees none of the first account's data; 320 px with no
    overflow. A check confirmed no preference text in local/session storage.

Review asks: Gavin (session/ownership and migration DDL), Noah/Parth (hosted
migration timing). Next: Phase 5 honest signal connector.

## Metadata and quote increment (issue #19, Phase 3) — November 24

Vlad asked to finish all remaining phases, accepting the plan's recommended
options. Decisions recorded for Phase 3:
- Company name, sector and sub-industry come from one reviewed static file,
  pinned to a public source revision. There's no schema migration and no
  rewrite of `stocks` rows; see STOCK_METADATA.md.
- Explore gets a GICS sector filter. Sort stays A–Z, because no other sort is
  approved.
- PR #16's quote panel lives on Analysis only. It is hidden (not removed)
  during historical replay. There are no widgets on Explore or Compare.

Implemented on local branch `feature/metadata-quote`, stacked on
`feature/compare-page`. Not pushed. PR #16's three commits were cherry-picked
with Parth's authorship kept. The only conflicts were import and Methodology
text conflicts in Analysis.jsx and Pages.jsx, resolved by keeping both sides.

- Data: Wikipedia "List of S&P 500 companies", revision 1384572480 (Nov 8,
  2026, CC BY-SA 4.0). All 494 supported tickers matched, including BRK-B,
  BF-B and CBOE. Every sector is one of the 11 GICS sectors (Industrials 80 …
  Communication Services 21). backend/app/build_stock_metadata.py reproduces
  the committed CSV byte for byte.
- API changes:
  - `sector` filter and `sector`/`sub_industry` fields on GET /api/explore.
  - New GET /api/sectors (counts, unknown coverage, source).
  - New GET /api/stocks/{symbol}/profile.
  - Search, price history, Compare and watchlist names now use the reviewed
    name instead of the ticker placeholder. Response shapes are unchanged
    apart from the new fields.
- UI changes:
  - Explore: a Sector select (with counts) kept in the URL, a sector line on
    each row, Reset filters, and a source note with the pinned link.
  - Analysis: a company/sector line, and the TradingView panel hidden during
    replay.
  - Methodology: a "Company names and sectors" section.
  - The chart heading no longer repeats a placeholder name.
- PR #16 checklist: stale Nov 12/"refresh unfinished" statements were fixed in
  TRADINGVIEW.md (and noted in Parth's handoff section). Its tests moved to
  #/analysis, and replay-hiding coverage was added.

Verification on November 24:
- Backend: 162 passed, 3 skipped. That includes the new sector, sectors,
  profile and company-name search tests and the metadata-file checks. Ruff
  lint/format pass.
- Frontend: lint and build pass.
- Browser suites: public 64/64 (new: sector filter/URL/reset, empty sector
  not broadened, replay hides the quote without reloading it, Analysis
  context line) and accounts 24/24.
- Local full data (Docker snapshot through 2026-11-12):
  - /api/sectors reports 494 supported, 0 unknown.
  - The Energy filter gives 21 rows; "berkshire" finds BRK-B.
  - Filtered Explore takes about 60 ms.
- Real vendor in the in-app browser: the BRK-B Analysis page loaded TradingView
  NYSE:BRK.B. Starting replay hid the embed and showed the notice; exiting
  replay showed the same iframe again. Explore at 320 px with a sector filter
  has no horizontal overflow.

Review asks: Parth (metadata source choice, widget integration), Gavin (API/UI
contracts). Next: Phase 4 preferences.

## Compare increment (issue #19, Phase 2) — November 24

Vlad approved Phase 2 as recommended: 2–4 stocks, the same ranges as Analysis,
a common-date chart indexed to 100, price change only (no volatility or
drawdown until Parth reviews the numerics), honest split, short-history and
cutoff states, a compare tray on Explore, and compare from the Watchlist.
Implemented on local branch `feature/compare-page`, stacked on
`feature/explore-page` (Phase 1 PR pending). Not pushed.

- Public GET /api/compare (rules in API.md): shared cutoff, common dates only,
  close/first × 100, and a check for each split inside the window. No schema
  change, data writes, provider calls or ML.
- Compare page (#/compare?symbols=&range=):
  - Edit by chip, by "Add ticker", or by range.
  - Native SVG chart with a dash pattern per line, a 100 baseline and a
    keyboard/pointer readout.
  - Summary table and disclosure notes.
  - Separate states for under-2 symbols, links with more than 4, unknown
    symbols (each removable), 503/retry, malformed data and no overlap.
- Sidebar adds Compare. A + toggle on Explore and Watchlist rows and "Add to
  comparison" on Analysis feed a tray (max 4, kept in this tab's
  sessionStorage, public tickers only).
- Data finding: the snapshot's closes are split-adjusted (NVDA is continuous
  across its 2024-06-10 10:1 split), but dividends aren't included, so the
  page labels results as price change, not total return.

Verification on November 24:
- Backend: 151 passed, 3 skipped, including 13 new compare tests (common
  dates, cutoff, adjusted/unadjusted splits, range trimming, overlap, 422/404/503,
  fixture mode). Ruff lint/format pass.
- Frontend: lint and build pass.
- Browser suites: public 56/56 (9 new compare cases, with synthetic TST
  responses plus the real fixture 404) and accounts 24/24.
- Local full-data check (Docker snapshot):
  - AAPL/MSFT/NVDA 1y gives 252 common sessions (AAPL +29.77%, MSFT +2.32%,
    NVDA −14.25%).
  - NVDA/AAPL/TSLA/BRK-B Max gives 2000; all five recorded splits are
    detected as adjusted.
  - ABNB/MSFT Max gives 1,488 (ABNB's history starts 2020-12-10).
  - Queries take 70–190 ms. MSFT's chart low (index ≈69) matches the stored
    min close ($352.83 vs a $511.14 start).
  - Phone layouts: at 320/390 px there is no overflow; the chart shows only
    start/end dates and the table hides the start→end column.

Next: review/merge Phase 1, then open a PR for this branch. Parth should
review the compare numerics (API.md). Phase 3 (metadata and PR #16) needs its
own approval.

## Explore increment (issue #19, Phase 1) — November 24

Vlad approved the Phase 0 direction:
- Explore, Compare and the existing watchlist ship first.
- Navigation is Explore · Analysis · Compare · Watchlist.
- "Recommendations" means explainable filter matches, never ML scores.
- Explore becomes the landing page.
- Predictions and Model performance leave the sidebar but keep their routes.
- The compare tray moves to Phase 2, so it ships with the Compare page.

The decision record is drafted for issue #19 (paste it from Vlad's local
issue19-phase0-comment.md). Implemented on local branch `feature/explore-page`
(not pushed, no PR yet):

- Public GET /api/explore (see API.md). It is a paginated summary of supported
  stocks with the newest stored close/date and the change between the two newest
  stored closes. Placeholder names (name == symbol) and UNKNOWN exchanges are
  returned as null. No schema change, data write, provider call or ML.
- Explore page (#/explore?q=&page=) with debounced search kept in the URL, 25 rows
  per page, Previous/Next, and separate loading, empty, past-the-end, 503/error
  and malformed-response states. Each row has a save star (guests are sent to
  sign-in) and an "earlier session" note when a stock's date trails the newest
  session. On phones, all columns fit at 320/390 px.
- Root / and the brand now open Explore. The sidebar is Explore, Analysis,
  Watchlist (#/dashboard, renamed) and Methodology. Predictions links to Model
  performance.
- Audit finding: about 490 of 494 hosted catalog names are placeholders, so
  most Explore rows show "Name not yet available". Verified names and sectors
  remain Phase 3 metadata work. PR #16 conflicts with main only in
  frontend/src/Pages.jsx; it is untouched.

Verification on November 24 (fixture mode, local; nothing hosted):
- Backend: 138 passed, 3 skipped (PostgreSQL-only). This includes 11 new
  explore tests on migrated SQLite: placeholders, paging, query, 422 and 503.
  Ruff lint/format pass.
- Frontend: lint and build pass. The public browser suite passed 47/47. In
  the final full rerun, the existing analysis-chart test "null warm-up values…"
  failed once and then passed 4/4 on repeat (timing flake, unrelated to Explore).
- Account suite: 24/24, after one fix. Explore rows are named by their content
  (e.g. "AAPL Apple Inc."), so they can't be confused with private watchlist
  links ("Open AAPL analysis").
- Explore browser cases use the real AAPL fixture plus clearly synthetic TST
  responses for multi-page, search, error and stale-response checks.

Full-data check, November 24:
- Vlad's local Docker PostgreSQL was loaded with `app.complete_backend` from
  the team snapshot (SHA256 matches PRICES_IMPORT.md). BACKEND VERIFIED: 494
  symbols, 2,947,701 rows. Local history ends 2026-11-12; hosted is newer.
- Live HTTP checks against app.main:app:
  - All 20 pages return the 494 stocks exactly once.
  - The first page took ~150 ms cold, later pages ~35 ms.
  - Every name is null locally: the local snapshot has no verified names, not
    even AAPL.
  - MSFT's Explore close/date/revision equal its price-history response.
- Browser checks: search and ticker ranking (e.g. "ms" puts MS first), the last
  page, and opening a stock's real chart all work. At 375 px, neither the page
  nor the table overflows.
- Fixes from this pass:
  - The summary now reads "N match(es) for “q”".
  - An empty search explains that company names aren't stored yet and suggests
    a ticker (searching "apple" finds nothing until Phase 3 metadata).
- Noted for Phase 3: Analysis shows the placeholder twice ("MSFT MSFT").

Not yet verified: hosted Auth0 saving from Explore, and Explore on the hosted
deployment (it reaches production only after review/merge to main). Next: human review of the branch, then push/PR when Vlad asks; Phase 2
(Compare + compare tray) needs its own approval.

## Daily refresh implementation — November 23

### GitHub automation prepared — November 23

Manual hosted Actions acceptance is now verified from job logs: preview run
45328253600 reported 494 preview results with writes disabled; update run
45328799719 reported 494 successes with writes enabled and passed the deployed
API smoke check (AAPL through November 23). Both had zero inserts/corrections,
missing sessions or blockers because the full universe was already current.
Preview took about three minutes; update about seven. The Actions secret is
therefore working. Noah's remaining activation step is the repository variable
STOCKSIGHT_REFRESH_SCHEDULE_ENABLED=true. The agent did not change that variable.
The setup notes below describe the earlier prepared state, before these runs.

Daily price refresh now has a workflow with manual preview/update modes and a
gated 01:17/06:17 America/New_York Tuesday-Saturday schedule. The job uses the
existing CLI, prevents overlapping writers, records selected per-stock results,
and smoke-checks production after successful writes. Ruff, the summary regression
test, YAML parsing, schedule/default checks and Bash syntax validation passed.

Activation still needs Noah's GitHub UI: add Actions secret
STOCKSIGHT_REFRESH_DATABASE_URL, run preview then update on main and review both
results, then set repository variable STOCKSIGHT_REFRESH_SCHEDULE_ENABLED=true.
The connector cannot set repository secrets or dispatch this workflow; no gh CLI
is installed. Noah requested exact browser instructions instead of automation of
his browser. No hosted Actions refresh run or automatic schedule is claimed yet.
See DAILY_REFRESH.md for exact setup and pause/recovery instructions. Do not
enable the variable before manual acceptance. Failure email preferences also
need user verification; per-stock workflow summaries are implemented.

### Full hosted data update completed — November 23

All 494 supported stocks now end 2026-11-23, with 1,214,290 daily bars retained.
The read-only universe preview passed for all 494. Full histories, series metadata
and a manifest were saved under ignored backend/.local-data/universe-before-refresh/
before expansion. Including the pilot, the update added 3,458 daily records,
audited one HUBB volume correction and retained the agreed latest 2,500 sessions
per stock (3,255 oldest records removed and preserved in the change audit).
The research Parquet was not edited. Database size after refresh: 331,454,131 bytes.

The first expansion completed 480 new stocks and left seven unchanged after
connection-pool timeouts. The shared web engine deliberately has one connection
on transaction-pooler port 6543; three CLI workers could starve that pool. The
CLI now caps its workers at the engine's queue-pool size (maximum three), without
changing API connection settings. A regression test uses a real one-connection
pool and short timeout. Targeted updater/Supabase tests: 28 passed, 2 skipped;
Ruff lint/format and frontend lint/build passed. A fresh preview and write retry
of CBOE/CRH/DVN/IBM/MAR/PCG/SWK all succeeded. Preserve the original failed-run
report as evidence; those errors are resolved, not outstanding data gaps.

Final universe verification passed: 988 production HTTPS responses (prices and
indicators for every stock) matched stored OHLCV, dates, revisions and refresh
timestamps. All 494 latest sessions are November 23. Account/session/watchlist
counts still match the pre-expansion baseline. The full report is ignored at
backend/.local-data/hosted-universe-verification.json; keep the full backup
manifest, hosted-universe-write.json and hosted-pool-retry-write.json for recovery.

Next: complete the manual GitHub Actions acceptance described above, then enable
the gated schedule. Hosted authenticated account acceptance
remains separate. PR #16, frontend discovery/comparison and ML are subsequent work.
The release and pilot checkpoints below describe the earlier staged rollout.

### Hosted release checkpoint — November 23

PR #18 is merged at main d65544a9dc004b879d936c8e37f7670fac9ef26a.
Its latest PR CI passed. The additive 0006_market_refresh migration was applied
through Supabase with a guarded Alembic version update. Production Vercel
deployment dpl_7q8qFZqaMRDjR8enV7W8hNcju9MT is READY and assigned to
https://stocksight-rose.vercel.app. At this pre-data-update checkpoint all 1,214,087
existing bars were unchanged and the two audit tables were empty and backend-only
(RLS, browser privileges revoked).
The deployment smoke check passed, as did 56 production HTTPS price/indicator
checks across AAPL/MSFT/NVDA/ABNB/BRK-B/HUBB/ZTS and all four ranges. Their dates,
snapshots and null refresh timestamps agree. Error/fatal runtime-log scan found
no matching records for the new deployment. Security advisor reports only the
expected informational RLS-without-policy notices for nine backend-only tables.
Raw read-only release evidence is outside Git under Noah's
tmp/stocksight-feed-audit-20261123/hosted-release-check.json.

### Hosted seven-stock pilot completed — November 23

Noah saved the private connection in this worktree's ignored backend/.env. A typo
in the project username was corrected; the password was preserved and not printed.
The connection independently confirmed the intended schema and data counts.
Full pilot histories/metadata were backed up before writes. Fresh downloads
passed all seven overlap checks with no missing completed sessions or OHLC
conflicts. The tested apply_refresh writer committed 49 new sessions, one HUBB
volume correction and 42 audited retention removals. AAPL/MSFT/NVDA/ABNB/BRK-B/
HUBB/ZTS now end 2026-11-23. Total stored bars: 1,214,094 across 494 stocks.

Verification after writing: 56 production HTTPS price/indicator responses matched
stored OHLCV, dates, revisions and refresh timestamps; production smoke passed.
Seven identical captured-download reruns changed zero bars and preserved revisions.
The other 487 series' metadata/counts/date bounds were unchanged, and private
account/session/watchlist counts matched the pre-write baseline. A real headless
production browser verified AAPL's November 23 date, stored-update label, Refresh
data, both indicator toggles, latest-date CSV export and the mobile refresh control,
with zero page errors. No error/fatal production runtime logs matched the check.
Hosted account save/logout/two-user acceptance was not rerun; count preservation
and guest-route checks do not replace that acceptance.

Local backups, normalized downloads, per-stock audit run IDs and reports are
ignored under backend/.local-data/hosted-pilot-*.json, hosted-download-*.json,
hosted-write-*.json, hosted-repeat-*.json and hosted-browser-verification.json.
Do not delete these recovery records. Recovery remains the guarded restore-run
procedure; no production rollback was exercised or needed.

The subsequent full-universe checkpoint above supersedes the pilot-only coverage.
PR #16 and ML remain separate. Do not rerun the completed migration. The
implementation/publication notes below are dated earlier evidence.

Implementation commit `3d836c6` is published on `feature/daily-price-refresh`.
GitHub Actions backend, frontend and browser jobs passed for that commit.
The working tree was clean after publication. After Noah reauthenticated GitHub,
the connector successfully created draft PR #18:
https://github.com/noahsteinberg/StockSight/pull/18
The earlier connector 403 is resolved; no credential-based fallback was used.
This earlier draft/publication checkpoint is superseded by the release above.

Implemented on feature/daily-price-refresh, based on main 2c955a0. See
[the daily refresh guide](DAILY_REFRESH.md) for commands, data rules and rollout.
The separate preview-first Yahoo updater reuses validation, records provenance
and corrections, preserves 2,500 sessions, and supports guarded restoration.
Migration 0006_market_refresh adds two backend-only audit tables and a nullable
series updated_at timestamp. Existing prices/indicators also accept daily_history
and return optional last_refreshed_at. Analysis can refetch stored data without
calling a provider. Watchlist summaries refresh on revisit/explicit refresh.

Verification: 161 backend tests passed, 2 skipped, including disposable PostgreSQL;
41 public browser cases passed. The real seven-stock local rehearsal previewed
42 inserts, committed 79 changes including trimming/correction, repeated with
zero changes, checked 56 regular localhost HTTP responses, and restored original
histories. All 24 isolated account browser cases passed, including login,
logout, watchlist persistence/isolation and retry recovery. Backend Ruff,
frontend lint/build and pip check passed. Yahoo/calendar dependencies are isolated
from the API runtime and included in development/test requirements.

At implementation completion, no hosted migration or release had occurred.
The release checkpoint above records their subsequent completion. Hosted price
updates, scheduling, TradingView and ML remain pending. Readiness fails closed
on a missing schema. Raw pilot evidence and downloads remain outside Git.

Update this file when implementation, delivery state or acceptance changes.
Use Git history for earlier checkpoints and the linked guides for setup and
contracts.

## November 23 market-price widget

*Phase 3 note (November 24):* the statements below about a November 12 history
end, unfinished refresh and the `feature/tradingview-prices` branch were true when
written. They are superseded: the hosted refresh is complete (see Daily refresh
above), the widget now shows the chart's actual `as_of`, and these commits were
integrated on `feature/metadata-quote` (see the Phase 3 section). Parth's
evidence below is preserved unchanged.

- Parth approved a free TradingView widget after Alpaca's automated support reply
  did not grant permission to publicly display/cache Basic/Paper market data.
  Alpaca remains private testing only; no Alpaca data was written to Supabase.
- Analysis now includes a separate latest-market-price panel with TradingView
  attribution and a delay notice. The selected ticker controls its listing.
  The static listing map covers all 494 imported tickers, including share classes;
  a mapped listing does not guarantee the vendor permits that widget's display.
- The historical database still ends November 12, 2026. The widget supplies no
  raw API data for storage, indicators, watchlists, CSV or models. Incremental
  refresh remains unfinished. See [integration notes](TRADINGVIEW.md).
- This change is on `feature/tradingview-prices`, based on current main `afe8051`.
  It is independent of migration PR #15, which was open/unmerged when work began.
  No public deployment or merge has been performed by this task.
- Verification: frontend lint/build and backend Ruff lint/format pass; **95 backend
  tests passed, 2 PostgreSQL cases skipped** on this main-based branch. The four
  new widget browser tests use a mocked provider. The local Playwright run was
  blocked before tests could execute: its bundled Chromium is unavailable for
  macOS 13, and the installed Chrome launch exited with SIGABRT. CI must run the
  browser suite; do not count these launch failures as application assertions.
- Separate real-browser checks loaded TradingView prices for AAPL and MSFT,
  switched stocks, and confirmed a 320px page with no horizontal overflow. The
  compact Single Ticker widget replaced Symbol Info after that larger widget
  clipped its content on narrow screens. Historical AAPL/MSFT reads used the
  existing hosted snapshot through November 12; no data was imported or changed.

## Frontend release

- Analysis has a full-width chart, a horizontal row of saved tickers, and a star
  beside the stock title. Watchlist chips use the latest two stored closes.
  The Dashboard retains the filterable watchlist table.
- Search has an abortable local suggestion provider with a 200 ms debounce,
  prefix and typo matching, up to eight options, and keyboard navigation.
  The explicit Search action still uses the stock API.
- Desktop navigation expands on hover and focus. At 740 px or below the
  hamburger opens the menu. The active highlight uses 300 ms edge transitions
  with a 30 ms trailing delay and switches instantly under reduced motion.
- Hover previews a session and click/tap pins it. Keyboard inspection remains
  available. Historical replay limits the displayed data and CSV to the visible
  prefix while keeping the indicator calculation anchored to the API snapshot.
- The last local preview used the explicit AAPL fixture on port 5173. The tested
  widths were 1440 px and 320 px. The combined frontend and signup changes
  passed lint, build, 40 public browser cases and 24 isolated account cases.
  The watchlist increment previously passed 95 backend tests, with two
  PostgreSQL-only cases skipped.
- Signup attempts to sign the user in immediately after account creation.
  If the provider blocks that step, the account stays created and the page
  offers regular sign-in and the hosted Auth0 fallback.

## Last observed hosted state

- [Production](https://stocksight-rose.vercel.app) served main at `9672b12`
  during the earlier release check. The November 23 data migration updated the
  existing Supabase database without deploying application code. Production's
  AAPL response matches the new hosted snapshot and ends 2026-11-12. The existing
  read-only deployment smoke passed again for frontend delivery, database
  readiness, prices/indicators and guest/private-route protection.
- Supabase now holds all **494 source tickers and 1,214,087 daily bars**, retaining
  up to **2,500 latest accepted sessions per ticker** by Parth's explicit choice.
  All 494 histories end 2026-11-12; 29 have fewer than 2,500 accepted sessions.
  Earliest retained coverage across the universe is 2016-11-08; AAPL/MSFT/NVDA
  each start 2016-12-02. The original full Parquet and local research dataset
  remain unchanged. This is historical data, with no automated refresh.
- The dashboard confirmed the Free plan's 500 MB database allowance. Observed
  PostgreSQL size after import was **326,137,523 bytes**. Every ticker's stored
  count, date bounds and original source SHA256 matched the retained import plan.
  At this pre-refresh checkpoint migration head was `0005_backend_only_access`; all seven public app/version
  tables retain RLS, `anon`/`authenticated` lack SELECT/INSERT/UPDATE/DELETE
  privileges, and private account/session/watchlist table counts are unchanged.
  AAPL's old fixture was backed up before its authorized replacement.
- The production bundle and dedicated cross-origin verifier were checked. The
  login form offers **Trouble signing in?** for hosted Auth0 password login with
  PKCE if a browser blocks cross-site cookies or an interactive challenge is
  needed. The exact tenant verification URL and complete production account
  flow still need live confirmation. Keep user-entered credentials private.
- Earlier development-tenant checks verified refresh, logout and isolation for
  two real accounts. The user confirmed receipt of a recovery email. A full
  password change and a second-machine setup remain unverified.
- To close release acceptance, follow [the account guide](ACCOUNTS.md#verification)
  and verify current hosted Actions status separately. Earlier Actions billing
  errors were dated evidence. See [deployment checks](VERCEL.md#acceptance).

## Data and predictions

- The local team import is complete. See [import provenance](PRICES_IMPORT.md)
  for the validated source hash, quarantines and known coverage limits. Leave
  the existing dataset in place during routine startup. Accurate company and
  exchange metadata still need a verified source.
- November 23 source validation independently matched the recorded hash:
  2,947,701 accepted bars and 252 quarantines across 494 tickers. The hosted
  retention option selects the latest accepted sessions without editing the
  file, changing the full-history default, or reusing a short-window refresh as
  a snapshot. `app.migration_plan` provides a read-only source/target preview.
  Evidence is ignored under `.local-data/hosted-retained-import-result.json`,
  with original-AAPL backup and full source validation/quarantine reports there.
- Verification on November 23: **107 backend tests passed, 2 disposable-PostgreSQL
  cases skipped**; Ruff lint and format passed. Frontend lint and production
  build also passed before publishing the branch for review. Real Uvicorn HTTP and deployed
  HTTPS checks covered AAPL/MSFT/NVDA/ABNB/BRK-B/HUBB/ZTS in all four ranges:
  56 price/indicator pairs matched source values, stored snapshots and retained
  calculation history. All 252 quarantined ticker/date keys were absent from
  storage. Evidence is `.local-data/hosted-retained-http-verification.json`.
  The temporary local API used for these checks was stopped afterward.
- Import code, tests and documentation are on branch
  `feature/hosted-market-data`, based on main `afe8051`, for pull-request review.
  [Parth's dated work summary](PARTH_DATA_UPDATE_2026-11-23.md) explains the
  contribution and verification evidence in plain language. Check GitHub for
  the current branch/PR delivery status before continuing.
  The hosted data itself is already updated and visible to the deployed API.
  Preserve the ignored private connection in this checkout; do not seed or rerun
  an import during routine startup. Use the guides for a deliberate later change.
- API research is updated in [YAHOO_FINANCE.md](YAHOO_FINANCE.md). Alpaca is a
  technical candidate for a private daily-history/quote pilot; no account, keys,
  provider adapter or schedule has been configured. Public-display rights,
  feed/adjustment compatibility, an incremental writer and timestamped quote
  provenance must be settled before activating refresh. Keep the historical
  snapshot's actual date visible.
- Predictions and Model performance are visible unavailable views. Offline
  research produced no approved serving model. Noah paused further research.
  The [ML research guide](../ml/README.md) records frozen evidence and protected
  evaluation limits. Follow [team ownership and release gates](ROADMAP.md).
- If the team resumes product integration, start with the typed unavailable
  AAPL signal contract in the [frontend and ML spec](FRONTEND_ML_INTEGRATION_SPEC.md).
  Confirm hosted data coverage and adjustment policy before adding any refresh.
  Persistence, inference and evaluation are later increments.

## Working references

- [Start locally and run verification](LOCAL_START.md)
- [App navigation and architecture](ARCHITECTURE.md)
- [API](API.md) and [indicator conventions](INDICATORS.md)
- [Accounts and sessions](ACCOUNTS.md)
- [Deployment](VERCEL.md) and [Supabase](SUPABASE.md)
