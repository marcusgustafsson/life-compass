# 0020 — Monthly savings intentions and planned expenses

Status: Accepted; implemented, independently reviewed and verified locally.

Savings plans and expenses belong to a single personal or group workspace. Savings ranges are inclusive months; paused savings and completed expenses remain visible but contribute zero. Monthly expense totals use the selected month; overdue totals use server today in the workspace time zone, independently. These figures can overlap for past months and are never added into an inferred budget.

SEK, EUR and USD stay separate. Canonical decimal strings and BigInt projection preserve exact cents. Status changes never write actual accounts, financial snapshots or goal progress. These are intentions, not transactions.

Migration0017 adds two FORCE RLS tables with column-specific grants, strict numeric/date constraints and runtime workspace-lock/version/capacity guards. Application reads, writes and initial-payload retries acquire the existing group→workspace lock first. Immutable creation payloads support normalized retries after subsequent edits; optimistic versions reject stale updates. Each kind has at most100 unarchived records, including paused/completed items. Archive pages hold50 rows ordered by creation time and UUID; cursors stay usable after restoration.

No new dependency, provider integration, exchange rate, assumed return or cloud resource is introduced. Existing migrations0000–0016 remain unchanged. Upgrade tests preserve actual balances, financial snapshots/request identities and earlier planning/reminder fixtures.

The protected Swedish monthly page retains the warm glass design, uses the server context for dates and exposes all unarchived plans alongside the selected-month totals. Confirmed writes remain successful if a follow-up list fails; failed read regions provide retry. Drafts are actor/workspace/editor scoped. Uncertain creations retain their original payload and identity until resolved. At capacity, keyboard focus returns to the enabled refresh action.

Demo extensions use stable workspace-namespaced identities and search both active and archived examples before creating anything. They never update edited examples or reset their dates.

The full local suite passes658 tests:135 unit,164 PostgreSQL,4 infrastructure,286 app browser and69 catalog cases. Types/lint/format, application/catalog builds and CDK synth pass. The one correction pass addresses stale initial archive reads, text-fallback month entry and concurrent demo replay; simultaneous-member edits and final-capacity creates are verified directly. Migration0017 is applied locally and all13 captured existing tables remain unchanged. Exact-commit GitHub delivery is tracked in PR1.
