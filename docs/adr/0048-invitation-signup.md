# ADR 0048 — Invite-only registration for Samtid

Supersedes the app MFA and manual enrollment policy in [ADR 0046](0046-private-beta-identity.md). Keep the Stockholm pool, verified email, issuer and subject identity, PKCE login, and independent personal workspaces. App MFA is off by request. Password and email code are alternate first factors. Protect the mailbox accordingly. AWS operator authentication is unchanged.

## Acceptance and privacy

- An owner shares a seven-day, single-use link for an email address. Existing members can log in directly. A new recipient chooses a password and verifies the mailbox once. No temporary password or authenticator setup.
- A signed-out visitor sees no group name or recipient address. The browser sends the password and confirmation code directly to Cognito. The invitation token travels in transient SignUp validation data. Never log the sign-up event, proof, link, code or credentials.
- The pre-sign-up trigger checks a digest of the invitation hash and normalized address against a read-only endpoint. It requires a 204, rejects missing data and redirects, and has no AWS permissions. The endpoint returns no identity or group details. Direct managed registration cannot supply a valid invitation. The guard rejects administrative creation too.
- Registration and membership are separate. A recipient signs in after confirmation, chooses a display name on first login, sees the group and explicitly accepts. Acceptance still checks verified, unique email, token, expiry and status under lock. Revocation after registration prevents joining but does not delete the account. No private workspace is shared.

## Rollout

Leave both switches disabled until approved. Check the exact release and host snapshot recovery before upgrading. Migration 0036 only adds a restricted function. Set INVITE_SIGNUP=true for the API, verify bogus proofs fail, then synthesize with `INVITE_SIGNUP=true pnpm beta:identity`. Review the deployed template and preserve imported IDs. Reject replacements. Only enable self-registration together with the trigger in the same pool update. Check that the permission targets just that pool. For rollback restore administrator-only creation before removing the guard, then turn off the API switch. Keep all existing records and migrations.

Local tests use invented accounts and a simulated Cognito endpoint. Confirm delivery, sign-in and acceptance with an authorized second person before treating the whole journey as verified.
