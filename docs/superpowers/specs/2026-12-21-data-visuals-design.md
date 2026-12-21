# Data visuals in the warm glass interface

User direction: implement the next proposed step after the populated demo: visual progress, Life Wheel comparisons, annual milestones and financial history. The user has asked for continuous execution; proceed within the accepted palette and existing feature scope.

Approach: small native SVG/CSS visualizations over the current authorized APIs. A chart library adds no needed interaction here; a new aggregate dashboard endpoint would unnecessarily expand backend/privacy scope. Keep source values and links visible, reuse current revalidation and workspace keys. No aggregate life score, invented history, database changes or dependencies.

The selected workspace overview adds a compact panel of up to four active goals and the nearest unfinished milestones for a selected annual plan. Existing annual/task summaries become compact grids with labeled progress. Combined overview keeps independent workspace summaries, without cross-workspace totals or fetching every detail. Goal percentages come from the server; qualitative goals show status rather than fabricated progress.

Life Wheel adds a native radial view for 3–12 current areas alongside existing keyboard-selectable bars and the full comparison table. Current and previous values use distinct solid/dashed marks. Missing prior values are never zero; only a complete comparable set forms a prior polygon. Sparse or large area sets retain bars/table. This is subjective satisfaction, not a health/life score.

Finance adds one net-history plot per currency, based only on the currently loaded history page. Sort by as-of date, select highest loaded revision per date before splitting currencies, leave missing currency values as gaps. State this limited scope visibly; retain exact decimal values, versions, dates and all existing history controls. Positions are approximate; labels and money values retain original decimal strings. Show zero baseline, real date spacing and a point for single observations. No forecasts, exchange rates or current values inserted into history.

Acceptance: populated demo is visibly useful on desktop/320px; empty/single/negative/revised/missing cases remain truthful; navigation and keyboard controls work; all plots have textual alternatives and forced-color support; permission revalidation hides stale visual data. Existing account/year/reminder CI failures must be diagnosed, not hidden by retries or relaxed assertions.
