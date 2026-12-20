# ADR 0007: Verify the built component catalog

Date: 2026-12-20. Status: implemented.

## Decision

Use pinned Storybook React/Vite 11.0.7 with Docs and Accessibility addons. Keep stories in the web application's `.storybook` directory, importing the design-system public exports and real token stylesheet. Developer guidance is English; example UI is Swedish and fictional. Empty and retry are documented compositions, not new public components or application features.

Build `storybook-static` separately from the deployed application assets. Test the actual static catalog with the existing Playwright and axe toolchain: eight stories at desktop and 320px in light/dark system themes, plus a documentation-page smoke test. Keep app E2E for actual API/database recovery. Disable Storybook telemetry and do not configure external publishing or cloud credentials.

## Alternatives and tradeoffs

The Storybook Vitest addon offers tests and results directly in its UI. Reusing Playwright avoids another browser-test integration and verifies the shipped static catalog rather than a separate development build. The cost is that interaction assertions live in `component-tests` and run from the command line/CI, not the Storybook Interactions panel. The Accessibility panel remains available for interactive checks; explicit axe assertions enforce CI failure.

System theme preference keeps examples faithful to the application. The background tool is disabled because changing only the canvas color would not switch semantic tokens. A dedicated theme toolbar can be added if the application later adopts explicit theme overrides.

Screenshots are visual inspection artifacts, not regression baselines. Automated checks cover rendered component examples; they do not certify third-party Storybook chrome or replace manual screen-reader testing. The developer-only bundle includes large Docs/axe chunks, kept out of the application build. Storybook is not provisioned or hosted by this change.
