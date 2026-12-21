# ADR 0018: Warm glass interface

Status: implemented and locally verified,2026-12-21.

## Context and direction

The user supplied further mobile/dashboard references featuring dark tinted glass, atmospheric photography, thin borders, light typography and compact information cards. Interpret these as a refinement of the visual treatment. The optional palette question offered dark warm brown, olive and light cream; absent a different response, the stated working assumption is dark warm brown with a restrained champagne accent. This supersedes the light-surface choice in ADR0017 while retaining its warm imagery and grouped tools.

## Scope and acceptance

Change CSS and browser theme color only. Reuse the bundled interior photograph for atmospheric depth and an image-backed overview header. Keep HTML copy readable with dark scrims, a solid image-failure fallback and system surfaces without decorative photography in forced colors. Glass blur has an opaque fallback. Use compact cards for the existing task counts. Preserve actual server values, permissions, native controls, keyboard behavior and all destinations.

No new charts, activity scores, finance features, navigation behavior, dependencies, migrations or backend changes. Savings/expense persistence and UI remain paused. Verify the existing app flows, contrast, keyboard use, long names and320px layouts, plus catalog controls. Inspect actual authenticated desktop/mobile screens. Prior light screenshots remain historical; this is a new presentation, not an additional user-selectable theme.

Local verification:74 focused app cases and65 catalog cases pass, with all12 redesign cases rerun after final mobile-scrim/forced-color adjustments. All118 unit tests pass across the main run and the listener-enabled rerun of one sandbox-blocked OIDC fixture. Types, lint, formatting and both builds pass. Authenticated localhost screenshots include desktop/mobile,80-character group headings and forced colors. Full remote checks run on the draft PR.
