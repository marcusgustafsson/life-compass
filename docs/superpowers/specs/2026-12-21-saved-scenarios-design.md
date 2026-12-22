# Saved capital scenarios

Continue the user's approved next step: named comparisons in personal/group workspaces, using the existing calculator and model1. Existing instructions authorize continuous inline work and draft-PR delivery. Defaults below are executor choices.

## Behavior

A person can calculate without saving, then explicitly save the displayed assumptions under a name (1–80 trimmed characters) and optional note (up to2000). Saved comparisons can be opened, updated, saved as a new independent copy, archived and restored. A personal workspace remains private; records deliberately saved in a group are group-owned and editable by current members. There is no implicit personal-to-group copy. No actual balance, savings plan, goal or snapshot changes.

Each record contains one two-rate comparison: exact start/monthly decimal strings0–9999999999999.99, currencySEK/EUR/USD, integer years1–50, annual nominal rates in integer basis points−5000–5000, inflation0–2000 and immutable modelVersion1. Model1 retains the existing cents/month-end/annual-inflation equations. Store assumptions, not an apparently guaranteed future balance. Versioned model semantics make future equation changes explicit. Currency edits change the hypothetical unit without conversion, as already disclosed.

## Persistence and API

Additive migration0018 creates capital_scenarios with scalar checked columns, workspace foreign key, archived/version/createdAt and immutable normalized initial_payload. FORCE RLS, narrow insert/update grants, no runtime delete and existing group→workspace lock protect every read/write/replay. Maximum100 unarchived comparisons per workspace; archive pages50, sorted createdAt/id with a cursor that remains valid after its row is restored. Updates increment version and require the expected version; competing edits conflict409. Create retries with the same id and normalized initial payload return the current original record even after edits/archive; changed payload conflicts. Authorize before replay. Do not apply persistent migration until review and regression pass.

Routes under `/api/workspaces/:id/finance/scenarios`: GET active `{items}`, GET `/archived?before=UUID`, GET `/:recordId`, POST create, POST `/:recordId/edit`. Validate all payloads and publish400/401/403/404/409 OpenAPI responses. Metadata/modelVersion and initial identity are immutable through grants. Group members may edit the hypothetical currency.

## Client

Keep `/finance/scenarios` and its return path. Add a scoped library with refresh, active cards, archive pagination and explicit open buttons. Opening an entry fills the calculator and shows its saved name; changes remain a draft until explicitly saved. A save form captures the currently calculated assumptions and freezes calculator controls until saved/cancelled. Name/note entry preserves drafts on conflict or failure. Uncertain creates retain the same id/payload and lock fields until resolved; cancellation abandons only the local editor, never claims a committed record was rolled back. Reload on conflict is explicit, guarded against cancellation, and replaces the calculation only after authoritative read. Copy creates a new id only on explicit action.

Confirmed save is acknowledged independently of a failed list refresh. Late save/read responses never replace a newer editor, actor or workspace. Transient reads hide but preserve drafts; access denial unmounts and clears them. Keyboard focus returns only if the user has not moved to another control. At100 entries, new save/copy is unavailable but editing and archive remain possible. Long names, error/empty/loading states, light/dark axe and320px must remain usable. Maintain the existing fictional-example button; saving it is deliberate and no automatic new seed modifies existing demos.

## Choices and limits

Use the existing normalized contract/store/REST pattern and separate calculator/library/save-form responsibilities. Reusing the monthly-planning collection abstraction would broaden unrelated refactoring; a focused scenario store keeps the schema and currency semantics explicit. No dependencies, delete operation, audit-history UI, automatic balance imports, cross-workspace sharing or cloud deployment. Existing numerical grouping polish remains deferred.

## Acceptance

Real-PG/API tests: create/edit/replay after edit, malformed/oversized/version/model boundaries, same-id and stale edits, personal/group isolation/revocation, competing writes and capacity, archive paging, runtime RLS/grants and migration preservation. Unit tests pin canonical model assumptions and unchanged arithmetic. Browser tests: save/reload/open/update/copy/archive/restore, conflicts, lost create response, confirmed write plus failed refresh, cancelled/late completion, scopes/denial, capacity/archive pages, keyboard and themes. Review once; fix important findings with RED→GREEN; complete local regression and exact-commit CI before delivery.
