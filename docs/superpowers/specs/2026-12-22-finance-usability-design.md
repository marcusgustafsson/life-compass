# Complete the deferred capital-finance usability fixes

The next authorized continuation closes the three explicitly deferred issues from the previous delivery before expanding financial features. Keep the existing isolated branch, local preview and draft PR2. No new API, schema, dependency, financial model or cloud action is needed.

## Approach

Make narrow corrections in the existing flows. Retain the requested load operation (month and selection-reset semantics) for retry, rather than deriving it from the last successful response or an unsubmitted input edit. Pass the opened comparison's note as a create-form default when copying, without using the original record identity. Format canonical projection decimal strings directly with Swedish thousands separators and decimal comma, rather than converting to Number and losing precision. A broader form/state rewrite or shared financial formatting rollout would add unrelated risk and is not part of this slice.

## Acceptance and boundaries

- After loading January, a failed request for February retries February. Failed March requests retry March even after an earlier failed February attempt. Retried explicit month loads clear prior selection; failed verification retries retain valid selected plans and require explicit application. Initial-load failures remain retryable without a previous response. The failed-content hiding and lifetime-abort protections remain intact.
- Copying a loaded named comparison pre-fills its note and title in a new editable record. The original remains exactly unchanged; editing the copied note affects only the new record. New blank comparisons keep an empty note. Existing uncertain-create retry identities and explicit save semantics remain unchanged.
- Result assumptions, summary amounts, graph maximum and annual table use groups of three separated by U+00A0, a decimal comma, exact two cents digits and the existing signed value/currency. Zero, sub-thousand values, negatives and values above Number's safe range stay exact. Numeric inputs and persisted assumptions are unchanged. Extreme valid projections remain readable without page overflow at320px.
- Tests first reproduce each bug. Run unit/static/build checks and the complete affected calculator/saved/source-input browser suites, including mobile, errors, workspace isolation and accessibility. One fresh read-only final review, actual local demo verification, and both exact-commit CI runs gate final delivery. No merge or AWS deployment.
