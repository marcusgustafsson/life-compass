# Design system direction

Implemented phase 2.1 baseline, based on the brief. Prototype interaction/visual review remains unavailable.

## Tokens and layout

The latest app references emphasize photographic depth, tinted glass, fine borders and light typography. The working palette is dark warm brown with champagne accents, carrying forward the previous warm direction. See [ADR 0018](adr/0018-warm-glass-interface.md). Both OS preferences receive this presentation; system sans-serif and the restrained italic overview subtitle remain local fonts.

Semantic tokens define dark surfaces, stronger control borders, light primary actions and readable muted text. Use `--radius-pill` for standard buttons, single-line inputs, selects, navigation items, segmented controls and short tags. The browser caps the radius at half the shorter side. Cards and multiline textareas keep 26px corners to leave room for text. Calendar entries keep bounded corners so titles can wrap and timing remains legible. Layered brown gradients and the existing decorative photograph sit behind tinted panels. Background blur enhances supported browsers; opaque base surfaces remain available without it. Focus remains a 3px outline and forced colors use system surfaces.

The [overview](adr/0036-conversation-first-overview.md) opens with a question over a photograph. Guidade övningar leads with a circular arrow. The invitation identifies who can participate. With several groups a disclosure offers separate destinations. Responsive grids hold missions and priorities, with visible source labels. The agenda and checklist precede a compact weekly summary. The panel width determines whether the actions share a row, split across two rows or stack. The layout stacks at narrow widths. A dark scrim keeps the HTML text legible. Native radios select day or week. Seven day buttons expose selection, today's date and event counts in day mode. In week mode each date heading contains a button that returns to the matching day and moves focus to the selected date. Task lists use a separate disclosure per date. Each calendar entry links to its source workspace and day. The activity count in the statistics panel opens the week and focuses its radio near the top of the viewport, above the fold even on a phone. Native selection, privacy/revalidation boundaries, routes and keyboard focus behavior remain unchanged. The horizontal rail reveals active or focused links after navigation and resizing.

The [local photograph](design-asset-provenance.md) is reused at 377,667 bytes without another asset or image service. A strong mobile scrim protects long headings; photography is hidden in forced-color mode. The base surface keeps content readable when imagery is unavailable.

## Check-ins

The [editor examples](../apps/web/.storybook/stories/check-in.stories.tsx) use the actual five-step form with local reset actions. Native radio and checkbox controls support keyboard selection and visibly selected labels. A progress indicator describes the current step. Focus follows the active question and returns to history after saving. At phone widths, the needs wrap and energy choices use two rows. The [personal trend](../apps/web/src/check-ins/page.tsx) uses neutral position markers with a text equivalent in each table row. Never present an aggregate wellbeing score. Preview and latest-entry panels share the note-free perspective component.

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

On phones, primary destinations flow in two columns in reading order. Group headings and scope hints span both columns. Menu links are at least 48 CSS pixels tall in the default layout and 44 in compact mode. Below 360 CSS pixels, text labels take precedence over decorative section icons. The active background and dot remain visible.

In the combined overview, full-width workspace cards keep a preview of up to two projects with eligible tasks and direct opening links visible. Annual plans expand on demand when present. Rings and their labels stack if space is limited. The selected workspace view retains the full summaries. Each card has its own native “Alla verktyg” disclosure with the workspace in its accessible name. Matching workspace names use the same distinguishing suffix as the selector. A single workspace shows all tools directly. Opening a directory does not switch workspaces or change the list selected for a draft.

Verification includes actual built-browser keyboard navigation, 320px layout, light/dark axe WCAG A/AA scans and screenshots. This is not a full manual screen-reader audit. No animation is introduced; reduced-motion mode remains usable.

The glass palette is checked on actual app and catalog surfaces under both operating-system preferences. Header text uses a dark scrim over decorative imagery; other content uses tinted or solid surfaces. Status is always conveyed in text.

On keyboard navigation, anchor destinations and interactive cards use a gold side marker. Guided headings use an underline. Retain the native or token outline in forced colors, where shadows disappear. Keep visible rings on fields, checkboxes and compact controls. Keyboard-only tests cover skip-to-content, the following Tab to retry, mobile disclosure, Escape focus return and section navigation. Axe also scans the expanded mobile navigation.

## Contextual page help

The information button beside each signed-in page heading has a 44px target and an accessible name that includes the topic. Keep the heading text and its focus target independent of the button. Center the icon against the cap height of the heading and use symmetric padding to preserve its line height. Browsers without text box trimming fall back to centering the line box. Use this pattern for optional explanations that take more than a short hint. Keep audience warnings, required input formats, errors and confirmations directly in the flow.

The button opens an inline section with the purpose, “Börja här” and “Bra att veta”. Use the same names as the visible controls and give one concrete example or explain a connection to another page. The two columns stack at narrow widths. A click, tap, Enter or Space toggles the section. Escape on the trigger or within the panel closes it and restores focus. Opening help keeps focus and unsaved form state in place. Switching topic or workspace resets the disclosure.

The [guide text](../apps/web/src/messages/help.ts) uses only static Swedish copy. [PageHelp](../apps/web/src/page-help.tsx) resolves the topic using the current route and workspace kind. Storybook documents the combined overview, personal and group examples under Patterns/Page help.

Where there is one clear starting control, **Visa första steget** closes the panel, focuses the existing control and scrolls it into view. Pass the control reference only when the target is available. The visible focus outline lasts until blur. Never click the target on behalf of the user or submit a draft. See the First Step story under Patterns/Page help.

### Optional introduction and page tips

The [six chapters](../apps/web/src/messages/intro.ts) explain workspace visibility and the five navigation categories using one fictional outing. Keep descriptions short and use the exact navigation labels. The category question marks have accessible names and work on touch and keyboard. Each opens the matching chapter in the same [native dialog](../apps/web/src/intro.tsx) as the welcome and overview entry points. Use a modal for the explicit walkthrough so the learner can read it without navigating away from their form. Move focus to each new chapter heading and expose the step count through its accessible description. Escape, the close control and the final button return to the opener. Keep controls reachable when the content scrolls.

Keep the menu free of per-link controls. Page headings receive help for the current route and authorized workspace kind, including the exercise query parameter and group-specific guidance. In the walkthrough each destination title is a disclosure with its short purpose still visible. Expanding it brings the row into view and reveals the same first action and tip used by the page explanation. Changing chapters resets disclosures.

Opt-in tips reuse the page purpose in an inline note. **Läs mer** opens the normal page help. **Dölj sidtips** switches off tips for all pages and restores focus to help. Keep one in-memory preference per signed-in document, cleared on reload or identity change. No tracking, URL parameters, profile writes or new read requests. The dialog does not submit onboarding or touch a draft. The user can finish account setup or skip it independently.

## Component catalog (phase 2.2)

Run `pnpm storybook` for the local catalog at port 6007. Stories live in `apps/web/.storybook/stories` and consume the design-system public exports. They are outside the application entrypoint. Native props, state semantics and keyboard expectations are documented in the generated Docs pages; Swedish example messages are centralized in `messages.ts`.

Button examples cover enabled, disabled and pending states, with a local activation counter. StatusMessage covers loading, ready and error. Feedback compositions demonstrate neutral empty content and synchronous retry with retained focus. The retry story is explicitly a local state demonstration; application E2E continues to verify real database failure and recovery. No unused public EmptyState component or fictional planning screen is introduced.

Playwright tests the built catalog instead of adding a second browser runner. The accessibility addon remains available for interactive inspection, while explicit axe assertions fail CI. All eight examples run at desktop and 320px in both system themes. Autodocs prop tables and feedback documentation have additional smoke, contrast, language and unique-heading checks. The developer catalog is local and is not included in frontend deployment assets.

Visual focus review: the mobile dark enabled-button screenshot shows an unobscured gold outline after both Enter and Space; the desktop light retry screenshot shows retained focus on the same button after the status changes. Automated focus/axe checks do not replace manual assistive-technology testing. Storybook's own generated documentation chrome is outside the component WCAG scan scope.

Reference: [Storybook React/Vite](https://storybook.js.org/docs/get-started/frameworks/react-vite) and [accessibility testing](https://storybook.js.org/docs/writing-tests/accessibility-testing). Dependencies are pinned to 11.0.7 after checking compatibility with this workspace's React, Vite and TypeScript versions.

## Account/group form fields

Field wraps a native input with a visible label, unique generated ID, associated hint/error descriptions and focus styling. It is used in account onboarding and group invitations. Default/error Storybook examples are tested in light/dark desktop/mobile; form owners decide when to show validation errors. Field examples retain their existing standalone coverage.

## Workspace selection

Select wraps the native select with a visible label, unique generated ID, hint association and token-based focus. It preserves native props, disabled behavior and keyboard interaction. A decorative chevron is vertically centered relative to the control, 16px from the inline end. Reserve 40px for it so long labels truncate before the arrow. Forced colors use the native indicator. List boxes and multiple selection omit the chevron. The feature owns authorization, selection and loading.

The overview uses separate personal/group cards with real membership metadata, stacked full-width layout and source labels. Within-overview selection preserves control focus, while ordinary destination navigation still focuses main content. Real browser tests cover native keyboard type-ahead, history, both themes, 320px layout and axe. Desktop light and mobile dark screenshots were inspected; automated checks remain distinct from a manual assistive-technology audit.

## Reflection input and history

Textarea preserves native multiline behavior, label/hint associations, length limits and theme focus styling. Its default/disabled examples run across both themes and viewports. Workspace forms preserve drafts while hidden during transient authorization checks and discard them on real access/identity changes.

Life Wheel uses interactive native-button bars as a responsive radar equivalent, plus an accessible values/comparison table. Enter/Space selects an area for qualitative detail; no total life score is calculated. Missing historical entries show a dash. Explicit sharing previews only selected fields, with separate confirmation and read-only recipient presentation. Compass, wheel and sharing screens have light/dark mobile/desktop axe coverage and inspected screenshots.

## Annual planning views

Annual planning reuses owned Field, Select, Textarea, Button and feedback primitives. The twelve-month wheel uses native buttons in chronological DOM order, explicit selected state and accessible month/count labels; a timeline provides equivalent navigation context. Its narrow-screen geometry is regression-tested for overlapping controls. Qualitative goals show narrative, numeric goals show current/target/unit and progress, and milestone counts disclose paused exclusions. Recorded review comparisons preserve explicit period and capture dates.

## Everyday planning views

The overview uses **Skapa nytt** for [everyday shortcuts](adr/0042-everyday-shortcuts.md). Storybook **Patterns / Quick create / Choose** exercises the native selector with two identically named groups, an empty initial choice and visible audiences. The event editor reuses calendar fields. Notes and decisions use a native disclosure in the project form.

Goal, project, task and template editors reuse native labeled fields and submitted-editor handling. Checklist controls show their pending state and temporarily disable competing card actions; failures retain drafts and allow explicit reload. One-level subtasks identify their parent in text. Projects disclose completed/eligible/paused task counts rather than combining goal metrics. Template contents use an ordered list and copies retain independent checkbox identities. Standalone goals show typed amounts/count periods, dates/owners and immutable update history. Desktop/320px light/dark screenshots, keyboard capture and axe are included in app E2E; these remain distinct from a full manual screen-reader audit.

SaveForm disables submitted editable controls while a request is pending, retaining Cancel and independently reopened drafts. Draft links remain controlled through revalidation; unavailable new choices stay visible with an associated explanation and native validation until explicitly replaced or cleared. Previously saved historical links remain valid.

## Data visuals

ADR0019 adds native SVG progress rings, a radial Life Wheel companion and per-currency financial history. Charts use the existing warm accent, solid/dashed series, visible values and system colors in forced-color mode. A null progress ring displays an em dash; only measured percentages create an arc. Storybook documents measured, zero and unknown values. Finance uses exact string labels, zero baselines, date spacing and missing-value gaps; it describes the loaded-page limit explicitly. Charts do not replace the existing tables, controls or immutable source records.

## Life Wheel audiences and compass details

Reuse the labeled native Select for the destination and the separate audience. Start without a recipient. Show the selected audience in text in the preview and on the published copy. For a direct disclosure name the person and describe the group as context. For a group publication explain that future members can read it. Keep every area and field opt-in. The comparison audience switch resets manual area matches. Use the existing accessible comparison table for missing and partial ratings.

Use a native disclosure beside a mission to keep the overview short. Leave space between the focused summary outline and the first expanded title. Keep the mission visible during a compass retry. These patterns reuse existing controls. The application journeys exercise keyboard operation, workspace isolation and mobile reflow.

## Relationship reflections

Reuse the exercise panels, native Select, Textarea and buttons. A single polite live region shows the conversation starter. Advancing keeps focus on the same button. Moving through the editor focuses the step heading. A choice can remain blank. Treat an unselected score as missing in every view.

Use the eight-spoke SVG as a visual companion to the HTML table. Rows follow the numbered spokes. A circle and an outlined square distinguish perspectives even at equal values. Use explicit row and column headers and a caption. Retain the table at narrow widths and stack it with the diagram. Keep the optional disclosure collapsed initially. Use the existing Storybook controls and test the composed pattern against authenticated data in the application suite.

## Family and year wheel

Keep the audience and privacy guidance above the two reflection panels. Stack panels and form fields on small screens. Use the existing native date fields, Select, Textarea and rounded controls. Group the date, memory, links and confirmed removal in a named article. Separate previous occasions from plans and keep archived items in a native disclosure.

The [Family year story](../apps/web/.storybook/stories/family-year.stories.tsx) demonstrates the existing keyboard-operated month buttons with a holiday across two months. A dot marks the presence of family activities. A visible explanation and the accessible button name distinguish them from the milestone count. The selected month has a named list of calendar links in the application.

## Weekly conversation

Seven labels and a current step marker become a single step counter at narrow widths. Focus follows each step heading and returns to the launch action on pause. Keep the shared audience cue adjacent to optional notes. Announce saving, offline and conflict states in text. Resource editors prevent pausing or advancing while they need a decision.

[Agreed week](../apps/web/.storybook/stories/agreed-week.stories.tsx) shows the shared preview and stored version using the same read-only layout. Use four sections, at most two columns, chronological local dates and grouped unplanned dinner dates. Show the offset on both ends when the clocks change during an appointment. Keep responsibility separate from schedule. Include the shopper and trip date even when the trip precedes Monday.

## Direction and chores

The recorded reflection pattern in Storybook displays period boundaries separately from recording time. A comparison uses two responsive cards, stacking at small widths. Missing entries remain absent. The annual inspiration control opens on demand and adds a selected thought to the draft only. Calendar task checkboxes name the task, owner and date. The task title and series link have separate keyboard targets. The checkbox reflects the last confirmed state while the operation is pending. A conflict refreshes the data and reports the failure inline.

## Shared weekly schedule

The Storybook pattern **Patterns/Handoffs** uses a semantic table with dates across the top on wide screens. On narrow screens each date gets a row with separate drop-off and pickup columns. Only one layout is exposed at a time. Text distinguishes unplanned and unnecessary trips without relying on color. The native editing dialog groups fields by date and names each control by trip and date. The time field appears after a member is chosen.

## Samtid identity

Pair the two overlapping champagne outlines in [samtid.svg](../apps/web/public/samtid.svg) with the live text **Samtid**. Use the existing sans-serif body stack at 1.4375rem, weight 550 and tracking −0.05em. Leave an 8px gap. The 32px mark is decorative next to the wordmark. The browser tab uses the mark alone. Keep the offline sheet's inline vector in sync so the downloaded file needs no network. Use **Livskompassen** for the planning feature and **Vårt framtidssamtal** for the shared exercise.

## Responsibility balance

The **Patterns / Responsibilities** story pairs horizontal distribution bars with named, keyboard-operable controls and initials. Use text labels and values alongside color. Open the source list on activation. Show time, counts and five-level self-reports separately. The [prototype](demo-data.md#try-household-responsibilities) uses native dialogs, fieldsets, radios and explicit sharing checkboxes.
