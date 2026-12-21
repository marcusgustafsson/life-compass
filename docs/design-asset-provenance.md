# Overview image provenance

`apps/web/src/assets/green-valley.jpg` is an original landscape generated with the built-in OpenAI imagegen tool on2026-12-21 in response to the user's supplied dark nature/glass interface reference. The PNG output was encoded as JPEG at82% quality using macOS sips, without cropping, resizing or composition edits. The generated source remains in the session's generated-images folder. The application bundles only the local JPEG; no remote image requests or tracking are introduced.

Prompt:

> Create an original photorealistic landscape photograph, wide horizontal16:9, for the nature-led interface of a Scandinavian life-planning app. A lush emerald green mountain valley, sweeping grassy slopes, dark pine forest, a small winding pale river far below, layered dramatic mountains in soft mist, restrained overcast daylight. Rich natural green tones, sophisticated travel editorial photography, real textures, quiet and immersive rather than oversaturated fantasy. Compose a deep open valley in the center and right, dark forest slopes lower left to support a subtle dark text gradient added later in code. The scene must work as a wide card and as a vertically cropped mobile cover. Landscape only. No people, no architecture, no lettering, no typography, no logos, no interface or device mockup, no watermark.

The actual implementation keeps all text outside the photograph. Empty alternative text marks the image as decorative; image failure does not hide context or navigation. An earlier coastal PNG was part of the superseded neutral proposal and is no longer bundled.
