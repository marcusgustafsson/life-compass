# Workspace overview implementation plan

> **For agentic workers:** Use executing-plans inline with TDD and one independent final review.

**Goal:** Select personal, group or combined context and read only authorized workspace metadata.
**Architecture:** One-statement PostgreSQL projection behind existing session/RLS boundary; URL-driven React overview and native Select. No new schema or content modules.
**Tech Stack:** Existing TypeScript, PostgreSQL, Fastify, Zod, React Router/Query, owned CSS Modules and Storybook.
**Spec:** docs/superpowers/specs/2026-12-20-workspace-overview-design.md

## Global constraints

- Keep existing account/readiness flows and default sign-in destination unchanged; work in the existing isolated branch/PR.
- Runtime role and transaction-local actor remain mandatory. No actor from caller input; no other person's workspace or profile data.
- Combined overview is read-only, scoped by current permissions; no fake planning metrics.
- Native semantic controls, Swedish externalized messages, actor/context cache keys, AbortSignal and explicit error states.
- No cloud provisioning, merge, content tables or speculative migrations.

## Review focus

- Same-name groups must be distinguishable in the selector.
- Late responses after switching contexts must not restore previous cards or labels.
- Denied selected workspace must not survive in combined-list cache or selector.
- Browser back/forward and signed-out direct links must preserve intended context without external redirects.
- Query failure/retry must not present stale authorization as current.

### Task 1: Authorized projection and API

Files: packages/contracts/src/overview.ts and exports; packages/database/src/overview.ts and exports; apps/api/src/identity/routes.ts, overview-routes.ts; API integration tests; accounts returnPath schema/tests.
Interfaces: WorkspaceSummary{id,kind,name,role,groupId,memberCount}; Overview{workspaces:WorkspaceSummary[]}; createOverviewStore(pool).read(actor,id?:string):Promise<Overview>. GET /api/overview and /api/overview/:id require session actor. Existing error handler sanitizes errors.

- [ ] RED: extend real-PG API tests for combined/single personal+two groups, anonymous/outsider/partner-private denial, malformed/missing IDs, immediate membership removal and owner transfer. Add direct runtime/withActor assertions. Test internal overview return paths accepted and external paths rejected. Run pnpm test:integration and pnpm test; expect absent routes/return paths.
- [ ] GREEN: explicit schemas and one-statement authorized projection; register GET routes within existing session plugin. Use a passed authenticated-actor function rather than duplicating session logic. Extend bounded return-path allowlist.
- [ ] Verify all database/API/unit tests plus typecheck/lint. Commit.

### Task 2: Context selector and overview journey

Files: apps/web/src/overview/{page.tsx,messages.ts,overview.module.css}; account/router.tsx and shared error presentation; shell/messages; packages/design-system/src/select.tsx and styles; Storybook stories/catalog checks; e2e/overview.spec.ts.
Interfaces: Task 1 DTOs. `/overview` combined, `/overview/:id` selected; selector derives authorized choices. Query keys `['overview',actorId,context]`, AbortSignal to api(). New Select accepts native select props plus label/hint and children, uses unique IDs.

- [ ] RED: real browser scenario personal/group/combined, stable keyboard selector focus, refresh/history, delayed response isolation and revoked group recovery; Storybook Select examples missing. Run the new tests and observe failures.
- [ ] GREEN: implement selected/combined cards and functional links, native Select, loading/no-access/retry states. Do not retain inaccessible selector options after denial or show cached cards while revalidating. Keep the existing account/privacy boundary.
- [ ] Verify all app/catalog browser tests, axe light/dark desktop/mobile, visual screenshots, typecheck/lint/format/build. Commit.

### Task 3: Review and delivery

- [ ] Independent final review of branch integration; important findings get red–green regressions and full checks.
- [ ] Update roadmap, architecture/design-system docs and execution evidence with exact implemented boundaries and counts. Keep future content authorization explicit.
- [ ] Push existing branch/draft PR; verify both GitHub workflows. Preserve worktree, no merge/deployment.
