# Samtid next generation implementation plan

**Goal** — Help people notice how they feel, understand each other and make room for what matters together. A useful outcome might be a conversation, a quiet evening or an explicit decision to wait.

**Architecture** — Evolve the current modular monolith in small, testable journeys. Keep personal ownership, independent group workspaces and an authorized combined read. Add a dedicated permission boundary for direct disclosures.

**Stack** — pnpm, strict TypeScript, React, Vite, React Router, TanStack Query, CSS Modules and tokens, Fastify REST/OpenAPI, Zod, Drizzle and PostgreSQL. AWS CDK in TypeScript remains the infrastructure target.

**Basis** — The 2026-12-23 “Kompass – nästa generation” brief, sections 1–21, [prototype evidence](docs/prototype-reference.md), [baseline vision](docs/product-vision.md) and [technical inventory](docs/next-generation-inventory.md). This numbering supersedes the older [delivery sequence](docs/roadmap.md) for new work. Historical completion marks retain their original scope.

**Checkpoint** — Phase 8 and the [household schedule](docs/demo-data.md#try-shared-handoffs) are available locally. Review [the direction and chore walkthrough](docs/demo-data.md#try-the-phase-8-direction-and-chore-flows) and [the scope decisions](docs/adr/0043-direction-and-chores.md). Phase 9 remains planned. No deployment authorized.

## Global constraints

- Follow **Förstå → Reflektera → Prioritera → Planera → Genomföra → Följa upp**. Keep reflection optional. No comparative scores, inferred diagnoses, streaks, blame or productivity quotas.
- Swedish externalized UI strings, English code and documentation. Use owned semantic components and Storybook. Target WCAG 2.2 AA with focus, contrast, keyboard, touch, zoom, readable errors and narrow screens.
- Private by default. Deliberate, revocable disclosures only. Server authorization on every read, mutation, summary, background action and export. Use restricted database roles, transaction-local actor identity, RLS and workspace-safe references. Keep credentials, private text and real account data out of test artifacts.
- Use [AGENTS.md](AGENTS.md). For each behavior write a failing test, record the expected failure, implement minimally, rerun, refactor and run regressions. Add characterization tests before moving untested behavior. Preserve coverage during intentional label changes. Never disable checks for a green result.
- Complete a phase only with functioning end-to-end flows, privacy and accessibility evidence, error recovery, documentation and known limits. Update this plan, the roadmap and relevant ADRs. Demonstrate the result and stop. No deployment, real integrations or paid resources without explicit approval.

## Review focus

1. A person alone can start without an invitation, invented partner or empty household administration.
2. A person in two groups with similar names can always tell who will see an action.
3. A third member, a new member and someone who leaves and rejoins cannot inherit a direct disclosure.
4. A delayed response, failed refresh or old browser tab cannot repopulate another person's current view.
5. A resumed conversation, repeated save or lost response preserves one task, one event and one agreed decision.

## Phase 0 · Inventory

**Dependencies** — Existing checkout and local test infrastructure. No behavioral change, application migration or cloud access required.

**Acceptance** — Identify current capabilities, reusable components, privacy boundaries, test coverage, gaps, migration options and the first small implementation. Separate evidence from proposals and expose remaining decisions.

- [x] Inspect the application, [updated concept image](docs/prototype-reference.md), requirements, roadmap, ADRs and CI.
- [x] Map [working features and data](docs/next-generation-inventory.md#existing-product-and-reuse-map), [test layers](docs/next-generation-inventory.md#current-test-map) and gaps.
- [x] Identify [privacy, operational and technical risks](docs/next-generation-inventory.md#risks-controls-and-migration-strategy), a migration path and [possible domain boundaries](docs/next-generation-inventory.md#proposed-domain-boundaries).
- [x] Define the sequence, acceptance criteria, phase dependencies, decision points and phase 1 test slices.
- [x] Establish the baseline and record exceptions. **Test status** — 1,019 local tests passed across five suites.

### Local baseline

Measured on 2026-12-23 against the **working tree** on main at `09a1bd2`, including 77 modified and 25 untracked files before this inventory. Node 26.3.0, pnpm 12.28.0. The baseline includes the local demo sign-in and rounded controls. No test cases were modified. Documentation-only phase, so there is no new runtime behavior for a red/green cycle.

| Check                                              | Evidence                                                                                                                             |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm typecheck`, `pnpm lint`, `pnpm format:check` | Passed. Formatting rechecked after documentation changes.                                                                            |
| `pnpm test`                                        | 202 passed in 56 files.                                                                                                              |
| `pnpm test:integration`                            | 217 passed in 18 files against disposable local PostgreSQL databases, including migration and scope checks.                          |
| `pnpm test:infra` and `pnpm infra:synth`           | 4 passed. Local dev/prod frontend templates synthesized with lookups and metadata access disabled. CDK reported unset feature flags. |
| `pnpm build` and `pnpm build:storybook`            | Passed. Existing bundle size advisories remain.                                                                                      |
| `pnpm test:storybook`                              | 89 passed.                                                                                                                           |
| `pnpm test:e2e --workers=4`                        | 507 passed in 9.8 minutes, including desktop and mobile journeys.                                                                    |

Use the [local setup](README.md) with a disposable test database role and `TEST_DATABASE_URL` for integration and browser runs. Build before browser tests. Local run logs use `test-results/phase0-*.log`, outside source control. Chromium automation and scans cannot establish live prototype behavior, physical-device usability, screen-reader comprehension, hosted identity, backup recovery or production readiness.

### Decisions for review

| When              | Question                                                             | Recommended default and consequence                                                                                                                                                                          |
| ----------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Before phase 1    | How closely should the existing app follow the new visual prototype? | Use its order, language and calm density. Keep the warm theme, round controls and in-page help. Defer a palette change to a separate review.                                                                 |
| Before phase 1    | How should households and friend groups appear?                      | Keep Mitt liv, Samlad vy and named Vårt liv destinations. No automatic partner or primary household. With several groups, ask which one before a shared action.                                              |
| Before phase 1    | What leads the dashboard while check-ins are unavailable?            | A voluntary question with a working reflection or conversation path, followed by missions and weekly focus. No demo answers or disabled check-in tiles. Keep finance reachable as secondary navigation.      |
| Before phase 2    | Who can see a shared answer and what travels?                        | One explicitly selected adult member of a named group. Preview the exact fields. Keep free text private initially. Confirm whether an accepted partner link is needed before first sharing.                  |
| Before phase 2    | What happens on edits, withdrawal and late entry?                    | Allow multiple entries per local day. End grants on edit, delete, revoke and membership loss. Require explicit resharing. Agree retention, deletion and the open-screen refresh bound before implementation. |
| Before phases 3–6 | Who can see joint work when a group has more than two members?       | Separate directed perspectives from group-authored work. Show the audience before editing. A couple-only agreement needs a restricted destination. Never silently narrow or expand historical group shares.  |
| Before production | What can be operated responsibly?                                    | Agree cost ceiling, restore targets, data lifecycle and security review. Approve an exact deployment plan separately.                                                                                        |

## Phase 1 · Product structure

**Dependencies** — Phase 0 and the first three decisions above. Used the recommended defaults for local review. Kept the warm palette, personal and named group workspaces, and an optional question with existing reflection paths.

**Test status** — 1,025 distinct tests passed locally across five suites including targeted reruns. The full browser run passed 510 of 511. The corrected desktop navigation case passed on rerun. See [phase 1 evidence](docs/implementation-log.md#2026-12-23--next-generation-phase-1). A participant walkthrough remains open.

**First journey** — From a phone, open Samlad vy, notice a question, choose personal reflection or a named shared conversation, return to that week's priorities, then find today's calendar and add one correctly scoped task. A solo user sees a complete personal journey. Opening a page never creates a record.

### Destination map

| Section        | Reuse in phase 1                                                                                                                                           | Appears when the working flow exists                                                                             |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Överblick      | Single active link to `/overview` or `/overview/:id`. Keep the workspace selector separate.                                                                | Real check-ins and needs in phase 2.                                                                             |
| Vi tillsammans | Livskompassen, Livshjulet and Övningar, preserving `/compass?exercises=1`.                                                                                 | Mående & behov in phase 2, Vår relation in phase 4 and Familjen in phase 5.                                      |
| Vår riktning   | Årshjulet, Mål and secondary access to existing Ekonomi and savings.                                                                                       | Drömmar & vision when the aspiration flow is ready in phase 8.                                                   |
| Vår vardag     | Veckoplanering, Kalender, Projekt, Uppgifter & checklistor, Mat & inköp. Preserve Återkommande and deep links to recipes, meals, lists and project detail. | Expand existing actions in phases 6–7.                                                                           |
| Reflektion     | Clearly label current Delade reflektioner. Point to existing weekly and period review entry points where they work.                                        | Consolidate Vecko- och månadsreflektion and Historik in phase 8. Do not label group publications as all history. |
| Inställningar  | Min profil, household/group membership, personal privacy controls and existing Påminnelser. Preserve Start and Anslutning as utilities.                    | Add Integrationer and broader Notifikationer only with corresponding controls.                                   |

### Slice 1.1 · Navigate by purpose

- [x] Prove that the previous structure fails the six-heading, category and guide expectations. Verify desktop and 320px with [navigation](e2e/navigation.spec.ts), [guide](e2e/guide.spec.ts), [touch](e2e/touch.spec.ts) and [redesign](e2e/redesign.spec.ts) tests.
- [x] Use [typed workspace destinations](apps/web/src/destinations.ts) in the menu and overview tools. Preserve route contracts. Keep category question marks in the main menu and detailed help beside the corresponding heading. Update the optional guide, Storybook and [information architecture](docs/information-architecture.md).
- [x] Check current destination, keyboard return, workspace switching, deep links, browser history, compact menu, long labels and active-link visibility. The mobile module shortcut still reads Uppgifter. The main menu reads Uppgifter & checklistor.

### Slice 1.2 · Make the overview conversation-first

| Context                        | First invitation in phase 1        | Destination and boundary                                                                                                                                                                            |
| ------------------------------ | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mitt liv or solo combined view | “Hur har du det just nu?”          | Private exercise or Life Wheel. No invitation required.                                                                                                                                             |
| Named group                    | “Hur har vi det?”                  | A conversation prompt with an optional link to the group's existing weekly guide. Show that contributions are readable by all group members. Opening the prompt never starts a guide automatically. |
| Combined with memberships      | “Vad behöver du eller ni just nu?” | Personal action first, separate named group action. Choose a group if several exist. No personal response follows the user into a shared editor.                                                    |

- [x] Verify zero, one and several groups, including matching names. Check the invitation and order before implementation, then follow both audiences back to the same week in [week-board.spec.ts](e2e/week-board.spec.ts). The overview and conversation entry points issue no writes.
- [x] Add [a projection test](apps/web/src/overview/board-data.test.ts) and include only ordered priority titles from each authorized week. Preserve existing dates, primary focus and recovery. No added calls, schema, API or identity changes.
- [x] Show each mission once. Keep the question, missions, priorities, agenda and editable checklist ahead of the weekly counts in document order. Include loading, empty, retry and denied states. Keep direct access to food and workspace tools.

### Slice 1.3 · Prove continuity

- [x] Verify duplicate labels, rejected expired invites in [PostgreSQL](packages/database/src/groups.integration.test.ts), revoked membership and delayed responses in [groups](e2e/groups.spec.ts) and [overview](e2e/overview.spec.ts). No destination moved to a different URL.
- [x] Check phone and desktop layouts and rehearse the [first-use journey](docs/demo-data.md#try-the-phase-1-overview). Confirm task creation in an isolated database, then check absence from the group. Leave the persistent demo unchanged.
- [x] Run the regression matrix and record final results, including the initial desktop failure and targeted reruns.
- [ ] Product review with a participant. Can they identify who can read each contribution before writing and find the same week again? Physical devices and manual screen readers remain unverified. The user requested the next step. No independent participant result was reported.

**Acceptance** — All existing routes remain reachable. One selected destination, a clear audience for every write, no new data leak on switching and no simulated future feature. The initial question, missions, priorities, schedule and tasks have a readable order at 320px and desktop. No schema change.

## Phase 2 · Personal check-ins and directed sharing

**Dependencies** — Phase 1 structure. The request to continue authorized the next local iteration. [ADR 0037](docs/adr/0037-directed-check-ins.md) records the working defaults. Use one explicit current co-member, always exclude free text and terminate access on edit, revoke, deletion or membership loss. [Migration 0028](packages/database/migrations/0028_check_ins.sql) follows both supported histories.

**Test status** — [Local evidence and limits](docs/implementation-log.md#2026-12-23--next-generation-phase-2). Automated timing is separate from product acceptance.

- [x] Start with contract tests in `packages/contracts/src/check-ins.test.ts`. Model five Swedish moods (Tungt, Lite kämpigt, Okej, Ganska bra, Väldigt bra), optional integer energy 1–10, zero or more unique needs, optional text, effective local date and version. Reject invalid dates and duplicate or unknown choices. Support backdating. Define the allowed set as Vila, Egen tid, Närhet, Familjetid, Uppskattning, Avlastning, Rutiner, Rörelse, Glädje, Något att se fram emot, Samtal and Återhämtning.
- [x] Prove owner-only create, list, edit and delete under Fastify and the restricted PostgreSQL role in `apps/api/src/check-ins.integration.test.ts`. Include missing authentication, missing CSRF, a forged owner, cross-workspace references and version conflicts. Add the contract, use cases, persistence, route registrations and migration only after failing tests.
- [x] Test and implement the five-step flow in `apps/web/src/check-ins/`. Ask “Vad skulle jag vilja sätta ord på just nu?”. Offer **Behåll för mig själv** and **Dela med min partner**. Private is the safe default. Show the named audience and exact data before sharing. Enable skipping optional inputs and keep drafts local to the current identity. No blind write retries.
- [x] Verify share, read, revoke, edit, delete, removal and rejoin against the [visibility contract](docs/next-generation-inventory.md#visibility-contract-to-prove-in-phase-2). Exercise simultaneous publication and removal. A partner receives a narrow read-only projection. Keep the personal timeline and accessible trends author-only.
- [x] Integrate with Mående & behov, the overview and the weekly conversation. Test two active browsers plus third-member and outsider accounts. Assert private entries neither replace nor indirectly reveal themselves beside an older shared result. Include the no-share, offline, refresh, old-tab and error states.

- [ ] Product review. Time an independent phone walkthrough and confirm that the audience and preview are understood. Review whether an accepted partner connection is required, age safeguards, retention and the proposed 15-second foreground refresh interval. No pairing or age verification is implied by membership. The user requested the next local step. Independent review remains open.

The target dashboard order is the user's own and voluntarily disclosed check-ins, expressed needs, mission and weekly priorities, calendar including family time, then today's tasks and active projects. Give the weekly conversation a clear resume action and show the relevant dinner and list. Keep the date, audience and workspace visible on each actionable item. Hide unavailable personal content on jointly viewed screens. Missing information should never suggest that someone failed to participate.

**Acceptance** — A person can finish the default private path in under one minute in a timed mobile walkthrough. They can correct earlier days, see gaps without judgment and understand exactly what another person sees. Withdrawal blocks every subsequent read and clears open displays within the agreed bound. No private text or indirect signals appear in group responses, analytics, notifications, snapshots or technical logs.

## Phase 3 · Life Compass and Life Wheel

**Dependencies** — Phase 2 directed permissions, current assessment histories and workspace missions. **Test status** — [Local evidence and limits](docs/implementation-log.md#2026-12-23--next-generation-phase-3). 242 distinct Chromium cases passed across the targeted runs, including the final 40-case rerun.

- [x] Characterize the existing three ratings, optional area set, change notes, small step, editing via new version and historical comparison. Fill only missing interactions.
- [x] Add directed selective sharing where needed. Keep the existing audience explicit for old group copies. Pair only intentionally matched dimensions and provide a text table with gaps. Include a separate independent joint assessment.
- [x] Verify personal and family missions, roles, principles and values in the overview, year and week. Support an explicit transition from reflection to one confirmed goal, priority or activity in the right workspace.

- [ ] Product review. Try the [two-profile walkthrough](docs/demo-data.md#try-the-phase-3-life-wheel). Check whether the name, group, preview and withdrawal are understood. Review the current co-member rule, duplicate names and retention before a hosted release. The user requested the next local step. Independent review remains open.

**Acceptance** — Two adults can compare only authorized observations and revisit earlier versions. A rating never implies permission to publish notes. An unrelated member cannot retrieve a directed comparison. An action leaves the assessment and historical reviews intact.

## Phase 4 · Relationship and reusable exercises

**Dependencies** — Phases 2–3, versioned exercise definitions, explicit joint audience. **Test status** — [Local evidence and limits](docs/implementation-log.md#2026-12-23--next-generation-phase-4). The versioned editor, directed audience, comparison, withdrawal and action flow passed targeted checks on desktop and at 320 CSS pixels.

- [x] Extend the current editor with versioned introductions, questions, optional ratings, text, drafts, completion, history, sharing and deliberate next steps. Test interrupted older drafts and fixed historical question positions.
- [x] Reuse values, energy, ordinary day and five-year prompts. Add needs, parenting, mental load, more/less, annual reflection and a relationship wheel. Show invisible work without ranking people.
- [x] Build Vår relation with individual perspectives, optional disclosure and an independent joint reflection. Cover communication, closeness, trust, appreciation, time together, teamwork, responsibility/relief and shared experiences.
- [x] Offer conversation starters, appreciation, wishes, time together, a shared goal, a small action and follow-up of previous decisions. Confirm the destination before transferring agreed text.

- [ ] Product review. Try the [two-profile walkthrough](docs/demo-data.md#try-the-phase-4-relationship-flow). Check how people interpret individual sharing and group drafts. Review explicit partner eligibility, age safeguards and the decision to keep scheduling in the existing calendar. The user requested the next step. Independent review remains open.

**Acceptance** — A saved private draft cannot be read in a joint session. Two people can discuss disclosed differences, withdraw one view and still revisit their independently agreed next step. No relationship total, right/wrong ranking or implicit publication. Verify via definition tests, API/RLS, screen-reader-friendly alternatives and two-browser journeys.

## Phase 5 · Family

**Dependencies** — Group compass, exercise engine, annual and calendar references. **Test status** — [Verified locally](docs/implementation-log.md#2026-12-25--next-generation-phase-5) with API and SQL isolation checks, desktop and mobile journeys and a Storybook keyboard example.

- [x] Compose Familjen from the group's own vision, parenting values, traditions, experiences and highlights. Distinguish shared answers from personal parenting reflection.
- [x] Connect holidays, family activities, time together and practical projects to existing year, calendar and project records. Add a minimal record only for information those domains cannot own.
- [x] Test solo, multiple households, late membership and revoked access. Document intended audience, retention and deletion before recording any family details.

- [ ] Product review. Try the [family walkthrough](docs/demo-data.md#try-the-phase-5-family-flow) and confirm [who can see memories](docs/adr/0040-family-activities.md), removal behavior and how traditions should repeat. The user requested the next step. Independent review remains open.

**Acceptance** — A household can express one shared intention, plan an experience once, see it in the correct calendar and year and later recall a highlight. No child account, achievement measure, developmental profile or photo repository is required.

## Phase 6 · Shared weekly conversation

**Dependencies** — Phases 2–5, current group guide, food and shopping linkage. Absorbs the older Food 05D and 05E backlog. **Test status** — [Verified locally](docs/implementation-log.md#2026-12-25--next-generation-phase-6) with migration, concurrency, access control, two-member browser, mobile and keyboard checks.

- [x] Introduce backward-compatible guide stages for wellbeing and appreciation, calendar and recovery, mission and priorities, responsibilities and help, dinners, groceries and an agreed plan. Support reviewing the prior week and scheduling something to look forward to or deliberately dropping an obligation.
- [x] Autosave clearly scoped drafts with server versions. Distinguish pending, saved, offline and conflicted data. Resume after pause, refresh and device change. Test concurrent saves, removal, slow responses and the existing four stored step values.
- [x] Reference the existing week, calendar, projects, tasks, meals, previous menus and assigned shopping list. Exercise both members changing portions and dates. Use idempotent commands for any confirmed creation.
- [x] Preview the agreed summary, reject stale inputs, save a transactional snapshot and revisit it later. Record only agreed content. Direct disclosures are read separately and excluded from snapshots.

- [ ] Product review. Try the [two-profile walkthrough](docs/demo-data.md#try-the-phase-6-weekly-conversation). Check consent to confirm for everyone, autosave clarity and what people expect history to retain. The user requested phase 7. Independent evaluation remains open.

**Acceptance** — A pair can resume any saved stage, recover a conflict without silent loss, adjust dinner and groceries and confirm once. Repeating or retrying creates no duplicate tasks, goals, events or shopping assignments. A later plan edit preserves earlier snapshots. Withdrawal removes access to the underlying share in every view.

## Phase 7 · Practical everyday life

**Dependencies** — Phase 6 journey and shared identities for planning records. **Test status** — [Project migration, upgrade, recovery, dashboard shortcuts and calendar checks](docs/implementation-log.md#2026-12-25--next-generation-phase-7) verified locally. All 559 listed browser cases passed across the full run and focused reruns, including six new conflict, retry and undo cases. See the linked verification record for run boundaries.

- [x] Extend projects where needed with purpose, decisions, notes and next step. Preserve owner, status, target date, life area and existing goal, task and checklist relations.
- [x] Complete dashboard shortcuts for check-in, task, calendar event, purchase, dinner and priority. Confirm ambiguous destinations before writes. Keep ordinary actions accessible from the dashboard.
- [x] Verify saved recipes, favorites, ingredients, portions, meal replacement, manual extras, check-off, undo, shopper, calendar conflict and DST. Run the full regression matrix.
- [ ] Product review. Try the [everyday walkthrough](docs/demo-data.md#try-the-phase-7-everyday-flow). Review destination clarity, project notes, concurrent edits and one task across the project, goal and week. Stop before phase 8.

**Acceptance** — A family can organize a trip across project, goal and week using the same task ID. A dinner change updates the correct shared list once without losing manual groceries or producing a duplicate assignment. Failed and concurrent changes have visible recovery.

## Phase 8 · Long-term direction and reflection

**Dependencies** — Phases 3–7 and retained annual history. **Test status** — Local results and limitations in [the phase 8 log](docs/implementation-log.md#2026-12-25--next-generation-phase-8). The user added checkable shared chores during this phase. They use the existing recurrence and task contracts.

- [x] Link chosen wheel insights and family vision to the appropriate personal or joint year, theme, priorities, traditions, holidays and recurring experiences. Support dreams without requiring a target date.
- [x] Offer intentional conversion to existing goals and milestones. Link savings where useful. Keep the annual wheel and accessible timeline editable through underlying records.
- [x] Connect weekly, monthly, quarterly and annual reflection with scoped history and prior agreements. Keep original snapshots, civil dates and missing values intact.
- [x] Add an owner and a daily, weekly or monthly interval through a calendar shortcut. Check and reopen an individual task in the calendar, preserving other dates and the original workspace.
- [x] Follow-up · [Shared drop-off and pickup](docs/adr/0044-household-handoffs.md). Each day has two independent choices. Compare four weeks, reuse unfilled slots and read the same schedule in weekly planning. [Local verification](docs/implementation-log.md#2026-12-26--shared-household-handoffs) covers two accounts, stale writes and membership withdrawal.
- [ ] Product review. Try the household and personal examples. Check owner vs editor expectations, cadence, end date, audience, annual imports and the two-record comparison and [whether one schedule per household works](docs/demo-data.md#try-shared-handoffs) before starting phase 9.

**Acceptance** — Two private years and a household year remain independent. A person can choose a small change, revisit it at quarter end and compare a historical review after the current plan changes. No revoked share is reconstructed. Test across year boundaries, archived sources and membership changes.

## Phase 9 · Production readiness

**Dependencies** — Prior phase evidence, operational decisions and explicit approval for any deployment or paid infrastructure. **Test status** — CI and local CDK checks exist. Hosted, operational and full accessibility verification pending.

- [ ] Review server authorization, RLS, invitations, identity changes, sessions, exports, deletion, retention, encryption, consent, monitoring and incident response. Test multi-household isolation through every API, summary, worker and export.
- [ ] Compare the [AWS options](docs/next-generation-inventory.md#infrastructure-fit), record cost and threat assumptions in ADRs, verify separated environments, least-privilege OIDC, CI/CD checks and rollback. Keep future Outlook connections behind consented adapters.
- [ ] Test migrations on populated copies and perform an isolated backup restore, including the treatment of deletions and revocations. Measure recovery against agreed objectives.
- [ ] Run complete test and user journeys, manual screen readers, physical mobile devices, performance and failure drills. Document remaining risks, owners and release gates.

**Acceptance** — Demonstrable isolation, controlled export and deletion, verified restore, reproducible deployment definitions, approved costs and explicit sign-off. Local synthesis does not authorize or certify a release.

## Review record

At every stop record the date and scope, behavior delivered, tests run and failures, schema and architecture delta, privacy evidence, deviations and limitations, plan changes and next proposed increment. Keep work pending until its evidence is available.

### 2026-12-23 · Phase 0 closed for review

Inventory, domain options, migration sequencing and test evidence recorded. No runtime, schema, membership, AWS or permission changes. The concept screenshot and written brief supplied the design reference because the interactive prototype was unavailable. Existing group sharing and saved guide steps do not meet the new direct-sharing and autosave requirements. Next proposed work is slice 1.1 following review of the three phase 1 decisions.

### 2026-12-26 · Samtid identity

The owner renamed the product Samtid and requested a minimalist sans-serif wordmark. [Local checks and compatibility decisions](docs/implementation-log.md#samtid-name-and-visual-identity) cover existing entry points. The original brief retains its historical title.

### 2026-12-26 · Household responsibility prototype

- [x] Local UX evaluation build for sections 14–19. Accept when a tester can separate the three roles, examine their impact, choose exactly what to share and confirm a revised agreement or change one occasion. [Walkthrough](docs/demo-data.md#try-household-responsibilities) and [boundary](docs/adr/0049-household-responsibility-prototype.md).
- [x] Verify keyboard navigation without a surrounding outline on large surfaces. Preserve focus on form controls and in forced colors. The prototype passed 20 mobile and desktop cases. The catalog passed 117 checks.
- [ ] Evaluate with two participants. Decide how to handle shared time and rotating duties before a production slice. Live persistence and cross-account sharing depend on approved membership rules, authorization and migration tests. No production phase closes here.

### 2026-12-26 · Signed-in household responsibilities

- [x] Integrate the reviewed experience with household membership, stored agreements, shared review drafts, real calendar events, private weekly answers and explicit per-field sharing. See [ADR 0051](docs/adr/0051-household-agreements.md).
- [x] Local checks cover separate accounts, withdrawn and historical sharing, role assignment, stale edits, household isolation and mobile navigation. See the [verification record](docs/implementation-log.md#household-agreements-in-the-signed-in-app).
- [ ] Verify the protected release, approved host rollout and a two-person walkthrough on the intended host. No change to production identity settings is required for the module.
