import { describe, expect, it } from 'vitest'
import type { InteractionEndReason, InteractionEvent, InteractionFrame, Position2D } from '../../../types/interaction'
import type { SpatialHandPose, SpatialQuaternion } from '../../../types/spatial'
import type { SemanticPinchSample } from '../../../types/spatialInteraction'
import { quaternionAngularDistance } from '../../spatial/math'
import { HOLOGRAM_CAMERA, SPATIAL_INTERACTION_POLICY } from '../camera'
import { perspectiveCameraRay } from '../rayMath'
import { SpatialInteractionEngine } from '../SpatialInteractionEngine'
import type { DepthEvidence } from '../depth'

const viewport = { width: 1000, height: 1000 }
const center = { x: 0.5, y: 0.5 }
const velocity = { x: 0, y: 0, magnitude: 0 }
const identity = { x: 0, y: 0, z: 0, w: 1 }
const turned = { x: 0, y: Math.sin(Math.PI / 12), z: 0, w: Math.cos(Math.PI / 12) }
const anchorPose: SpatialHandPose = {
  timestampMs: 0, trackId: 10, handedness: 'Left', confidence: 0.95,
  center, anchor: { x: 0, y: 0, z: 0 }, scale: 0.2,
  normal: { x: 0, y: 0, z: 1 },
  basis: { x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, z: { x: 0, y: 0, z: 1 } },
  quaternion: identity,
}

const depth = (timestampMs: number, scale = 1): DepthEvidence => ({
  trackId: 2, timestampMs, projectionId: 1,
  distances: [0.2 * scale, 0.3 * scale, 0.35 * scale, 0.4 * scale, 0.12 * scale, 0.13 * scale, 0.14 * scale, 0.32 * scale],
  validMask: 0xff, palmZ: null, visibility: null,
})

function sample(
  trackId: number,
  timestampMs: number,
  anchor: Position2D,
  options: Partial<Pick<SemanticPinchSample, 'phase' | 'pinching' | 'acquired'>> = {},
): SemanticPinchSample {
  return {
    trackId, timestampMs, anchor,
    phase: options.phase ?? 'closed',
    pinching: options.pinching ?? true,
    acquired: options.acquired ?? false,
  }
}

function interaction(
  timestampMs: number,
  events: InteractionEvent[] = [],
  options: { pointer?: Position2D; stale?: boolean; primaryTrackId?: number | null; reason?: InteractionEndReason | null } = {},
): InteractionFrame {
  const pointer = options.pointer ?? center
  const primaryTrackId = options.primaryTrackId === undefined ? 2 : options.primaryTrackId
  return {
    timestampMs,
    primaryTrackId,
    primaryHand: primaryTrackId === null ? null : { trackId: primaryTrackId, handedness: 'Right' },
    pointer: primaryTrackId === null ? null : {
      position: pointer, velocity, active: true, tracked: !options.stale, stale: Boolean(options.stale),
      anchorSource: options.stale ? 'retained' : 'pinch', quality: options.stale ? 'grace' : 'tracked',
    },
    state: primaryTrackId === null ? 'idle' : 'pinching', drag: null,
    events: events.map((event) => ({ ...event, timestampMs })), rawGesture: 'pinch', stableGesture: 'pinch',
    pinchEvidence: { phase: 'closed', normalizedDistance: 0.2 }, lastTransition: null,
    terminationReason: options.reason ?? null,
  }
}

function pinchEvent(type: 'pinchstart' | 'pinchmove', position?: Position2D): InteractionEvent
function pinchEvent(type: 'pinchend', position: Position2D, reason: InteractionEndReason): InteractionEvent
function pinchEvent(type: 'pinchstart' | 'pinchmove' | 'pinchend', position = center, reason?: InteractionEndReason): InteractionEvent {
  return { type, timestampMs: 0, position, velocity, ...(type === 'pinchend' ? { reason: reason! } : {}) } as InteractionEvent
}

function pose(timestampMs: number, quaternion: SpatialQuaternion = identity): SpatialHandPose {
  return { ...anchorPose, trackId: 2, timestampMs, quaternion }
}

function harness() {
  const engine = new SpatialInteractionEngine()
  let timestampMs = 0
  const run = (options: {
    dt?: number
    events?: InteractionEvent[]
    pointer?: Position2D
    stale?: boolean
    primaryTrackId?: number | null
    reason?: InteractionEndReason | null
    samples?: readonly SemanticPinchSample[]
    quaternion?: SpatialQuaternion
    depthScale?: number
  } = {}) => {
    timestampMs += options.dt ?? 16
    return engine.processFrame({
      interactionFrame: interaction(timestampMs, options.events, options),
      anchorPose,
      interactionPose: options.primaryTrackId === null ? null : pose(timestampMs, options.quaternion),
      depthEvidence: options.primaryTrackId === null ? null : depth(timestampMs, options.depthScale),
      pinchSamples: options.samples,
      viewport,
      debugEnabled: true,
    })
  }
  run()
  const grabbed = run({ events: [pinchEvent('pinchstart')] })
  const enter = (secondaryX = 0.55) => run({
    samples: [sample(2, timestampMs + 16, { x: 0.45, y: 0.5 }), sample(3, timestampMs + 16, { x: secondaryX, y: 0.5 }, { acquired: true })],
  })
  const scale = (secondaryX: number, dt = 16, options: { quaternion?: SpatialQuaternion; depthScale?: number } = {}) => run({
    dt, quaternion: options.quaternion, depthScale: options.depthScale,
    samples: [sample(2, timestampMs + dt, { x: 0.45, y: 0.5 }), sample(3, timestampMs + dt, { x: secondaryX, y: 0.5 })],
  })
  return { engine, run, enter, scale, grabbed, now: () => timestampMs }
}

describe('two-hand uniform scaling', () => {
  it('requires a distinct newly acquired valid secondary pinch near the target', () => {
    const h = harness()
    const visibleOnly = h.run({ samples: [
      sample(2, h.now() + 16, { x: 0.45, y: 0.5 }),
      sample(3, h.now() + 16, { x: 0.55, y: 0.5 }, { pinching: false, phase: 'open' }),
    ] })
    expect(visibleOnly.interactionState).toBe('grabbed')
    const alreadyHeld = h.run({ samples: [
      sample(2, h.now() + 16, { x: 0.45, y: 0.5 }),
      sample(3, h.now() + 16, { x: 0.55, y: 0.5 }),
    ] })
    expect(alreadyHeld.interactionState).toBe('grabbed')
    const acquiredFarAway = h.run({ samples: [
      sample(2, h.now() + 16, { x: 0.45, y: 0.5 }),
      sample(3, h.now() + 16, { x: 0.95, y: 0.5 }, { acquired: true }),
    ] })
    expect(acquiredFarAway.interactionState).toBe('grabbed')
    const locked = h.enter()
    expect(locked.interactionState).toBe('two-hand')
    expect(locked.debug.twoHand).toMatchObject({ state: 'locked', primaryTrackId: 2, secondaryTrackId: 3 })
  })

  it('enters without a transform snap and publishes sticky anchors, midpoint, and baseline', () => {
    const h = harness()
    const locked = h.enter()
    expect(locked.transform).toEqual(h.grabbed.transform)
    expect(locked.debug.twoHand.initialDistance).toBeCloseTo(0.1, 12)
    expect(locked.debug.twoHand.currentDistance).toBeCloseTo(0.1, 12)
    expect(locked.debug.twoHand.ratio).toBe(1)
    expect(locked.debug.twoHand.midpoint).toEqual({ x: 0.5, y: 0.5 })
    expect(locked.debug.twoHand.initialScale).toBe(locked.transform!.scale)
  })

  it.each([[0.6, 1.5], [0.5, 0.5]])('maps separation to a %sx target and accounts for exponential smoothing', (secondaryX, ratio) => {
    const h = harness()
    const locked = h.enter()
    const state = h.scale(secondaryX, SPATIAL_INTERACTION_POLICY.scaleSmoothingMs)
    const amount = 1 - Math.exp(-1)
    const target = locked.transform!.scale * ratio
    expect(state.debug.twoHand.ratio).toBeCloseTo(ratio, 12)
    expect(state.debug.twoHand.targetScale).toBeCloseTo(target, 12)
    expect(state.transform!.scale).toBeCloseTo(locked.transform!.scale + (target - locked.transform!.scale) * amount, 12)
  })

  it('scales progressively and monotonically while smoothing small separation jitter', () => {
    const h = harness()
    h.enter()
    let previous = h.grabbed.transform!.scale
    for (const x of [0.56, 0.57, 0.58, 0.59, 0.6]) {
      const state = h.scale(x)
      expect(state.transform!.scale).toBeGreaterThan(previous)
      previous = state.transform!.scale
    }
    for (let i = 0; i < 4; i += 1) previous = h.scale(0.6, 1000).transform!.scale
    const before = previous
    const high = h.scale(0.601)
    const low = h.scale(0.599)
    expect(Math.abs(low.transform!.scale - high.transform!.scale)).toBeLessThan(
      Math.abs(low.debug.twoHand.targetScale! - high.debug.twoHand.targetScale!),
    )
    expect(Math.abs(low.transform!.scale - before)).toBeLessThan(
      Math.abs(low.debug.twoHand.targetScale! - high.debug.twoHand.targetScale!),
    )
  })

  it.each([
    [0.65, 0.46, SPATIAL_INTERACTION_POLICY.minimumScale],
    [0.55, 5, SPATIAL_INTERACTION_POLICY.maximumScale],
  ])('clamps final absolute scale from initial secondary x=%s to x=%s', (initialX, secondaryX, expected) => {
    const h = harness()
    h.enter(initialX)
    let state = h.scale(secondaryX, 5000)
    for (let i = 0; i < 4; i += 1) state = h.scale(secondaryX, 5000)
    expect(state.debug.twoHand.targetScale).toBe(expected)
    expect(state.transform!.scale).toBeCloseTo(expected, 8)
  })

  it('holds XYZ and rotation during two-hand scaling despite primary depth and orientation changes', () => {
    const h = harness()
    const locked = h.enter()
    const scaled = h.scale(0.6, 1000, { quaternion: turned, depthScale: 2 })
    expect(scaled.transform!.position).toEqual(locked.transform!.position)
    expect(scaled.transform!.quaternion).toEqual(locked.transform!.quaternion)
    expect(scaled.transform!.scale).not.toBe(locked.transform!.scale)
    expect(scaled.debug.rotation.holdReason).toBe('two-hand-lock')
  })

  it('returns on secondary release without a jump, rebases XY/depth/rotation, then rotates from the fresh baseline', () => {
    const h = harness()
    h.enter()
    const scaled = h.scale(0.6, 1000, { quaternion: turned, depthScale: 1.4 })
    const released = h.run({ quaternion: turned, depthScale: 1.4, samples: [
      sample(2, h.now() + 16, { x: 0.45, y: 0.5 }),
      sample(3, h.now() + 16, { x: 0.6, y: 0.5 }, { phase: 'open', pinching: false }),
    ] })
    expect(released.interactionState).toBe('grabbed')
    expect(released.transform).toEqual(scaled.transform)
    expect(released.debug.twoHand).toMatchObject({ state: 'transition', transitionReason: 'secondary-released' })
    expect(quaternionAngularDistance(released.debug.rotation.initialHandQuaternion!, turned)).toBeLessThan(1e-12)
    const unchanged = h.run({ quaternion: turned, depthScale: 1.4, events: [pinchEvent('pinchmove')] })
    expect(unchanged.transform!.position.x).toBeCloseTo(released.transform!.position.x, 12)
    expect(unchanged.transform!.position.y).toBeCloseTo(released.transform!.position.y, 12)
    expect(unchanged.transform!.position.z).toBeCloseTo(released.transform!.position.z, 12)
    expect(unchanged.transform!.quaternion).toEqual(released.transform!.quaternion)
    expect(unchanged.transform!.scale).toBe(released.transform!.scale)
    const depthMoved = h.run({ quaternion: turned, depthScale: 2, dt: 1000, events: [pinchEvent('pinchmove')] })
    expect(depthMoved.transform!.position.z).toBeGreaterThan(unchanged.transform!.position.z)
    const nextHand = { x: 0, y: Math.sin(Math.PI / 8), z: 0, w: Math.cos(Math.PI / 8) }
    const rotating = h.run({ quaternion: nextHand })
    expect(quaternionAngularDistance(rotating.transform!.quaternion, released.transform!.quaternion)).toBeGreaterThan(0)
  })

  it('holds ambiguous or stale secondary evidence and exits safely on confirmed secondary loss', () => {
    const h = harness()
    h.enter()
    const scaled = h.scale(0.6, 1000)
    const ambiguous = h.run({ samples: [
      sample(2, h.now() + 16, { x: 0.45, y: 0.5 }),
      sample(3, h.now() + 16, { x: 0.9, y: 0.5 }, { phase: 'ambiguous' }),
    ] })
    expect(ambiguous.transform).toEqual(scaled.transform)
    expect(ambiguous.debug.twoHand).toMatchObject({ state: 'held', holdReason: 'secondary-evidence-held' })
    const stale = h.run({ samples: [
      sample(2, h.now() + 16, { x: 0.45, y: 0.5 }),
      sample(3, h.now(), { x: 0.9, y: 0.5 }),
    ] })
    expect(stale.transform).toEqual(scaled.transform)
    const lost = h.run({ samples: [sample(2, h.now() + 16, { x: 0.45, y: 0.5 })] })
    expect(lost.interactionState).toBe('grabbed')
    expect(lost.transform).toEqual(scaled.transform)
    expect(lost.debug.twoHand.transitionReason).toBe('secondary-tracking-lost')
  })

  it('goes free on primary-first release without promoting secondary and preserves the final scale', () => {
    const h = harness()
    h.enter()
    const scaled = h.scale(0.6, 1000)
    const released = h.run({
      events: [pinchEvent('pinchend', center, 'released')],
      samples: [sample(3, h.now() + 16, { x: 0.6, y: 0.5 })],
    })
    expect(released.mode).toBe('free')
    expect(released.transform).toEqual(scaled.transform)
    expect(released.debug.twoHand.transitionReason).toBe('primary-release-free')
    expect(released.events).toContainEqual(expect.objectContaining({ type: 'grabend', trackId: 2 }))
  })

  it('uses the existing terminal cancellation when primary or both hands are lost', () => {
    const h = harness()
    h.enter()
    const held = h.run({ stale: true, samples: [
      sample(2, h.now() + 16, { x: 0.45, y: 0.5 }), sample(3, h.now() + 16, { x: 0.55, y: 0.5 }),
    ] })
    expect(held.interactionState).toBe('two-hand')
    const cancelled = h.run({
      primaryTrackId: null, reason: 'tracking_lost',
      events: [pinchEvent('pinchend', center, 'tracking_lost')], samples: [],
    })
    expect(cancelled.mode).toBe('free')
    expect(cancelled.events).toContainEqual(expect.objectContaining({ type: 'grabcancel', reason: 'tracking_lost' }))
  })

  it('persists scale through free/re-grab and starts a new two-hand baseline from that scale', () => {
    const h = harness()
    h.enter()
    const scaled = h.scale(0.6, 1000)
    h.run({ events: [pinchEvent('pinchend', center, 'released')] })
    h.run()
    const regrabbed = h.run({ events: [pinchEvent('pinchstart')] })
    expect(regrabbed.transform!.scale).toBe(scaled.transform!.scale)
    const relocked = h.run({ samples: [
      sample(2, h.now() + 16, { x: 0.45, y: 0.5 }),
      sample(4, h.now() + 16, { x: 0.55, y: 0.5 }, { acquired: true }),
    ] })
    expect(relocked.debug.twoHand.initialScale).toBeCloseTo(scaled.transform!.scale, 12)
  })

  it('keeps target hit testing scale-aware with an ergonomic minimum radius', () => {
    const h = harness()
    h.enter()
    let tiny = h.scale(0.45001, 5000)
    for (let i = 0; i < 4; i += 1) tiny = h.scale(0.45001, 5000)
    const transform = tiny.transform!
    const distance = HOLOGRAM_CAMERA.position.z - transform.position.z
    const halfHeight = distance * Math.tan(HOLOGRAM_CAMERA.verticalFovDegrees * Math.PI / 360)
    const minimumPointerOffset = SPATIAL_INTERACTION_POLICY.minimumTargetRadius / (2 * halfHeight) * 0.9
    const minimumRay = perspectiveCameraRay({ x: 0.5 + minimumPointerOffset, y: 0.5 }, viewport,
      HOLOGRAM_CAMERA.position, HOLOGRAM_CAMERA.verticalFovDegrees)
    expect(h.engine.registry.hit('palm-hologram', minimumRay, 'enter')).not.toBeNull()

    const grown = h.scale(5, 5000)
    const scaledRadius = grown.transform!.scale * SPATIAL_INTERACTION_POLICY.targetRadiusScale
    const scaledOffset = scaledRadius / (2 * halfHeight) * 0.9
    const scaledRay = perspectiveCameraRay({ x: 0.5 + scaledOffset, y: 0.5 }, viewport,
      HOLOGRAM_CAMERA.position, HOLOGRAM_CAMERA.verticalFovDegrees)
    expect(h.engine.registry.hit('palm-hologram', scaledRay, 'enter')).not.toBeNull()
  })
})
