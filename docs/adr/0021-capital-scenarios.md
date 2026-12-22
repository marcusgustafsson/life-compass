# ADR0021: Local exact-money capital scenarios

Status: accepted for the local planning preview.

## Decision

Provide a protected, in-memory comparison of two hypothetical capital paths. Common inputs are starting capital, monthly end-of-month deposits, years1–50, SEK/EUR/USD and annual inflation0–20%. Each scenario has an independent nominal annual rate between−50 and50%. Inputs accept at most two decimal places. The page labels its persistence boundary and currency changes explicitly.

Use BigInt cents for all money. Monthly nominal interest is annual basis points divided by120000; round the resulting nonnegative balance half up each month before adding the deposit. Discount each annual balance by the compounded annual inflation factor using an exact rational division and half-up cents rounding. SVG coordinates use bounded integer ratios; they never determine displayed money. An independent Decimal calculation confirms100 at12% nominal becomes112.67 after twelve monthly rounds (end-only rounding would instead produce112.68).

Native SVG uses solid/dashed/dotted lines, responsive height, readable HTML axis labels and an accessible annual table. Existing design tokens preserve the warm glass appearance. No dependency, API endpoint, database table or migration is introduced. Existing workspace authorization gates the page; actor/workspace changes discard its draft and actual denials unmount it. No assumptions enter URLs or browser storage, and no existing financial records are mutated.

## Alternatives and consequences

Saving named scenarios would require an explicit shared/private identity, optimistic versions, retries and archive lifecycle. That is a later slice. This calculator is useful immediately, but leaving or reloading the page loses assumptions. They are never automatically shared with group members. No balances or monthly plans are imported; no tax/fee/withdrawal model or investment recommendation is implied. Changing currency changes the hypothetical unit and never converts money. The example's2/5% rates and2% inflation are explicitly fictional values, not recommended assumptions.

The user authorized continued roadmap execution; these defaults were selected by the executor and stated during implementation. Concurrent calendar work is isolated on a different branch and is not part of this diff.
