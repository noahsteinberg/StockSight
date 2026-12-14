# Security foundation

Public chart routes read stored historical data. FastAPI validates native credentials or an Auth0 proof.
Private watchlist routes enforce ownership in database queries. Development binds
to loopback. See ACCOUNTS.md for token handling, setup and the
remaining production account-lifecycle gates. Current scope and dated evidence
are in [CURRENT_HANDOFF.md](CURRENT_HANDOFF.md).

- Keep local `.env` files out of Git; `.env.example` contains safe examples only. Keep production values in deployment secret storage.
- Never log connection strings, tokens, passwords, or authorization headers. Browser `VITE_*` values are public.
- Review dependency updates and lockfile diffs; run lint, build, and tests before merging.
- Preserve implemented symbol/range/body validation, bounded queries and owner checks as endpoints evolve. Return stable errors without exposing raw provider/database exceptions.
- Native passwords are hashed with Argon2id. The native issuer is separate from
  Auth0. Never merge identities by matching email. Native email is unverified.
  Registration and login require the exact app Origin and share database-backed
  five-minute limits per normalized email and client address. Verify client
  address forwarding at the deployment proxy before enabling public signup.
- Auth0 handles Google and legacy accounts through the hosted and embedded flows.
  The API validates signed access tokens against a fixed issuer and audience;
  never use an ID token or an unverified subject as API authentication.
- Private APIs accept bearer tokens or an opaque HttpOnly app cookie. Cookie-based
  writes require an exact Origin and a per-session CSRF token. Keep routing
  same-origin; no broad CORS policy is enabled. See ACCOUNTS.md.
- Auth0 tokens stay in SDK memory; the app cookie is backed by a hashed identifier
  in PostgreSQL with absolute expiry and immediate per-session logout revocation.
  Copied Auth0 JWTs retain their provider expiry. Out-of-band Auth0 account changes
  do not yet revoke all app sessions; record any provider-driven revocation policy before changing this behavior.
- Use HTTPS in deployment. Keep training artifacts trusted and versioned; never deserialize untrusted pickle/joblib files.
- If a secret is exposed, revoke/rotate it and notify the team; deleting the file alone is insufficient.

Educational use does not remove the need to protect user data. Do not claim predictions are investment advice or guaranteed outcomes.
