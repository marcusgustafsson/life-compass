# Living implementation roadmap

Updated: 2026-12-26. The [requirements](requirements.md) and next-generation brief define the active scope. A checked item means verified completion at its stated scope; documented architecture is not implemented security.

## Private beta access

- [x] Verified the existing account could sign in with email verification after switching the app to password or email code without required MFA.
- [ ] [Invitation registration](adr/0048-invitation-signup.md) in progress. Local eligibility and signup tests cover invitation-only enrollment. Live activation and a second-person walkthrough remain unverified.

## Status vocabulary

Planned → in progress → implemented/unverified → completed/verified. Blocked names the missing dependency. Only completed/verified items are checked. Deferred phases remain planned, not rejected. Expand later epics into file-level Red–Green–Refactor plans immediately before implementation.

## Active sequence · Samtid next generation

The 2026-12-23 [development plan](../DEVELOPMENT_PLAN.md) owns the new phases 0–9. The mapping below and the earlier numbered phases preserve the original delivery history. Review each new phase with the user before starting the next one.

- [x] Phase 0 · [Inventory, risks and migration strategy](next-generation-inventory.md). The [local baseline](../DEVELOPMENT_PLAN.md#local-baseline) passed 1,019 tests.
- [x] Phase 1 · [Navigation and conversation-first overview](adr/0036-conversation-first-overview.md) engineering [verified locally](implementation-log.md#2026-12-23--next-generation-phase-1) across 1,025 distinct cases including targeted reruns.
- [ ] Phase 1 · [Independent participant walkthrough](demo-data.md#try-the-phase-1-overview) remains unobserved. The user requested the next local step.
- [x] Phase 2 · [Personal check-ins and directed grants](adr/0037-directed-check-ins.md) implemented and [verified locally](implementation-log.md#2026-12-23--next-generation-phase-2). Includes personal history, a trend, voluntary disclosure and live views in the overview and weekly conversation.
- [ ] Phase 2 · Independent [product review](demo-data.md#try-the-phase-2-check-in) of recipient selection, timing and withdrawal remains open. The user requested the next local step.
- [x] Phase 3 · [Life Compass and Life Wheel](adr/0038-directed-life-wheels.md) implemented and [verified locally](implementation-log.md#2026-12-23--next-generation-phase-3). Includes explicit whole-group and named sharing, reciprocal comparisons and on-demand compass titles.
- [ ] Phase 3 · The user requested the next local step. Independent [participant review](demo-data.md#try-the-phase-3-life-wheel) remains open. Confirm whether recipients understand the two audiences and when a copy disappears.
- [x] Phase 4 · [Relationship and reusable reflections](adr/0039-relationship-reflections.md) implemented and [verified locally](implementation-log.md#2026-12-23--next-generation-phase-4). Includes named sharing, independent joint answers, six new definitions and confirmed next steps.
- [ ] Phase 4 · Independent [participant review](demo-data.md#try-the-phase-4-relationship-flow) remains open. The user requested the next local step.
- [x] Phase 5 · [Shared family life](adr/0040-family-activities.md) implemented and [verified locally](implementation-log.md#2026-12-25--next-generation-phase-5). The group uses its own compass, parenting answers, calendar and projects. Highlights remain in Familjen.
- [ ] Phase 5 · The user requested the next local step. Independent [participant review](demo-data.md#try-the-phase-5-family-flow) remains open. Check audience, unlinking and occasions across years.
- [x] Phase 6 · [Shared weekly agreements](adr/0041-weekly-agreements.md) implemented and [verified locally](implementation-log.md#2026-12-25--next-generation-phase-6). Includes Food 05D and 05E, autosaved shared notes, conflict recovery and previous agreements.
- [ ] Phase 6 · The user requested the next phase. Independent [participant review](demo-data.md#try-the-phase-6-weekly-conversation) remains open. Review the shared audience, explicit resource saves and historical retention.
- [x] Phase 7 · [Everyday shortcuts and project context](adr/0042-everyday-shortcuts.md) implemented and [verified locally](implementation-log.md#2026-12-25--next-generation-phase-7).
- [ ] Phase 7 · The user requested the next step. Independent review remains open for [participants](demo-data.md#try-the-phase-7-everyday-flow). Check audience boundaries, draft recovery, date entry and task reuse.
- [x] Phase 8 · [Dreams, annual inspiration, recorded history and recurring chores](adr/0043-direction-and-chores.md) implemented and [verified locally](implementation-log.md#2026-12-25--next-generation-phase-8).
- [x] Phase 8 follow-up · [Household drop-off and pickup](adr/0044-household-handoffs.md) implemented and [verified locally](implementation-log.md#2026-12-26--shared-household-handoffs). Review [the four-week schedule](demo-data.md#try-shared-handoffs) and whether a single pair of daily trips fits the household.
- [ ] Phase 8 · Pause for [participant review](demo-data.md#try-the-phase-8-direction-and-chore-flows). Confirm that the audience, cadence, end date, responsibility and editing options are clear.
- [x] [Samtid identity](design-system.md#samtid-identity) applied to the app, beta, onboarding, help and offline sheet. [Local checks](implementation-log.md#samtid-name-and-visual-identity) cover mobile, desktop and the two fictional beta accounts.
- [x] [Household responsibility prototype](demo-data.md#try-household-responsibilities) verified with fictional data. Covers three roles, a guided agreement, balance, selective weekly reflection and planning. All 20 prototype browser cases passed across mobile and desktop.
- [x] [Signed-in household agreements](adr/0051-household-agreements.md) verified locally with persisted roles, review drafts, calendar bookings, snapshots, private weekly answers and revocable field sharing. [Local walkthrough](demo-data.md#try-the-signed-in-household).
- [ ] Participant evaluation and approved deployment of household responsibilities remain open.
- [x] Phase 9 · [Local household sandbox and populated upgrade rehearsal](adr/0045-local-household-beta.md) verified with fictional data. [Run the beta](../infrastructure/beta/README.md).
- [x] Phase 9 · [Private beta identity template for `https://samtid.app`](adr/0046-private-beta-identity.md) synthesized and tested locally. Live Cognito verification remains open.
- [x] Phase 9 · [Single-host deployment package](adr/0047-samtid-host.md) and separate publisher template tested locally. [Host runbook](../infrastructure/host/README.md).
- [x] Phase 9 · Verified GitHub protection for `main` (required Actions check `quality`, including administrators) and the `beta` environment (only `main`, owner review required).
- [x] Phase 9 · Expanded CI with two browser workers passed on the [branch](https://github.com/marcusgustafsson/life-compass/actions/runs/51936435595) and [PR](https://github.com/marcusgustafsson/life-compass/actions/runs/51936440189). The 50-minute budget includes the manual release rehearsal. Individual test deadlines and assertions are unchanged.
- [x] Phase 9 · Isolated account, cost notifications, GitHub OIDC configuration, static address and restricted server ports verified. Tested the Ubuntu bootstrap on the server. An encrypted, versioned synthetic upload succeeded with the hybrid role under systemd. The same role could neither retrieve nor delete that object.
- [x] Phase 9 · Both retained resources were imported into their stacks. Verified termination protection, mandatory authenticator MFA, an active Cognito domain and administrator-only enrollment on an empty pool.
- [ ] Phase 9 · Verify a release via GitHub OIDC, DNS, TLS, login and household access. Verify backup renewal, alerting and an independent restore before entering real data.
- [ ] Phase 9 · Hosted access, independent recovery, operational readiness and participant review remain open. Follow the individual acceptance gates in the development plan.

## Previous sequence · December 2026

The December 22 navigation, Life Compass and Life Wheel brief guided this sequence. The consolidated baseline includes the overview checklist and Food through 05C. See [migration compatibility](adr/0032-converging-migration-histories.md). Phase 6 subsequently completed Food 05D and 05E locally.

This sequence originally superseded the earlier phase ordering below. Its previous scope was to pause expansion of recipes, groceries, finance, calendar integrations and other secondary modules. Preserve their existing routes and behavior. Validate each milestone before starting its dependents. Existing capabilities in the historical record must be verified against these criteria before checking off a new task.

Each increment requires a failing behavior test before implementation, passing regression and type checks, review of access and history, keyboard and small-screen checks, documentation and known limitations.

### FOUNDATION-01 – Navigation and application shell

An authenticated user can reach every existing module through Vardag, Riktning and Uppföljning. One link identifies the current destination even on nested routes. Keyboard users can switch contexts, dismiss the mobile menu and restore focus. Reload and history preserve the URL context. Show only authorized choices, real profile, membership, sharing and app settings. Omit Drömmar until implemented.

- [x] FOUNDATION-01.01 Review existing application architecture and components.
- [x] FOUNDATION-01.02 Review the [saved concept reference](prototype-reference.md). Live inspection remains unavailable.
- [x] FOUNDATION-01.03 Establish information architecture.
- [x] FOUNDATION-01.04 Implement application layout.
- [x] FOUNDATION-01.05 Implement responsive sidebar navigation.
- [x] FOUNDATION-01.06 Implement route handling.
- [x] FOUNDATION-01.07 Implement active navigation states.
- [x] FOUNDATION-01.08 Implement workspace selector.
- [x] FOUNDATION-01.09 Implement user/profile section.
- [x] FOUNDATION-01.10 Implement mobile navigation.
- [x] FOUNDATION-01.11 Add navigation and accessibility tests.

Completed and verified locally. See [the implementation record](implementation-log.md#2026-12-22--foundation-01--navigation-and-application-shell) for the regression run, fixes, focused reruns and limits.

### FOUNDATION-02 – Personal and shared workspaces

Make the audience visible before writing in a wheel. A shared copy starts with a neutral title and warns about current and future group members before confirmation. Verify two distinct personal identities, a separate group and a combined read view. Exercise direct API denial, membership removal and identity changes. No private assessment, notes or unrelated data pass through membership or combined reads.

- [x] FOUNDATION-02.01 Review existing identity and workspace infrastructure.
- [x] FOUNDATION-02.02 Implement personal workspace support.
- [x] FOUNDATION-02.03 Implement shared household workspace support.
- [x] FOUNDATION-02.04 Implement combined viewing mode.
- [x] FOUNDATION-02.05 Implement membership and authorization.
- [x] FOUNDATION-02.06 Define explicit assessment-sharing rules.
- [x] FOUNDATION-02.07 Add authorization and workspace isolation tests.

Completed and verified locally using the existing identity, personal workspace, collaborative group and combined summary infrastructure. The [assessment access rules](security.md#assessment-access--foundation-02) and [verification record](implementation-log.md#2026-12-22--foundation-02--personal-and-shared-workspaces) cover selected copies and independent assessments.

### COMPASS-01 – Life Compass and mission statements

Acceptance includes one active mission per authorized workspace, separate personal and group copy, optimistic conflict handling and immutable history from upgrade onward. Preserve existing statements, including ambiguous older sets. Show the current mission in overview cards, annual and weekly planning and the Life Wheel. Keep the editor in the compass. Exercise direct access denial, removal, migration replay, mobile layout and keyboard access.

Each person and group can revise one canonical mission with history, values, principles, roles, areas and aspirations. Editing one context updates its dashboard and relevant flows without affecting any other context.

- [x] COMPASS-01.01 Implement the Life Compass domain.
- [x] COMPASS-01.02 Implement personal mission statements.
- [x] COMPASS-01.03 Implement shared mission statements.
- [x] COMPASS-01.04 Implement guiding principles.
- [x] COMPASS-01.05 Implement personal life areas.
- [x] COMPASS-01.06 Implement life roles.
- [x] COMPASS-01.07 Implement Life Compass interface.
- [x] COMPASS-01.08 Implement mission statement dashboard integration.
- [x] COMPASS-01.09 Add persistence and authorization tests.

Completed and verified locally. See [ADR 0025](adr/0025-canonical-missions.md) and [the verification record](implementation-log.md#2026-12-22--compass-01--life-compass-and-mission-statements).

### WHEEL-01 – Individual Life Wheel

Support nine default areas and stable identities across add, rename, reorder and archive. Preserve historical labels, definitions, scores and text. Keep optional 1–10 importance, satisfaction and desired state distinct from missing data. Compare dimensions and history in radar and text with qualitative prompts, without a composite score.

Acceptance for WHEEL-01 includes explicit setup of nine areas in an empty compass, workspace-scoped order changes with conflict detection, editable copies that leave the original intact, optional scores and qualitative notes. Verify sparse and historical charts against the table, a minimal selected-workspace summary, privacy on direct reads and sharing, upgrades, keyboard access and small screens.

- [x] WHEEL-01.01 Define the Life Wheel domain model.
- [x] WHEEL-01.02 Implement customizable life areas.
- [x] WHEEL-01.03 Implement importance assessments.
- [x] WHEEL-01.04 Implement current satisfaction assessments.
- [x] WHEEL-01.05 Implement desired state assessments.
- [x] WHEEL-01.06 Implement qualitative reflections.
- [x] WHEEL-01.07 Implement assessment editing.
- [x] WHEEL-01.08 Implement radar visualization.
- [x] WHEEL-01.09 Implement accessible comparison tables.
- [x] WHEEL-01.10 Implement historical assessment snapshots.
- [x] WHEEL-01.11 Implement dashboard overview.
- [x] WHEEL-01.12 Add unit, integration and component tests.

Completed and verified locally. See [ADR 0026](adr/0026-life-wheel-dimensions.md) and [the verification record](implementation-log.md#2026-12-22--wheel-01--individual-life-wheel).

### WHEEL-02 – Shared insights and partner comparison

Verify explicit, revocable grants for selected assessments, fields and areas. Scores never imply notes. Compare only stable or intentionally mapped identities and explain unmatched areas. Show mine, partner, comparison and independently authored group views. Use open questions about differences.

Acceptance for WHEEL-02 requires independent per-area field choices, an exact preview, revocation and membership loss checks. Show read-only partner history, compare only two shared copies in the same group with explicit one-to-one pairing and leave gaps unanswered. Exercise keyboard and mobile access, author isolation, unmatched labels and historical pair changes.

- [x] WHEEL-02.01 Implement explicit sharing of assessments.
- [x] WHEEL-02.02 Implement granular sharing of dimensions and reflections.
- [x] WHEEL-02.03 Implement revocation of sharing.
- [x] WHEEL-02.04 Implement partner Life Wheel view.
- [x] WHEEL-02.05 Implement side-by-side comparison.
- [x] WHEEL-02.06 Implement radar chart overlays.
- [x] WHEEL-02.07 Implement comparable life-area mapping.
- [x] WHEEL-02.08 Implement reflection prompts.
- [x] WHEEL-02.09 Implement the independent shared Life Wheel.
- [x] WHEEL-02.10 Add privacy and end-to-end tests.

Completed and verified locally. See [ADR 0027](adr/0027-shared-wheel-comparison.md) and [the verification record](implementation-log.md#2026-12-22--wheel-02--shared-life-wheel-comparison).

### EXERCISES-01 – Guided foundational exercises

Verify personal and group introductions, progress, optional completion, history, next actions and explicit sharing. Resume private drafts safely. Mission, values and custom roles feed their canonical records by user choice.

Acceptance covers all three flows in the compass, a version-checked draft per workspace and exercise, immutable completions, explicit transfer to compass items and a separate revocable publication of selected results. Verify private drafts, membership changes and competing writes through API tests and exercise keyboard, mobile and resume journeys in the browser.

- [x] EXERCISES-01.01 Establish a reusable guided exercise structure.
- [x] EXERCISES-01.02 Implement Mission Statement exercise.
- [x] EXERCISES-01.03 Implement Personal Values exercise.
- [x] EXERCISES-01.04 Implement Life Roles exercise.
- [x] EXERCISES-01.05 Implement draft persistence.
- [x] EXERCISES-01.06 Implement save and resume.
- [x] EXERCISES-01.07 Implement completed exercise history.
- [x] EXERCISES-01.08 Implement explicit sharing controls.
- [x] EXERCISES-01.09 Add end-to-end tests.

Completed and verified locally. See [ADR 0028](adr/0028-guided-compass-exercises.md) and [the verification record](implementation-log.md#2026-12-22--exercises-01--guided-compass-exercises).

### EXERCISES-02 – Everyday alignment exercises

After validating the foundation, test manual time estimates alongside importance, non-clinical energy reflection, ideal weekdays and weekends, and one-, five- and ten-year shared aspirations. Avoid automatic calendar access or target allocations.

Acceptance includes a visible exercise shortcut from the first dashboard screen and a plain-language guide for each step of all seven exercises. Verify keyboard use and mobile layouts, workspace isolation, explicit publication, resumed answers, historical ratings and optional transfer of a future aspiration into planning.

- [x] EXERCISES-02.01 Implement Time Audit.
- [x] EXERCISES-02.02 Implement Energy Audit.
- [x] EXERCISES-02.03 Implement Ideal Everyday Life.
- [x] EXERCISES-02.04 Implement Shared Future Vision.
- [x] EXERCISES-02.05 Establish connections to Life Wheel insights.
- [x] EXERCISES-02.06 Add automated tests.

Completed and verified locally. See [ADR 0029](adr/0029-everyday-exercises.md) and [the verification record](implementation-log.md#2026-12-22--exercises-02--everyday-exercises). Next is INTEGRATION-01, starting with authorized dashboard insights and explicit choices for turning a reflection into a goal, priority or task.

### INTEGRATION-01 – Consolidated experience

Verify authorized missions, latest wheel, assessment entry, reflection prompts, exercises and shared insights on the dashboard. Require intent to turn reflections into supported goals, priorities or tasks and explicit sharing for shared goals. Preserve reflections without unsupported actions.

[Group compass conversation](adr/0030-group-compass-conversation.md) covers a shared dream, one priority, a first step and a follow-up. Members can resume a shared draft. Mission transfer and group goal creation are separate choices. The travel sheet runs locally and is independent of the app.

The [overview checklist](adr/0031-overview-checklist.md) adds scoped capture, reversible completion, optional details, checklist entries and recovery from stale edits directly on the dashboard. A [Life Wheel next step](adr/0034-wheel-next-step.md) can also create a task in the same workspace. Its other destinations are a planned qualitative goal and the current week's priorities. Group actions require explicit confirmation.

- [x] INTEGRATION-01.01 Integrate authorized insights with the dashboard.
  - [x] INTEGRATION-01.01a Show the first relevant reflection question from the selected personal or group wheel. Skip missing ratings, notes and the combined view. Verify both viewports and workspace switching.
  - [x] INTEGRATION-01.01b Verify the dashboard path to a new assessment and to explicitly shared insights, including revocation and empty states. [Local verification and limits](implementation-log.md#2026-12-22--integration-0101b).
- [x] INTEGRATION-01.02 Connect the current mission to goal, annual and weekly planning. Show only the selected workspace's current mission, with a link back to its compass. Keep goal creation explicit and historical reviews unchanged.
- [x] INTEGRATION-01.03 Enable reflection-to-action workflows where supported. [Local verification and limits](implementation-log.md#2026-12-22--integration-0103).
- [x] Provide [contextual help and navigation](implementation-log.md#2026-12-22--contextual-help-and-navigation) across authenticated tabs. Explain the purpose, first step and connections. Connect group membership to planning and empty sharing screens to the correct wheel.
- [x] INTEGRATION-01.04 Validate personal and shared user journeys. Follow first sign-in through private planning, invitation, collaboration, selective sharing and revocation. [Local verification and limits](implementation-log.md#2026-12-22--integration-0104).
- [x] INTEGRATION-01.05 Validate the complete mobile experience locally. All 237 mobile Chromium cases passed, including the parent save regression. Touch emulation covers all 15 primary destinations. [Verification and device limits](implementation-log.md#2026-12-22--integration-0105).
- [x] Deliver a [weekly overview](implementation-log.md#2026-12-23--weekly-overview) with direction, weekly counts, editable source-labelled tasks, day selection, expandable annual summaries and additional fictional demo data. Verified locally on desktop and mobile Chromium.
- [x] Add day and week views to the overview calendar with source-aware links, open tasks per day, and a shortcut from weekly activity totals. [Local checks and limits](implementation-log.md#2026-12-23--overview-calendar).
- [x] INTEGRATION-01.06 Run regression tests. [Local results and execution boundaries](implementation-log.md#2026-12-23--integration-0106-and-0107).
- [x] INTEGRATION-01.07 Update documentation and roadmap. See [the demo journey](demo-data.md#weekly-overview-and-checklist) and [the agenda decision](adr/0035-weekly-overview.md#day-and-week-navigation).
- [x] INTEGRATION-01.08 Review the next product milestone. [Review and recommended first-use evaluation](implementation-log.md#2026-12-23--consolidated-experience-review). Participant observation and real-device checks remain open.
- [x] Add an optional [guided introduction](implementation-log.md#2026-12-23--guided-introduction) at account setup and on the overview, with category explanations and opt-in per-page tips. Verified locally in desktop and mobile Chromium and Storybook. First-use observation and manual screen-reader checks remain open.
- [x] Extend [destination help](implementation-log.md#2026-12-23--destination-help) to 15 primary destinations and both account pages. Keep expandable topics in the walkthrough. The page heading placement below supersedes the original menu buttons.
- [x] Move [page information](implementation-log.md#2026-12-23--page-information-and-form-controls) beside each heading, retain the three category question marks, align dropdown arrows and unify standard control radii. Verified locally in desktop and mobile Chromium and Storybook.
- [x] Restore [rounder controls and guided first steps](implementation-log.md#2026-12-23--rounded-controls-and-guided-first-steps), align information icons with heading letters and point to a starting control on six planning pages. Verified locally in Chromium, Storybook and the personal and group demo.
- [x] Round shared controls and overview actions, and fix [local demo sign-in](implementation-log.md#2026-12-23--pill-controls-and-local-demo-sign-in). Verified both loopback addresses, explicit retry after a denial, keyboard navigation and mobile layout.

## Earlier delivery record and deferred backlog

## Phase 0 — Product and architecture foundation

Dependencies: supplied brief and repository access. Acceptance: documented product direction, explicit privacy/domain model, ADRs, testing strategy, cost alternatives and prioritized plan.

- [x] Inspect empty local workspace and initialize Git main.
- [x] Inspect supplied remote: empty; public visibility explicitly accepted by user.
- [x] Preserve original source and note truncated final instruction.
- [x] Establish AGENTS.md, product vision, scoped MVP, IA and core journeys.
- [x] Document architecture, initial database/domain invariants and workspace authorization model.
- [x] Establish four ADRs, design direction and mandatory TDD strategy.
- [x] Compare AWS options and record explicitly assumed cost model; target user's AWS in eu-north-1.
- [x] Create prioritized roadmap and next coherent slice plan.
- [ ] Inspect prototype interactions/visuals — partial: the saved reference image was inspected through Sites; live interaction inspection remains blocked by web/browser access. See [inspection notes](prototype-reference.md). Brief fallback is authorized.
- [ ] Verify exact regional AWS calculator estimate — planned prerequisite for provisioning, not a local-development blocker.

Phase 0 documentation uses the authorized prototype fallback. No runtime or production readiness is claimed.

## Delivery sequence

Phases 1–5 deliver the planning MVP locally. Pull phase 8 operational/security tasks forward before accepting real data in a hosted beta. Add operational definitions in phase 1 only as genuine tests/consumers require them. Do not wait until all specialized features exist to host the MVP.

## Phase 1 — Engineering foundation

Dependencies: 0. Exit criteria: A Swedish readiness screen exercises the real web/API/database path; repeatable local setup and CI pass.

### Epic 1.1: Local readiness vertical slice

Status: completed and verified on branch `feat/engineering-foundation`; awaiting merge via PR #1.

- [x] Define acceptance and write/run failing behavior tests.
- [x] Implement pinned pnpm workspace, React/Fastify/contracts/database, real restricted database probe, migration and Swedish loading/error/retry screen.
- [x] Verify local unit/component/contract tests, actual PostgreSQL integration, built desktop/mobile browser flow, typecheck/lint/format and production build.
- [x] Update startup documentation and execution evidence.
- [x] Verify actual GitHub CI: [quality passed](https://github.com/marcusgustafsson/life-compass/actions/runs/50650471387) on implementation commit `353084c`.

Evidence and review findings: [implementation log](implementation-log.md). No authentication or personal planning features are claimed. Manual screen-reader testing remains a release-level accessibility check.

### Epic 1.2: CI and infrastructure test harness

Status: completed and verified on branch `feat/engineering-foundation`; awaiting merge via PR #1.

- [x] Define acceptance and write/run failing behavior tests.
- [x] Implement dev/prod frontend CDK definitions, resource assertions and credential-free synthesis; add both to the quality workflow.
- [x] Verify upgrade preservation, rollback/retry, concurrent runners, applied-history integrity and ordered versions using temporary PostgreSQL fixtures.
- [x] Document required `quality` check, local commands and deployment limits.
- [x] Verify actual GitHub CI: [quality passed](https://github.com/marcusgustafsson/life-compass/actions/runs/50653651190) on implementation commit `17c7777`.

Evidence: [1.2 execution plan/log](plans/2026-12-20-ci-infrastructure.md), [ADR 0005](adr/0005-local-infrastructure-and-migration-verification.md). This completes the local engineering foundation, not cloud deployment or operational readiness. Branch protection still needs repository settings; no AWS credentials or deploy permissions are added to CI.

## Phase 2 — Design system and application shell

Dependencies: 1. Exit criteria: Responsive Swedish shell, real navigation and accessibility patterns are verified.

### Epic 2.1: Tokens and shell

Status: completed and verified on branch `feat/engineering-foundation`; awaiting merge via PR #1.

- [x] Define acceptance and write/run failing behavior tests.
- [x] Implement semantic light/dark tokens, CSS Modules, preview-context shell, real section navigation and used Button/StatusMessage primitives.
- [x] Verify keyboard navigation, 320px layout, measured contrast and light/dark automated accessibility scans.
- [x] Update documentation and record actual results.
- [x] Verify actual GitHub CI: [quality passed](https://github.com/marcusgustafsson/life-compass/actions/runs/50656134470) on commit `b580409`.

Evidence: [2.1 execution plan/log](plans/2026-12-20-shell.md), [design system](design-system.md), [ADR 0006](adr/0006-preview-shell-and-theme-tokens.md). Identity and workspace switching remain phase 3. Manual screen-reader and zoom review remain release checks.

### Epic 2.2: Component documentation

Status: completed and verified on branch `feat/engineering-foundation`; awaiting merge via PR #1.

- [x] Define acceptance and write/run failing behavior tests (eight missing catalog examples).
- [x] Add Storybook docs and examples for Button, StatusMessage and empty/retry compositions.
- [x] Verify component interactions, accessibility and visual focus review.
- [x] Record local and actual GitHub CI evidence: [quality passed](https://github.com/marcusgustafsson/life-compass/actions/runs/50659804803) on `8ec0f8b`.

Evidence: [2.2 execution plan/log](plans/2026-12-20-component-documentation.md). Storybook remains a local/static developer catalog; application behavior and cloud resources are unchanged.

## Phase 3 — Identity and workspaces

Dependencies: 1, 2. Exit criteria: Two users securely operate private workspaces and a common shared workspace.

### Epic 3.1: Account and onboarding

Status: completed and verified locally on `feat/engineering-foundation`; live Cognito interoperability and hosted signup blocked on AWS configuration/release approval.

- [x] Define acceptance and write/run failing behavior tests.
- [x] Implement Cognito/session adapter, explicit fictional local accounts, minimal skippable onboarding and idempotent personal workspace provisioning.
- [x] Verify session rotation/expiry/logout, CSRF/Origin, production configuration rejection, and OIDC code/PKCE using a local standards fixture.
- [x] Update documentation and record actual results.

### Epic 3.2: Group membership (family, friends and other collaborators)

Status: completed and verified locally on `feat/engineering-foundation`; awaiting merge via PR #1.

- [x] Define acceptance and write/run failing behavior tests.
- [x] Implement group/shared-workspace creation, email-bound invitation links, explicit verified acceptance, expiry/revocation, owner transfer and membership changes.
- [x] Verify two-account desktop/mobile journeys; outsiders, removed members, wrong/unverified recipients and expired/reused/revoked links are denied. Group membership never exposes personal workspaces.
- [x] Update documentation and record actual results.

Evidence: [implementation log](implementation-log.md), [design/acceptance](superpowers/specs/2026-12-20-accounts-groups-design.md), [ADR 0008](adr/0008-accounts-groups-and-invitations.md). Phase 4 now implements selected personal read-sharing and editable group compasses; phase 5 adds shared annual planning. Invitation email delivery is intentionally excluded by user choice. [GitHub quality passed](https://github.com/marcusgustafsson/life-compass/actions/runs/50664936702) for initial implementation commit `a4c9b98` (108 tests plus build/static checks). A later concurrent-login regression brings the local suite to 109; see [latest PR checks](https://github.com/marcusgustafsson/life-compass/pull/1/checks).

### Epic 3.3: Authorization and dashboard

Status: completed and verified locally at the workspace/metadata boundary on `feat/engineering-foundation`; awaiting merge via PR #1.

- [x] Define acceptance and write/run failing behavior tests.
- [x] Implement authenticated personal/group/combined projection with restricted-role RLS, transaction-local actor and URL-backed workspace selection.
- [x] Verify API/direct-DB denials, pooled identity reset, ownership changes, removal, delayed responses, keyboard selection, history and signed-out direct links.
- [x] Update documentation and record actual results.

Boundary: existing workspace/ownership/member foreign keys are verified. Phase 4 now implements and verifies compass/assessment/copy authorization and composite references. Later modules must add and verify their own workspace/resource boundaries. The workspace projection remains metadata-only; phase 5 adds a separately authorized annual-summary projection with actual plan links, milestone counts and latest review metadata. See [design](superpowers/specs/2026-12-20-workspace-overview-design.md), [implementation evidence](implementation-log.md) and [PR checks](https://github.com/marcusgustafsson/life-compass/pull/1/checks).

## Phase 4 — Core life planning

Dependencies: 3. Exit criteria: Independent personal/shared direction and historical reflection work.

### Epic 4.1: Life Compass

Status: completed and verified locally on `feat/engineering-foundation`; awaiting merge via PR #1.

- [x] Define acceptance and write/run failing behavior tests.
- [x] Implement: Configurable areas, roles, mission, values, principles, boundaries and long-term direction.
- [x] Verify: Create/edit/archive in each workspace; private content excluded from shared view.
- [x] Update documentation and record actual results.

### Epic 4.2: Life Wheel and history

Status: completed and verified locally on `feat/engineering-foundation`; awaiting merge via PR #1.

- [x] Define acceptance and write/run failing behavior tests.
- [x] Implement: Assessment entries, qualitative reflections, interactive chart plus accessible equivalent, historical comparisons.
- [x] Verify: Submitted assessments stay stable; chart/table agree; keyboard use verified.
- [x] Update documentation and record actual results.

### Epic 4.3: Selected assessment sharing

Status: completed and verified locally on `feat/engineering-foundation`; awaiting merge via PR #1.

- [x] Define acceptance and write/run failing behavior tests.
- [x] Implement: Preview chosen fields and publish deliberate copy into an authorized shared workspace; include dashboard links.
- [x] Verify: Omitted private notes never appear; permission rechecked at publish; provenance retained without private dereference.
- [x] Update documentation and record actual results.

Evidence: [core planning execution record](implementation-log.md), [ADR 0009](adr/0009-core-planning-and-selected-copies.md) and [PR checks](https://github.com/marcusgustafsson/life-compass/pull/1/checks). Selected copies are author-revocable; recipients cannot edit them. No hosted production readiness is claimed.

## Phase 5 — Annual planning — MVP milestone

Dependencies: 3, 4. Exit criteria: Independent annual planning and recorded review journeys pass end to end.

### Epic 5.1: Plan and foundational goals

Status: completed and independently reviewed/verified locally on `feat/engineering-foundation`; GitHub delivery checks are linked below.

- [x] Define acceptance and write/run failing behavior tests.
- [x] Implement: Unique workspace/year, year selection, annual vision/theme/priorities, quarterly direction, qualitative/numeric/milestone goals.
- [x] Verify: Different years and workspaces remain independent; duplicate creation handled; goal metrics match type.
- [x] Update documentation and record actual results.

### Epic 5.2: Milestones and planning views

Status: completed and independently reviewed/verified locally on `feat/engineering-foundation`; GitHub delivery checks are linked below.

- [x] Define acceptance and write/run failing behavior tests.
- [x] Implement: Milestones, success definition, assignees/status/target dates, goal links, year wheel/timeline/month detail and guided planning.
- [x] Verify: Completion changes annual/quarterly counts; overdue derived with timezone; zero denominator handled; accessible alternative works.
- [x] Update documentation and record actual results.

### Epic 5.3: Historical reviews

Status: completed and independently reviewed/verified locally on `feat/engineering-foundation`; GitHub delivery checks are linked below.

- [x] Define acceptance and write/run failing behavior tests.
- [x] Implement: Explicit periods, monthly/quarterly/annual capture, shared contributions, immutable schema-versioned snapshots, revisions/comparison.
- [x] Verify: Q1 recorded in April; future goal/milestone edits leave snapshot unchanged; concurrent capture consistent.
- [x] Update documentation and record actual results.

### Epic 5.4: Integrated annual journey

Status: completed and independently reviewed/verified locally on `feat/engineering-foundation`; GitHub delivery checks are linked below.

- [x] Define acceptance and write/run failing behavior tests.
- [x] Implement: Dashboard links/progress and end-to-end two-adult planning/review flow.
- [x] Verify: Full fictional-household E2E and manual mobile/keyboard review pass; unauthorized access denied.
- [x] Update documentation and record actual results.

Evidence: [annual planning design](superpowers/specs/2026-12-20-annual-planning-design.md), [ADR 0010](adr/0010-annual-planning-and-recorded-reviews.md) and [PR checks](https://github.com/marcusgustafsson/life-compass/pull/1/checks). This is a local planning MVP; hosted-beta operational gates remain open.

## Phase 6 — Goals, projects and everyday planning

Dependencies: 5. Exit criteria: Direction connects to tasks, weekly plans and internal calendar.

### Epic 6.1: Expanded goals and tasks

Status: completed and independently reviewed/verified locally with 260 passing tests. Standalone typed goals/history, projects, tasks, subtasks, checklist templates and overview links are present. GitHub delivery checks are linked from PR #1.

- [x] Define acceptance and write/run failing behavior tests.
- [x] Implement: Goal updates/history and remaining metrics; projects, inbox, tasks, subtasks, checklists/templates, ownership and links.
- [x] Verify: Independent capture works; linked updates refresh dashboard; mixed metrics never averaged.
- [x] Update documentation and record actual results.

### Epic 6.2: Recurrence and calendar

Status: completed and independently reviewed/verified locally with **364 passing tests**. Internal calendar views, finite recurring task/event series, explicit previews and future-only changes/stops are available. Reviewed migration0013 is applied locally and authenticated series creation/stop works through the frontend proxy. Both exact-HEAD GitHub runs50727311810/50727307871 passed for2d0eb02 on the existing draft PR. See the [calendar plan](superpowers/plans/2026-12-21-internal-calendar.md) and [recurrence plan](superpowers/plans/2026-12-21-recurrence.md).

- [x] Define acceptance and write/run failing behavior tests.
- [x] Implement: Recurring tasks/events, participants, time zones, daily/weekly/monthly views, scheduled tasks and milestones.
- [x] Verify: DST gap/overlap, date-line creation, future cadence/deadline/span preservation, immutable exceptions, concurrent edits, retries and private/group boundaries.
- [x] Update documentation and record actual results.

#### Week view and planning panel

Status: completed and verified locally with 140 unit/API/component/contract tests and 82 calendar, recurrence and weekly browser tests. The [approved week design](superpowers/specs/2026-12-21-calendar-week-design.md) adds an hourly grid, mobile date strip and a collapsible panel for the active workspace. Dense or irregular days expose a chronological agenda. See the [implementation plan](superpowers/plans/2026-12-21-calendar-week.md) and [verification record](implementation-log.md#2026-12-21--calendar-week-and-planning-panel). External synchronization remains in phase 9.

### Epic 6.3: Weekly planning and reminders

Status: completed and independently reviewed/verified locally with **488 passing tests**. Weekly planning, individual contributions and immutable reviews are joined by private opt-in reminders, a paged inbox and bounded retryable local delivery. Reviewed migrations0014–0015 are applied locally. Actual authenticated frontend-proxy creation, real due-time CLI delivery, no duplicate on rerun, dismissal and opt-out cancellation pass. Both exact-HEAD GitHub checks50761809172/50761800222 passed fore1455eb; see the [reminder plan](superpowers/plans/2026-12-21-reminders.md) and [PR checks](https://github.com/marcusgustafsson/life-compass/pull/1/checks). Hosted scheduling and external channels are separate release work.

- [x] Define acceptance and write/run failing behavior tests.
- [x] Implement: Values-based priorities, timeboxing/recovery, weekly reviews, opt-in reminders and retryable background work.
- [x] Verify: Planning remains usable without full schedules; retries do not duplicate deliveries; revoked membership respected.
- [x] Update documentation and record actual results.

## Phase 7 — Specialized life areas

Dependencies: 6. Exit criteria: Specialized planning is useful without external integrations.

### Epic 7.1: Manual financial planning

Status: in progress. Manual assets/liabilities, exact currency-separated balances, archive/restore and immutable snapshot history are completed and verified locally after independent review:556 tests, static/build/synth checks and actual authenticated frontend-proxy verification pass. Reviewed migration0016 is applied locally. [Savings plans and upcoming expenses](superpowers/plans/2026-12-21-savings-expenses.md) are implemented with a reviewed additive migration and Swedish monthly journey. The single review correction pass and all658 local tests pass. Reviewed0017 is applied locally with existing data preserved; the actual authenticated personal/group demo journey passes, including unchanged balances/history. Exact-commit GitHub delivery is tracked in PR1. The exact-money capital calculator is implemented; named saved comparisons are completed and verified locally after independent review (see ADR0022):147 unit,173 PostgreSQL and122 distinct relevant browser cases; reviewed0018 and the actual private/group demo preserve existing data. GitHub delivery is checked through [PR1](https://github.com/marcusgustafsson/life-compass/pull/1/checks).

- [ ] Define acceptance and write/run failing behavior tests.
- [ ] Implement: Savings/assets/liabilities/history, financial milestones and scenario projections.
- [ ] Verify: Exact money/currencies; assumptions visible; no guaranteed forecast; private/shared isolation.
- [ ] Update documentation and record actual results.

### Epic 7.2: Dreams and travel

The new phase 8 delivers undated dreams, vision reuse and deliberate goal conversion. Travel, document storage and the wider visual board remain planned.

- [ ] Define acceptance and write/run failing behavior tests.
- [ ] Implement: Vision board, bucket list, goal conversion, lightweight trips/budgets/checklists/calendar links and authorized documents.
- [ ] Verify: Conversion retains motivation; idea remains optional; private file access verified.
- [ ] Update documentation and record actual results.

### Epic 7.3: Routines and journals

Status: planned.

- [ ] Define acceptance and write/run failing behavior tests.
- [ ] Implement: Flexible pausable routines, reflection templates, journaling and history.
- [ ] Verify: Cadence changes preserve history; no streak punishment; private entries remain private.
- [ ] Update documentation and record actual results.

### Epic 7.4 — Food & Household Planning

In progress. The manual recipe, serving, dinner and shopping flows are verified locally. See [weekly meal verification](implementation-log.md#2026-12-22--weekly-dinners-and-ingredient-totals), [recipe verification](implementation-log.md#2026-12-22--manual-recipes-and-cooking) and [ADR 0023](adr/0023-food-and-household.md). P0 covers everyday planning, P1 reuse, P2 optional extensions. A checked row requires passing relevant local tests, typed contracts, error handling, accessibility and desktop/mobile verification. The existing CI job discovers Vitest, PostgreSQL and Playwright files.

#### FOOD-00 · P0 · Discovery · depends on 3.3 and 6.3

- [x] Map workspace, dashboard, calendar, weekly review and task boundaries. Document MVP, journeys, data model, normalization, reconciliation and privacy in ADR 0023.
- [ ] Verify live prototype interactions when accessible. Saved overview inspected. The written brief drives acceptance.

#### FOOD-01 · P0 · Recipes · depends on FOOD-00

- [x] 01A. Save, reopen, edit, duplicate, archive and restore structured manual recipes. Offer grid and list layouts. Search, filter, favorite and cook in personal/group workspaces. Prove restricted database grants, denied joins and writes, stale version rejection, reload and accessible mobile use.
- [ ] 01B. Explicit private copy into a selected group, per-user private notes, secure cover storage after file review. Verify no private metadata crosses the boundary.

#### FOOD-02 · P0 · Quantities · depends on 01A

- [x] 02A. Scale decimal and unquantified rows for cooking without mutating saved values. Test 4→2→6, repeating fractions, optional rows and invalid input.
- [x] 02B. Confirm ingredient identities and normalize compatible quantities. Assert 500 g + 0.5 kg = 1 kg, 2 dl + 300 ml = 5 dl and separate pieces, ambiguous names and unknowns.

#### FOOD-03 · P0 · Mat för veckan · depends on 01A, 02A and 6.2

- [x] Persist a seven-day dinner plan with recipe, free text, leftovers, eating out and open days. Show calendar events, favorites and recent meals. Move, duplicate, replace, remove and change servings.
- [x] Verify year boundaries and explicit refresh. Journey 5 preserves a past snapshot after a recipe edit.

#### FOOD-04 · P0 · Inköpslista · depends on FOOD-02 and FOOD-03

The weekly menu previews dinner requirements. The shopping list combines those requirements with explicit recipe additions and manual groceries. State belongs to one workspace and week. See [shopping verification](implementation-log.md#2026-12-22--weekly-shopping-lists).

- [x] Journey 1. Scale 4→2→6 from snapshots. Retain exact sources. Journey 6. Reconcile replacements and removals, preserving manual and direct additions. Reconfirm changed quantities and prove replay safety.
- [x] Journey 2. Two members see independent edits, with per-item concurrency, optimistic rollback, reconnect and clear offline messaging. Verify store categories, quick add, edit, search, counts, at-home, purchased, undo and confirmed clear on mobile.

#### FOOD-05 · P0 · Integration · depends on FOOD-04 and 6.3

The task integration is [verified locally](implementation-log.md#2026-12-22--shopping-responsibility). The [overview and live calendar](implementation-log.md#2026-12-22--food-on-the-overview-and-calendar) are also verified locally. The [first four steps of shared weekly planning](implementation-log.md#2026-12-22--resumable-shared-weekly-planning) are verified locally. The [seven-step follow-up](implementation-log.md#2026-12-25--next-generation-phase-6) integrates meals, groceries and confirmation.

- [x] 05A. Link one task per workspace and shopping week. Verify assignment, date changes, retries, membership and visibility in tasks, calendar and overview. Preserve unrelated fields and changes made directly on the task.
- [x] 05B. Dashboard dinner, week and shopping actions and calendar meals. Journey 3 denies indirect reads, references and writes across all projections.
- [x] 05C. Start and resume **Vår veckostund** for a shared workspace and Monday. Verify reload, concurrent changes and revoked membership. Keep private check-ins private and group contributions author-owned. Reuse the weekly plan for calendar, priorities and responsibilities.
- [x] 05D. After 05C, plan dinners against the selected week's calendar, review groceries, mark items at home and change the shopper and date. Verify both members see the same saved dinners, list and single task, including a trip before the week starts.
- [x] 05E. After 05D, complete Journey 4 with an explicit summary preview and immutable save. Include dinners, unplanned days, required groceries, shopper and date. Verify stale preview rejection, safe retries and unchanged history after subsequent meal, task and shopping edits.

#### FOOD-06 · P1 · Reuse · depends on FOOD-04

- [x] Copy one selected meal to a free date in a different week. Offer recently planned recipes and a checklist in the saved cooking view.
- [x] In the shared guide, reuse an individual dinner from the previous week on an open matching weekday.
- [ ] Broader history selection, multi-select meal copies, reusable plans and opt-in essentials templates. Test repeat application without duplicates or assumed consumption. Validate cooking steps, ingredient checklist and one-handed shopping with fictional households.

#### FOOD-07 · P2 · Reviewed import · depends on 01B

- [ ] Evaluate text, URL, image and PDF parsing. Require preview before save, public-only validated bounded fetches with redirect checks, content limits and privacy tests before enabling any ingestion.

#### FOOD-08 · P2 · Optional discovery · independent of MVP delivery

- [ ] Evaluate favorites, time and history suggestions, personalized menus, pantry, expiration, waste and cost estimates. Gate provider and retailer connections on explicit decisions and consent.

## Phase 8 — Infrastructure and operational maturity

Dependencies: 1; move required gates before hosted beta. Exit criteria: Approved cloud environment with tested recovery and secure operation.

### Epic 8.1: Deployment decision

Status: planned.

- [ ] Define acceptance and write/run failing behavior tests.
- [ ] Implement: Exact Stockholm estimate, account/budget, compute spike, networking/IAM/OIDC and CDK assertions.
- [ ] Verify: Reviewed cost/diff/trust model; synth and assertions pass; no provisioning before approval.
- [ ] Update documentation and record actual results.

### Epic 8.2: Approved development deployment

Status: planned.

- [ ] Define acceptance and write/run failing behavior tests.
- [ ] Implement: S3/CloudFront/Cognito/API/database/private storage as needed, GitHub pipeline, metrics and alarms.
- [ ] Verify: Approved resources only; actual health/E2E/security checks pass; no public database/bucket.
- [ ] Update documentation and record actual results.

### Epic 8.3: Production readiness

Status: planned.

- [ ] Define acceptance and write/run failing behavior tests.
- [ ] Implement: Export/deletion, audit/retention, backup restore, migration recovery, rollback, incident notes and production approval.
- [ ] Verify: Restore drill and critical E2E pass; production approval recorded; release and recovery tested.
- [ ] Update documentation and record actual results.

## Phase 9 — External integrations

Dependencies: 6, 8. Exit criteria: Reliable consented integration preserves privacy.

### Epic 9.1: ICS subscriptions

Status: planned.

- [ ] Define acceptance and write/run failing behavior tests.
- [ ] Implement: Revocable scope-limited feeds, subscription credential lifecycle and availability-only output.
- [ ] Verify: Revocation takes effect; private event details excluded; feed tests pass.
- [ ] Update documentation and record actual results.

### Epic 9.2: Calendar connections and sync

Status: planned.

- [ ] Define acceptance and write/run failing behavior tests.
- [ ] Implement: Consent/OAuth/token storage, Outlook first, Google as relevant; mapping/cursors/conflicts/deletions/recurrence/retries.
- [ ] Verify: Idempotency, token revocation, conflict and DST/privacy contract tests pass.
- [ ] Update documentation and record actual results.

### Epic 9.3: Notification expansion

Status: planned.

- [ ] Define acceptance and write/run failing behavior tests.
- [ ] Implement: Add only useful explicitly enabled delivery channels.
- [ ] Verify: Opt-out and permission recheck verified; no sensitive details in unintended channels.
- [ ] Update documentation and record actual results.

## Phase 10 — AI and continuous improvement

Dependencies: 5, 8; optional. Exit criteria: Useful optional assistance without weakening the core product.

### Epic 10.1: Consent and AI suggestions

Status: planned.

- [ ] Define acceptance and write/run failing behavior tests.
- [ ] Implement: Scoped consent, provider boundary, reflection/planning assistance, summaries and confirmable proposals.
- [ ] Verify: No private data sent before consent; isolation tests pass; consequential changes require confirmation.
- [ ] Update documentation and record actual results.

### Epic 10.2: User-led improvement

Status: planned.

- [ ] Define acceptance and write/run failing behavior tests.
- [ ] Implement: Dashboard customization, mobile capabilities and insights based on observed need.
- [ ] Verify: Each chosen feature has its own acceptance/TDD slice; non-AI product continues to work.
- [ ] Update documentation and record actual results.

## Current verification record

2026-12-20: phases 1.1–2.2 passed local and [GitHub CI](https://github.com/marcusgustafsson/life-compass/actions/runs/50659804803) verification: 17 API/component/contract tests, 10 real PostgreSQL integration tests, 4 CDK assertion tests, 4 built app browser tests and 36 built Storybook checks (71 total). Frozen installation, typecheck, lint, formatting, application/Storybook builds and credential-free CDK synthesis passed. Catalog checks cover desktop/320px, both themes, keyboard behavior and axe, plus generated Docs props, dark inline contrast, Swedish language/landmarks and unique section labels.

Implementation commits `a7def4c` and `8ec0f8b`; [PR #1](https://github.com/marcusgustafsson/life-compass/pull/1). Independent review fixes were proven red–green; a reproducible fixture shutdown hang was corrected without weakening assertions/timeouts. See the [2.2 execution record](plans/2026-12-20-component-documentation.md) and [ADR 0007](adr/0007-built-component-catalog.md).

Minor deferred: retry demo uses Storybook Reload story for reset; its check-again action has no visible state change once ready. No application authentication/private-workspace behavior, complete manual accessibility audit or cloud/catalog hosting is claimed. Repository branch protection remains a settings task before merging/release; required check name is `quality`.

2026-12-20: phase 3.3 adds the authorized workspace overview, native selector and review regressions. The local suite now has 131 tests (25 unit/API/component/contract, 29 PostgreSQL, 4 infrastructure, 20 app browser and 53 catalog). See the [execution record](implementation-log.md) for precise boundaries and the one deferred selector-label edge case.

2026-12-20: phases 4.1–4.3 passed local review and 164 tests (26 unit/API/component/contract, 39 PostgreSQL, 4 infrastructure, 34 app browser, 61 catalog). See the [execution record](implementation-log.md) for scope and deferred minor follow-ups.

Earlier delivery record. The warm glass design is accepted and a connected [local demonstration](demo-data.md) is implemented and verified locally. Native progress, Life Wheel and financial-history visualizations are completed and verified locally after the single review. Monthly savings/expense persistence and UI are implemented and independently reviewed, with658 local tests passing; delivery evidence is tracked in the [savings plan](superpowers/plans/2026-12-21-savings-expenses.md). Hosted signup and an AWS test environment follow the concrete cost and operational approval gates.

2026-12-20: phase 5 local verification passes 209 tests (33 unit/API/component/contract, 49 PostgreSQL, 4 infrastructure, 62 app browser, 61 catalog), including independent-review regressions. Locked installation, typecheck, lint, formatting, application/catalog builds and credential-free synth passed. Additive migrations 0006–0008 are applied locally; hosted release gates remain open. See [PR checks](https://github.com/marcusgustafsson/life-compass/pull/1/checks) for GitHub delivery status.

2026-12-21: phase 6.1 passes independent review after five Important regression fixes and **260 local tests** (41 unit/API/component/contract, 66 PostgreSQL, 4 infrastructure, 88 app browser, 61 catalog). Frozen installation, typecheck/lint/format, app/catalog builds and credential-free synth pass. Migrations0009–0011 are applied locally and readiness is healthy. See [execution evidence](implementation-log.md) and [PR checks](https://github.com/marcusgustafsson/life-compass/pull/1/checks).

2026-12-21: the internal calendar slice passes independent review after five Important regression fixes and **304 local tests** (55 unit/API/component/contract, 76 PostgreSQL, 4 infrastructure, 108 app browser, 61 catalog). Static/build/locked-install/synth checks pass. Reviewed migration0012 is applied locally and authenticated calendar reads work through the frontend proxy. Recurrence remains next; see [execution record](implementation-log.md) and [PR checks](https://github.com/marcusgustafsson/life-compass/pull/1/checks).

2026-12-21: the user-directed nature/glass redesign is completed and verified locally with575 tests, including the single review's two Important mobile corrections. The current [PR checks](https://github.com/marcusgustafsson/life-compass/pull/1/checks) track GitHub delivery. The large local landscape, dark ambient palette, rounded glass surfaces and compact navigation follow the user's concrete image reference. Savings/expense persistence/UI remain paused. No cloud deployment is claimed.

2026-12-21: the latest warm editorial revision is implemented and locally verified with118 unit,28 focused app and65 catalog checks. Cream/peach surfaces, brown accents, lighter typography, warm imagery and grouped tools supersede the earlier dark design. See [ADR0017](adr/0017-warm-editorial-interface.md) and [PR checks](https://github.com/marcusgustafsson/life-compass/pull/1/checks) for complete CI regression. Savings/expenses remain paused.

CI follow-up: a reproduced finance render/focus race is fixed and all46 finance browser cases pass locally. The complete CI job now has20minutes after a run exhausted15minutes despite passing246 app and65 catalog cases. Per-test limits and assertions are unchanged; exact-commit full CI remains the delivery gate.

2026-12-21: additional app references are implemented as a warm dark-glass presentation with compact summary cards. CSS-only scope; existing functions, permissions and grouped navigation are retained. Local verification passes74 app,65 catalog and118 unit checks, plus12 final redesign rechecks; full remote status is available in the PR checks.

2026-12-21: warm glass commit `5626a2a` passed both GitHub checks. The user accepted the design and requested populated examples. The [local demo](demo-data.md) is now implemented and verified with123 unit tests and18 focused browser cases, plus an actual thirteen-route local tour. Alex and Sam demonstrate private versus group content, selected sharing and connected examples throughout implemented areas. New-commit remote CI remains pending. Improved data visualization is next proposed work; savings/expenses persistence and hosted release gates remain open.

2026-12-21: the [native visual summaries](adr/0019-native-data-visualizations.md) pass135 unit tests,118 distinct relevant app cases and69 catalog cases. The initial116-case app run passed;50 finance/visual cases passed after review corrections, including2 additional recovery cases. Desktop/320px populated views and forced colors were inspected. Both final-review findings are corrected; inherited annual/reminder CI setup races now wait for committed UI state. Exact-commit remote CI is pending. Monthly savings/upcoming-expense persistence and UI are the next proposed slice.

2026-12-21: monthly savings and upcoming expenses are completed and verified locally after the single review correction pass:658 tests and all static/build/synth checks pass. Reviewed0017 preserves existing data and is applied locally. The actual Alex Demo/group journey verifies planning status, monthly/overdue totals and unchanged balances/history on desktop/320px. Final remote results are recorded against the pushed commit in PR1; capital scenarios are the next7.1slice.

2026-12-21: the capital-scenario slice adds an in-memory comparison, explicit nominal-rate/inflation assumptions, exact monthly cents arithmetic, accessible graph/annual table and a fictional example. Baseline135 and new143 unit tests pass;12 new desktop/mobile browser cases and the actual Alex Demo flow pass before final delivery. Review/final checks are tracked in [the scenario plan](superpowers/plans/2026-12-21-capital-scenarios.md). Saved named comparisons and explicit imports from financial plans/goals remain follow-ups; epic7.1 is still in progress.

2026-12-21: named capital comparisons are completed and verified locally. Explicit save/open/update/copy/archive/restore, private/group ownership, immutable model1, safe retries/version conflicts and archive pagination are implemented. The final review's lifecycle coverage gap is closed; all20 saved-comparison browser cases pass after correction. Reviewed0018 is applied and15 existing tables are unchanged. The local demo contains two deliberately saved fictional comparisons. Final exact-commit delivery is tracked in [PR2 checks](https://github.com/marcusgustafsson/life-compass/pull/2/checks). Next finance slice: explicit, currency-aware use of selected existing savings plans or financial goals as assumptions, with source disclosure and no automatic balance writes. Copy-note prefilling and numerical grouping remain deferred minors.

2026-12-21: explicit selected-savings input is implemented and verified locally:152 unit tests and138 relevant desktop/mobile browser cases, both-theme axe and320px inspection. The actual Alex private/group flow copies eligible monthly amounts without changing accounts, history, plans or saved comparisons. Fresh reads and explicit confirmation protect against changed sources and late responses. See ADR0024 and [execution plan](superpowers/plans/2026-12-21-scenario-savings-input.md); independent review and exact-commit delivery are recorded below/in PR2. This is a one-time constant-monthly assumption, with session-only source disclosure; persistent provenance, scheduled deposits and financial-goal imports remain follow-ups. Epic7.1 remains in progress.

Selected-savings input final review is complete: the stale-content retry finding is corrected and concurrency coverage added;152 units and140 relevant browser cases pass after correction. The actual private/group demo and static/build checks pass. Post-push exact-commit CI is tracked in [PR2 checks](https://github.com/marcusgustafsson/life-compass/pull/2/checks). A failed month-change retry still returns to the last successfully displayed month; choose the desired month again. This Minor and the earlier copy-note/number-grouping polish remain deferred.

2026-12-22: the three deferred capital-finance usability issues are resolved and verified locally: retry retains the requested month and reset intent, copies pre-fill editable notes under a new identity, and projection summaries/graph/table group thousands without losing cents. All160 unit and56 affected desktop/mobile browser cases pass, as do static/build checks and the actual private/group demo with unchanged data. Independent review and final exact-commit delivery are tracked in the [usability plan](superpowers/plans/2026-12-22-finance-usability.md) and [PR2](https://github.com/marcusgustafsson/life-compass/pull/2/checks). Earlier historical deferral entries are superseded by this correction. Financial-goal/scenario integration remains the next functional finance slice; epic7.1 remains in progress.

The usability slice passes independent review without Critical/Important findings. One optional direct consecutive-failure month-retry test is deferred; the implementation is correct on inspection and the three original user-facing issues are resolved. Post-push exact-commit results are recorded in PR2.

2026-12-26: sessions now last 90 days (absolute) and the web app can be added to a phone home screen with its own manifest and icons; see [ADR 0050](adr/0050-long-sessions-and-home-screen-install.md). Implemented and verified locally: 222 unit and 236 integration tests, typecheck and web build pass. Unverified: installation and sign-in inside the installed app on a physical iPhone, and the hosted release. Removing a Cognito user does not end an existing session; revoke its `auth_sessions` rows.

2026-12-26: content-free push notifications for delivered reminders are implemented and verified locally by unit, component and PostgreSQL integration tests; see [ADR 0052](adr/0052-reminder-push-notifications.md). Implemented/unverified: no real push service, physical device or hosted worker has been exercised, and there is no browser end-to-end test. Requires VAPID keys on the host and migration 0038 after 0036 and 0037.
