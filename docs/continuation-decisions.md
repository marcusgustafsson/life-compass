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

## 2026-12-21 reminders — execution and final-review decisions

- Ruling: retain the existing PostgreSQL/local stack and implement private one-shot in-app reminders before any external channel — useful background delivery needs no new broker or external consent — cost:hosted scheduling and email/push remain separate work.
- Ruling: user-directed continuous execution replaces routine design/implementation handoff questions — the design labels executor choices and stays within the accepted local scope — cost:product defaults may need later adjustment after use.
- Ruling: use a narrowly privileged separate worker role and atomic database delivery rather than leases — the only side effect is an inbox row in the same database — cost:external channels will need their own outbox/provider-delivery protocol.
- Ruling: opt-out cancels outstanding reminders instead of pausing a hidden backlog — re-enabling should not flood the person with old notices — cost:cancelled items must be recreated deliberately if desired.
- Ruling: bound active items100, history pages50 and worker batch50; record source offset at scheduling — predictable bounded work and stable original timing are preferable to implicit truncation/browser conversion — cost:large backlogs require pagination and explicit cleanup.
- Ruling: local worker starts only by an explicit CLI command, with development/test and restricted-role checks — local delivery can be verified without implying hosted automation — cost:developers must run the worker terminal alongside the app.
- Setup Ruling: normalize task headings to Task N with a space so the skill brief extractor recognizes them — formatting repair only, no scope change — cost:none.
- Task1 Ruling: context includes server-calculated localNow alongside zone/instant — native date/time controls must not depend on a browser recognizing the server zone — cost:one small extra response field.
- Task1 Ruling: metadata-only edits retain the stored instant/offset even after a pending reminder becomes overdue — only changing the schedule requires a new future instant — cost:the pending worker may deliver immediately after such an edit, consistent with the original due time.
- Task1 Ruling: member removal immediately disables that person's group reminder preference and cancels outstanding rows, via an additive trigger using existing group→workspace lock order — checking membership only at due time could miss a removal/rejoin between worker ticks and revive old consent — cost:0015 also touches the membership lifecycle and needs removal/rejoin/concurrency regressions. Other members and personal workspaces remain unaffected.
- Task1 Ruling: pure resolver tests pin literal DST/horizon boundaries while API tests use relative future times — avoids a wall-clock-expiring integration suite while exercising the same resolver — cost:literal DST routing coverage is indirect.
- Task1 Ruling: consolidate freshly executed full-suite logs in task-done instead of repeating unchanged suites — complies with the instruction against redundant tests — cost:the verifier must validate every required result, not infer success from file presence.
- Task2 Ruling: role verification occurs on every watch tick and fails permanently for unsafe roles, while unavailable connections retry next tick — initial database downtime should not terminate watch mode and reconnects must still validate role restrictions — cost:one small catalog query per batch.
- Task3 Ruling: use explicit native enable/disable buttons with cancellation explanation, rather than an unlabeled visual switch — action labels make the consequence clear and remain keyboard-native — cost:slightly more text than a compact switch.
- Task3 Ruling: test-only worker/history controls exist solely in the Playwright fixture and target its randomly named disposable database — verifies actual SQL delivery without waiting for wall-clock due times or exposing production test endpoints — cost:fixture timestamp changes are not themselves a user workflow.
- Task3 Ruling: fix the reproduced weekly focus defect as part of this regression gate — leaving an observed input-corruption race would violate the completed planning flow — cost:the final review also includes this narrowly scoped weekly correction. No timeout/retry or assertion weakening.
- Task3/4 Ruling: begin the single fresh read-only final review of committed implementation alongside the unchanged-source full app regression — these are independent checks and no migration/delivery proceeds until both pass — cost:a regression failure may require correcting the review context and finishing the same fix gate. Task3 completion is not claimed before the full suite passes.
- Final Ruling: preserve existing fixed-offset workspace settings and support them in reminder resolution — changing persisted workspace data would exceed this feature and break accepted settings — cost:reminders accept both named and fixed-offset zones while calendar's existing input contract remains named-only.
- Final Ruling: inspect object ownership and effective application privileges in addition to role flags — an existing role with unexpected grants must fail closed instead of being silently reconfigured — cost:local setup and each worker tick perform extra catalog reads.
- Final Ruling: transition test dates must be selected inside the supported scheduling horizon rather than assuming annual dates are at most366days apart — failure affects the CI delivery gate, so this is Important — cost:test fixtures need an explicit bounded transition selection.
- Final Ruling: delayed reminder focus restoration is Important, not polish — moving focus during typing can lose input, as the broad weekly regression demonstrated — cost:the same correction principle must cover async reminder actions with deterministic tests.
- Final Ruling: runtime suites, persistent migration/proxy and exact-HEAD CI remain executor obligations after read-only source review — cost:the reviewer does not independently reproduce runtime evidence.
- Final Ruling: hosted scheduling/external delivery/AWS/live Cognito stay outside this local slice — no authorization for those effects — cost:hosted automation remains unavailable.
- Final Ruling: manual assistive-technology auditing and hosted retention/recovery/export/deletion remain release gates — automated checks do not replace them — cost:real-data hosted use and full accessibility conformance are not claimed.
- Final Ruling: previous unrelated reviewed features and the unimplemented finance proposal are outside this reminder-focused integration review — preserve their existing decisions and give the future finance implementation its own review — cost:no new blanket re-verification of every historical product choice.
- Final Ruling: audit callable application functions but exclude trigger-returning routines from EXECUTE checks — PostgreSQL cannot call trigger routines directly and the worker has no table writes or schema creation; the existing assessment trigger inherits PUBLIC EXECUTE — cost:trigger authorization remains dependent on the separately checked absence of table writes/ownership. Do not edit an applied migration or silently revoke existing grants.
- Final Ruling: native reminder minimum is the previous civil day's midnight — rollback/source-zone differences must not block a future instant, while server time remains authoritative — cost:some past civil inputs reach server validation rather than native validation.
- Final Ruling: use server resolver-based transition fixtures in both hemispheres within2..365days — retains real API gap/fold coverage throughout the year — cost:tests fail explicitly if their zone transition data no longer supplies those fixtures.

## 2026-12-21-financial-balances

556 verified local tests; reviewed0016 and actual authenticated proxy flow pass. Delivery commit efa8686 passed both exact-HEAD CI runs50771955078 and50771946422.

- Ruling: continue inline without another design questionnaire — continuous roadmap work is authorized and all new effects remain local/draft-PR scoped — cost:SEK/EUR/USD and100-account defaults may need later product adjustment.
- Ruling: implement a manual current balance book plus immutable snapshots first; savings/expenses/projections remain another7.1slice — this is a coherent usable flow without bookkeeping or external data — cost:epic7.1 remains in progress after this plan.
- Ruling: use unconstrained PostgreSQL numeric with explicit range and scale<=2 checks instead of numeric(15,2) typmod — PostgreSQL typmod silently rounds excessive precision before checks, contradicting rejection of invalid direct writes — cost:the explicit constraints rather than the column typmod enforce the same permitted monetary range. API/output remain canonical2dp strings.
- Ruling: scope archived/history pagination to50 and only load snapshot bodies on demand — avoids repeating the recorded weekly-history payload limitation — cost:additional explicit pagination/detail requests.
- Ruling: preserve existing financial goals as separate linked records, including their original currencies — automatic progress or FX would change meaning without consent — cost:people update goals and balances separately.
- Task1 broad PG134/135:only the older reminder-upgrade test hard-coded16 applied files while the new journal correctly contains17. Ruling:assert the complete current journal length and retain all preservation/empty-reminder assertions — additive migrations intentionally extend that count — cost:the test reads the committed journal as its migration inventory. No runtime or old migration changes. All108 unit/static/build checks pass; rerun PG after this test maintenance.
- Task1 GREEN:108 unit,135 PostgreSQL,types/lint/format/build pass. A real separate GBP goal is covered and never included in account totals. All prior migration checks pass after the additive journal-count adjustment. No persistent0016 application; snapshots/UI/review remain pending. Ruling:consolidate just-executed unchanged-source logs in task-done instead of repeating full suites — avoids redundant tests while preserving actual observed evidence — cost:later source changes require relevant fresh checks.
- Task2 Ruling:preview context includes server-local today, source zone and recorded author name along with sorted active IDs/versions — a changed date/zone/name should not silently change a confirmed capture — cost:midnight or profile/timezone changes require an explicit new preview.
- Task2 Ruling:history lists project only saved totals and summary metadata; detail reads fetch the bounded immutable body — respects the chosen pagination boundary — cost:opening a history entry adds one authorized read.
- Task3 Ruling:link each financial goal to the existing goals page that contains its history controls — no per-goal deep route currently exists — cost:the person locates the named goal on that page; no invented fragment or new unrelated routing behavior.
- Task3 Ruling:pagination fixtures seed only each test's random disposable database — tests cover51-entry pages without changing application rate limits or adding production seed endpoints — cost:bulk fixture insertion is not itself a person-facing workflow.
- Task3 Ruling:run the one read-only final review in parallel with the full app regression on the same committed source — independent checks do not mutate application code and overlap reduces idle time — cost:Task3 completion and delivery remain blocked until the full suite and review corrections pass.
- Final: minor (deferred):direct runtime snapshot INSERT validates only root/asOf, not full body shape; malformed privileged-runtime writes could make history unreadable. API creation remains fully validated and clients have no SQL access.
- Final: minor (deferred):finance OpenAPI documents success schemas but not typed error responses.
- Final: minor (deferred):anonymous finance-return test stops at the preserved sign-in parameter rather than completing login. Existing shared sign-in flows and finance return-path contracts pass.
- Final: Ruling:earlier unrelated independently reviewed features are not re-reviewed — current finance integrations and complete regression retain coverage — cost:inherited defects outside those paths may remain.
- Final: Ruling:savings/expenses/projections,automatic goal progress,more currencies and external integrations remain later slices — avoids unapproved meaning changes — cost:manual finance is only a balance/history slice.
- Final: Ruling:retain existing readiness migration-floor contract and explicitly run current migrations plus functional flow — readiness alone is not full-schema evidence — cost:operators must follow documented migration verification.
- Final: Ruling:executor owns persistent migration,proxy verification,full tests,docs and exact-HEAD CI after source review — reviewer did source/read-only checks — cost:delivery remains incomplete until those gates pass.
- Final: Ruling:manual assistive-technology auditing and hosted retention/recovery/export/deletion/deployment remain release gates — this is a fictional-data local preview — cost:not ready for hosted real-data use.
- Task3/4 Ruling:stop the superseded baseline app run after its passing partial results and perform complete app regression after the necessary review fixes — repeating known-defective source adds no delivery evidence — cost:baseline is explicitly incomplete,Task3 completion deferred to final full run.
- Final: Ruling:continue the existing authorized draft-PR delivery without repeating the finishing-branch menu — user explicitly requested continuous work and previously chose GitHub delivery — cost:branch remains unmerged and cloud deployment remains gated.

##2026-12-21 — Reference-led interface redesign

575 local tests pass after the single review fix pass. The user-supplied dark nature/glass reference supersedes the earlier neutral proposal. The inherited long mobile workspace navigation issue is now addressed; the older weekly-preview repetition note remains separate. GitHub delivery status is visible in the existing PR checks.

- Ruling: prioritize visual redesign over further financial features — explicit latest user direction — cost:monthly savings/expenses persistence remains unfinished.
- Ruling: proceed with a light airy photographic/glass proposal while the optional preference reply is pending, retaining both system themes — user requested a concrete modern take and continuous action — cost:palette may be adjusted to the user's response.
- Ruling: use one original locally bundled landscape rather than externally hosted imagery — avoids tracking, attribution uncertainty and remote availability — cost:the image adds to the static asset download.
- Ruling: keep workspace navigation as compact horizontally scrollable labelled links inside its authorization boundary — preserves existing destinations without a new disclosure/portal privacy model — cost:some destinations need horizontal scrolling at narrow widths.
- Task 1: Ruling: User explicitly selected neutral, minimal imagery, typography first — replace the initial photographic/glass-first proposal with stone/ink surfaces and a small secondary landscape, never text over a photo — cost: less visual drama, as requested.
- Task1: Ruling: Run the single final read-only review concurrently with the complete app regression after the stable implementation passes all focused design checks and all other layers — independent inspection does not depend on app-run completion, and this reduces idle delivery time — cost: any later regression requires the existing single fix pass before completion; neither task nor delivery is marked complete until every gate passes. No runtime edits during the baseline full run.
- Final: minor (deferred): avatar slice(0,1) can split supplementary Unicode characters.
- Final: minor (deferred at review): original decorative PNG was2.2MB; superseded by a compressed new landscape in the subsequent user reference direction.
- Final: minor (deferred at review): browser theme-color retained old palette; superseded by the subsequently requested dark reference palette.
- Ruling: the user's supplied image supersedes the earlier neutral/minimal-image choice — implement dark nature backgrounds, large imagery, glass and pills using real Kompass features — cost: the earlier neutral screenshots are obsolete.
- Ruling: use the reference's dark palette under both OS preferences rather than invert its intended appearance — the image is now the concrete visual requirement — cost:no separate light-surface theme in this iteration.
- Ruling: retain the one independent code review and verify the user's subsequent visual restyling through full browser/catalog contrast and actual screenshots — backend/privacy semantics are unchanged and the two identified behavior fixes receive RED→GREEN — cost:the final palette itself is inspected by the author and automated checks, not a second reviewer.
- Final: Ruling: previously reviewed backend/infrastructure internals and unrelated features remain inherited — this change only touches shared UI integration — cost:unrelated defects can remain.
- Final: Ruling: savings/expenses persistence remains paused by the user's design priority — cost:that feature is unfinished.
- Final: Ruling: live Cognito, hosted recovery/deployment/real-data readiness and manual assistive-technology certification remain separate release gates — this is a local preview with automated accessibility and keyboard checks — cost:not claiming hosted production readiness or a full manual audit.
- Ruling: continue existing authorized draft-PR delivery rather than repeat a branch-choice menu — user already chose GitHub and continuous action — cost:branch remains unmerged and cloud deployment remains gated.
- Task1: Ruling: use the just-completed per-layer logs for task-done instead of repeating unchanged-source suites — all575 tests and static/build/synth/proxy gates ran and passed in this session — cost:source changes after these results must trigger appropriate fresh checks.

## 2026-12-21 — Native data visualizations

Task 1: Ruling: extend the existing connected demo journey instead of duplicating its heavy setup in a second file; new data-visuals.spec.ts covers empty and denied states — same coverage with lower CI/API cost — cost if wrong: combined fixture could obscure an isolated component failure (covered by unit cases).

Final: Ruling: regrade the reported heading-hierarchy Minor to Important — identical h3 levels made the newly standalone section and its currencies indistinguishable in heading navigation; fix together with the local error section and assert h2/h3 after retry — cost if wrong: a small semantic markup change, no data behavior.

Final: Ruling: keep history limited to highest loaded revisions on the current page; scope is visible and source values remain available — cost: cross-page comparisons require pagination, not a complete trend.

Final: Ruling: keep milestones bounded to the selected year and six open items — cost: cross-year planning requires changing year/opening the full plan.

Final: Ruling: no forecasts, conversion or cross-workspace score — preserves domain meaning; cost: these remain unavailable.

Final: Ruling: no new backend RLS audit or infrastructure/recovery deployment claim; existing boundaries are unchanged and frontend denial is tested — cost: hosted release gates remain open.

The single final review found one misleading error state and one heading-hierarchy issue, regraded by keyboard/screen-reader user effect. Both are corrected in the same history-section change, with a failing-before-fix unit journey and a desktop/mobile retry journey. No second review was requested. No review finding remains deferred. Automated/visual checks do not claim a complete manual assistive-technology audit.

## 2026-12-21 — Savings intentions and planned expenses

- Ruling: continue inline without another design questionnaire — user authorized continuous roadmap execution and preparation clearly identified executor defaults — cost:monthly planning defaults may need later product adjustment.
- Ruling: implement savings intentions and major expense planning before capital scenarios — usable monthly planning does not require assumed investment returns — cost:epic7.1 remains in progress until scenarios follow.
- Ruling: keep plans and expense status independent from account balances and financial-goal progress — an intention or completed planning item must not invent a financial transaction — cost:people update their actual balances/goals separately.
- Ruling: show zero totals for currencies present in unarchived plans/expenses even when paused, completed or outside the selected month — a visible zero explains that an existing intention is excluded — cost:some months show a zero card instead of no currency card.
- Ruling: preserve separate month-specific expenses and overdue-before-today totals without adding them — the two views may overlap when viewing a past month but have different explicit labels — cost:they are not an inferred overall budget.
- Task1 Ruling:consolidate just-executed unchanged-source logs for task-done — avoids repeating the same checks — cost:new source changes require relevant fresh verification.
- Ruling: use ADR0020 because0017–0019 are already allocated — preserve existing decision history — cost:none beyond corrected plan reference.
- Ruling: task-done consolidates just-executed unchanged-source logs rather than rerunning them — preserves verification evidence without duplicate test work — cost:new source edits require fresh relevant verification.
- Ruling: extend the existing completed demo with stable workspace-namespaced UUIDs and search active/archive identities — preserves edited/archived examples across reruns without replacing user's prior demo — cost:initial seed dates remain fixed and later demo refreshes do not move them forward.
- Task3/4 Ruling: run the single read-only final review in parallel with the full regression on committed completed source — independent checks can overlap without changing test inputs — cost:task completion, persistent migration and delivery stay gated on all results and any review fixes. Earlier independently reviewed slices are context, not a second review assignment; integration boundaries remain in scope.
- Final: Ruling: regrade concurrent demo overwrite Important — preserving user-edited/archived examples is an explicit requirement, and using a replayed current version to overwrite fields can lose those edits — cost:one additional regression and guarded initialization.
- Final: Ruling: regrade missing simultaneous-member verification Important — explicit Task2 contention acceptance was not exercised; protect optimistic-version and100-record serialization boundaries directly — cost:additional real-PG contention coverage, not a feature change.
- Final: Ruling: stop the incomplete pre-review browser run and run the complete suite after the single correction pass — the old build has confirmed defects — cost:partial passing cases are not claimed as full regression. Preserve all prior assertions/timeouts/retry counts.
- Final: Ruling: retain the already authorized draft-PR delivery and existing worktree without repeating the finishing-branch menu — user explicitly requested continuous GitHub-backed work — cost:branch remains unmerged and AWS deployment remains separately gated.
- Final: Ruling: record both exact-HEAD CI outcomes in the final PR/response and execution ledger after push, rather than creating a self-referential verification-only commit — the result must refer to the actually tested source — cost:remote completion is verified through PR checks, not inferred from a pre-push source checkbox.

The independent reviewer returned no Critical finding and no declined behavior. Two Important UI findings were corrected; concurrent demo overwrite and missing simultaneous-member coverage were regraded Important by their preservation/acceptance effects. No review finding remains deferred. All658 local tests pass after corrections. Reviewed0017 and actual authenticated proxy verification pass, preserving previous balances/history. Both remote results are recorded for the pushed commit through PR1 and the delivery response.

- Final: Ruling: increase the quality job budget from20 to30 minutes — run50825693723 explicitly exceeded20m after all286 app and69 catalog tests passed, while sibling50825684364 succeeded — cost:a stalled job can consume10 additional runner minutes; individual test deadlines, assertions and retries remain unchanged.

## Capital scenarios continuation

- Continue inline under the user's explicit ongoing authorization; calculator defaults are executor decisions and can be adjusted later.
- Isolate this work in a separate branch because calendar implementation is active in the previous worktree; delivery is a separate draft PR for later integration.
- Build a complete in-memory what-if comparison before saved named scenarios. Cost: leaving/reloading loses assumptions; that behavior is stated on the page.
- Use nominal annual rates divided by12, monthly half-up cent rounding, end-of-month deposits and exact annual inflation discounting. Cost: results differ from effective-annual-rate or end-only-rounding calculators; the model is explicitly described.

Capital final review: no Critical finding and no declined behavior. Navigation separation was regraded Important because distinct destinations appeared as a single string/adjacent targets; a focused desktop/mobile spacing and keyboard test precedes the wrapping-actions fix. Cost: one additional regression. Swedish thousands grouping remains a deferred Minor; amounts stay exact and contained but are harder to scan at extremes. Actor isolation retains the existing tested authenticated routing plus explicit actor/workspace keys; a future shared-boundary change should add a direct calculator actor-switch test. The incomplete pre-correction regression was stopped; only the completed corrected run counts as final evidence.

Final delivery uses the isolated reviewed commit and records post-push local/remote results in the PR and execution ledger, avoiding a self-referential documentation-only commit cycle. Cost: remote completion is evidenced by checks/PR rather than inferred from a pre-push checkbox.

CI port-race ruling: correct the inherited test fixture after a real `EADDRINUSE` startup failure rather than relying on a lucky rerun. Hold the API port while the preview binds, use the actual preview origin, and verify an occupied-port case with real servers. Cost: one shared test-harness change and two characterization/regression cases; no product/API behavior or test deadlines/retries/assertions change.

## Saved scenarios continuation — 2026-12-21

The user's repeated request to continue authorizes inline implementation and delivery to the existing draft PR2 without another plan handoff. Continue on the isolated capital worktree; preserve the separate foundation/calendar branch. This does not authorize merge, paid AWS provisioning or deployment. The cost if this scope assumption were wrong is an unwanted draft feature, reversible before merge.

Use a named comparison of both A/B paths as the saved object, with the existing model1 and explicit save only. Personal/group ownership follows the selected workspace. Keep canonical integer basis points and decimal-string money. No balance import, automatic sharing or new demo seed is implied. See ADR0022 and the saved-scenarios plan for acceptance and final verification.

Final review decisions: accept the Important lifecycle coverage gap and add held-response cases for actual in-app workspace navigation and canceled/denied conflict reload. The guards already satisfy these cases; report passing acceptance coverage rather than claim a production bug was reproduced. The remaining risk is behavior outside the exercised lifetimes. Defer the Minor copy-note omission: the original note remains intact and the copy form shows an editable empty note. Earlier exact-number grouping remains deferred, with reduced readability at large magnitudes. Persistent upgrade/preservation and exact-commit CI are verified separately as delivery gates; the reviewer did not execute them. Concurrent food/calendar work remains untouched and requires separate history integration.

## Savings-input continuation — 2026-12-21

Use an explicit one-time selected-month copy with session-only source disclosure, retaining constant-deposit model1. This connects planning and comparison without pretending to model changing schedules. Cost: future source changes do not update a comparison, and saved records do not retain the source list; both limits are disclosed before applying. Persistent provenance, goal/balance imports and scheduled contributions remain separate work.

Continue inline and deliver to existing draftPR2 under retained user authorization, preserving the isolated worktree and separate foundation/food changes. Cost if that scope assumption were wrong: a reversible draft feature before merge. No merge, provisioning or AWS deployment is authorized by this continuation. Correct the month-fallback test's simulation using the existing planning regression approach; product behavior and all partial-input assertions remain unchanged.

Final review decisions: accept the Important stale-content retry finding. Keep the error display until fresh loading succeeds, and retain a held-response regression asserting that names, amounts and checkboxes remain absent during retry. Accept the Important concurrency-test gap; the new held verification/change/review/second-confirmation case already passes on the existing guards, so this is added verification rather than a claimed production correction.

Defer the Minor failed-month retry behavior: after a failed change to another month, retry returns to the last successfully displayed month. The period is explicitly labelled and prevents silently applying a different month; the user must select the desired month again. Cost: extra month selection during this recovery path. Keep prior copy-note and number-grouping deferrals; cost remains extra copy-note entry and reduced readability for extreme projected amounts. No other behavior was declined by the reviewer.

## Capital finance usability continuation — 2026-12-22

Close the three explicitly deferred usability issues before adding financial-goal imports. This follows the prior delivery's remaining work and improves existing journeys; the cost is that financial-goal integration remains a later slice. Continue inline in the existing isolated branch and draftPR2 under retained authorization. The reversible draft scope does not include merging, AWS deployment or editing concurrent worktrees.

Retain retry operation identity (requested month and selection reset) instead of deriving it from the previous successful response or an unsubmitted input edit. Copy the opened comparison's note into a new editable record without reusing the original identity. Group projection result decimal strings directly using Swedish separators, keeping signed cents exact above Number's safe range. Formatting is scoped to the projection view; other balance/source displays retain their existing formatting. No API/schema/model or automatic-write behavior changes.

Final review has no Critical/Important finding or declined behavior. Retain the reviewer's Minor grading for the additional consecutive-failure test sequence: the code updates retry intent on every accepted request, and the reported gap does not demonstrate incorrect behavior. Defer that extra regression; the cost is missing direct coverage for two failed month submissions without a successful retry between them. The original three usability deferrals are resolved.
