# In-app Reminders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking. Continuous inline execution is already authorized; one final fresh-context read-only reviewer, no implementation delegation.

**Goal:** Deliver private, explicitly enabled workspace reminders and a retryable local worker that produces one in-app delivery.

**Architecture:** PostgreSQL owns reminders, preferences and atomic inbox delivery. The ordinary restricted API role serves owner-scoped routes; a separate restricted worker role can only execute bounded candidate/delivery functions. React provides native Swedish scheduling/inbox controls.

**Tech Stack:** Existing pinned TypeScript/React/Fastify/Zod/PostgreSQL/Temporal, no new dependencies.

**Spec:** docs/superpowers/specs/2026-12-21-reminders-design.md

## Global Constraints

- Start only after weekly planning delivery passes both exact-HEAD CI runs. Use the existing worktree/branch/draft PR; no merge/cloud/external delivery.
- Private per person/workspace, off by default; group membership never reveals another member's reminders. Authorization precedes every replay/read/delivery.
- One-shot title1..80, future instant within366days, optional Monday week link, at most100 active reminders;50-entry inbox pages; worker batches1..50.
- Server-owned DST resolution and original source zone/offset display. No browser TZDB validation of persisted response zones.
- Opt-out atomically cancels all pending/retry/failed records. Re-enable does not revive them.
- Retry delays1/5/15/60minutes; fifth failure becomes failed. Stable create UUID and unique reminder delivery.
- Migration0015 stays editable until final review/application. Never edit applied0014 or drop local data. Real restricted migration-role tests must pass.
- Worker uses separate credentials, only local development/test modes and aggregate logs. No implicit dev startup or external service.
- Externalized Swedish UI, native semantics/CSSModules/tokens; keyboard/mobile/themes/axe; drafts and all denials obey existing privacy boundaries.

Self-review: ownership/auth, temporal bounds, retry identity, restricted-role setup, complete UI and delivery each have an owning task. Retry belongs toTask2 with worker state; Task1 does not expose a placeholder. Source-zone edits preserve stored meaning and new creation checks the displayed workspace zone. No implementation starts before weekly delivery.

## Review Focus

- A reminder due while membership is being removed or opt-in is being disabled must either complete before that ordered change or be suppressed; no later delivery/read after denial.
- A delivery insert succeeds but a following state write fails, or the database response is lost: retry produces one inbox row and consistent queue state.
- A formerly failed or cancelled reminder is encountered by a stale worker candidate: current state wins and no cancelled backlog revives on enable.
- A stored source zone is missing from browser timezone data, or its clock rolls back: due time remains understandable and history readable without local conversion.
- A delayed mutation or direct history denial arrives while a different workspace/editor is active: no labels reappear and no newer draft is replaced.

### Task 1: Private preferences and scheduled reminder API

**Files:** packages/contracts/src/reminders.ts, reminders.test.ts, package.json exports; packages/database/migrations/0015_reminders.sql; packages/database/src/reminders.ts, reminder-time.ts, reminder-time.test.ts, package exports; apps/api/src/reminder-routes.ts, identity/routes.ts, reminders.integration.test.ts; docs/adr/0015-private-in-app-reminders.md.

**Interfaces:** Contracts reminderInput={id UUID,title,localStart,timeZone bounded string,disambiguation reject|earlier|later,weekStart nullable}; reminderUpdate adds expectedVersion and retains id; preferenceInput={enabled,expectedVersion}; mutationVersion={expectedVersion}. DTO reminder includes source timeZone,dueAt,sourceOffset,state,attempts,nextAttemptAt,version. Preference DTO={enabled,version}, absent version0. Context={timeZone,now}; active list at most100. createReminderStore(pool).context/read/preferences/create/update/cancel(actor,w,...). GET /reminders/context and /reminders; POST /reminders/preferences, /reminders, /reminders/:reminderId/edit|cancel. API errors use established CONFLICT/NOT_FOUND/INVALID_INPUT/RANGE_TOO_LARGE handling. Creation checks the displayed timeZone still equals the workspace zone; editing preserves and uses the stored original zone. No worker/retry function yet.

- [x] Write contract tests: empty/81-character title, invalid/partial Monday week, ambiguous choice shape, UUID normalization, response zone is a bounded string. Example assertions:

```ts
expect(reminderInput.safeParse({ ...valid, title: '' }).success).toBe(false);
expect(
  reminderInput.safeParse({ ...valid, title: 'x'.repeat(81) }).success,
).toBe(false);
expect(
  reminderInput.safeParse({ ...valid, weekStart: '2027-01-03' }).success,
).toBe(false);
expect(reminderInput.parse({ ...valid, id: valid.id.toUpperCase() }).id).toBe(
  valid.id,
);
```

Run `pnpm exec vitest run packages/contracts/src/reminders.test.ts`; Expected: missing module/export RED.

- [x] Implement contracts and run the same command; Expected: all cases pass. Before writing reminder-time.ts, add literal tests and run its missing-module RED: Stockholm2027-03-28T02:30 rejects a gap;2027-10-31T02:30 earlier/later differ by60minutes; exactly366days is accepted and366days+1minute rejected; unchanged metadata retains stored instant/offset. Then add resolveReminderTime(input: Pick<ReminderInput, 'localStart' | 'timeZone' | 'disambiguation'>, now: Date, previous?) using resolveEventTime and calendarDisplay. Run `pnpm exec vitest run packages/database/src/reminder-time.test.ts`; Expected: all pass. Return dueAt/sourceOffset; retain stored instant/offset on unchanged local time/zone/disambiguation. Response schemas must not execute Intl zone checks. Pin literal clock bounds/DST with the pure resolver; API tests use dates relative to server now.
- [x] Write real-PG/API tests before routes/tables: empty read has no writes/off default; create requires opt-in;100/101 bound; author versus same-group member; removal cancels only the departing member and rejoining remains disabled; held removal versus create; foreign workspace IDs; stable create retry after edits/changed payload; optimistic edit/cancel; disabling cancels backlog and stale edits cannot restore it; DST gap/earlier/later and366-day bounds; raw role owner/reference/state constraints;14→15 upgrade preserves old weekly reviews and recurrence. Run focused integration command; Expected: absent routes/tables RED.
- [x] Implement0015 table/RLS/grants and transaction-scoped store/routes with typed errors and workspace-first locks. Runtime may not mark delivery or write attempt counters. Guard transitions and immutable initial payload/identity. Cancellation retains rows but removes them from active list. Insert guards check enabled preference and100-active cap under the workspace lock; state/identity fields remain constrained for raw runtime writes. An additive AFTER DELETE group_members trigger disables/cancels only OLD.user_id in the group workspace, with group→workspace lock order; rejoining never revives old consent or pending rows. No inputs accept a recipient.
- [x] Run focused then full `pnpm test:integration`, `pnpm test`, types/lint/format/build with dedicated TEST_DATABASE_URL; Expected: all pass. Commit implementation/evidence; no persistent0015 application.

### Task 2: Atomic delivery and restricted local worker

**Files:** extend0015; packages/database/local-init.sql; packages/database/src/local-roles-cli.ts, reminder-worker.ts, reminder-worker-cli.ts; package.json scripts/exports; apps/api/src/reminders.integration.test.ts; packages/database/src/reminder-worker.test.ts; .env.example; README.

**Interfaces:** DB due_reminder_ids(batch integer)→uuid rows; deliver_reminder(id uuid)→delivered|suppressed|skipped|retry|failed. Worker only. runReminderBatch(pool,limit=50)→aggregate counts, one transaction/function call per id; CLI `pnpm reminders:run [--watch]` WORKER_DATABASE_URL, NODE_ENV development/test, exact restricted role. `pnpm db:local-roles` owner URL initializes missing fictional local roles without changing existing role passwords or dropping data. Task2 adds store.retry(actor,w,id,expectedVersion), POST /reminders/:reminderId/retry and actor-authorized request_reminder_retry(w,id,version) SQL function (application role only) so the runtime cannot otherwise write attempts. User inbox GET /reminders/inbox?before=UUID&includeDismissed=false returns{items≤50,nextCursor nullable}; POST /reminders/deliveries/:deliveryId/dismiss is idempotent and owner-authorized.

- [x] Write failing tests against absent worker functions: kompass_app cannot execute, worker cannot read tables/provision identities, restricted migration owner can apply all migrations; concurrent identical candidates yield one inbox; injected state-update failure rolls back inbox and schedules correct backoff/fifth failure/manual retry; replay after response loss; held workspace/member locks order opt-out/revocation; stale cancelled/delivered candidates skip; re-enable never revives. Check aggregate output contains no content/IDs. Expected: focused PG tests RED on missing functions/role; initialize test role in isolated local test setup from the same role definition.
- [x] Implement fixed-search-path functions with PUBLIC/runtime execute revoked, member/preference/state/current-clock checks under locks, inner delivery subtransaction and bounded retries. Candidate list returns IDs only. Worker cannot supply actor/clock/body. Preserve outer locks on retry-state updates. Add stable cursor inbox reads/dismissals with raw update grant limits and owner/workspace checks.
- [x] Write CLI/unit tests before implementation for wrong role/mode/arguments, partial batch connection failure and graceful stop. Implement runner and local setup command; watch interval30seconds, no overlapping ticks, generic failure output; connection timeout3seconds, lock timeout2seconds, statement timeout5seconds and bounded shutdown. Role setup rejects production/non-loopback URLs and unexpected privileged existing roles without changing them. Expected: RED→GREEN without real external effects.
- [x] Run real-PG suite, unit/static/build and direct role tests; Expected: all pass including existing restricted migrator. Document existing-volume role setup explicitly; do not apply0015 persistently before final review. Commit.

### Task 3: Native reminders and inbox journey

**Files:** apps/web/src/reminders/{page,forms,messages,styles.module.css}; router, workspace/overview navigation; accounts returnPath; e2e/reminders.spec.ts and fixture-only worker/database hooks scoped to each temporary test DB.

**Interfaces:** Native enable switch and cancellation explanation; pending list with create/edit/cancel/failed retry, inbox50/page plus next/previous and dismiss; an include-dismissed checkbox resets the cursor and exposes past entries without re-enabling them. Optional date-in-week normalizes toMonday. datetime-local source zone label; explicit ambiguity choice. Forms use server context and inputs fromTask1; mutation ownership/query/cache patterns follow corrected weekly page. Externalized label “Påminnelser”.

- [x] Write built-browser tests before UI: off→enable→create→worker→inbox→dismiss; edit/cancel then no delivery; disable/re-enable cancels pending; same-group member cannot see another's note; revoked direct history read clears group frame; response loss/retry one reminder/inbox; failed delivery/manual retry; stale edit conflict/reload; old-scope delayed completion/newdraft; DST repeated hour/older-browser zone;50-entry pages; anonymous return. Run desktop focused; Expected: missing page/flow RED.
- [x] Implement full native flow with pending disables, explicit errors, focus restore, same-scope reconciliation and no old-scope refetch. Display original source-zone time and UTC offset from server data. Retain drafts during transient revalidation and destroy them on denial.
- [x] Run desktop/mobile with light/dark axe, keyboard/focus and inspected screenshots at info.outputPath. Run full app/catalog/static/build/unit/PG/infra/synth; Expected: all green. Record actual results and commit.

### Task 4: Single review and delivery

- [x] Fresh-context read-only whole-branch review using the skill template and Review Focus verbatim; regrade every finding/declined behavior, one Important/Critical RED→GREEN fix pass and green complete suite, preserve Minors.
- [x] Apply reviewed role setup/0015 to local persistent DB without dropping data. Verify actual authenticated frontend-proxy create/enable, CLI delivery, inbox/dismiss, opt-out and no duplicate on rerun using fictional accounts. Keep worker off after verification unless user-running dev workflow explicitly starts it.
- [x] Update README/roadmap/ADR/evidence/continuation decisions. Push/update existing draft PR; both exact-HEAD CI runs green. Preserve all rulings/minors before removing only this plan's scratch. No merge or cloud deployment. Continue the next authorized roadmap slice after this gate.
