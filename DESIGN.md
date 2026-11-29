---
version: alpha
name: Cybertracker 1.1 — Neon Blacksite Interface
description: A luminous local-vision terminal with a holographic hand focal point and angular camera HUD.
colors:
  void: "#010308"
  landing-field: "#020817"
  deck: "#030c18"
  plate: "#040f1d"
  rule: "rgba(56, 232, 255, .34)"
  text: "#e9fbff"
  workspace-text: "#e9fbff"
  muted: "#91b7c7"
  cyan: "#38e8ff"
  electric-blue: "#287dff"
  focus-cyan: "#38e8ff"
  chartreuse: "#c8ff36"
  amber: "#f1b94a"
  capture: "#ff3cc7"
typography:
  display:
    fontFamily: "Bahnschrift Condensed, DIN Condensed, Arial Narrow, Roboto Condensed, sans-serif"
    fontSize: "126px"
    fontWeight: 700
    lineHeight: 0.74
    letterSpacing: "-0.03em"
  body:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, monospace"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0.015em"
  label:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, monospace"
    fontSize: "12px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.1em"
  readout:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, monospace"
    fontSize: "9px"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "0.08em"
rounded:
  none: "0px"
  diagnostic: "12px"
  circular: "9999px"
spacing:
  unit: "4px"
  xs: "8px"
  sm: "12px"
  md: "16px"
  frame: "20px"
  lg: "24px"
components:
  initialize-button:
    backgroundColor: "{colors.chartreuse}"
    textColor: "{colors.void}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "0 24px"
    height: "84px"
  workspace-button:
    backgroundColor: "{colors.plate}"
    textColor: "{colors.workspace-text}"
    typography: "{typography.readout}"
    rounded: "{rounded.none}"
    padding: "0 12px"
    height: "44px"
  inspector:
    backgroundColor: "{colors.plate}"
    textColor: "{colors.workspace-text}"
    rounded: "{rounded.none}"
    width: "330px"
  object-row:
    backgroundColor: "{colors.deck}"
    textColor: "{colors.workspace-text}"
    typography: "{typography.readout}"
    rounded: "{rounded.none}"
    height: "64px"
---

# Design System: Cybertracker 1.1 Neon Amplification

## Overview

**Creative North Star: "The Neon Blacksite Interface"**

Cybertracker is a deep-black local-vision terminal illuminated by electric cyan, with selective magenta and chartreuse signals. The landing earns consent before any camera or spatial runtime mounts. Behind it, a lazily loaded WebGL megacity — rain, fog, neon signage, air traffic and bloom — frames a 3D wireframe hand that cycles through the app's own gestures, so spatial hand interaction is immediately legible and the product feels like a place, not a form. The workspace then frames the live camera with layered angular instruments that report only authoritative interaction state.

The built world is deliberately asymmetric, dimensional, and finite. Controlled bloom, luminous edges, navy gradients, and translucent plates are approved material choices, not ambient spectacle. Product truth still wins: this layer may present engine state, but it never invents telemetry or owns gesture classification, object transforms, depth, renderer scheduling, or recovery lifecycles.

**Key Characteristics:**

- Closed perimeter framing with layered clipped rails and one dominant action axis.
- Electric cyan carries illumination and structure; chartreuse marks activation/selection; magenta marks alternate joints and captured ownership.
- A 3D wireframe hand built on MediaPipe's 21-point topology (cyan bones, magenta joints) stands on a holographic projector in the landing city; the authored SVG hand remains the no-WebGL2 and forced-colors fallback.
- High-opacity navy plates protect essential text over the unpredictable camera field.
- Every runtime transition terminates; direct manipulation remains immediate. The landing alone may loop: its 3D scene and a rare title signal flicker.

## Colors

The palette uses black/navy depth, cold text, and three disciplined neon roles. Frontmatter values are normative; alpha variants derive from these canonical hues.

### Primary

- **Electric Cyan:** Holographic geometry, frame structure, focus relationships, and system identity.
- **Electric Blue:** Dimensional atmosphere and secondary edge depth; it never carries semantic state alone.
- **Clearance Chartreuse:** The landing CTA, verified selection, and active object relationship.

### Secondary

- **Waiting Amber:** Camera requirements, pending placement, caution, and pressed feedback.
- **Capture Magenta:** Hologram joint variation, active/captured ownership, and limited tertiary rails; never a large surface fill.

### Neutral

- **Blacksite Void:** Maximum-depth page and workspace field.
- **Landing Field:** A navy-black gradient atmosphere with a masked technical grid.
- **Deck and Plate:** High-opacity navy gradients for rails, controls, loading, and inspector surfaces.
- **Cold Text and Muted Register:** Primary information and subordinate operational context.
- **Structural Rule:** Borders, dividers, brackets, and inactive geometry.

**The Operational Accent Rule.** Accent colors identify mutually exclusive states; never scatter every accent through one instrument.

**The Legible Plate Rule.** Essential text sits on an opaque or high-opacity navy plate. Backdrop blur may support separation but never replaces sufficient surface contrast.

## Typography

**Display Font:** Bahnschrift Condensed (with DIN Condensed, Arial Narrow, Roboto Condensed, then sans-serif fallbacks)
**Body Font:** the platform monospace stack (with SFMono-Regular, Menlo, Monaco, Consolas, and Liberation Mono fallbacks)
**Label/Mono Font:** the same platform monospace stack

**Character:** Condensed display type gives the landing one forceful identity statement. Monospace text carries every requirement, state, control, and readout without adding a font download or dependency.

### Hierarchy

- **Display** (700, responsive from 40px to 126px, 0.71–0.78): `CYBER / TRACKER` only; the second line is cyan-outlined with controlled bloom.
- **Body** (400, 16px desktop, 1.4): the concise product premise; constrained layouts use the implemented 12–13px compact treatment.
- **Label** (700, 12px, 0.1em): registers, requirements, and action labels; uppercase only for short operational strings.
- **Readout** (700, 8–13px, 0.06–0.14em): dense workspace status and hologram annotations inside protected instruments; never substitute for body copy.

**The Two-Voice Rule.** Use condensed type for identity and monospace for operation. Do not introduce a third typographic voice.

## Layout

The landing keeps the clearance-ledger information architecture but amplifies its visual hierarchy: product and protocol registers span the top; the dominant title and truthful premise hold the left; a five-cell gesture rail crosses the middle; a luminous articulated hand hologram occupies the center-right; pre-flight conditions sit on a navy rail; and one chartreuse CTA anchors low left. When WebGL2 is available a full-bleed city scene replaces the static atmosphere: the hand hologram is framed right of centre on landscape screens and centred behind a stronger scrim on portrait. A left and bottom scrim plus scanlines keep the title column legible, plates lean in 3D toward the pointer (or device tilt where no permission prompt is needed), and the title materializes with a one-time chromatic glitch. Without WebGL2 the static streaks, radial fields and SVG hand remain.

The runtime preserves the same five instruments and responsive topology, now expressed as angular, layered navy plates with brighter cyan perimeter rails, short cyan/magenta top segments, magenta terminal markers, and deep translucent backing. The camera remains dominant. Selected rows use chartreuse plus a cyan lower rail; capture and panel ownership may use magenta; inactive information stays cold and quiet. The sole `NODE // INSPECTOR` keeps the existing free-drag and docking path.

Spacing follows a 4px base rhythm. The primary workspace inset is 20px and adapts through safe-area-aware 8px, 12px, and 16–24px bounds. Interactive targets remain at least 44 × 44 CSS px; coarse pointers receive 48 × 48 px targets. The document must not overflow at the validated 320 × 568, 390 × 844, 568 × 320, 768 × 1024, 1200 × 800, and 1440 × 900 classes.

### Runtime boundary

The landing owns no camera, MediaPipe, video, tracker, or workspace lifecycle. Its only WebGL context belongs to the decorative city scene: `src/landing/CityScene.ts` is dynamic-imported after first paint, its canvas is created after mount (never in server markup), and it is disposed with `forceContextLoss()` when the entry flight ends or the landing unmounts. `INITIALIZE INTERFACE` immediately preloads and mounts the lazy `Workspace` boundary while the landing closes; animation never delays runtime initialization. One camera lifecycle, interaction runtime, spatial runtime, renderer, and renderer animation loop remain authoritative after entry. High-frequency transforms stay outside React state.

### Motion and accessibility

Landing close, single scan and the 3D entry flight (camera dives through the hand into a cyan flash) finish together in 1100ms; the workspace takes over only when both the CSS close and the flight report completion. The city scene pauses in hidden tabs and lowers rain density and bloom when frames stay slower than 24ms. The truthful boot plate has one finite 420ms frame assembly and one 680ms cyan-to-magenta acquisition sweep; tracker loading marks rotate once, not continuously. Workspace activation finishes in 160ms; semantic color feedback uses 120–140ms; inspector viewport correction uses 200ms and is disabled during live drag. Cursor, object, and panel drag positions have no easing. Reduced motion resolves entry and activation in 1ms, collapses both boot effects to 1ms, renders the city as a single still frame, and removes title glitches, CTA sheen and plate tilt.

Source order follows reading order. The initial CTA receives focus; controls retain visible focus, semantic buttons, scoped status announcements, text or geometry alongside color, forced-colors support, safe-area protection, and keyboard/pointer/hand parity. Canvases remain non-interactive presentation layers when equivalent state exists in DOM instruments.

## Elevation & Depth

The system uses controlled optical depth. Navy gradients establish plate layers; cyan edge light and soft offset shadows separate controls from the camera; contained bloom belongs to the hologram, CTA, selected state, and movable inspector. No full-screen blur or constant pulse is used in the runtime; the landing city is the one deliberate exception.

### Shadow Vocabulary

- **Instrument lift** (`0 14px 38px rgba(0,0,0,.42)` plus a low-opacity electric-blue edge halo): separates layered ledgers from the camera.
- **Inspector lift** (`0 18px 48px rgba(0,0,0,.54)` plus a contained blue halo): separates the only draggable DOM panel.
- **Interruption lift** (`box-shadow: 0 22px 64px rgba(0, 0, 0, .58)`): reserved for onboarding or blocking recovery dialogs.

**The Controlled Bloom Rule.** Glow clarifies hierarchy or state on a bounded edge; it never blankets every label or animates indefinitely.

## Shapes

Primary surfaces use layered polygonal cuts: opposite-corner clips shape boot/recovery plates and the inspector, while single cuts shape ledgers and the dominant CTA. One-pixel rails and inset geometry indicate bounds, selection, and ownership. Circular geometry remains limited to spatial targeting and authored hologram joints.

**The Angular Hierarchy Rule.** Large terminal plates may carry two opposing cuts; ordinary controls remain restrained rectangles so the composition does not become ornamental noise.

## Components

### Landing terminal

Static before activation. It presents truthful browser requirements, the five supported gesture labels, local-processing copy, one authored geometric hand hologram, and one clipped chartreuse CTA. Disabled/start state prevents duplicate activation while the finite close and truthful boot plate run.

### Object ledger

Three 64px rows identify CORE, CUBE, and ORB. Selected, pending, hovered, grabbed, hidden, and active relationships use copy, borders, inset geometry, or row treatment in addition to color. Selection changes presentation only through authoritative workspace state.

### Action ledger

An opaque lower rail combines current state, HIDE and RESET actions, and concise next-action guidance. Actions remain explicit and at least 44px high; recovery and hand-loss messages never masquerade as decorative telemetry.

### `NODE // INSPECTOR`

Exactly one 330px desktop inspector reports authoritative object identity, mode, visibility, relationship, and next action. Its header is the drag handle registered with the existing interaction kernel. Direct drag disables interpolation; viewport correction keeps at least the 44px header reachable. Portrait and compact landscape dock the same component rather than creating another panel or drag system.

### Spatial cursor

The reticle preserves `idle`, `pointing`, `hover`, `grabbed`, and `two-hand` states through shape, inset, border, quality, and color changes. Precedence and pointer visibility come from existing semantic state. Position is immediate and never decoratively eased.

### Status and recovery surfaces

Suspense displays `INITIALIZING LOCAL VISION` and `LOADING HAND TRACKING`; tracker startup and recovery continue to use the authoritative tracker presentation. These states use angular high-contrast navy plates, scoped live messaging, and explicit recovery actions. They never display percentages, fake logs, or simulated telemetry.

## Do's and Don'ts

### Do:

- **Do** defer every runtime dependency until the landing CTA is activated. The landing city scene is decorative, lazily imported, and must never import MediaPipe or tracking code.
- **Do** derive labels, states, inspector values, and cursor treatment from existing semantic snapshots and channels.
- **Do** preserve one camera lifecycle, interaction runtime, spatial runtime, renderer, and animation loop.
- **Do** keep the camera field dominant and use cyan illumination, chartreuse selection, and magenta capture selectively.
- **Do** use gradients, translucency, and bloom only where the built hierarchy and camera legibility require them.
- **Do** pair color with text or geometry, retain visible focus, and respect reduced motion, forced colors, zoom, and safe areas.

### Don't:

- **Don't** add fake coordinates, confidence, uptime, threat levels, network telemetry, or simulated boot percentages.
- **Don't** move gesture, spatial, depth, transform, hit-testing, lifecycle, renderer, or per-frame ownership into React presentation code.
- **Don't** add fake boot percentages/logs, idle scans, glow pulses, glitch loops, parallax, or ornamental drag lag to the runtime workspace. The landing may use its 3D scene, pointer tilt and rare title flicker; it still never fakes telemetry.
- **Don't** add another inspector, drag implementation, font, image dependency, SaaS-style card grid, or any decorative canvas beyond the single landing city scene.
- **Don't** treat the approved desktop comp as stronger evidence than the shipped responsive behavior and final `ship` disposition.
