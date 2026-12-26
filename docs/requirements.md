# Requirements and traceability

The [original brief](source/kompass-brief.md) is preserved verbatim from the supplied attachment. It ends midway through section 37, item 2. No missing text has been inferred. Requirements below organize it; deferred capabilities remain requirements for their respective phases.

## Household chores added 2026-12-25

The calendar should support repeating chores in private and shared workspaces. One person is responsible for a chore. Each occurrence can be completed independently. Accept daily, weekly and monthly repeats with a configurable interval. The local [phase 8 design](adr/0043-direction-and-chores.md) preserves the existing preview, finite horizon and workspace editing rights.

## Source precedence

The 2026-12-23 next-generation brief sets the active product direction. See the [phase plan and decisions](../DEVELOPMENT_PLAN.md) and [technical inventory](next-generation-inventory.md). Sections 2–6 inform product structure and the overview, 7 covers direct check-ins, 8–11 cover relationship, compass, exercises and family, and 12–15 connect weekly life and longer-term planning. Sections 16–21 govern design, architecture, tests, acceptance and phase review. The table below retains the original brief's numbering.

Explicit subsequent user direction takes precedence. On 2026-12-20 the user selected `marcusgustafsson/life-compass`, accepted its public visibility, and selected the user's own AWS account in `eu-north-1`. Account ID, budget and production provisioning approval have not been provided. Later that day the user generalized families to groups (including friends), selected shareable email-bound invitation links without mail delivery, and chose read-only personal sharing plus separately editable group content. These choices supersede family-only terminology; content sharing is implemented with its own modules.

| Requirement family                      | Brief sections | Delivery                        | Essential acceptance                                                               |
| --------------------------------------- | -------------- | ------------------------------- | ---------------------------------------------------------------------------------- |
| Vision, architecture and governance     | 1–3, 20–36     | 0–1, ongoing                    | Document decisions; mandatory TDD and truthful verification                        |
| Identity, onboarding, workspace privacy | 4–5, 27        | 3                               | Private records denied to partner and unrelated user; invitation expiry/revocation |
| Dashboard                               | 6              | 3, 4, 5, 6                      | Every widget respects selected context and actual permissions                      |
| Compass and configurable areas          | 7              | 4                               | Personal and shared direction stays independent                                    |
| Life Wheel                              | 8              | 4                               | Historical snapshots, optional selected sharing, no objective life score           |
| Annual planning and reviews             | 9              | 5                               | Unique workspace/year; accessible wheel/timeline; immutable snapshots              |
| Dreams                                  | 10             | 7                               | Ideas stay optional; conversion preserves motivation                               |
| Goals                                   | 11             | 5 foundational, 6 expanded      | Type-specific progress, updates and history; no mixed-score aggregation            |
| Projects/tasks/weekly planning          | 12–13          | 6                               | Quick capture works without project; values can inform scheduling                  |
| Calendar                                | 14             | 6 internal, 9 external          | Time zones/DST, privacy and scoped revocable subscriptions                         |
| Habits                                  | 15             | 6 recurrence, 7 routines        | Pause/adjust cadence without streak pressure                                       |
| Finance                                 | 16             | 7                               | Manual entries, scenarios with explicit assumptions, no guarantees                 |
| Travel                                  | 17             | 7                               | Dates, budget, savings and checklists; explicit document permissions               |
| Reflection                              | 18             | 5 reviews, 6 weekly, 7 journals | Contributions, decisions, private history and periods                              |
| AI                                      | 19             | 10                              | Optional, consented, permission-scoped, consequential edits confirmed              |
| Infrastructure and delivery             | 25–28          | 1 definitions, 8 operations     | Local without AWS; approved costs; OIDC, recovery, isolated environments           |
| Design and language                     | 29–30          | 2 onward                        | Swedish UI, owned components, responsive WCAG 2.2 AA target                        |

## Cross-cutting acceptance

Server authorization is mandatory for each read/write/aggregate/export and background operation. User and workspace switches must not leak cached results. Same-workspace foreign keys prevent accidental associations. Financial decimal values and timestamps must not rely on floating-point money or browser locale parsing. Input validation, accessible feedback, loading/empty/error states and safe concurrent edits belong to every implemented feature.

The exact regression scenarios and test layers are in [testing strategy](testing-strategy.md). The [roadmap](roadmap.md) distinguishes design decisions from implemented functionality.

## Inspection evidence

- Workspace initially contained no files or repository; a local main repository was initialized.
- Git remote inspection returned success and no refs: the supplied GitHub repository was empty.
- GitHub metadata reported public visibility; user explicitly accepted it before publication.
- Live prototype web/browser access remains unavailable. A later read-only Sites lookup supplied its saved reference image, inspected in [prototype notes](prototype-reference.md); interactions and responsive behavior remain unverified. Use the brief as the permitted functional fallback.
- Local command checks found Git, Node, pnpm and Docker CLI; Docker daemon availability and a supported project toolchain are not yet verified. GitHub CLI is absent.

## Household handoffs

- Current group members can see and edit a shared schedule for seven days and compare the selected week with the next three weeks.
- Choose drop-off and pickup independently. Each trip can be undecided, unnecessary or assigned to one current member with an optional time. Copy the preceding week into empty cells without overwriting decisions.
- The calendar and weekly plan agree after refresh. Reject stale saves, cross-household access and assignments outside the household. Keep personal calendars and recorded agreements independent. See [ADR 0044](adr/0044-household-handoffs.md).

## Household responsibilities · prototype scope

- Evaluate mental ownership, planning and execution across 39 example areas in five categories. Permit mental-only responsibilities, delegation, an undecided state and an optional weekly estimate.
- Support a first guided allocation and later reviews with pause, resume, editable proposals and explicit confirmation. No automatic reassignment.
- Keep role counts, time and self-reported experience distinct. Show the underlying areas and historical examples, with shared, rotating and unallocated responsibilities visible.
- Let each persona select individual weekly answers to share or withdraw. Only visible answers may drive joint suggestions. Try a one-off calendar change and discuss how responsibilities relate to goals, recovery and family time.
- The [interactive example](demo-data.md#try-household-responsibilities) is for fictional data only. Production controls remain pending under [ADR 0049](adr/0049-household-responsibility-prototype.md).

## Signed-in household agreements

The reviewed experience is also available in a group workspace. Persist the three roles, plan a single calendar occurrence, continue a paused review from a second account and inspect the household's own history. Share selected weekly fields with one current member, retain the ability to revoke old grants and keep all other answers out of joint planning and aggregate results. [Storage and retention](adr/0051-household-agreements.md).
