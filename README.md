# Cybertracker

Cybertracker 1.1 is an experimental, browser-based three-object workspace controlled with hand gestures from a standard RGB webcam. Camera processing runs in the browser session; no account or backend is required.

It estimates **relative visual depth**, not metric depth, and it does not perform true 3D hand tracking. The experience maps 2D landmarks, apparent palm scale, and palm orientation into a stable camera-aligned workspace.

## Quick start

```bash
npm ci
npm run dev
```

Open the localhost URL in a modern browser, select **INITIALIZE INTERFACE**, dismiss the introduction, grant camera access, and keep your hand clearly visible. Camera APIs require a secure context: use `localhost` during local development, or HTTPS/a secure tunnel when testing from another device. WebGL2 and a first-load model download are also required.

## 30–60 second demo

1. Initialize the interface, dismiss the introduction, and allow camera access.
2. Show an open palm to materialize **CORE**.
3. Point at CORE, pinch to grab it, then move your hand laterally.
4. Move the pinching hand toward and away from the camera to change relative depth.
5. Rotate the same hand while pinching to rotate CORE; release to place it.
6. Select **CUBE**, show an open palm, grab it, then add a second pinch and change the distance between both pinches to resize it.
7. Select **ORB** to demonstrate independent object transforms, then use **HIDE** and **RESET**.

## What it includes

- MediaPipe tracking for up to two hands with stable track identities.
- Static open-palm, fist, point, pinch, and victory classification.
- A filtered virtual pointer with pinch, drag, hover, and tracking-loss lifecycle handling.
- Palm materialization, spatial targeting, grab/release/re-grab, relative depth, quaternion rotation, and two-hand uniform scaling.
- Independent **CORE**, **CUBE**, and **ORB** objects in one workspace.
- Keyboard, mouse, touch, and hand-operated HUD controls for CORE, CUBE, ORB, HIDE, and RESET.
- One Three.js scene, one WebGL renderer, and one renderer animation loop.
- Development-only diagnostics, landmark canvas, and depth-trace copying, off by default; use **DIAGNOSTICS OFF** in the development HUD to enable them.

## Architecture

The runtime follows one explicit data path:

```text
Camera → Hand Tracking → Gesture Engine → Interaction Engine
       → Spatial Hand Pose → Spatial Interaction Engine
       → Workspace State → DOM HUD / Three.js
```

| Layer | Responsibility |
| --- | --- |
| Camera lifecycle | Requests the front camera, owns one stream, handles interruption, and performs idempotent teardown/retry. |
| Hand Tracking | Converts MediaPipe output into application-owned, unmirrored landmarks. |
| Gesture Engine | Classifies static gestures and stabilizes gesture/track identity over time. |
| Interaction Engine | Selects the primary hand and publishes filtered pointer, pinch, drag, and loss events. |
| Spatial Hand Pose | Projects palm geometry through the shared cover transform and derives camera-aligned position/orientation evidence. |
| Spatial Interaction Engine | Owns hover, capture, relative depth, rotation, two-hand scale, and object-level transitions. |
| Workspace State | Stores CORE/CUBE/ORB visibility, mode, transform, selection, hover, and capture independently. |
| DOM HUD / Three.js | Consumes semantic state. The HUD handles controls; the renderer imperatively paints procedural objects without owning interaction rules. |

Raw MediaPipe coordinates remain unmirrored. The front-camera video is mirrored in CSS, while the shared cover projection mirrors X exactly once for pointer, diagnostics, and spatial mapping. Viewport or orientation changes rebase the interaction filters so resize does not become synthetic motion.

## Interaction model

### Pointer and capture

Pointing drives the virtual cursor. A stable pinch starts capture only after spatial hit testing. The captured object remains sticky through the existing brief tracking-loss grace period; confirmed loss releases only that object and leaves the rest of the workspace unchanged.

### Relative spatial depth

Cybertracker uses apparent palm size as relative evidence:

```text
apparent palm scale → scale ratio → temporal smoothing
→ relative depth = ln(filtered scale ratio) → bounded world Z
```

At grab start, palm scale becomes the baseline. A larger apparent palm produces a ratio above `1`; a smaller palm produces a ratio below `1`. Natural-log mapping makes reciprocal ratios symmetric. The requested camera distance is bounded and world-Z velocity is capped before the transform is applied. This is perceptual relative depth—not centimeters, scene reconstruction, stereo depth, or occlusion-aware tracking.

### Relative quaternion rotation

Rotation is captured relative to the hand and object orientation at grab start:

```text
q_delta  = q_hand × inverse(q_hand_initial)
q_target = q_delta × q_object_initial
```

The current object quaternion follows `q_target` with shortest-path spherical interpolation, a dead zone, and an angular-velocity limit. Translation and depth can continue when orientation evidence is temporarily invalid.

### Two-hand scale

A second newly acquired pinch near the captured object creates a scale baseline:

```text
ratio        = current pinch-anchor distance / initial pinch-anchor distance
target scale = clamp(initial object scale × ratio)
```

Scale is exponentially smoothed. Position and rotation remain fixed while two-hand scaling owns the transform. Releasing the second pinch rebases one-hand position, depth, and rotation without a snap.

### Independent workspace objects

CORE, CUBE, and ORB are stable singletons with independent transforms and visibility. Selecting an object queues it for open-palm materialization. HIDE affects only the selected object. RESET clears capture, hover, depth, rotation, secondary-hand state, and all transforms, then queues only CORE.

## Technical challenges

- Keeping camera cover projection, mirrored video, Canvas diagnostics, pointer hit testing, and Three.js coordinates aligned.
- Preserving one authoritative transform owner across palm anchoring, free placement, one-hand capture, and two-hand scale.
- Stabilizing useful intent without hiding tracking loss or generating duplicate lifecycle events.
- Surviving React StrictMode probes, camera interruption, asynchronous Three.js loading, and WebGL context loss without duplicate renderers or loops.
- Updating high-frequency rendering imperatively while restricting React state to operational and low-frequency UI transitions.

## Stack

- React 19.3.0 and React DOM 19.3.0
- TypeScript 6.0.3
- Vite 8.3.0
- Tailwind CSS 4.3.3
- MediaPipe Tasks Vision 1.0.1
- Three.js r186
- Vitest 4.1.6
- ESLint 10.10.0

## Commands

| Command | Purpose |
| --- | --- |
| `npm ci` | Install the exact locked dependencies. |
| `npm run dev` | Start the Vite development server. |
| `npm run lint` | Run ESLint. |
| `npm run typecheck` | Validate TypeScript without emitting application files. |
| `npm test` | Run the deterministic Vitest suite once. |
| `npm run build` | Type-check and create the production build. |
| `npm run preview` | Serve the production build locally. |

## Limitations

- A standard RGB webcam cannot provide metric depth, true 3D hand position, hand/object occlusion, or environment understanding.
- Camera access requires permission and a secure context (`localhost` or HTTPS). Remote mobile testing usually needs HTTPS or a secure tunnel.
- MediaPipe WASM and the hand-landmarker model are fetched from external URLs on first load; uncached offline startup is unavailable.
- Lighting, motion blur, hand overlap, camera field of view, browser GPU support, and device thermals affect tracking quality and frame rate.
- Static gesture heuristics remain most ambiguous for side-on, occluded, or partially curled fingers.
- The lazy Three.js renderer chunk exceeds Vite's default 500 kB raw warning threshold. It remains intentionally isolated from the startup bundle.

## Future work

Possible future work—not shipped in 1.1—includes deeper accessibility validation, broader device/browser profiling, offline model delivery, and research into depth-capable hardware. Physics, persistence, multiplayer, backends, and additional ML are not part of the current product.
