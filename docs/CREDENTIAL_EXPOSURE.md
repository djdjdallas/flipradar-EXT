# Credential exposure: extension sign-in tokens in analytics

Status: **reproduced locally, fix in `flipradar` PR 2, production scope not yet measured.**
No production session was revoked and no analytics record was modified.

## What happened

The extension sign-in ended on `/auth/extension/callback?token=<access>&refresh_token=<refresh>&user=<json>`.
PostHog was initialised on every page, including that one.

| Channel | Evidence | Kind of evidence |
|---|---|---|
| PostHog `$pageview` event, property `$current_url` | Full callback URL with both tokens seen in the `/ingest/e/` request body | Reproduced in real Chromium against `next dev` on `main`, analytics intercepted locally |
| PostHog person profile, `$initial_current_url` (`$set_once`) | Same URL seen in the `$set` event and in the `/ingest/flags/` request | Reproduced, same run |
| `Referer` header on same-origin requests from the callback page | Token URL sent as Referer on about 24 asset requests | Reproduced, same run |
| Web server and CDN request logs | The callback is a normal GET, so the query string is in the request line. On the Google path it was also in a server `Location` redirect. | Static (code reading). Log retention not checked. |
| PostHog session replay | Would record the URL if replay is enabled for the project | Not determined. Replay is a project setting, not in code. |
| Browser history | The URL stayed in the tab until it closed | Reproduced |

## Affected scope (from code history, not from production data)

- **Who:** every user who connected the extension.
- **When:** from 2026-02-17 (commit `ab6bce8` added PostHog) until PR 2 is deployed. The callback flow itself dates from 2026-01-12.
- **What:** Supabase access token (expires after about an hour), refresh token, user id and email.
- **Residual risk of old refresh tokens:** Supabase refresh tokens are single-use. One captured at sign-in stops
  working once that session next refreshes, and replaying a used one normally revokes the session. A token from a
  session that never refreshed again is still valid. This is from Supabase's documented behaviour, not tested here.

## What I could not do

Count affected events. There is no PostHog API key in this environment, and the FlipChecker Supabase project
is not connected. Run these in PostHog (SQL editor). They return counts only and print no token:

```sql
select count() as events,
       count(distinct person_id) as people,
       min(timestamp) as first_seen,
       max(timestamp) as last_seen
from events
where properties.$current_url like '%/auth/extension/callback%token=%'
```

```sql
select count() as people_with_token_in_profile
from persons
where properties.$initial_current_url like '%/auth/extension/callback%token=%'
```

Also check: PostHog project settings for session replay, and who has access to the PostHog project and Vercel logs.

## Fix (PR 2, `fix/auth-callback-token-exposure`)

- Analytics does not start on any page load whose URL carries credentials.
- Every analytics event is redacted (`before_send`) as a second layer: token-like parameters and bare JWTs.
- The callback page removes the tokens from the address bar on mount.
- `Referrer-Policy: no-referrer` and `Cache-Control: no-store` on `/auth/extension/*`.
- Google sign-in for the extension no longer puts tokens in a server redirect.
- Extensions from 1.4.0 get the tokens in the URL fragment, which is never sent to the server.

Remaining after the fix: an already-installed extension (before 1.4.0) still uses the query string, so its tokens
still reach the web server's request log. That closes when 1.4.0 is published, or fully with the code exchange.

## Proposed response (needs your approval, nothing done)

1. Deploy PR 2.
2. Run the two count queries and record the numbers here.
3. If the count is above zero: sign out all sessions for the affected users (or all users, which is simpler and
   only costs a re-login). In Supabase this is a per-user global sign-out through the admin API.
4. Delete the matching PostHog events and the `$initial_current_url` person property for those people.
5. Check Vercel log retention and drains.
6. Decide whether affected users need to be told. Consider your own obligations here; I am not giving legal advice.
