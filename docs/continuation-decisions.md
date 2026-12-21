# Continuation decisions and deferred findings

Preserved execution rulings for the authorized local roadmap continuation. Runtime boundaries and verification are detailed in the implementation log.

## 2026-12-20-core-planning

164 verified local tests; delivery commit `e0cf5bc`.

- Final: minor (deferred): archive/restore conflict message offers no card refresh action.
- Final: minor (deferred): strengthen concurrent capture coverage with a deliberately held lock; current race only verifies a valid immutable result.
- Final: Ruling: live Cognito, hosted recovery and production rollout stay behind the accepted release gates — this is local development and no cloud budget/account approval exists — cost: real hosted accounts and recovery remain unverified.
- Final: Ruling: annual planning and later modules use separate plans after this slice — keeps capture/sharing invariants reviewable before consumers — cost: phase 4 alone is not the planning MVP.
- Final: Ruling: final documentation and CI remain delivery obligations owned here — complete them before advancing — cost: final documentation is checked by the implementer rather than the independent reviewer.

## 2026-12-20-annual-planning

209 verified local tests; delivery commit `aad7408`.

- Final: minor (deferred): detaching a foreign/missing goal is a no-op that succeeds and advances the plan version, causing an avoidable conflict; no foreign data is exposed or modified.
- Final: minor (deferred): numeric goals accept an empty unit, so a unitless scale may be ambiguous.
- Final: Ruling: production deployment, live Cognito and cloud cost review remain outside this authorized local slice — no new hosted resources or costs are incurred — cost: hosted account registration is still unavailable until the separate approved deployment.
- Final: Ruling: hosted retention, export/deletion and recovery remain phase 8 release gates — preserve the local-preview boundary rather than inventing policy during planning implementation — cost: this work alone cannot authorize a hosted beta with real personal data.
- Final: Ruling: cryptographic algorithm analysis was excluded while ordinary session/authorization correctness was reviewed — no custom cryptographic work is needed here — cost: no change to the functional review boundary.
- Final: Ruling: runtime/accessibility/CI checks excluded by the read-only reviewer remain the parent's verification responsibility — complete the actual suites and both GitHub runs after fixes — cost: automated checks and visual inspection still do not replace a manual screen-reader audit.

## 2026-12-20-everyday-planning

260 verified local tests; delivery commit `84de4fa`.

- Task 1: Ruling: historical migration fixtures seed the old milestone table directly instead of invoking current application code against an intentionally partial schema — the current code now writes goal events introduced later — cost: old-runtime interoperability is not implied by an upgrade fixture; preserved data is verified through the final current API.
- Task 1: Ruling: disable implicit JSON type coercion in the API validator — a regression reproduced optional null counts becoming zero and string counts being accepted — cost: clients must send documented JSON types rather than relying on undocumented coercion; all existing regressions must remain green.
- Task 4: Ruling: live Cognito/AWS/paid infrastructure excluded from local review — no approved deployment exists — cost: hosted behavior remains unverified and requires concrete release approval. Export/deletion/retention/recovery are separate hosted release gates, not implied by this feature.
- Task 4: Ruling: recurrence/calendar integrations/notifications/weekly planning remain later epics — this review covers phase 6.1 — cost: they are not delivered by this slice. No cryptographic analysis is part of this application work.
- Task 4: Ruling: parent owns executable browser/accessibility/migration/CI verification — independent reviewer performed read-only source/test review — cost: no independent execution or full manual screen-reader audit is claimed.
- Final: minor (deferred): API template entries can contain embedded line breaks, while the line-oriented editor splits them on save. Existing ordinary single-line entries round-trip; independent entry editing or a compatibility-preserving write restriction remains a follow-up.

## docs/superpowers/plans/2026-12-21-internal-calendar.md

304 verified local tests; delivery commit `889f5d0`.

- Ruling: split 6.2 into internal calendar then recurrence — two independently useful vertical slices isolate timezone/visibility foundations before series behavior — cost: 6.2 remains in progress until the later recurrence slice is verified.
- Ruling: choose server-only @js-temporal/polyfill 0.5.1 after current registry/primary documentation checks — native Temporal is undefined in the pinned local Node runtime; maintained conversion avoids hand-written DST arithmetic — cost: one pinned runtime dependency and its ICU timezone-data lifecycle.
- Task 2: Ruling: enforce current-participant insertion in RLS as well as the application, while leaving unchanged recorded links intact — new assignments must not use a departed/foreign member, but past attribution must survive — cost: differential participant writes are required; replacing all participant rows would incorrectly reject historical links.
- Task 2: Ruling: add lightweight calendar/context and authorized events/:eventId reads — server-zone today cannot be bootstrapped from a required range query, and conflict reload must find an event moved outside that range — cost: two small read endpoints, each covered by a reproducing API regression and scope checks.
- Task 3: Ruling: return authoritative per-day instant boundaries in calendarView — duplicating timezone conversion in the browser would mishandle skipped dates and add a large client dependency — cost: at most 42 small day records per response; the browser only compares instants. A reproducing skipped-day test pins the behavior.
- Task 3: Ruling: guard conflict-reload replacement by the submitted editor instance — direct event reads may finish after Cancel/reopen — cost: one additional shared editor method, covered RED→GREEN before use.
- Final: minor (deferred): archived all-day restoration rows omit inclusive date spans.
- Final: minor (deferred): agenda entries use UUID order rather than chronological ordering.
- Final: minor (deferred): direct outsider participant SELECT assertion should seed a nonempty authorized participant baseline.
- Final: minor (deferred): browser bundle approximately512kB minified; route splitting/performance budget follow-up, warning retained.
- Final: Ruling: recurrence/reminders/weekly planning/ICS/external sync are later slices — deliver one-off calendar first, then continue recurrence — cost:6.2 remains incomplete until recurrence verified.
- Final: Ruling: hosted Cognito/cloud/retention/recovery/export/deletion remain release gates — local fictional-data work can proceed — cost:no hosted-production claim.
- Final: Ruling: manual assistive-technology audit remains a release check beyond axe and keyboard — current evidence is limited to automated flows and screenshots — cost:remaining AT defects may require later fixes.
- Final: Ruling: cryptographic algorithm analysis is outside functional application work — no such research performed — cost:none to this feature.
- Final: Ruling: parent executes migrations, complete suites and exact-HEAD CI after reviewed fixes — reviewer inspected sources and read-only Temporal/Intl probes — cost:verification responsibility stays with parent.
- Final: Ruling: represent civil dates as unions of offset-partitioned instant intervals — midnight rollbacks may leave and reenter a date, so simple midnight envelopes are insufficient — cost:bounded interval arrays replace single-pair selection. API/browser regressions reproduce St Johns2009 before fix.
- Final: Ruling: server calculates display-local endpoints/UTC offsets and browser DTOs validate shape without local TZDB recognition — supported zones and repeated times must remain readable across client versions — cost:small additional event DTO fields and server-owned display conversion.
- Final: Ruling: inherited readiness probe checks the accounts-era migration floor, not the latest schema — local deployment requires explicit latest migration plus functional endpoint verification; keep the general probe upgrade in the hosted release gate — cost:the health response alone must not be used as evidence of full-schema readiness.

## 2026-12-21-recurrence

364 verified local tests; delivery commit `2d0eb02`. Both exact-HEAD CI runs50727311810/50727307871 passed (the latter after an evidenced external apt403 installation failure and unchanged-code rerun).

- Ruling: use finite eager materialization with required until and366-date bound — existing task/event editors and histories remain authoritative without a background scheduler — cost:users explicitly extend finite series; arbitrary/infinite recurrence remains out of scope.
- Ruling: weekly cadence uses the anchor weekday and monthly cadence skips missing numbered dates — minimal predictable cadence covers basic recurring work — cost:multiple weekly weekdays require separate series for now.
- Ruling: use dedicated template controls built from existing native primitives rather than entire saved-item forms — every future assignment/reference must pass current validation, not historical-link exemptions — cost:some form composition is separate but saved-item behavior is not weakened.
- Ruling: pure expansion retains checklist texts; persistence assigns independent IDs and resets completion — preview must be deterministic and new occurrences must not share completion state — cost:materialization owns a small explicit template-to-task conversion.
- Ruling: future replacement preserves timed occurrences already begun or displayed through today in workspace zone, even when source-zone date is tomorrow — source-date comparison alone could cancel an appointment already lived — cost:classification uses server display conversion as well as original cadence dates.
- Ruling: stable request UUIDs and immutable request records provide retry deduplication after authorization — retries must not create duplicate generations — cost:one small scoped table retained with the series.
- Task2: Ruling: persist cadence as typed frequency/interval/start/until columns plus templateJSON — SQL can enforce366-day bounds directly — cost:DTO assembly reconstructs rule instead of returningJSONrule.
- Task2: Ruling: allow an empty preview but reject applying a non-stop generation with zero actual occurrences — explicit gaps must not create a misleading empty series — cost:the user chooses another date/time/horizon.
- Task3: Ruling: a withdrawn occurrence explicitly restored in its ordinary editor becomes a protected exception — later cadence changes must not overlook it or recreate its original slot — cost:future classification includes restored rows despite their withdrawal history.
- Task3: Ruling: future-change previews reject more than1000 relevant records instead of truncating — complete child-version comparison must remain bounded — cost:extremely large series histories require a later cutover/narrower operation.
- Ruling: Upgrade fixtures seed and snapshot legacy task/event rows directly against the pre-migration schema; current application projections require the latest schema. This preserves upgrade assertions without runtime table-existence fallbacks or claiming old-runtime compatibility.
- Task4 Ruling: reject a replacement that would create a new timed appointment through workspace today or already started, even if its source-zone anchor is tomorrow — future-only editing must not introduce content into current/past history — cost:choose a later source anchor. Added literal UTC/Kiritimati RED test first.
- Ruling: overlap the single final read-only review of the completed committed implementation with full regression execution — these are independent evidence gathering and neither changes the implementation — cost: any suite failure is fixed before delivery, and all review/verification gates still precede persistent migration/push. Task4 completion is recorded only after complete regression succeeds.
- Minor rulings: active occurrence link/selected-series task filter deferred (valid anchor link can be empty after gaps/moves); filtered-create result visibility, target title in stop confirmation and active timed minimum will be fixed alongside the Important UI corrections.
- Declined rulings: subtasks do not currently mark parent occurrence as edited; retain existing parent/archive policy and record future product choice. Replay returns current series via stable reference, accepted;1000-row cap accepted and remains explicit. Infinite/multiweekday/RRULE/reminders/external connections remain subsequent scope. Existing readiness floor/calendar minors remain tracked; correct misleading readiness documentation during delivery. Hosted Cognito/cloud/recovery/export/deletion/retention require separate concrete authorization. No cryptographic analysis. Parent executes suites/migration/exactHEADCI; manual assistive-technology auditing remains separate.
- Ruling: confirmed mutations belong to workspace scope, while editor completion belongs to editor scope — closing a form must reconcile a possibly committed save without replacing a newer draft; exitingworkspace must abort all late sideeffects — cost: POST can finish after same-workspace editor cancellation as already-authorized confirmation.
- Ruling: direct-role template guard validates only on newtemplate writes; stop/version-only writes preserve historical departed/archived associations — newassignments remain current while recorded history survives — cost: extending a series requires replacing unavailable choices explicitly.
- CI remediation: exactHEAD6f92d03 run50722649694 passed,50722653598 failed two catalog scans with "Axe is already running"; app128/PG93 remained green. Installed Storybook11 addon afterEach auto-runs axe while Playwright independently invokes it. Ruling: test-only shared page fixture supplies documented globals.a11y.manual=true via Storybook URL globals before preview initialization — external Playwright owns scanning in its context, ordinary browsing remains automatic — cost: runner regression reads the pinned Storybook preview globals interface. No retries, sleeps, removed rules or caught scan errors. RED runner observed manual=false; GREEN runner must also detect an intentionally unlabelled button. This is delivery CI remediation, not another review pass.
- Catalog repair2d0eb02:65catalog/type/lint/format/diff green;364 local total. CI50727311810 progressing;50727307871 failed before browser tests because packages.microsoft.com Ubuntu26.04 apt InRelease returned403. Ruling: rerun failed job once on unchanged HEAD for evidenced external dependency failure — no test defect or assertion is being retried — cost: another hosted runner execution. A recurrent installation fault requires configuration diagnosis, not repeated blind reruns.

## 2026-12-21-weekly-planning

419 verified local tests; reviewed0014 applied with authenticated frontend-proxy verification. Both exact-HEAD CI runs50746883453/50746878191 passed for965a37b; see [PR1](https://github.com/marcusgustafsson/life-compass/pull/1/checks).

- Ruling: split6.3 into weekly planning then opt-in in-app reminders/retryable local work — each is independently usable and reviewable; no external delivery consent exists — cost:6.3 stays in progress until both slices are verified.
- Ruling: weeks are Monday-start civil dates rather than year/week-number keys — year boundaries stay explicit and calendar projection can be reused — cost:date navigation is the primary interaction.
- Ruling: up to7 optional priorities with why/context links, recovery intentions and objective overlap notices; no inferred workload score — users can plan a meaningful week without filling a calendar — cost:capacity/overload recommendations remain out of scope.
- Ruling: preserve existing task/calendar editors as scheduling authority and link directly to the chosen week's calendar — avoid duplicate event/task models and timezone conversions — cost:timeboxing uses the normal calendar editor.
- Ruling: priority edits use a transactional ID-based diff and deferred unique positions — replacing all rows would incorrectly revalidate unchanged historical links as new — cost:the writer tracks inserts/updates/removals explicitly.
- Ruling: review confirmation echoes a bounded context vector, not the full potentially multi-megabyte snapshot — compare all contributing current facts under lock and store server-built history — cost:every new projection contributor must join the context vector.
- Ruling: count conflicts only where pair intersections overlap authoritative selected-week interval segments — historical midnight rollbacks can create disjoint civil-date intervals — cost:projection clips against segments rather than a midnight envelope.
- Task1 Ruling: persisted weekly plan uses id, matching every existing resource DTO and the spec UUIDid — the plan wording planId describes its identity, not a second alias — cost: consumers consistently use plan.id.
- Task2 Ruling: cap compass/goal choice projections and contributions at1000 as well as the existing1000 combined schedule bound — review context vectors must remain bounded — cost: exceptionally large workspaces need a later filtered-choice design rather than truncated planning facts.
- Task2 Ruling: weekly schedule excludes archived events while the ordinary calendar still returns them for restoration — shared read helper retains existing behavior, weekly presentation uses current scheduled facts — cost: restoring an event changes weekly context and must conflict with an old review preview.
- Task3 Ruling: snapshot only goals referenced by priorities/scheduled tasks/milestones or relevant annual plans, and the compass items those facts reference — a weekly reflection should not copy unrelated workspace goal details — cost: future contributors must explicitly join the selected reference set/context vector.
- Task3 Ruling: include bounded priority content in the context alongside plan version — priorities lack individual versions and label resolution may change independently — cost: at most7 reasons/labels are echoed, still bounded rather than echoing full schedules.
- Task3 Ruling: replay payload includes actor and selected week in addition to normalized request fields — another member or another week cannot accidentally reuse a successful command identity — cost: cross-actor UUID reuse returns a conflict even within an authorized shared workspace.
- Task3 Ruling: snapshot schedule omits current assignment-choice membership lists — stored task attribution/event participants already describe historical facts — cost: history is read-only and does not provide an editor's live member choices.
- Task4 Ruling: begin the single fresh read-only final review of committed implementation while the independent full regression finishes — both operate on the same unchanged source; Task4 and delivery gates remain incomplete until all checks pass — cost: a regression failure may require review-context correction before the reviewer finishes.
- Final: minor (deferred): inherited workspace navigation is long on mobile and the explicit review preview repeats substantial context; keep current accessible navigation/confirmation and consider a compact layout in later usability work.
- Final: minor (deferred): oversized weekly reads use generic invalid-input wording instead of the existing specific projection-limit message.
- Final: minor (deferred): all full review snapshots are fetched and mounted on each history refresh; add paged summaries/on-demand authorized detail before large-history use.
- Final: Ruling: reminders/retryable delivery remain the subsequent6.3 slice — weekly planning is independently deliverable — cost:6.3 stays in progress.
- Final: Ruling: no capacity scoring or inferred overload — objective timed overlaps and explicit recovery intentions satisfy the product boundary — cost:no automatic workload advice.
- Final: Ruling: external calendars/messages require separate consent; live Cognito, hosted recovery/retention/export/deletion and AWS deployment retain release gates — continuous local work is authorized but not those effects — cost:no hosted-production claim.
- Final: Ruling: prior calendar/recurrence usability deferrals remain tracked without broadening this fix pass — cost:the documented limitations remain visible.
- Final: Ruling: parent executes all regression, persistent migration, proxy and exact-HEAD CI checks after the read-only review — cost:reviewer provides source judgment rather than independent runtime evidence.
- Final: Ruling: manual assistive-technology testing remains a release check — screenshots/keyboard/axe provide bounded evidence — cost:manual audit may find additional defects.
- Final: Ruling: cryptanalytic research is outside this functional application review and was not performed — cost:none to the feature.
- Final: Ruling: task-done consolidates outputs from the just-completed unchanged-source commands rather than rerunning the same full suites — developer guidance avoids redundant tests and each actual command/output was observed — cost:any later implementation change invalidates that evidence and requires relevant checks again.
