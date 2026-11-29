# Immersive Cyberpunk Landing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the static landing atmosphere with a lazily loaded Three.js neon-megacity scene, a 3D wireframe hand cycling through the app's gestures, and a fly-through entry into the workspace.

**Architecture:** Pure, unit-tested logic modules live in `src/landing/`: city layout, hand poses, camera rig and quality governor. A single imperative `CityScene` class owns the WebGL renderer, the composer and the loop. A thin React component, `LandingScene`, creates the canvas after mount, dynamic-imports `CityScene`, and disposes it before the workspace mounts. The DOM overlay stays in `App.tsx` and is restyled in `styles.css`.

**Tech Stack:** React 19, TypeScript 6, Three.js r186 (`three/examples/jsm/postprocessing` EffectComposer, RenderPass, UnrealBloomPass, OutputPass), Vitest 4 (node environment), plain CSS.

**Spec:** `docs/superpowers/specs/2026-11-28-immersive-landing-design.md`

## Global Constraints

- No new dependencies.
- `src/App.tsx` must not statically import `three`, MediaPipe, `useHandTracking` or `PalmHologram` (existing regex in `App.test.tsx`).
- The landing must not import `src/lib/vision/handTopology.ts`, because it pulls in MediaPipe. Hand connections are duplicated locally and a test pins them equal.
- Static server markup of the landing contains no `<canvas>` and no `<video>`. The canvas is created imperatively in an effect.
- At most one landing WebGL context. `dispose()` is idempotent and calls `renderer.forceContextLoss()`, and it runs before `phase` becomes `active`.
- `boundary.preload()` still fires synchronously on INITIALIZE. Animation never gates it.
- Rendering: DPR at most `1.5`. Pause while `document.hidden`. Mobile (`matchMedia('(pointer: coarse)')`) uses fewer towers.
- `prefers-reduced-motion: reduce`: render exactly one still frame, no loop, and resolve the entry in `1ms`.
- No WebGL2, or a scene load failure: keep the current SVG hand and CSS atmosphere.
- Palette (DESIGN.md): void `#010308`, cyan `#38e8ff`, electric blue `#287dff`, magenta `#ff3cc7`, chartreuse `#c8ff36`, amber `#f1b94a`.
- Commits: none. The repo's saved user instruction requires a separate request to commit.

## Review Focus

1. Double-clicking INITIALIZE, or pressing Enter twice: exactly one entry flight and one `onTransitionEnd`.
2. INITIALIZE pressed before the scene chunk has loaded: entry still completes through the CSS close animation, and the late-loading scene is disposed without rendering.
3. React StrictMode mount → unmount → mount: only one live `CityScene`, and the first is disposed.
4. Window resize or orientation change during the flight: renderer and composer resize with no distortion.
5. Tab hidden during the idle loop: no frames rendered, and resuming does not jump the animation (dt clamped).

---

### Task 1: City layout generator

**Files:**
- Create: `src/landing/cityLayout.ts`
- Test: `src/landing/__tests__/cityLayout.test.ts`

**Interfaces:**
- Produces: `createRandom(seed: number): () => number` (mulberry32, values in `[0,1)`); `interface Tower { x: number; z: number; width: number; depth: number; height: number; accent: 'cyan' | 'magenta' | 'blue' | 'amber' }`; `generateCity(options: { seed: number; count: number; radius: number; clearRadius: number }): Tower[]`.

- [ ] **Step 1: Write failing tests** `generateCity`:
  - is deterministic: the same options produce `toEqual` output.
  - returns exactly `count` towers.
  - no tower centre has `Math.hypot(x, z) < clearRadius`, so the hand corridor stays empty.
  - every tower has `Math.hypot(x, z) <= radius`.
  - every `height` is in `[4, 60]`.
  - all four accents appear when `count >= 200`.
- [ ] **Step 2: Run** `npx vitest run src/landing/__tests__/cityLayout.test.ts`. Expect: FAIL, module not found.
- [ ] **Step 3: Implement.** Use rejection sampling inside the ring. Height is skewed tall away from the centre: `4 + 56 * r^2`, where `r` is random, scaled by distance.
- [ ] **Step 4: Run the same command.** Expect: PASS.

### Task 2: Landing hand poses

**Files:**
- Create: `src/landing/handPoses.ts`
- Test: `src/landing/__tests__/handPoses.test.ts`

**Interfaces:**
- Produces:
  - `LANDING_HAND_CONNECTIONS: readonly (readonly [number, number])[]`.
  - `type HandPoseName = 'palm' | 'pinch' | 'point' | 'victory'`.
  - `HAND_POSES: Record<HandPoseName, Float32Array>`, 63 floats each (21 × xyz) in a hand-local unit space with the wrist at the origin and the palm facing +Z.
  - `POSE_CYCLE: readonly HandPoseName[] = ['palm', 'pinch', 'point', 'victory']`.
  - `POSE_HOLD_MS = 1600`, `POSE_BLEND_MS = 700`.
  - `samplePoseCycle(timeMs: number, out: Float32Array): HandPoseName`. It writes the blended pose into `out` (length 63) and returns the dominant pose.

- [ ] **Step 1: Write failing tests:**
  - `LANDING_HAND_CONNECTIONS` `toEqual` `HAND_CONNECTIONS` from `src/lib/vision/handTopology.ts`. This is the only test that imports MediaPipe.
  - every pose has length 63 and point 0 equals `(0,0,0)`.
  - In `pinch`, the distance between landmarks 4 and 8 is `< 0.15`. In `palm` it is `> 0.6`.
  - `samplePoseCycle(0, out)` returns `'palm'` and `out` equals `HAND_POSES.palm`.
  - At `timeMs = POSE_HOLD_MS + POSE_BLEND_MS / 2`, every coordinate lies between the palm and pinch values.
  - At `4 * (POSE_HOLD_MS + POSE_BLEND_MS)`, the cycle wraps back to `'palm'`.
- [ ] **Step 2: Run** `npx vitest run src/landing/__tests__/handPoses.test.ts`. Expect: FAIL.
- [ ] **Step 3: Implement.** Build the poses from a base open hand by curling the finger chains (landmarks 1–4, 5–8, 9–12, 13–16, 17–20). Blend with smoothstep and allocate nothing in `samplePoseCycle`.
- [ ] **Step 4: Run.** Expect: PASS.

### Task 3: Camera rig and quality governor

**Files:**
- Create: `src/landing/cameraRig.ts`, `src/landing/qualityGovernor.ts`
- Test: `src/landing/__tests__/cameraRig.test.ts`, `src/landing/__tests__/qualityGovernor.test.ts`

**Interfaces:**
- Produces:
  - `interface RigState { x: number; y: number }`.
  - `dampToward(state: RigState, target: RigState, dtMs: number, halfLifeMs = 220): void`. Mutates `state`, with `dtMs` clamped to `[0, 100]`.
  - `ENTRY_FLIGHT_MS = 1100`.
  - `entryFlight(elapsedMs: number): { progress: number; dolly: number; fov: number; flash: number }`. `progress` uses easeInCubic over `[0,1]`. `dolly` goes from `0` to `-38`. `fov` goes from `55` to `95`. `flash` is `0` until 0.7 and then ramps to `1`.
  - `type QualityTier = 'high' | 'medium' | 'low'`.
  - `class QualityGovernor { constructor(initial: QualityTier); sample(dtMs: number): QualityTier; readonly tier: QualityTier }`. Over a 60-sample window, an average frame above 24 ms drops one tier, never below `'low'`, and never raises a tier.

- [ ] **Step 1: Write failing tests:**
  - `dampToward` moves exactly halfway after `halfLifeMs`, never overshoots, and treats `dtMs = 5000` the same as `100`.
  - `entryFlight(0)` gives `{ progress: 0, dolly: 0, fov: 55, flash: 0 }`.
  - `entryFlight(ENTRY_FLIGHT_MS)` and `entryFlight(ENTRY_FLIGHT_MS * 3)` both give `progress 1, dolly -38, fov 95, flash 1`.
  - `flash === 0` at `0.69 * ENTRY_FLIGHT_MS`.
  - The governor stays `'high'` after 60 × 16 ms, drops to `'medium'` after 60 × 30 ms, and then to `'low'` after another 60 × 30 ms.
  - The governor stays `'low'` after a later 60 × 10 ms.
- [ ] **Step 2: Run** `npx vitest run src/landing/__tests__/cameraRig.test.ts src/landing/__tests__/qualityGovernor.test.ts`. Expect: FAIL.
- [ ] **Step 3: Implement both modules.**
- [ ] **Step 4: Run.** Expect: PASS.

### Task 4: CityScene (Three.js)

**Files:**
- Create: `src/landing/CityScene.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces: `class CityScene { constructor(canvas: HTMLCanvasElement, options: { reducedMotion: boolean; mobile: boolean }); start(): void; setPointer(nx: number, ny: number): void; resize(width: number, height: number): void; beginEntry(): Promise<void>; dispose(): void; readonly disposed: boolean }`. `nx` and `ny` are in `[-1, 1]`. `beginEntry` resolves after `ENTRY_FLIGHT_MS`, or on the next microtask when `reducedMotion` is set. Calling it a second time returns the same promise.

Scene contents (sizes are the builder's call unless pinned):
- Background `#010308`, with `FogExp2('#050a1c', 0.022)`.
- Ground plane with a cyan grid (`GridHelper` or a shader) under a dark reflective-looking plane.
- Towers: one `InstancedMesh` of boxes from `generateCity({ seed: 0xC7B3, count: mobile ? 160 : 420, radius: 140, clearRadius: 14 })`. The window texture is procedural (a `CanvasTexture` built once in the constructor), with emissive accents from the palette and some neon sign planes on the tallest towers.
- Rain: `LineSegments`, 2500 on high / 1200 on medium / 500 on low, with positions recycled in place.
- Flying traffic: about 40 emissive streaks moving along 3 lane heights.
- Hand: `LineSegments` for `LANDING_HAND_CONNECTIONS`, plus `Points` for the joints (cyan lines, magenta joints), slowly rotating on Y around the origin at about 1.5 m height. Positions come from `samplePoseCycle` every frame.
- Postprocessing: `EffectComposer` → `RenderPass` → `UnrealBloomPass` (strength 1.1 high / 0.7 medium / off low) → `OutputPass`.
- Loop: `requestAnimationFrame`. Skip rendering while `document.hidden`. Clamp `dt` to 100 ms. Feed `QualityGovernor` and apply tier changes (rain count, bloom).
- Camera: slow idle orbit plus `dampToward` of the pointer parallax. During entry, apply `entryFlight` (dolly toward and through the hand, widen the fov). The flash is exposed to the DOM by writing `--entry-flash` on `canvas.parentElement`.
- `reducedMotion`: `start()` renders a single frame and starts no loop.
- `dispose()`: cancel rAF, dispose every geometry, material, texture, composer and pass, then the renderer, then `forceContextLoss()`. Idempotent.
- Renderer: `antialias: false` (bloom hides it), `powerPreference: 'high-performance'`, `setPixelRatio(Math.min(devicePixelRatio, 1.5))`.

- [ ] **Step 1: Implement `CityScene`.**
- [ ] **Step 2: Run** `npm run typecheck`. Expect: exit 0.

### Task 5: LandingScene component and App integration

**Files:**
- Create: `src/landing/LandingScene.tsx`
- Modify: `src/App.tsx` (the `LandingLedger` component)
- Test: `src/__tests__/App.test.tsx`, `src/landing/__tests__/LandingScene.test.ts`

**Interfaces:**
- Consumes: `CityScene` (Task 4, via `import('./CityScene')` only).
- Produces: `LandingScene(props: { entering: boolean; onEntryComplete: () => void; onStatusChange: (status: 'loading' | 'ready' | 'unavailable') => void })`. It renders `<div className="landing-scene" aria-hidden="true" />` and, in an effect:
  1. checks for WebGL2 by creating a throwaway canvas with `getContext('webgl2')`;
  2. creates the canvas;
  3. dynamic-imports the scene;
  4. ignores the result if the component unmounted meanwhile, disposing it if it was constructed.

  When `entering` flips true, it calls `beginEntry()` once, then `dispose()`, then `onEntryComplete()`. If the scene is not ready, it calls `onEntryComplete()` right away. Pointer moves on `window` feed `setPointer` and also write the `--tilt-x` and `--tilt-y` CSS vars on the landing section, through a ref and not through React state. When `typeof DeviceOrientationEvent.requestPermission !== 'function'`, a `deviceorientation` listener maps gamma/beta (±30°) to the same pointer input. It never prompts for permission. It uses a `ResizeObserver`.
- `App.tsx`:
  - `LandingLedger` holds `sceneStatus` in React state (low frequency) and writes it to `data-scene={sceneStatus}` on the section.
  - It renders `<LandingScene entering={starting} …/>` as the first child.
  - `onTransitionEnd` fires only when both the CSS `ledger-close` animation has ended and `onEntryComplete` has been called. Use two refs and an `once` guard.
  - Copy stays unchanged.

- [ ] **Step 1: Write failing tests:**
  - In `App.test.tsx`, the existing landing test still passes (no `<canvas`), and markup contains `class="landing-scene"`.
  - `LandingScene.test.ts` reads the `?raw` source and expects `import('./CityScene')`, no `from 'three'`, and no `handTopology`.
  - `App.tsx` source still fails to match the runtime-import regex.
- [ ] **Step 2: Run** `npx vitest run src/__tests__/App.test.tsx src/landing`. Expect: FAIL on `landing-scene`.
- [ ] **Step 3: Implement `LandingScene.tsx` and the `App.tsx` wiring.**
- [ ] **Step 4: Run.** Expect: PASS.

### Task 6: Overlay styling, motion contract and DESIGN.md

**Files:**
- Modify: `src/styles.css` (landing blocks and the reduced-motion blocks)
- Modify: `src/__tests__/motionContract.test.ts`
- Modify: `DESIGN.md` (Landing, Motion and accessibility, Do's and Don'ts)

**Interfaces:**
- Consumes: `data-scene`, `--tilt-x`, `--tilt-y` and `--entry-flash` from Task 5, and `ENTRY_FLIGHT_MS = 1100` from Task 3.

CSS requirements:
- `.landing-scene` is fixed, full-bleed and behind every `.landing-region`.
- When `[data-scene="ready"]`, hide `.vector-field` (the SVG hand) and fade down the static CSS atmosphere layers.
- Title: a one-time glitch reveal on load (RGB-split `text-shadow` plus clip-path slices, about 900ms). Then a sparse glitch flicker every few seconds, the only allowed loop besides the WebGL scene.
- Plates and gesture cells get `transform: perspective(1200px) rotateX(calc(var(--tilt-y) * 6deg)) rotateY(calc(var(--tilt-x) * -8deg))` with `transform-style: preserve-3d`, at different depths using `translateZ`.
- Scanline and CRT vignette overlay: a `::after` with `pointer-events: none`.
- Entry: `.landing-ledger[data-transitioning="true"]` uses `ledger-close 1100ms`. A full-screen flash layer gets its opacity from `var(--entry-flash)`.
- CTA: chartreuse, an opaque plate, legibility kept on top of the scene.
- Reduced motion: every new animation goes to `animation-duration: 1ms`, with no flicker loop and no tilt.

- [ ] **Step 1: Update `motionContract.test.ts`.** Expect `'1100ms'` in place of `'700ms'`, and the reduced-motion slice to contain `.hero-title` and `animation-duration: 1ms`.
- [ ] **Step 2: Run** `npx vitest run src/__tests__/motionContract.test.ts`. Expect: FAIL.
- [ ] **Step 3: Write the CSS and update DESIGN.md.** Allow the lazy landing WebGL scene and the title flicker. Keep the rules on runtime deferral, one renderer after entry, and no fake telemetry.
- [ ] **Step 4: Run** `npm test`. Expect: all PASS.

### Task 7: Full verification and visual check

- [ ] **Step 1: Run** `npm run lint && npm run typecheck && npm test && npm run build`. Expect: all exit 0. The only build warning allowed is the existing >500 kB chunk warning, which may now also name the landing scene chunk.
- [ ] **Step 2:** Start the dev server and open the browser pane. At 1440×900 and at mobile size:
  - the scene renders;
  - the CTA is legible;
  - tilt follows the pointer;
  - INITIALIZE flies through and lands in the workspace;
  - the console shows no WebGL context warnings beyond the workspace's own.
- [ ] **Step 3:** Emulate reduced motion and confirm a still frame and an instant entry.
