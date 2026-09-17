import { describe, expect, it } from 'vitest'
import type { InteractionEvent, InteractionFrame, Position2D } from '../../../types/interaction'
import type { SpatialHandPose, SpatialQuaternion } from '../../../types/spatial'
import type { SemanticPinchSample } from '../../../types/spatialInteraction'
import { quaternionAngularDistance } from '../../spatial/math'
import { SpatialInteractionEngine } from '../SpatialInteractionEngine'
import type { DepthEvidence } from '../depth'
import { worldPointToNdc } from '../rayMath'
import { HOLOGRAM_CAMERA } from '../camera'

const viewport = { width: 1000, height: 1000 }
const center = { x: 0.5, y: 0.5 }
const velocity = { x: 0, y: 0, magnitude: 0 }
const identity = { x: 0, y: 0, z: 0, w: 1 }
const turn = (radians: number): SpatialQuaternion => ({ x: 0, y: Math.sin(radians / 2), z: 0, w: Math.cos(radians / 2) })

function handPose(timestampMs: number, anchorX = 0, quaternion = identity): SpatialHandPose {
  return {
    timestampMs, trackId: 2, handedness: 'Right', confidence: 1,
    center, anchor: { x: anchorX, y: 0, z: 0 }, scale: 0.2,
    normal: { x: 0, y: 0, z: 1 }, quaternion,
    basis: { x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, z: { x: 0, y: 0, z: 1 } },
  }
}

function depth(timestampMs: number, scale = 1): DepthEvidence {
  return {
    trackId: 2, timestampMs, projectionId: 1,
    distances: [0.2 * scale, 0.3 * scale, 0.35 * scale, 0.4 * scale, 0.12 * scale, 0.13 * scale, 0.14 * scale, 0.32 * scale],
    validMask: 0xff, palmZ: null, visibility: null,
  }
}

function pinch(type: 'pinchstart' | 'pinchmove' | 'pinchend', position: Position2D, reason = 'released'): InteractionEvent {
  return { type, timestampMs: 0, position, velocity, ...(type === 'pinchend' ? { reason } : {}) } as InteractionEvent
}

function frame(timestampMs: number, pointer: Position2D, events: InteractionEvent[] = []): InteractionFrame {
  return {
    timestampMs, primaryTrackId: 2, primaryHand: { trackId: 2, handedness: 'Right' },
    pointer: { position: pointer, velocity, active: true, tracked: true, stale: false, anchorSource: 'pinch', quality: 'tracked' },
    state: 'pinching', drag: null, events: events.map((event) => ({ ...event, timestampMs })),
    rawGesture: 'pinch', stableGesture: 'pinch', pinchEvidence: { phase: 'closed', normalizedDistance: 0.2 },
    lastTransition: null, terminationReason: null,
  }
}

function sample(trackId: number, timestampMs: number, x: number, acquired = false): SemanticPinchSample {
  return { trackId, timestampMs, anchor: { x, y: 0.5 }, phase: 'closed', pinching: true, acquired }
}

function harness() {
  const engine = new SpatialInteractionEngine()
  let now = 0
  const run = (options: {
    pointer?: Position2D
    events?: InteractionEvent[]
    anchorX?: number
    quaternion?: SpatialQuaternion
    samples?: SemanticPinchSample[]
    depthScale?: number
    dt?: number
  } = {}) => {
    now += options.dt ?? 16
    const pointer = options.pointer ?? center
    return engine.processFrame({
      interactionFrame: frame(now, pointer, options.events),
      anchorPose: handPose(now, options.anchorX),
      interactionPose: handPose(now, options.anchorX, options.quaternion),
      depthEvidence: depth(now, options.depthScale),
      pinchSamples: options.samples,
      viewport,
      debugEnabled: true,
    })
  }
  return { engine, run, now: () => now }
}

function pointerFor(position: { x: number; y: number; z: number }): Position2D {
  const ndc = worldPointToNdc(position, viewport, HOLOGRAM_CAMERA.position, HOLOGRAM_CAMERA.verticalFovDegrees)
  return { x: (ndc.x + 1) / 2, y: (1 - ndc.y) / 2 }
}

describe('workspace manipulation isolation', () => {
  const expectCleanWorkspace = (state: ReturnType<SpatialInteractionEngine['reset']>) => {
    expect(state.workspace).toMatchObject({
      selectedObjectId: 'core', pendingMaterializationObjectId: 'core', hoveredObjectId: null, grabbedObjectId: null,
    })
    expect(state.workspace.objects.every((object) => !object.visible && object.mode === 'hidden' && object.transform === null)).toBe(true)
    expect(state).toMatchObject({
      hovered: false, grabbed: false, transform: null, cursorState: 'normal',
      debug: {
        grabOffset: null, depthRatio: 1,
        rotation: { initialHandQuaternion: null },
        twoHand: { secondaryTrackId: null, initialScale: null },
      },
    })
  }

  it('completes the official CORE materialize, target, grab, move, and place path', () => {
    const h = harness()
    const materialized = h.run()
    expect(materialized.workspace.objects.find(({ id }) => id === 'core')).toMatchObject({ visible: true, mode: 'palm-anchored' })
    expect(h.run({ pointer: center }).hoveredObjectId).toBe('core')
    expect(h.run({ pointer: center, events: [pinch('pinchstart', center)] }).grabbedObjectId).toBe('core')
    const moved = h.run({ pointer: { x: 0.6, y: 0.5 }, events: [pinch('pinchmove', { x: 0.6, y: 0.5 })] })
    const released = h.run({ pointer: { x: 0.6, y: 0.5 }, events: [pinch('pinchend', { x: 0.6, y: 0.5 })] })
    expect(released.workspace.objects.find(({ id }) => id === 'core')).toMatchObject({ mode: 'free', transform: moved.transform })
  })

  it('preserves a hidden transform across valid anchors until explicit rematerialization', () => {
    const h = harness()
    h.run({ anchorX: -0.4 })
    const stored = structuredClone(h.engine.workspace.getObject('core').transform)

    h.engine.hideSelected()
    h.run({ anchorX: 0.3 })
    h.run({ anchorX: 0.7 })

    expect(h.engine.workspace.getObject('core')).toMatchObject({
      visible: false,
      mode: 'hidden',
      transform: stored,
    })

    h.engine.selectForMaterialization('core')
    h.run({ anchorX: 0.7 })
    const rematerialized = h.engine.workspace.getObject('core')
    expect(rematerialized).toMatchObject({ visible: true, mode: 'palm-anchored' })
    expect(rematerialized.transform).not.toEqual(stored)
  })

  it('L–P grabs, moves, releases, persists, and re-grabs cube without changing core or orb', () => {
    const h = harness()
    h.run()
    const core = h.engine.workspace.getObject('core')
    h.engine.workspace.materialize('orb', { position: { x: -1.4, y: 0, z: 0.25 }, quaternion: identity, scale: 0.8 })
    h.engine.selectForMaterialization('cube')
    h.run({ anchorX: 0.6, pointer: { x: 0.8, y: 0.5 } })
    const orb = h.engine.workspace.getObject('orb')
    const grabbed = h.run({ anchorX: 0.6, pointer: { x: 0.8, y: 0.5 }, events: [pinch('pinchstart', { x: 0.8, y: 0.5 })] })
    expect(grabbed.grabbedObjectId).toBe('cube')
    const moved = h.run({ pointer: { x: 0.9, y: 0.5 }, events: [pinch('pinchmove', { x: 0.9, y: 0.5 })] })
    expect(moved.workspace.objects.find(({ id }) => id === 'cube')?.transform).not.toEqual(grabbed.transform)
    expect(h.engine.workspace.getObject('core').transform).toEqual(core.transform)
    expect(h.engine.workspace.getObject('orb').transform).toEqual(orb.transform)
    const released = h.run({ pointer: { x: 0.9, y: 0.5 }, events: [pinch('pinchend', { x: 0.9, y: 0.5 })] })
    const persisted = h.engine.workspace.getObject('cube').transform
    expect(released.grabbedObjectId).toBeNull()
    h.run({ pointer: { x: 0.9, y: 0.5 } })
    const regrabbed = h.run({ pointer: { x: 0.9, y: 0.5 }, events: [pinch('pinchstart', { x: 0.9, y: 0.5 })] })
    expect(regrabbed.grabbedObjectId).toBe('cube')
    expect(regrabbed.transform).toEqual(persisted)
  })

  it('Q/R preserves cube quaternion through orb manipulation and starts cube relative rotation from persistence', () => {
    const h = harness()
    h.run()
    h.engine.selectForMaterialization('cube')
    h.run({ anchorX: 0.6, pointer: { x: 0.8, y: 0.5 } })
    h.run({ anchorX: 0.6, pointer: { x: 0.8, y: 0.5 }, events: [pinch('pinchstart', { x: 0.8, y: 0.5 })], quaternion: identity })
    const rotatedCube = h.run({ quaternion: turn(0.5) })
    h.run({ pointer: { x: 0.8, y: 0.5 }, events: [pinch('pinchend', { x: 0.8, y: 0.5 })], quaternion: turn(0.5) })
    const cubeQuaternion = rotatedCube.transform!.quaternion
    h.engine.selectForMaterialization('orb')
    h.run({ anchorX: -0.6, pointer: { x: 0.2, y: 0.5 } })
    h.run({ pointer: { x: 0.2, y: 0.5 }, events: [pinch('pinchstart', { x: 0.2, y: 0.5 })] })
    h.run({ pointer: { x: 0.2, y: 0.5 }, quaternion: turn(-0.4) })
    h.run({ pointer: { x: 0.2, y: 0.5 }, events: [pinch('pinchend', { x: 0.2, y: 0.5 })] })
    expect(h.engine.workspace.getObject('cube').transform?.quaternion).toEqual(cubeQuaternion)
    const cubePointer = pointerFor(h.engine.workspace.getObject('cube').transform!.position)
    h.run({ pointer: cubePointer })
    h.run({ pointer: cubePointer })
    const regrabbed = h.run({ pointer: cubePointer, events: [pinch('pinchstart', cubePointer)], quaternion: turn(0.9) })
    expect(regrabbed.grabbedObjectId).toBe('cube')
    expect(regrabbed.transform?.quaternion).toEqual(cubeQuaternion)
    const relative = h.run({ pointer: cubePointer, quaternion: turn(1.1) })
    expect(quaternionAngularDistance(relative.transform!.quaternion, cubeQuaternion)).toBeGreaterThan(0)
  })

  it('S–U two-hand scales only cube and persists its scale through release and re-grab', () => {
    const h = harness()
    h.run()
    h.engine.workspace.materialize('orb', { position: { x: -1.5, y: 0, z: 0 }, quaternion: identity, scale: 0.7 })
    h.engine.selectForMaterialization('cube')
    h.run({ anchorX: 0.6, pointer: { x: 0.8, y: 0.5 } })
    const coreScale = h.engine.workspace.getObject('core').transform!.scale
    const orbScale = h.engine.workspace.getObject('orb').transform!.scale
    h.run({ anchorX: 0.6, pointer: { x: 0.8, y: 0.5 }, events: [pinch('pinchstart', { x: 0.8, y: 0.5 })] })
    let timestamp = h.now() + 16
    h.run({ pointer: { x: 0.8, y: 0.5 }, samples: [sample(2, timestamp, 0.7), sample(3, timestamp, 0.8, true)] })
    timestamp = h.now() + 1000
    const scaled = h.run({ dt: 1000, pointer: { x: 0.8, y: 0.5 }, samples: [sample(2, timestamp, 0.7), sample(3, timestamp, 1)] })
    const cubeScale = scaled.transform!.scale
    expect(cubeScale).not.toBe(coreScale)
    expect(h.engine.workspace.getObject('core').transform!.scale).toBe(coreScale)
    expect(h.engine.workspace.getObject('orb').transform!.scale).toBe(orbScale)
    h.run({ pointer: { x: 0.8, y: 0.5 }, events: [pinch('pinchend', { x: 0.8, y: 0.5 })] })
    h.run({ pointer: { x: 0.8, y: 0.5 } })
    const regrabbed = h.run({ pointer: { x: 0.8, y: 0.5 }, events: [pinch('pinchstart', { x: 0.8, y: 0.5 })] })
    expect(regrabbed.transform!.scale).toBe(cubeScale)
  })

  it('V/W keeps sequential object transforms independent and creates fresh depth/rotation/two-hand baselines', () => {
    const h = harness()
    h.run()
    const coreTransform = h.engine.workspace.getObject('core').transform
    for (const [id, anchorX, pointerX] of [['cube', 0.6, 0.8], ['orb', -0.6, 0.2]] as const) {
      h.engine.selectForMaterialization(id)
      h.run({ anchorX, pointer: { x: pointerX, y: 0.5 } })
      const grabbed = h.run({ anchorX, pointer: { x: pointerX, y: 0.5 }, events: [pinch('pinchstart', { x: pointerX, y: 0.5 })] })
      expect(grabbed.debug.depthRatio).toBe(1)
      expect(grabbed.debug.twoHand.initialScale).toBeNull()
      expect(grabbed.debug.rotation.initialHandQuaternion).toEqual(identity)
      h.run({ anchorX, pointer: { x: pointerX, y: 0.5 }, events: [pinch('pinchend', { x: pointerX, y: 0.5 })] })
    }
    expect(h.engine.workspace.getObject('core').transform).toEqual(coreTransform)
    expect(h.engine.workspace.getObjects().filter(({ visible }) => visible)).toHaveLength(3)
  })

  it('reset during free clears every workspace object and queues only CORE', () => {
    const h = harness()
    h.run()
    h.engine.workspace.materialize('orb', { position: { x: -1, y: 0, z: 0 }, quaternion: identity, scale: 0.8 })
    const corePointer = pointerFor(h.engine.workspace.getObject('core').transform!.position)
    h.run({ pointer: corePointer, events: [pinch('pinchstart', corePointer)] })
    h.run({ pointer: corePointer, events: [pinch('pinchend', corePointer)] })
    expectCleanWorkspace(h.engine.reset(h.now() + 1))
  })

  it('reset during one-hand grab clears capture, transforms, hover, and depth/rotation state', () => {
    const h = harness()
    h.run()
    h.run({ pointer: center, events: [pinch('pinchstart', center)] })
    h.run({ pointer: { x: 0.6, y: 0.5 }, events: [pinch('pinchmove', { x: 0.6, y: 0.5 })], quaternion: turn(0.4), depthScale: 1.2 })
    expectCleanWorkspace(h.engine.reset(h.now() + 1))
  })

  it('reset during two-hand resize clears secondary ownership and queues only CORE', () => {
    const h = harness()
    h.run()
    h.run({ pointer: center, events: [pinch('pinchstart', center)] })
    const timestamp = h.now() + 16
    const twoHand = h.run({ samples: [sample(2, timestamp, 0.45), sample(3, timestamp, 0.55, true)] })
    expect(twoHand.interactionState).toBe('two-hand')
    expectCleanWorkspace(h.engine.reset(h.now() + 1))
  })

  it('tracking loss releases only the captured object and preserves unrelated workspace transforms', () => {
    const h = harness()
    h.run()
    const orbTransform = { position: { x: -1.4, y: 0, z: 0.25 }, quaternion: identity, scale: 0.8 }
    h.engine.workspace.materialize('orb', orbTransform)
    h.engine.selectForMaterialization('cube')
    h.run({ anchorX: 0.6, pointer: { x: 0.8, y: 0.5 } })
    expect(h.run({ anchorX: 0.6, pointer: { x: 0.8, y: 0.5 }, events: [pinch('pinchstart', { x: 0.8, y: 0.5 })] }).grabbedObjectId).toBe('cube')
    const cancelled = h.run({ pointer: { x: 0.8, y: 0.5 }, events: [pinch('pinchend', { x: 0.8, y: 0.5 }, 'tracking_lost')] })
    expect(cancelled.workspace.objects.find(({ id }) => id === 'cube')?.mode).toBe('free')
    expect(cancelled.workspace.objects.find(({ id }) => id === 'orb')?.transform).toEqual(orbTransform)
    const recovered = h.run({ pointer: { x: 0.8, y: 0.5 } })
    expect(recovered.workspace.objects.find(({ id }) => id === 'orb')?.transform).toEqual(orbTransform)
  })
})
