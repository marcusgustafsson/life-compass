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
