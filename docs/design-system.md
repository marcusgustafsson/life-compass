# Design system direction

Implemented phase 2.1 baseline, based on the brief. Prototype interaction/visual review remains unavailable.

## Tokens and layout

Own primitive tokens → semantic tokens → theme overrides using CSS custom properties and CSS Modules. Initial direction: forest green primary, sage support, warm neutral canvas and dark readable text. Implemented light palette: forest #24483E, sage #DCE7DE, canvas #F7F5EF, text #202B25. Do not use pale sage as small text on white.

Use a system sans stack initially to avoid an external font dependency. Headings use the local Georgia serif stack for a restrained editorial treatment. Implemented spacing scale: 4, 8, 12, 16, 24, 32, 48, 64px. Use content-driven responsive layouts, restrained borders/elevation and generous line height. Keep a single obvious heading per page and avoid nested card grids.

Semantic tokens include surface, surface-muted, text, text-muted, action, action-hover, border, focus, danger and success. Themes override semantic assignments; domain components never embed palette hex values.

## Build through real use

The readiness slice uses Button, StatusMessage and page layout. Add Field/Input, select, textarea, dialog, tabs and calendar/chart controls only when features require them. Storybook documents keyboard behavior, disabled/loading/error/empty states and responsive constraints.

Use semantic HTML and native controls first. No prebuilt component libraries, Tailwind, shadcn/ui, Material UI or Bootstrap. Evaluate narrowly scoped chart/date libraries via ADR when custom implementation would create disproportionate complexity.

## Accessibility and language

WCAG 2.2 AA target: verified contrast, visible/unobscured focus, keyboard interaction, labeled fields, understandable errors, reduced motion and adequate target sizes. Test at 320px width and desktop zoom. Charts have accessible textual summaries and tables; interactive wheels have timeline alternatives.

UI strings are Swedish message keys, with locale-aware dates/numbers and an explicit application time zone. Code/docs stay English. Prefer encouraging language such as “Vad vill du ge mer plats?”; no life score, competitive comparison, punishment or streak pressure.

PWA installability and offline behavior are separate. Cache static assets only initially; authenticated content is not persisted by a service worker.

## Implemented packages and shell

`@kompass/design-tokens/theme.css` defines primitives (palette, spacing, typography, controls) and semantic colors. `prefers-color-scheme` switches semantic assignments to the dark theme. Components use semantic colors, not palette literals. The web app imports tokens once. Future consuming applications must do the same. No theme toggle or persisted preference is introduced.

`@kompass/design-system` exports Button (native props, disabled behavior and ref preserved) and StatusMessage (polite live status with a decorative state indicator). Domain fetching remains in the web feature; the design-system package contains no business logic. Storybook is the next epic (2.2).

The web Shell uses a desktop sidebar, a mobile disclosure navigation below 760px, a keyboard skip link and a preview-context header. Start and Anslutning point to real page sections. Escape closes mobile navigation and returns focus; choosing a destination closes it and focuses content. There is no workspace selector until identity and authorization exist. The menu is an ordinary disclosure, not a modal or ARIA menu widget.

Verification includes actual built-browser keyboard navigation, 320px layout, light/dark axe WCAG A/AA scans and screenshots. This is not a full manual screen-reader audit. No animation is introduced; reduced-motion mode remains usable.

Measured WCAG contrast ratios for the implemented colors (light / dark): text on surface 13.44 / 14.63; muted text on surface 5.86 / 9.64; action on muted surface 7.98 / 9.50; button text on action 10.14 / 10.94; focus on surface 5.81 / 8.89; focus on muted surface 4.99 / 7.72. Decorative borders do not carry state by themselves. Status is always conveyed in text.

Review identified suppressed focus outlines on anchor destinations. A built-browser regression reproduced the missing outline before replacing it with token-based `:focus-visible` styles. Keyboard-only tests cover skip-to-content, the following Tab to retry, mobile disclosure, Escape focus return and section navigation. Axe also scans the expanded mobile navigation.
