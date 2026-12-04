# FlipChecker extension remediation backlog

Last updated 2026-12-04. Covers `flipradar-EXT` and the parts of `flipradar` the extension depends on.

`EXTENSION_AUDIT.md`, `CROSS_REPO_API_CONTRACT.md` and `EXTENSION_V2_SPEC.md` were not present in either
repository or on any branch when this was written, so the IDs `A-3`, `A-4`, `M-3`, `P0-1` and `P0-3` are mapped
below by description, not by reading those documents. Correct the mapping if it is wrong.

Evidence labels: **unit**, **mock e2e** (real Chromium, mock API, fake facebook/ebay pages),
**local integration** (real route handlers and real Postgres RLS, stand-in for Supabase services),
**real browser** (real Chromium against `next dev`, analytics intercepted), **static** (code reading only).
Nothing was verified against production.

## Where the work is

| Repo | Branch | PR | State |
|---|---|---|---|
| `flipradar` | `fix/extension-bearer-auth` | PR 1 (draft) | Bearer JWT support |
| `flipradar` | `fix/auth-callback-token-exposure` | PR 2 (draft) | Analytics and URL token exposure |
| `flipradar-EXT` | `claude/dreamy-ride-ehym8n` | PR 1 (draft) | Phase 0 and Phase 1B extension work |

Deploy order: web PR 2 and web PR 1 (independent of each other), then publish extension 1.4.0.
Extension 1.4.0 works against the current web app for sign-in, but price lookups and saves need web PR 1.

## Completed (implemented and tested)

| ID | Item | Evidence |
|---|---|---|
| P0-1 | Web app accepts Bearer JWTs; no cookie fallback when a header is present; user-scoped client; RLS kept | local integration, 207 of 207. Reproduced failing on `main` first. |
| A-3 / A-4 / M-3 | Tokens no longer reach analytics, Referer or (for 1.4.0) the web server | real browser, 16 of 16. Reproduced on `main` first (2 of 10). Historical scope **not measured**, see `CREDENTIAL_EXPOSURE.md`. |
| P0-3, EXT-009 | Fabricated 70-150% valuation removed | mock e2e |
| P0-3, EXT-008 | Fuzzy reuse of sold prices removed; exact-key match only; "REAL" label removed | unit (variant pairs), static for the overlay text |
| P0-3, EXT-006 | Save states: dashboard, device only, rejected, failed. 403 and 429 are rejections, 500 is device-only and says not synced | unit, mock e2e (403, 429, 500, 200) |
| P0-3, EXT-010 | Title and price both required; otherwise a confirm form and no lookup spent | unit, mock e2e |
| P0-3 | `document_title` and `vision` mapped to `meta` and `ai` before saving; unknown values sent as null | unit, mock e2e (asserts the value sent). The database constraint itself was **not** inspected: migrations 001-004 are not in the repo. |
| EXT-001 | Watchlist response-field mismatch fixed; scanner disabled behind a flag | static (scanner is off, so not exercised) |
| EXT-002 | Automatic screenshot upload disabled; worker refuses capture; route off the allowlist. Tab-binding logic kept and tested for a future consented flow | mock e2e in both modes |
| EXT-003 | Sign-out added; clears access token, refresh token, user and in-memory state | mock e2e |
| EXT-004 | Proxy: path and method allowlist, exact-origin URL build, sender check, `redirect: 'error'`, no cookies | unit, mock e2e |
| EXT-005 | Intercepted page data sanitised and origin-checked | unit |
| EXT-007 | One fee multiplier (0.87) across overlay, popup and scanner, matching the backend | mock e2e |
| - | Token refresh single-flight in the worker, retry once on 401 | mock e2e (3 concurrent requests, 1 refresh) |
| - | Sign-in callback matched on exact origin and path; fragment hand-off; legacy query still accepted | mock e2e |
| - | eBay badge no longer writes the URL query into `innerHTML` | mock e2e |
| - | Signing in no longer starts lookups on every open Marketplace tab | static |
| Hygiene | Legacy root scripts deleted; `npm run verify`; CI workflow; reproducible build; zip contents equal the package list | executed locally. The CI workflow itself has not run on GitHub yet. |

## Pending (not done)

| Priority | Item | Blocked on | Estimate |
|---|---|---|---|
| P0 | Measure historical token exposure and decide on session revocation | You: PostHog access, approval | 1 hour plus the decision |
| P0 | Deploy web PR 1 and PR 2 | Reconcile with Phase B, your approval | - |
| P0 | Compare production RLS policies with the reconstructed test schema | You: run one query (in web PR 1 test README) | 30 min |
| P1 | PKCE code exchange with an extension-specific session | Approval of `AUTH_ARCHITECTURE.md`; half-day spike on a non-production Supabase project | 2.5 to 3.5 days |
| P1 | `DELETE /api/deals` decrements the saved-deal count when nothing was deleted (free-tier limit bypass) | Approval to change `app/api/deals/route.js` | 1 hour |
| P1 | `PATCH /api/deals` passes the whole request body to the update; only RLS stops `user_id` changes | Same file | 1 hour |
| P1 | Real-browser smoke test against the live site and one real listing | You | 15 min |
| P2 | Move token storage behind the worker so content scripts cannot read it | - | 0.5 day |
| P2 | Upload notice for page text sent to `/api/extract` (store disclosure) | Wording decision | 2 hours |
| P2 | Web `package-lock.json` out of sync (`npm ci` fails) | Phase B also touches dependencies | 15 min |
| P2 | Web repo `flipradar` gitlink has no `.gitmodules` entry | Your choice, see below | 15 min |
| P2 | `.history/` editor backups committed in the web repo; `fix/security-hardening` branch equals `main` | Your choice | 5 min |

## Blocked

| Item | Why |
|---|---|
| Full V2 rewrite (manual entry, consented screenshot, backend valuations, permission reduction) | Not approved until the valuation benchmark passes |
| Which version is live on the Chrome Web Store | No store access from this environment and no listing found by search |
| End-to-end test of Stripe checkout, billing portal and webhook | No test Stripe account; code unchanged |

## Web repo gitlink

`flipradar` (the web repo) tracks a path named `flipradar` as a gitlink (mode 160000) pointing at extension
commit `a148a65`, with no `.gitmodules` file. A fresh clone gets an empty directory and `git submodule`
commands fail. Nothing was changed. Options, both safe for the nested repository on your machine:

1. **Stop tracking it (recommended):** `git rm --cached flipradar` and add `/flipradar/` to `.gitignore`.
   The nested working copy is left untouched. The web app does not import from it.
2. **Make it a real submodule:** add `.gitmodules`. Vercel would then need access to the private extension
   repo on every build, which can fail deployments.

## Phase B dependencies

- Web PR 1 edits `app/api/price-lookup/route.js` (three lines at the top) and `package.json` (one script).
  These are the likeliest overlaps with valuation work.
- Web PR 2 edits `next.config.mjs` (adds a `headers()` block) and `instrumentation-client.js`.
- Neither touches `poc/valuation-benchmark` or `lib/ebay.js`. No Phase B branch was visible on the remote.
