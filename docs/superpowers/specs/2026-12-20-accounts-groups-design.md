# Accounts, groups and invitations

## Intent and agreed behavior

The user wants account registration and invitations to family or friends, generalized to groups. They explicitly selected a shareable invitation link for the first version (no invitation-email delivery) and read-only sharing of personal content plus separately editable shared group content. One account may belong to several groups. Joining never grants access to personal workspaces.

This delivery implements the account/session and group-membership journey (roadmap 3.1 and 3.2), including the authorization required by those endpoints. Content-specific sharing arrives with the corresponding goals/reflection modules. Do not invent planning content or claim sharing is already implemented. Group is the product/domain term; family is an example of a group.

## Approach

Keep the accepted Cognito/OIDC architecture. Use a maintained OIDC client for authorization code + PKCE, with API-managed PostgreSQL sessions and Secure/HttpOnly/SameSite cookies in hosted environments. Cognito owns real signup, email verification, credentials and recovery. No application password storage. Add an explicit development-only fictional account adapter so the complete membership journey can be exercised locally without AWS. It must reject production startup and label test-account UI clearly. Real Cognito interoperability remains a live configuration/release check until the user's AWS identity resources are approved/configured.

An application-owned password database would add a second credential system and conflict with the accepted Cognito target. Provisioning Cognito immediately would require account, cost and deployment approval. The chosen adapter boundary supports local implementation now and the established hosted identity later.

Use a server-session library and CSRF plugin; reject wrong Origin on browser mutations. Session rotation, expiry and logout revocation are server-side. Identity comes only from validated OIDC claims or the explicit fictional adapter. Require verified email before invitations can be accepted. Never identify/merge accounts by email alone; unique issuer + subject maps to an internal user UUID.

## User journey

- Account page: register/sign in using Cognito when configured, or clearly labeled local test accounts in development. No real-password fields in development mode.
- First sign-in provisions one personal workspace idempotently. Minimal display-name onboarding is skippable.
- Groups page: create a named group, list existing groups, and enter a group. Creation makes the creator owner and provisions its shared workspace atomically.
- Owner creates an invitation for a specific email and copies a single-use link. Link expires after seven days and can be revoked. Only the creation response contains the raw secret; persisted invitations use its hash.
- Recipient opens the link, signs in/registers if needed, reviews the group invitation, then explicitly accepts it. Preserve only validated internal return paths across login. Invalid, expired, wrong-recipient, revoked and consumed invitations never grant membership.
- Members see group name and member display names/roles, not members' private workspace or email records. Owners may revoke pending invitations, remove members and transfer ownership. Members can leave; the last owner must transfer before leaving. Removal takes effect on subsequent requests.

## Persistence and authorization

Implement only users, server sessions, groups, workspaces, memberships and invitations. Personal workspace ownership is unique; each group has one shared workspace. Use explicit migrations, foreign keys, transactional provisioning/acceptance and group-level serialization for membership changes.

Use the existing restricted runtime role. Apply FORCE RLS to identity/workspace/group-owned tables, with transaction-local actor context. Policy helper functions and narrow mutation/provisioning functions, if needed, are SECURITY DEFINER with fixed search_path and revoked PUBLIC execution. Their administrative access is explicit; runtime users cannot assume the migration role. Auth-session lookup precedes identity and is an isolated server-only persistence concern, not a workspace content API. Test unauthenticated, unrelated, wrong-recipient and removed actors using the real runtime role, including reused connections and rollbacks.

Invitation links and auth data must not enter logs or third-party requests. Use no-store and no-referrer responses. Session secrets stay outside source. Validate bounded names/email/token inputs; map database/identity errors to stable non-sensitive responses.

## UI and verification

Use Swedish messages, existing CSS tokens/native components, accessible Field and button feedback where needed, and React Router for real pages. Respect loading, empty, error and expired-session states. Clear private query state on logout/account changes; never show previous group data after permission failure. Keep the existing readiness screen and its regression coverage.

TDD coverage: idempotent account/personal-workspace provisioning; session rotation/expiry/logout; wrong Origin/CSRF; production rejection of development identity; OIDC flow using an isolated standards fixture; group creation and member visibility; verified-recipient, expiry, revocation, replay and concurrent acceptance; last-owner/transfer/removal; RLS direct denial and pool isolation; full two-account browser invitation journey at mobile/desktop with keyboard and axe. Add Storybook documentation/tests for any newly used shared control.

## Boundaries

No paid AWS provisioning, outbound invitation emails, real-user seeding, content-specific sharing, full dashboard, or hosted release is included. Cognito signup is implemented as an integration and configuration boundary, not falsely reported as already deployed. Full manual assistive-technology auditing remains a release gate. Preserve the existing draft PR/worktree and update its scope and roadmap with actual evidence.
