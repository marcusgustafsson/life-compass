# Modern Kompass interface

The user explicitly rejected the current interface and requested a much more modern, clean direction, potentially combining imagery with glass UI. This supersedes the earlier forest/serif visual baseline. Financial feature work is paused after verified savings/expense contracts; no further persistence/features are part of this redesign.

## Direction

The user selected “Avskalad och neutral – lite bilder, fokus på typografi”. Use a typography-led dashboard, neutral stone/ink colors, restrained surfaces and crisp sans-serif headings. Both system themes remain supported. Imagery is a small secondary accent, never a full-width background. An original generated Nordic coastal image is decorative and bundled locally. It carries no user data, tracking or remote-image dependency. The interface itself is real HTML/CSS, not a rendered mockup.

The shared application shell gains an intentional brand mark, icon-supported navigation, visible current destinations and a more compact mobile header. Workspace navigation becomes a bounded horizontal rail that remains keyboard-reachable; it must no longer place thirteen tall links before the page heading at320px. Keep labels visible and use ordinary links, not an ARIA tab system. Authorization and revalidation continue to own the entire workspace subtree; no private navigation is portalled outside those boundaries.

The overview uses a small landscape beside the heading (a shallow strip on mobile), with authorized workspace context, native workspace selection and a real link to weekly planning. Text is never layered over the image. Glass is only a subtle progressive enhancement on otherwise opaque workspace cards. Workspace cards use compact tool tiles and clear private/group labels. Existing annual/task summaries retain their actual data and privacy behavior. No fabricated progress, life score, placeholder search or nonfunctional controls.

Shared cards, buttons, forms and focus treatments carry the direction through existing screens. Submission controls retain strong emphasis; secondary actions become lighter. Preserve native semantics, disabled/busy states and refs. Use semantic CSS tokens, no component library or new dependency. Opaque defaults and supported backdrop-filter enhancement keep content readable when blur is unavailable. Decorative imagery must not be required for navigation or reading.

## Acceptance

- Overview is visibly typography-led, neutral and modern on desktop and320px, in light/dark themes, with genuine readable content and working destinations.
- Finance/workspace headings appear within the initial mobile viewport; navigation stays compact and every destination remains reachable by keyboard/scroll.
- Active primary/workspace destinations expose aria-current. Existing mobile disclosure, Escape, skip links and focus recovery continue to work.
- Shared fields/cards/buttons, errors, focus and disabled states remain readable over actual backgrounds. Axe checks all existing catalog examples and representative full screens.
- Image is local, decorative, loads correctly and has a readable fallback. Reduced motion and forced-colors operation remain usable.
- No account, group, backend, money or snapshot behavior changes. All existing privacy/draft/race tests remain valid.

One fresh final read-only review follows the completed visual slice, with one Important/Critical RED→GREEN fix pass and full regression. Preserve deferred Minors. Actual screenshots and the running local app provide the design checkpoint; update the existing draft PR after verification. No merge or AWS deployment.
