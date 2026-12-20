# ADR 0006: Preview shell and theme tokens

Date: 2026-12-20. Status: implemented.

## Context and decision

The readiness screen is the only implemented destination. Build the responsive shell around real Start and Anslutning section anchors. Defer React Router until a second screen requires routes; no placeholder planning pages are exposed. Display Förhandsvisning and Ingen arbetsyta vald until phase 3 supplies identity and authorized workspaces.

Own primitive and semantic CSS tokens in `@kompass/design-tokens` and used native Button/StatusMessage components in `@kompass/design-system`. Applications import the theme stylesheet once. Domain data fetching stays in the web feature. Use system fonts, including Georgia headings, with no external font requests. Follow the operating system light/dark preference without a toggle or stored override. Storybook is the next delivery slice.

## Accessibility and tradeoffs

Desktop sidebar navigation becomes an inline disclosure at 760px and below. It is not a modal or menu widget. Native anchors preserve fragment URLs; activation moves focus to the destination and closes the mobile navigation. Escape closes it and returns focus to the toggle. Skip navigation is the first keyboard stop, and destination focus remains visible. Both color schemes are covered by built-browser keyboard checks and automated accessibility scans at 320px and desktop sizes.

Anchor navigation is sufficient for the present single screen but will need route-aware active state and focus handling when real pages arrive. System theme selection avoids introducing preference persistence before it is needed. Preview context makes no claim about authentication or private data. No cloud deployment, authorization boundary or workspace access is introduced by this shell.
