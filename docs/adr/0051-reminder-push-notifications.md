# ADR 0051 — Content-free push notifications for reminders

Extends [ADR 0015](0015-private-in-app-reminders.md), which introduced no external notification provider. The in-app inbox remains the record of a delivered reminder. Builds on the installable app in [ADR 0050](0050-long-sessions-and-home-screen-install.md).

## Decision

- A person can turn on notifications per device from the reminders page. The browser asks for permission only after that explicit action. On an iPhone this is available only in the app added to the home screen.
- The server sends a Web Push request with VAPID and **no payload**. The service worker shows a fixed text ("Du har en påminnelse."). No title, workspace, group or time leaves the server, reaches the push service or appears on a lock screen.
- Only the push endpoint URL and its owner are stored. Endpoints are accepted only at the Apple, Google, Mozilla and Windows push services, checked at the API and again before sending, because the worker makes outbound requests to them.
- No role has privileges on `kompass.push_subscriptions`. The runtime role registers and removes the actor's own endpoint through two functions; the worker role reads the targets of a delivered reminder and forgets dead endpoints through two others. The worker privilege audit allows exactly these.
- A device belongs to whoever registered it last. Logging out unsubscribes the device. A person keeps at most ten devices; the oldest is dropped.
- The worker holds the VAPID private key; the API holds only the public key. Without keys the setting is hidden and reminders work as before.
- No push library is added: an empty push needs only a signed token, which Node's `crypto` provides.

## Consequences and limitations

- The push is sent after the delivery commits and is best effort. A crash or a push-service failure loses the notification, not the inbox entry. There are no retries and no outbox.
- The setting applies to all of a person's workspaces. There is no per-workspace push choice beyond the existing reminder preference.
- The service worker does not handle a browser-initiated subscription change; the person turns notifications on again.
- No icon badge count and no offline mode.
- Migration `0038_push_subscriptions` is numbered and timestamped after the unmerged 0036 and 0037 so that databases which already applied those accept it. It must not be released to a database before they are merged.

## Verification

Unit tests cover endpoint validation, the signed empty request, expired-device handling and the worker hook. PostgreSQL integration tests cover authentication, CSRF, owner-only targets, delivery state, shared-device transfer, the device limit and role privileges. Component tests cover the device setting and logout. Not verified: a real push service, a physical iPhone, the hosted worker's outbound access, and a browser end-to-end flow (headless browsers cannot grant push permission against a real service).
