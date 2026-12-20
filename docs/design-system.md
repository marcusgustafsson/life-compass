# Design system direction

Provisional brief-based direction. Prototype interaction/visual review remains unavailable.

## Tokens and layout

Own primitive tokens → semantic tokens → theme overrides using CSS custom properties and CSS Modules. Initial direction: forest green primary, sage support, warm neutral canvas and dark readable text. Candidate palette (unverified until contrast tests): forest #24483E, sage #DCE7DE, canvas #F7F5EF, text #202B25. Do not use pale sage as small text on white.

Use a system sans stack initially to avoid an external font dependency. A restrained editorial heading treatment can be evaluated at the UI checkpoint. Proposed spacing scale: 4, 8, 12, 16, 24, 32, 48, 64px. Use content-driven responsive layouts, restrained borders/elevation and generous line height. Keep a single obvious heading per page and avoid nested card grids.

Semantic tokens include surface, surface-muted, text, text-muted, action, action-hover, border, focus, danger and success. Themes override semantic assignments; domain components never embed palette hex values.

## Build through real use

Start with Button, Field/Input, status message and page layout in the readiness slice. Add select, textarea, dialog, tabs and calendar/chart controls only when features require them. Storybook documents keyboard behavior, disabled/loading/error/empty states and responsive constraints.

Use semantic HTML and native controls first. No prebuilt component libraries, Tailwind, shadcn/ui, Material UI or Bootstrap. Evaluate narrowly scoped chart/date libraries via ADR when custom implementation would create disproportionate complexity.

## Accessibility and language

WCAG 2.2 AA target: verified contrast, visible/unobscured focus, keyboard interaction, labeled fields, understandable errors, reduced motion and adequate target sizes. Test at 320px width and desktop zoom. Charts have accessible textual summaries and tables; interactive wheels have timeline alternatives.

UI strings are Swedish message keys, with locale-aware dates/numbers and an explicit application time zone. Code/docs stay English. Prefer encouraging language such as “Vad vill du ge mer plats?”; no life score, competitive comparison, punishment or streak pressure.

PWA installability and offline behavior are separate. Cache static assets only initially; authenticated content is not persisted by a service worker.
