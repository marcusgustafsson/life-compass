# ADR0022: Saved workspace capital comparisons

Status: accepted; reviewed migration0018 applied locally with preservation and authenticated personal/group journey verified.

## Decision

Extend ADR0021 with optional explicit persistence of a named two-path comparison. Keep the calculator usable without saving. Store canonical assumptions, a name and optional note, with immutable model version1; derive the result with the existing exact-cents model when opened. Saving never writes actual balances, savings plans, expenses, goals or historical snapshots. Changing the hypothetical currency does not perform conversion.

Personal comparisons remain private. A comparison explicitly saved in a group belongs to that workspace and current members may edit it. There is no implicit personal-to-group copy. Use the existing transaction-local actor and group→workspace lock before every operation, forced RLS, narrow column grants and checked scalar columns in additive migration0018. All earlier migrations remain immutable.

Creation uses a client UUID and normalized immutable initial payload. A repeated original request returns the current record, including later edits/archive state; a different payload under that identity conflicts. Updates carry an expected version. Conflicts preserve the draft until the user explicitly reloads. Uncertain creations lock their original payload until retry or cancellation, and a late response from a closed editor cannot replace a newer calculation or workspace. A confirmed save is acknowledged independently of list refresh failures.

Limit active comparisons to100 per workspace. Archive instead of deleting; list archives in pages of50 using immutable creation time and identity, accepting a cursor even if its record was subsequently restored. Serialize capacity checks and version updates. Normal runtime users cannot modify initial payload, identity, workspace, creation time or model version.

## Consequences

Saved results remain reproducible while the model version is supported. A future mathematical model change must retain version1 interpretation or introduce an explicit migration/version policy; do not silently recalculate old assumptions using new semantics. Results are hypothetical and exclude taxes, fees and withdrawals.

No dependency or cloud resource is added. Existing demo fixtures are not silently expanded with saved comparisons: the fictional example can be explicitly saved through the normal journey. Imports from real plans/goals remain a separate opt-in slice requiring currency and provenance decisions.

Review limitation: copying retains assumptions and name but currently leaves the note empty and editable. The original note remains intact; prefilled copy notes are deferred polish. The final reviewer requested stronger lifecycle coverage; actual in-app workspace navigation and held conflict reads after cancellation/denial now have direct acceptance cases.
