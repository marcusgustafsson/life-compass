# ADR 0019: Native visual summaries

Status: implemented and verified locally, 2026-12-21. Exact-commit remote CI remains the delivery gate.

The user accepted the warm glass interface and populated demo, then authorized the next step: useful graphics over actual planning data. Use small native SVG/CSS views instead of a new chart dependency or aggregate backend endpoint. Existing schema-validated reads, actor/workspace query keys, cancellation and revalidation remain authoritative. No migrations or data writes are introduced.

The selected workspace overview shows up to four active goals ordered by target date, individual server-supplied progress, and up to six open milestones from a selectable existing annual plan. Qualitative and otherwise unmeasured progress stays unknown. Paused/completed records remain accessible through the existing full views. Combined overview keeps independent summaries; it does not fetch or merge everyone's detailed planning. Annual summaries use individual milestone-completion rings and project summaries use compact cards.

The Life Wheel draws satisfaction for 3–12 current areas on a native radial view alongside the existing keyboard-operable bars and full table. Prior entries match by stable area identity. Missing prior values are omitted, and only complete comparable values form a prior polygon. Sparse and larger sets retain the bars/table. Current/prior series use solid/dashed marks, labeled dates and source values; no aggregate score is produced.

Financial history plots saved net separately per currency. The source is the currently loaded history page, explicitly stated in the interface. Select the highest loaded revision per as-of date before splitting currencies; a currency absent from that revision is missing, never a reused old revision or zero. Plot dates with real relative spacing, include a zero baseline, break lines across missing observations and support single points/negative/zero values. BigInt minor units preserve exact scaling inputs and original decimal strings preserve labels. Coordinates are approximate presentation, not accounting calculations. Existing immutable snapshots and pagination remain available, with an additional values disclosure for each chart. There are no forecasts or implied exchange rates.

All diagrams retain HTML text alternatives. Forced colors use system colors, and no animation or hover-only action is required. Storybook documents measured, zero and unknown progress. Existing workspace/session privacy guards hide cached diagrams while access is being revalidated and remove them on denial.

Tradeoffs: milestones are bounded to one selected year; finance charts are bounded to a loaded history page, so revisions outside it are not silently fetched or reconciled. A dedicated historical range query may follow if users need multi-page trends. The overview intentionally prioritizes a small subset and links to the full records.
