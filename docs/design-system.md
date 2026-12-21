# Design system direction

Implemented phase 2.1 baseline, based on the brief. Prototype interaction/visual review remains unavailable.

## Tokens and layout

The2026-12-21 redesign follows the user's explicit choice: minimal and neutral, with typography first and little imagery. It supersedes the earlier forest/sage palette and Georgia heading stack. Warm stone canvas, white surfaces and dark ink establish hierarchy; dark mode uses the same semantic roles. System sans-serif headings have stronger weight and restrained negative letter spacing. No external font is downloaded.

Shared CSS custom properties define spacing4/8/12/16/20/24/32/48/64px,48px controls,10px control corners and18px card corners. The shell uses a224px sidebar and content up to1120px. Narrow layouts use a native disclosure and a bounded horizontal workspace navigation rail. Navigation links expose their current destination; all labels remain visible and keyboard reachable.

Semantic tokens include canvas, surface, surface-muted, surface-glass, text, text-muted, action, action-hover, action-text, border, control-border, focus, danger and success. Domain components never embed palette hex values. Cards default to opaque surfaces; supported blur is a subtle enhancement. The overview's small [local decorative landscape](design-asset-provenance.md) never sits behind text. No animation is introduced.

Submission buttons retain a solid emphasis; ordinary actions use bordered neutral surfaces. Focus remains a3px outline with spacing. Decorative borders are not used alone to identify interactive fields; controls have a stronger border. Native semantics, refs, disabled and busy states remain unchanged.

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

The web Shell uses a desktop sidebar, a mobile disclosure navigation below 760px, a keyboard skip link and a preview-context header. Start and Anslutning point to real page sections. Escape closes mobile navigation and returns focus; choosing a destination closes it and focuses content. The authenticated Översikt destination now includes a native workspace selector backed by current authorization. The menu is an ordinary disclosure, not a modal or ARIA menu widget.

Verification includes actual built-browser keyboard navigation, 320px layout, light/dark axe WCAG A/AA scans and screenshots. This is not a full manual screen-reader audit. No animation is introduced; reduced-motion mode remains usable.

Measured current contrast ratios (light/dark): text on surface15.45/14.07; secondary text on canvas5.52/9.04 and muted surface5.14/7.11; primary button text11.67/11.21; focus on surface6.01/9.69 and muted surface5.22/8.50; control border on surface3.34/4.37. Actual light/dark app and catalog scans complement these token calculations. Status is always conveyed in text.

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
