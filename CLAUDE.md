# FlipChecker Chrome Extension

This repo is the Chrome extension (Manifest V3). The second half of this file is a
reference for the companion web app (`flipradar` repo) that the extension talks to.

## Extension layout

- `src/background/service-worker.js` - auth storage, token refresh, API proxy, screenshot capture
- `src/content/` - Facebook Marketplace content script (entry: `main.js`), eBay sold-page reader
- `src/popup/` - toolbar popup
- `src/shared/` - pure modules shared by all three bundles (constants, proxy allowlist, save states, validation)
- `dist/` - esbuild output, committed, referenced by `manifest.json`. Never edit by hand.
- `tests/` - `npm test` (unit, Node test runner), `npm run test:e2e` (Playwright + mock API)
- `scripts/` - `package.js` (store zip), `verify-package.js` (release hygiene), `package-files.js` (the shipped file list)
- `docs/` - API contract, auth architecture, credential exposure report, remediation backlog

Commands: `npm run build`, `npm run watch`, `npm test`, `npm run test:e2e`, `npm run verify`, `npm run package` (zip for the Web Store).
Always run `npm run build` and commit `dist/` after changing `src/`.

## Extension rules (do not regress)

- **Auth is Supabase JWT + refresh token only.** The `fr_` API-key system was removed from
  the backend (migration 008). Do not add `X-API-Key` headers or `/api/api-key` calls.
- **Only the service worker touches tokens.** Content scripts and the popup send
  `{ type: 'apiRequest', path, method, body }`. They never send a URL or an `Authorization` header.
  New endpoints must be added to the allowlist in `src/shared/apiPolicy.js`.
- **Token refresh is single-flight** in the service worker (refresh tokens rotate, so concurrent
  refreshes would log the user out). Do not add refresh logic anywhere else.
- **Sign-out clears `AUTH_STORAGE_KEYS`** (`authToken`, `refreshToken`, `user`). Add any new credential key there.
- **No valuation without market data.** Never derive a price range from the seller's asking price.
  Show "Insufficient market data" instead.
- **A listing needs both title and price** (`isCompleteListing`) before a lookup. Otherwise show the confirm form.
- **eBay sold data is matched by exact key** (`soldQueryKey`). No fuzzy or word-overlap reuse.
- **One fee multiplier**: `EBAY_FEE_MULTIPLIER` in `src/shared/constants.js`. Long term the backend should return profit.
- **Page-world data is untrusted** (`window.postMessage` from the GraphQL interceptor, URL params on eBay).
  Sanitize it and insert it with `textContent` / `escapeHtml`, never raw `innerHTML`.
- **No automatic screenshots.** `VISION_EXTRACTION_ENABLED` is `false`: the worker refuses capture and
  `/api/vision-extract` is not on the allowlist. Re-enable only with a user-initiated, consented flow.
  The capture code stays bound to the requesting tab and discards the image if the tab or URL changed.
- **The proxy builds URLs on the exact API origin and uses `redirect: 'error'`.** Never follow redirects with a token.
- **Sign-in hand-off:** the extension opens `/auth/extension?v=2` and reads tokens from the callback URL
  fragment (query string accepted for an older web app). Callback is matched on exact origin and path.
- The watchlist scanner is disabled (`WATCHLIST_SCANNER_ENABLED`). The GraphQL interceptor, eBay reader
  and DOM cascade are scheduled for removal in V2. Do not extend them.

## Known gaps

- Sign-in still passes long-lived tokens through a URL (fragment). Target is a PKCE code exchange with an
  extension-specific session. See `docs/AUTH_ARCHITECTURE.md`.
- The extension currently shares the website's Supabase session (same refresh-token family).
- Tokens live in `chrome.storage.local`, which content scripts can read (isolated world, not page scripts).
- The web app must accept Bearer JWTs on every endpoint (`flipradar` PR 1). Until that is deployed only
  `/api/extract` and `/api/auth/refresh` work from the extension.
- Status of every finding: `docs/REMEDIATION_BACKLOG.md`.

---

# FlipChecker Web - Reference

## What FlipChecker Is

FlipChecker is a SaaS platform + Chrome extension for Facebook Marketplace flippers. Users browse FB Marketplace, and the extension overlays real-time eBay pricing data so they can instantly see profit potential. The web app provides a dashboard to track deals, manage subscriptions, and configure alerts.

**Stack:** Next.js 16 (App Router) · React 19 · Supabase (auth + Postgres) · Stripe (subscriptions) · Tailwind CSS + shadcn/ui · Anthropic Claude (AI extraction) · eBay Browse API

---

## Cross-Repository API Contract

Full request/response shapes, error codes and consumers: **`docs/CROSS_REPO_API_CONTRACT.md`**.
Read it before changing any API call. Summary:

- Every endpoint takes `Authorization: Bearer <Supabase access token>`, attached by the service worker only.
- Content scripts may call (via the proxy allowlist): `POST /api/price-lookup`, `POST /api/deals`,
  `POST /api/extract`, `GET /api/alerts`, `POST /api/alerts/match`.
- Worker-internal: `POST /api/auth/refresh`, `GET /api/usage`.
- Disabled with their feature flags: `POST /api/vision-extract`, `POST /api/watchlist/alerts`.
- `extractionMethod` sent to `/api/deals` must be one of `graphql`, `ai`, `dom`, `meta`
  (`toApiExtractionMethod` maps `vision` to `ai` and `document_title` to `meta`).
- Limits: saved deals free 25 / flipper 1000 / pro unlimited (`403` over limit); daily lookups `429`.
- There is no API-key authentication. Do not reintroduce it.

---

## Authentication

Supabase session tokens only.

- Extension opens `/auth/extension?v=2`; the user signs in on the web app
- The page navigates to `/auth/extension/callback#token=...&refresh_token=...&user=...` (fragment, never
  sent to the server). Without `v=2` the web app uses the legacy query-string form.
- The service worker reads the tokens from the tab URL (exact origin and path check), stores them in
  `chrome.storage.local` and closes the tab
- Requests carry `Authorization: Bearer <access_token>`
- On a `401` the service worker calls `/api/auth/refresh` once (single-flight) and retries

---

## Database Schema (Key Tables)

### `profiles`
- `id` (UUID, matches auth.users), `email`, `tier` (free/flipper/pro)
- `stripe_customer_id`, `stripe_subscription_id`, `subscription_status`
- `lookups_used_today`, `lookups_reset_at`, `deals_saved_count`

### `deals`
- `user_id`, `fb_listing_id` (unique per user for dedup)
- `extraction_method` (graphql/ai/dom/meta)
- `source_url`, `listing_title`, `user_asking_price`
- `location`, `seller_name`, `condition`, `description`, `images` (JSONB)
- `ebay_estimate_low/high/avg`, `ebay_search_url`, `estimated_profit_low/high`
- `status` (watching/contacted/purchased/sold/passed/expired)
- `purchase_price`, `sold_price`, `actual_profit`, `notes`

### `price_cache`
- `search_query`, `source`, `price_low/high/avg/median`, `sample_count`
- `expires_at` (24h TTL), shared across all users

### `alerts` / `alert_matches`
- Price alert definitions and triggered match notifications

---

## Tier System

| | Free | Flipper ($19/mo) | Pro ($39/mo) |
|---|---|---|---|
| Price lookups/day | 10 | 150 | 10,000 |
| Saved deals | 25 | 1000 | Unlimited |
| Price alerts | 1 | 20 | 100 |
| Watchlist filters | 1 | 20 | 100 |
| eBay data | Active listings less 20% (`estimate`) | Active listings less 15% (`ebay_active`) | Sold listings (`ebay_sold`) |

Limits are as enforced in code (`increment_usage`, `get_tier_limits`, route handlers), which may differ from the pricing page.

---

## Key Business Logic

- **Profit estimation:** `(ebayPrice * 0.87) - askingPrice` (13% eBay+PayPal fees). The extension uses the same 0.87 via `EBAY_FEE_MULTIPLIER`.
- **Actual profit (on sale):** `(soldPrice * 0.84) - purchasePrice` (16% total fees)
- **eBay price calculation:** Fetches active listings, strips outliers at 10th/90th percentile, calculates low/high/avg/median
- **Usage tracking:** RPC function `increment_usage()` checks tier limits before allowing lookups and extractions (service role only since migration 007)
- **Daily reset:** `reset_daily_usage()` resets counters (cron-triggered)

---

## Environment Variables (Web App)

```
NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY
EBAY_APP_ID / EBAY_CERT_ID
ANTHROPIC_API_KEY
STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET / STRIPE_PRICE_FLIPPER / STRIPE_PRICE_PRO
NEXT_PUBLIC_APP_URL
```
