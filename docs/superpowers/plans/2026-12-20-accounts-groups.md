# Accounts and groups implementation plan

> **For agentic workers:** Use executing-plans inline with TDD and one independent final review.

**Goal:** Register/sign in through the configured identity adapter, create groups and accept email-bound invitations without exposing private workspaces.
**Architecture:** Cognito/OIDC + server-side sessions; explicit fictional local identity; restricted PostgreSQL functions/RLS; Swedish React pages. One owner per group, transferable only to a current member, simplifies the last-owner invariant. Read-only personal sharing remains a future content-module capability.
**Tech Stack:** Existing React/Fastify/PostgreSQL stack, openid-client, Fastify session/cookie/CSRF/rate-limit plugins and React Router.
**Spec:** docs/superpowers/specs/2026-12-20-accounts-groups-design.md (builder check: nothing important left).

## Global constraints

- Preserve private/group boundaries and all existing readiness tests; no AWS provisioning or outbound mail.
- Development identity is explicit, uses fictional .test addresses and is rejected outside development/test. Cognito configuration is required for real signup.
- API derives actor only from session; all private queries use transaction-local context on the same connection. No raw invitation tokens or session secrets in logs.
- One personal workspace per user and one shared workspace per group. Invite expiry seven days; verified recipient, single-use, explicit acceptance and revocation.
- Validate input, use no-store/no-referrer, clear private UI state on logout and do not render stale group data after denial.

## Review focus

Concurrent accept/revoke/remove/transfer must serialize on the group row; expired sessions must not revive through ordinary writes; stale email claims must not consume invitations for a different identity; return paths must never redirect outside this app; inline Storybook examples must remain readable/uniquely labeled.

### Task 1: Persist users, workspaces, groups and invitations

Files: packages/database/migrations/0001_identity_groups.sql, journal, packages/database/src/groups.ts and groups.integration.test.ts, probe readiness integration tests.
Interfaces: verified identity provisioning returns internal UUID; withActor(pool,userId,fn) scopes one transaction; group operations accept actor UUID and validated values and return explicit DTOs.

- [x] RED: real restricted-role tests for idempotent provisioning, private isolation, group membership visibility, wrong recipient/unverified/expired/revoked/replayed/concurrent invitations, owner transfer/leave/remove, rollback and pooled identity reset. Run pnpm test:integration; expect missing tables/functions.
- [x] GREEN: explicit migration, FORCE RLS, narrow SECURITY DEFINER functions with fixed search_path/PUBLIC revoked, owner-only admin policy, no runtime direct mutations. One owner foreign-keyed to membership, deferred for atomic creation/transfer.
- [x] Verify all integration tests and update required readiness migration. Commit.

### Task 2: Sessions, identity and API

Files: apps/api/src/identity/_, apps/api/src/groups/_, packages/contracts/src/accounts.ts, app/server configuration, .env.example, API/integration tests.
Interfaces: identity adapter begin/complete; PostgreSQL session store; GET /api/session returns nullable current user, mode and CSRF token. Protected /api/groups CRUD/membership/invitations call Task 1; /auth/start,/auth/callback,/auth/logout and development account endpoint manage sessions.

- [x] RED: configuration and session/API tests for production rejection, registration provisioning, anonymous denial, verified recipient, CSRF/Origin, expiry/revocation/rotation, internal-only return paths and stable errors. OIDC test fixture verifies actual code/PKCE exchange through maintained libraries.
- [x] GREEN: install pinned libraries, implement identity/session/store contracts and validated routes. Cognito signup uses managed login; local fictional registration takes .test email and display name only. Add bounded rate limits.
- [x] Verify unit/API and PostgreSQL integration suites, typecheck/lint. Commit.

### Task 3: Account and group journeys

Files: apps/web/src/account/*, routes/main/Shell/messages, design-system Field and stories, e2e account/group tests.
Interfaces: consume Task 2 DTOs; preserve invitation return path across sign-in; render loading/error/no-access states explicitly.

- [x] RED: component/browser cases for create test account, skippable onboarding, create group, invitation acceptance by a second account, removal denial, owner transfer/leave and logout. Verify keyboard/mobile behavior and no private workspace disclosure.
- [x] GREEN: Swedish account/groups/detail/join pages using React Router, Field and existing buttons/tokens. Development labels remain explicit; Cognito mode offers real provider registration/sign-in. No fabricated goals or private-content sharing UI.
- [x] Verify app E2E, Storybook/axe, build, typecheck/lint/format. Commit.

### Task 4: Review and delivery

- [x] Run all test layers, built app/catalog and credential-free synth; visually inspect key mobile and focus states.
- [x] One independent final review; important findings get reproducing red–green tests and full regression verification.
- [x] Update ADR/security/architecture/roadmap terminology from household to groups where current, preserve original source. Record implementation vs live Cognito/deployment limits.
- [x] Push existing branch/PR, verify real GitHub CI and record evidence. Keep worktree and draft PR; no merge or deployment.
