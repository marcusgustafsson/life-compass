# Design system direction

Implemented phase 2.1 baseline, based on the brief. Prototype interaction/visual review remains unavailable.

## Tokens and layout

The latest app references emphasize photographic depth, tinted glass, fine borders and light typography. The working palette is dark warm brown with champagne accents, carrying forward the previous warm direction. See [ADR 0018](adr/0018-warm-glass-interface.md). Both OS preferences receive this presentation; system sans-serif and the restrained italic overview subtitle remain local fonts.

Semantic tokens define dark surfaces, stronger control borders, light primary actions and readable muted text. Cards use26px corners, fields14px and primary buttons retain a pill shape. Layered brown gradients and the existing decorative photograph sit behind tinted panels. Background blur enhances supported browsers; opaque base surfaces remain available without it. Focus remains a3px outline and forced colors use system surfaces.

The overview uses a photographic header with HTML text over a dark scrim. Existing authorized annual/task summaries precede the grouped tool directory, with existing task counts presented as separate compact cards. Native selection, privacy/revalidation boundaries, routes and keyboard focus behavior remain unchanged. The horizontal rail reveals active or focused links after navigation and resizing.

The [local photograph](design-asset-provenance.md) is reused at377,667bytes without another asset or image service. A strong mobile scrim protects long headings; photography is hidden in forced-color mode. The base surface keeps content readable when imagery is unavailable.

## Build through real use

The readiness slice uses Button, StatusMessage and page layout. Add Field/Input, select, textarea, dialog, tabs and calendar/chart controls only when features require them. Storybook documents keyboard behavior, disabled/loading/error/empty states and responsive constraints.

Use semantic HTML and native controls first. No prebuilt component libraries, Tailwind, shadcn/ui, Material UI or Bootstrap. Evaluate narrowly scoped chart/date libraries via ADR when custom implementation would create disproportionate complexity.

## Accessibility and language

WCAG 2.2 AA target: verified contrast, visible/unobscured focus, keyboard interaction, labeled fields, understandable errors, reduced motion and adequate target sizes. Test at 320px width and desktop zoom. Charts have accessible textual summaries and tables; interactive wheels have timeline alternatives.

UI strings are Swedish message keys, with locale-aware dates/numbers and an explicit application time zone. Code/docs stay English. Prefer encouraging language such as “Vad vill du ge mer plats?”; no life score, competitive comparison, punishment or streak pressure.

PWA installability and offline behavior are separate. Cache static assets only initially; authenticated content is not persisted by a service worker.

## Implemented packages and shell

`@kompass/design-tokens/theme.css` defines primitives (palette, spacing, typography, controls) and semantic colors. `prefers-color-scheme` switches semantic assignments to the dark theme. Components use semantic colors, not palette literals. The web app imports tokens once. Future consuming applications must do the same. No theme toggle or persisted preference is introduced.

`@kompass/design-system` exports Button (native props, disabled behavior and ref preserved) and StatusMessage (polite live status with a decorative state indicator). Domain fetching remains in the web feature; the design-system package contains no business logic. Storybook documents these components in epic 2.2.

The authenticated shell uses a scrollable desktop sidebar and an inline disclosure at widths up to 760px. An always-visible native workspace selector sits above the grouped links. The active page has a filled surface, a dot and aria-current. Nested pages retain the parent highlight. The mobile workspace rail keeps contextual shortcuts available with the menu closed. Escape restores the menu button, selecting a destination closes the disclosure, and direct entry leaves the skip link first in the tab order. The public readiness screen retains its Start and Anslutning anchors.

Verification includes actual built-browser keyboard navigation, 320px layout, light/dark axe WCAG A/AA scans and screenshots. This is not a full manual screen-reader audit. No animation is introduced; reduced-motion mode remains usable.

The glass palette is checked on actual app and catalog surfaces under both operating-system preferences. Header text uses a dark scrim over decorative imagery; other content uses tinted or solid surfaces. Status is always conveyed in text.

Review identified suppressed focus outlines on anchor destinations. A built-browser regression reproduced the missing outline before replacing it with token-based `:focus-visible` styles. Keyboard-only tests cover skip-to-content, the following Tab to retry, mobile disclosure, Escape focus return and section navigation. Axe also scans the expanded mobile navigation.

## Component catalog (phase 2.2)

Run `pnpm storybook` for the local catalog at port 6007. Stories live in `apps/web/.storybook/stories` and consume the design-system public exports. They are outside the application entrypoint. Native props, state semantics and keyboard expectations are documented in the generated Docs pages; Swedish example messages are centralized in `messages.ts`.

Button examples cover enabled, disabled and pending states, with a local activation counter. StatusMessage covers loading, ready and error. Feedback compositions demonstrate neutral empty content and synchronous retry with retained focus. The retry story is explicitly a local state demonstration; application E2E continues to verify real database failure and recovery. No unused public EmptyState component or fictional planning screen is introduced.

Playwright tests the built catalog instead of adding a second browser runner. The accessibility addon remains available for interactive inspection, while explicit axe assertions fail CI. All eight examples run at desktop and 320px in both system themes. Autodocs prop tables and feedback documentation have additional smoke, contrast, language and unique-heading checks. The developer catalog is local and is not included in frontend deployment assets.

Visual focus review: the mobile dark enabled-button screenshot shows an unobscured gold outline after both Enter and Space; the desktop light retry screenshot shows retained focus on the same button after the status changes. Automated focus/axe checks do not replace manual assistive-technology testing. Storybook's own generated documentation chrome is outside the component WCAG scan scope.

Reference: [Storybook React/Vite](https://storybook.js.org/docs/get-started/frameworks/react-vite) and [accessibility testing](https://storybook.js.org/docs/writing-tests/accessibility-testing). Dependencies are pinned to 11.0.7 after checking compatibility with this workspace's React, Vite and TypeScript versions.

## Account/group form fields

Field wraps a native input with a visible label, unique generated ID, associated hint/error descriptions and focus styling. It is used in account onboarding and group invitations. Default/error Storybook examples are tested in light/dark desktop/mobile; form owners decide when to show validation errors. Field examples retain their existing standalone coverage.

## Workspace selection

Select wraps the native select with a visible label, unique generated ID, hint association and token-based focus. It preserves native props, disabled behavior and keyboard interaction; the feature owns authorization, selection and loading. Default/disabled examples and inline Docs associations are verified. The catalog now has fourteen examples, 56 viewport/theme checks and five Docs checks (61 total).

The overview uses separate personal/group cards with real membership metadata, responsive single/two-column layout and source labels. Within-overview selection preserves control focus, while ordinary destination navigation still focuses main content. Real browser tests cover native keyboard type-ahead, history, both themes, 320px layout and axe. Desktop light and mobile dark screenshots were inspected; automated checks remain distinct from a manual assistive-technology audit.

## Reflection input and history

Textarea preserves native multiline behavior, label/hint associations, length limits and theme focus styling. Its default/disabled examples run across both themes and viewports. Workspace forms preserve drafts while hidden during transient authorization checks and discard them on real access/identity changes.

Life Wheel uses interactive native-button bars as a responsive radar equivalent, plus an accessible values/comparison table. Enter/Space selects an area for qualitative detail; no total life score is calculated. Missing historical entries show a dash. Explicit sharing previews only selected fields, with separate confirmation and read-only recipient presentation. Compass, wheel and sharing screens have light/dark mobile/desktop axe coverage and inspected screenshots.

## Annual planning views

Annual planning reuses owned Field, Select, Textarea, Button and feedback primitives. The twelve-month wheel uses native buttons in chronological DOM order, explicit selected state and accessible month/count labels; a timeline provides equivalent navigation context. Its narrow-screen geometry is regression-tested for overlapping controls. Qualitative goals show narrative, numeric goals show current/target/unit and progress, and milestone counts disclose paused exclusions. Recorded review comparisons preserve explicit period and capture dates.

## Everyday planning views

Goal, project, task and template editors reuse native labeled fields and submitted-editor handling. Checklist controls show their pending state and temporarily disable competing card actions; failures retain drafts and allow explicit reload. One-level subtasks identify their parent in text. Projects disclose completed/eligible/paused task counts rather than combining goal metrics. Template contents use an ordered list and copies retain independent checkbox identities. Standalone goals show typed amounts/count periods, dates/owners and immutable update history. Desktop/320px light/dark screenshots, keyboard capture and axe are included in app E2E; these remain distinct from a full manual screen-reader audit.

SaveForm disables submitted editable controls while a request is pending, retaining Cancel and independently reopened drafts. Draft links remain controlled through revalidation; unavailable new choices stay visible with an associated explanation and native validation until explicitly replaced or cleared. Previously saved historical links remain valid.

## Data visuals

ADR0019 adds native SVG progress rings, a radial Life Wheel companion and per-currency financial history. Charts use the existing warm accent, solid/dashed series, visible values and system colors in forced-color mode. A null progress ring displays an em dash; only measured percentages create an arc. Storybook documents measured, zero and unknown values. Finance uses exact string labels, zero baselines, date spacing and missing-value gaps; it describes the loaded-page limit explicitly. Charts do not replace the existing tables, controls or immutable source records.
