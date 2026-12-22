# Capital scenarios

## Intent and scope

Continue epic7.1 with a usable Swedish what-if calculator and accessible comparison graph in personal/group finance. The user authorized continued roadmap execution and specifically welcomed data graphics. These implementation defaults are the executor's choices, not additional user decisions.

Two scenarios share manually entered starting capital, monthly end-of-month deposits, currency and horizon, but have independently editable nominal annual rates. Inflation is a common assumption. Show nominal capital, purchasing power at today's prices, paid-in capital and nominal growth/loss, plus annual details. Inputs and results live only in the open page; explicitly explain that navigating away/reloading discards them. No database/API mutation, saved/shared scenario identity, imported balances, automatic savings-plan linkage, tax advice, investment recommendation or prediction of actual returns. A group member's calculation is not broadcast to other members.

## Approach

An in-page calculator gives a complete useful comparison without another persistence lifecycle. Persisted named scenarios would need collaborative editing and archive/version behavior; defer that separate capability rather than imply that current calculations are saved. Existing React, Zod, design tokens and native SVG suffice; no dependency or migration. Use the existing protected workspace frame and reset all local state by actor/workspace identity. Do not edit the concurrent calendar worktree.

## Model

Route `/workspaces/:id/finance/scenarios`, linked from finance and monthly planning. Currency is SEK/EUR/USD, never converted. Start and monthly deposit accept0–9999999999999.99 with at most2 decimals, comma or period. Horizon is an integer1–50 years. Annual nominal rates are -50.00–50.00%, inflation0–20.00%, all at most2 decimals; invalid/empty/exponent/nonfinite inputs fail explicitly. Defaults: zero amounts/rates/inflation and10 years; an explicit fictional example fills100000,1500,10 years, rates2/5%, inflation2%, SEK.

Monthly rate is annual nominal rate divided by12. For each of12×years months, multiply previous cents by `(120000 + rateBasisPoints)/120000`, round half up to whole cents, then add the monthly deposit. Negative rates therefore reduce existing capital before deposits. Year0 records starting capital. Yearly paid-in is start plus deposits. Inflation-adjusted yearN is nominal cents ×10000^N/(10000+inflationBasisPoints)^N, rounded half up. Use BigInt for monetary arithmetic and format exactly; SVG coordinates alone may use bounded ratios converted to Number. No intermediate money uses floating-point arithmetic. Explain monthly compounding/rounding, end-of-month deposits, constant assumptions, fees/taxes excluded, no guaranteed outcome.

## Experience and privacy

Form fields have labels/hints and field-specific errors; invalid submit focuses the first invalid field. Submit focuses the result heading. Editing any assumption removes the old result until calculated again. Loading the fictional example does not calculate silently and is clearly labelled. Currency changes relabel entered hypothetical amounts with an explicit no-conversion note.

Results include three labelled chart lines (A solid, B dashed, paid-in dotted) with labelled axes and an annual data table available without hover. Per-scenario final summaries include nominal, real and signed growth. Handle identical/all-zero lines and extreme valid values without nonfinite coordinates or horizontal page overflow. Follow existing warm glass styling, dark/light themes,320px and keyboard/forced-colors accessibility.

The frame performs server authorization before showing calculator state. Transient revalidation failures hide but retain the draft; actual denial unmounts it. Workspace/actor changes reset state, and anonymous sign-in returns to the exact route. Inputs never go to query strings, local/session storage or mutation requests.

## Acceptance

Independent literal arithmetic fixtures cover no growth, deposit timing, positive/negative compounding, inflation, cents rounding and upper input limits. Browser flows cover real authenticated routing, keyboard validation, stale results, example/reset, currencies, no finance writes, privacy/access failure/recovery, anonymous return, light/dark axe and320px. Final review and relevant regression checks precede delivery. Saved named scenarios remain a documented follow-up; this slice does not claim epic7.1 complete.
