# Modern Kompass interface

The user explicitly rejected the current interface and requested a much more modern, clean direction, potentially combining imagery with glass UI. This supersedes the earlier forest/serif visual baseline. Financial feature work is paused after verified savings/expense contracts; no further persistence/features are part of this redesign.

## Direction

The user's supplied mobile reference supersedes the earlier neutral proposal: a dark green nature canvas, immersive landscape photography, large clean white typography, rounded translucent panels and pill-shaped navigation/actions. Apply this language to the actual Kompass product, without copying the reference's travel/AI functionality, fictitious controls or device chrome. The dark canvas is intentional under either operating-system color preference; do not silently invert the supplied aesthetic in light OS mode.

The shared application shell retains an icon-supported desktop navigation and native mobile disclosure. Workspace navigation is a bounded horizontal pill rail, with visible labels and ordinary links. It reveals the active destination on entry and preserves visible focused links when the viewport changes. Authorization/revalidation still owns the entire workspace subtree.

The overview uses a large locally bundled photograph below its actual authorized heading and working weekly-planning link. All text is outside the photo so contrast is independent of its pixels or loading. Real workspace tools, private/group labels and existing annual/task summaries retain their data and privacy behavior. No fabricated progress, life score, placeholder search or nonfunctional controls.

Shared cards, buttons, forms and focus treatments carry the direction through existing screens. Native semantics, refs and disabled/busy states remain. Opaque defaults are enhanced with supported blur. Semantic CSS tokens, no library/dependency or backend change. The new generated landscape is JPEG-encoded without composition changes for a much smaller local asset.

## Acceptance

- Overview visibly follows the supplied dark nature/glass reference on desktop and320px, under light/dark operating-system preferences, with genuine readable content and working destinations.
- Finance/workspace headings appear within the initial mobile viewport; navigation stays compact and every destination remains reachable by keyboard/scroll.
- Active primary/workspace destinations expose aria-current. Existing mobile disclosure, Escape, skip links and focus recovery continue to work.
- Shared fields/cards/buttons, errors, focus and disabled states remain readable over actual backgrounds. Axe checks all existing catalog examples and representative full screens.
- Image is local, decorative, loads correctly and has a readable fallback. Reduced motion and forced-colors operation remain usable.
- No account, group, backend, money or snapshot behavior changes. All existing privacy/draft/race tests remain valid.

One fresh final read-only review follows the completed visual slice, with one Important/Critical RED→GREEN fix pass and full regression. Preserve deferred Minors. Actual screenshots and the running local app provide the design checkpoint; update the existing draft PR after verification. No merge or AWS deployment.
