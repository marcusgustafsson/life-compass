# ADR 0017: Warm editorial interface

Status: accepted from the user's latest visual reference, 2026-12-21.

## Context

After the dark nature/glass iteration, the user supplied a new reference emphasizing cream, sand, peach and espresso brown, and requested a more modern overall presentation. This reference supersedes the earlier palette choices, including the visual portion of ADR 0006. Account/group privacy and native-control requirements remain unchanged.

## Decision

Use warm light surfaces under either operating-system color preference, with dark brown text and primary actions. Keep system sans-serif for navigation, headings and forms; reserve a local italic serif for one decorative editorial subtitle. Use lighter heading weights, restrained borders, softly rounded panels and generous spacing.

Present the overview heading and a locally generated warm interior photograph side by side on desktop and stacked on mobile. Text remains outside the image. Existing annual/task summaries precede the tool directory. Group the existing destinations under Riktning, Vardag and Balans och eftertanke. The displayed counts remain the actual authorized task counts; no new metrics or fabricated activity are introduced.

Keep all authorization, cache keys, query cancellation, revalidation, routes, native controls, focus recovery and mobile rail behavior. No dependencies, backend changes or migrations. The current reference is implemented as a coherent light presentation; a separate dark surface theme is not introduced in this iteration.

## Verification and consequences

A built-browser behavior test reproduces missing tool groups before implementation and then checks their real destination. Existing overview, readiness, template-count and redesign regressions exercise both OS preferences, 320px, image failure, forced colors, long names, resizing and keyboard focus. The complete catalog checks shared controls and contrast. Actual local desktop/mobile screenshots provide the visual checkpoint. CI runs the complete application/database suite for the pushed commit.

A native workspace selector stays visible. Large decorative photography is not required for reading or navigation. Savings/expense persistence and UI remain paused; this is a visual and information-hierarchy revision only.
