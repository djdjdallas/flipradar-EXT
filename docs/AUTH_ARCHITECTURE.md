# Extension authentication: feasibility spike and recommendation

Status: **desk analysis. Nothing here was implemented or run against a Supabase project.**
Statements about Supabase behaviour come from its documentation and need a spike on a non-production project.

## Today

- The web page hands the **website's own session** (access + refresh token) to the extension through a URL.
- Website and extension therefore share one Supabase session and one refresh-token family.
  Whichever side refreshes first rotates the token; the other side is then holding a used token.
  Expect unexplained sign-outs on one side, and signing out of the website kills the extension.
- Extension sign-out only deletes local storage. The session stays valid on the server.

## Options

### 1A. Supabase OAuth 2.1 server (native) - recommended

Supabase Auth can act as an OAuth 2.1 authorization server: authorization code with PKCE, refresh tokens,
public clients without a secret, and a consent page that you host. The extension becomes a registered public client.

Flow:
1. Extension creates `code_verifier`, `code_challenge` (S256) and `state`, then calls
   `chrome.identity.launchWebAuthFlow` with the project's authorize URL and
   `redirect_uri = https://<extension-id>.chromiumapp.org/cb`.
2. User signs in on the web app if needed and approves on a consent page under `/oauth/consent`.
3. Supabase redirects to the `chromiumapp.org` URL with `code` and `state`. That URL is intercepted by Chrome
   and never reaches any server.
4. Service worker checks `state`, then POSTs `code` + `code_verifier` to the token endpoint and stores the tokens.

### 1B. Extension-specific Supabase session minted by the web app (native tokens, custom exchange)

Fallback if 1A is not available on the project's plan or the consent UX is unwanted.
1. Same PKCE values, sent to `/auth/extension`.
2. Signed-in page POSTs to a new `/api/auth/extension/authorize`. The server stores
   `{ sha256(code), user_id, code_challenge, expires_at (60s), used_at }` in a table only the service role can read.
3. Extension POSTs `code` + `code_verifier` to `/api/auth/extension/token`. The server marks the code used in one
   atomic `UPDATE ... WHERE used_at IS NULL AND expires_at > now()`, verifies the challenge, then mints a **new**
   Supabase session for that user (admin `generateLink` followed by `verifyOtp` on the server) and returns it.

### 2. Custom extension session (own tokens or self-signed JWTs) - not recommended

Opaque tokens in your own table, or JWTs signed by the web app with the project's JWT secret.

## Comparison

| Concern | 1A Supabase OAuth server | 1B Minted Supabase session | 2 Custom session |
|---|---|---|---|
| Session issuance | Supabase token endpoint | Your route, using service-role admin calls | Your route and your signing code |
| User identity binding | Supabase binds code to the signed-in user and client | Your table binds code to `user_id` from the cookie session | Yours to get right |
| RLS compatibility | Native Supabase JWT, `auth.uid()` works, carries a `client_id` claim you can use in policies | Native Supabase JWT, no policy changes | Only if you sign JWTs with the project secret. Opaque tokens force service-role queries, which bypasses RLS. |
| Refresh-token rotation | Native, own token family | Native, own token family | You build rotation and reuse detection |
| Replay protection | Single-use code, PKCE, `state` | Single-use code (atomic update), 60s expiry, PKCE, `state` | You build all of it |
| Revocation | Per-client grant revocation and normal session sign-out | Sign out that one session (`scope: local`) from a revoke route | You build a denylist; access tokens stay valid until expiry |
| Rate limits | Supabase Auth limits | Supabase OTP verification limits apply to the server's IP, which is shared on Vercel. Needs checking. | Yours |
| Storage security | Same for all: tokens in `chrome.storage.local`, readable only by the service worker once content scripts stop using storage directly (`setAccessLevel`) | same | same |
| Website session impact | None. Independent session. | None. Independent session. | None |
| New code to own | Consent page, client registration, extension flow | Two routes, one table, cleanup job, extension flow | Everything, including key management |
| Main risk | Newer Supabase feature; confirm availability and limits for your plan | `generateLink` replaces any pending magic link for that user; service-role code on an auth path needs careful review | A leak of the signing secret is a total authentication bypass for every user |

## Recommendation

**Go with 1A**, with 1B as the fallback. Both give the extension its own Supabase-native session, keep RLS
unchanged and stop the shared-session sign-out problem. 1A has the least security-critical code of your own.

**Do not build option 2.** Authorization implication: any server that can sign a JWT with the project secret can
impersonate any user, including with elevated roles, and such tokens are invisible to Supabase session
revocation. That needs explicit approval and I do not think it is justified here.

Both recommended options also let the manifest drop the `tabs` permission (the redirect is captured by
`chrome.identity`, which needs the `identity` permission instead) and remove tokens from page URLs entirely.

## Spike plan before committing (about half a day, non-production Supabase project)

1. Confirm the OAuth server is available on the project's plan and enable it.
2. Register a public client with a `chromiumapp.org` redirect URI. A fixed extension ID needs a `key` in the manifest.
3. Run the flow from an unpacked extension and confirm: RLS with the issued token, refresh rotation, that the
   website session keeps working after the extension refreshes, and that revoking the grant ends the extension session.
4. Confirm how unsigned-in users reach the consent page after email and Google sign-in.

## Estimate

| Option | Web app | Extension | Tests |
|---|---|---|---|
| 1A | 1 day (consent page, client registration) | 1 day | 0.5 day |
| 1B | 1.5 days (two routes, table, migration, cleanup) | 1 day | 1 day |

Sources: [Supabase OAuth 2.1 Server](https://supabase.com/docs/guides/auth/oauth-server),
[OAuth 2.1 flows](https://supabase.com/docs/guides/auth/oauth-server/oauth-flows),
[Getting started](https://supabase.com/docs/guides/auth/oauth-server/getting-started)
