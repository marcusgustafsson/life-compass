# ADR 0050 — 90-day sessions and home-screen installation

Supersedes the one-hour session limit in [ADR 0008](0008-accounts-groups-and-invitations.md). Everything else there stands: server-side PostgreSQL sessions, rotation on sign-in, logout tombstones, exact Origin and CSRF, and no persisted identity-provider tokens.

## Decision

- An application session lasts 90 days from sign-in. It is absolute, not sliding: use never extends it. The identity token only proves the sign-in and no longer bounds the session.
- The cookie is unchanged apart from its expiry: server-set, `HttpOnly`, `Secure` over HTTPS, `SameSite=Lax`. Nothing about the session is stored in script-readable browser storage.
- The web app ships `manifest.json` (`display: standalone`, start `/overview`) and opaque PNG icons, including a 180px `apple-touch-icon`, so it can be added to a phone home screen. There is no service worker and no offline mode.

## Why

Signing in again every hour made phone use impractical for the household beta. The session already lives in the application database, so a longer lifetime needs no refresh tokens.

## Consequences and limitations

- A user disabled or deleted in Cognito keeps access until the session expires. End it early by setting `revoked` on that user's rows in `kompass.auth_sessions`. There is no administrative screen for this.
- An unlocked phone gives access to private and financial data for up to 90 days. The device lock is the protection.
- A session can expire in the middle of use on day 90. Sliding renewal is a possible follow-up; it requires changing the store's `LEAST(expires_at, …)` rule.
- Session rows now stay valid far longer. Cleanup of expired rows remains the open deployment gate from ADR 0008.

## Verification

The account integration test checks the 90-day cookie and database expiry and the existing rotation, logout and forced-expiry behaviour. The OIDC fixture test checks that a five-minute identity token does not shorten the session. A unit test checks the manifest, links and PNG dimensions, and the production build contains them. Not verified: installation, managed login and email-code sign-in inside the installed app on a physical iPhone, and cookie retention there over weeks.
