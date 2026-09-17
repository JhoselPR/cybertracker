import type { Position2D } from '../../types/interaction'
import type { SpatialHandPose, SpatialQuaternion, SpatialVector2, SpatialVector3 } from '../../types/spatial'
import type {
  HologramSemanticState,
  SemanticPinchSample,
  SpatialInteractionEvent,
  SpatialInteractionInputs,
  SpatialRay,
  SpatialTransform,
  TwoHandDebug,
} from '../../types/spatialInteraction'
import { ndcToPerspectivePlane } from '../coordinates'
import { SPATIAL_POSE_POLICY } from '../spatial'
import { HOLOGRAM_CAMERA, PALM_HOLOGRAM_TARGET_ID, SPATIAL_INTERACTION_POLICY } from './camera'
import { normalizedPointerToNdc, perspectiveCameraRay, unprojectNdcAtDepth, worldPointToNdc } from './rayMath'
import { SpatialTargetRegistry } from './SpatialTargetRegistry'
import { DEPTH_CONFIG, DepthEstimator, type DepthEstimate } from './depth'
import { emptyRotationDebug, GrabRotation } from './rotation'

interface GrabCapture {
  primaryTrackId: number
  initialDistance: number
  offsetNdc: SpatialVector2
  rotation: GrabRotation
  scale: number
  startedAtMs: number
  secondaryTrackId: number | null
  initialPrimaryAnchor: Position2D | null
  initialSecondaryAnchor: Position2D | null
  initialPinchDistance: number | null
  initialObjectPosition: SpatialVector3 | null
  initialObjectQuaternion: SpatialQuaternion | null
  initialObjectScale: number | null
  midpoint: Position2D | null
  twoHandStartedAtMs: number | null
  currentPinchDistance: number | null
  scaleRatio: number
  targetScale: number | null
  twoHandHoldReason: string | null
  twoHandTransitionReason: string | null
}

type CurrentPinchSample = SemanticPinchSample & { anchor: Position2D }

const copyTransform = (transform: SpatialTransform): SpatialTransform => ({
  position: { ...transform.position },
  quaternion: { ...transform.quaternion },
  scale: transform.scale,
})

export const emptyTwoHandDebug = (): TwoHandDebug => ({
  state: 'inactive',
  primaryTrackId: null,
  secondaryTrackId: null,
  primaryAnchor: null,
  secondaryAnchor: null,
  initialDistance: null,
  currentDistance: null,
  ratio: 1,
  initialScale: null,
  targetScale: null,
  appliedScale: null,
  midpoint: null,
  holdReason: null,
  transitionReason: null,
})

export function createInitialHologramState(timestampMs = 0): HologramSemanticState {
  const depth: DepthEstimate = {
    timestampMs, rawPalmScale: 1, baselinePalmScale: 1, scaleRatio: 1, filteredScaleRatio: 1,
    relativeDepth: 1, velocity: 0, trackingValid: false,
  }
  return {
    targetId: PALM_HOLOGRAM_TARGET_ID,
    timestampMs,
    mode: 'palm-anchored',
    interactionState: 'idle',
    transform: null,
    anchorTrackId: null,
    interactionTrackId: null,
    hovered: false,
    grabbed: false,
    visible: false,
    opacity: 1,
    cursorState: 'normal',
    events: [],
    debug: {
      targetId: null, ray: null, grabOffset: null, depthRatio: 1, grabDurationMs: 0, lastEvent: null,
      depth, rotation: emptyRotationDebug(), twoHand: emptyTwoHandDebug(),
    },
  }
}

export class SpatialInteractionEngine {
  readonly registry: SpatialTargetRegistry
  private state = createInitialHologramState()
  private hoveredId: string | null = null
  private capture: GrabCapture | null = null
  private readonly depthEstimator: DepthEstimator

  constructor(registry = new SpatialTargetRegistry(), depthEstimator = new DepthEstimator({ debugEnabled: import.meta.env.DEV })) {
    this.registry = registry
    this.depthEstimator = depthEstimator
    this.registry.register({
      id: PALM_HOLOGRAM_TARGET_ID,
      enabled: false,
      center: { x: 0, y: 0, z: 0 },
      enterRadius: 0.2,
      exitRadius: 0.24,
    })
  }

  processFrame(inputs: SpatialInteractionInputs): HologramSemanticState {
    const { interactionFrame, anchorPose, depthEvidence, viewport, debugEnabled } = inputs
    this.depthEstimator.setDebugEnabled(debugEnabled)
    const events: SpatialInteractionEvent[] = []
    let transform = this.state.transform ? copyTransform(this.state.transform) : null
    let mode = this.state.mode
    let ray: SpatialRay | null = null
    let rotationDebug = { ...emptyRotationDebug(), objectQuaternion: transform?.quaternion ?? null }
    let twoHandDebug = emptyTwoHandDebug()

    if (mode === 'palm-anchored' && anchorPose) transform = this.anchoredTransform(anchorPose, viewport)
    if (transform) this.syncTarget(transform)

    const pointer = interactionFrame.pointer
    const semanticPointer = pointer?.position ?? interactionFrame.events.at(-1)?.position ?? null
    if (semanticPointer) ray = perspectiveCameraRay(semanticPointer, viewport, HOLOGRAM_CAMERA.position, HOLOGRAM_CAMERA.verticalFovDegrees)

    if (mode !== 'grabbed') this.updateHover(ray, transform, interactionFrame, events)

    const pinchStart = interactionFrame.events.find((event) => event.type === 'pinchstart')
    if (mode !== 'grabbed' && !pinchStart) this.depthEstimator.observe(depthEvidence, interactionFrame.timestampMs)
    if (this.hoveredId && transform && pinchStart && interactionFrame.primaryTrackId !== null
      && depthEvidence?.trackId === interactionFrame.primaryTrackId) {
      const pointerNdc = normalizedPointerToNdc(pinchStart.position)
      const objectNdc = worldPointToNdc(transform.position, viewport, HOLOGRAM_CAMERA.position, HOLOGRAM_CAMERA.verticalFovDegrees)
      this.capture = {
        primaryTrackId: interactionFrame.primaryTrackId,
        initialDistance: HOLOGRAM_CAMERA.position.z - transform.position.z,
        offsetNdc: { x: objectNdc.x - pointerNdc.x, y: objectNdc.y - pointerNdc.y },
        rotation: new GrabRotation(),
        scale: transform.scale,
        startedAtMs: interactionFrame.timestampMs,
        secondaryTrackId: null,
        initialPrimaryAnchor: null,
        initialSecondaryAnchor: null,
        initialPinchDistance: null,
        initialObjectPosition: null,
        initialObjectQuaternion: null,
        initialObjectScale: null,
        midpoint: null,
        twoHandStartedAtMs: null,
        currentPinchDistance: null,
        scaleRatio: 1,
        targetScale: null,
        twoHandHoldReason: null,
        twoHandTransitionReason: null,
      }
      this.depthEstimator.beginGrab(depthEvidence.trackId, interactionFrame.timestampMs, depthEvidence.projectionId)
      mode = 'grabbed'
      events.push(this.event('grabstart', transform, interactionFrame, ray))
    }

    if (mode === 'grabbed' && this.capture && transform) {
      const previousWorldZ = transform.position.z
      const dt = Math.max(0, (interactionFrame.timestampMs - this.state.timestampMs) / 1000)
      const terminal = interactionFrame.events.find((event) => (
        event.type === 'pinchend' || event.type === 'dragend'
      ))
      if (terminal) {
        const reason = terminal.reason
        twoHandDebug = this.capture.twoHandStartedAtMs === null ? emptyTwoHandDebug() : {
          ...this.twoHandDebug(this.capture, transform, inputs.pinchSamples ?? []),
          state: 'transition',
          transitionReason: 'primary-release-free',
        }
        events.push(reason === 'released'
          ? this.event('grabend', transform, interactionFrame, ray)
          : { ...this.event('grabcancel', transform, interactionFrame, ray), type: 'grabcancel', reason })
        mode = 'free'
        this.capture = null
        rotationDebug = { ...emptyRotationDebug(), objectQuaternion: transform.quaternion }
        this.depthEstimator.endGrab()
        this.updateHover(reason === 'released' ? ray : null, transform, interactionFrame, events)
      } else {
        const pinchSamples = inputs.pinchSamples ?? []
        this.capture.twoHandTransitionReason = null
        if (this.capture.twoHandStartedAtMs !== null) {
          const primary = this.sampleFor(pinchSamples, this.capture.primaryTrackId)
          const secondary = this.sampleFor(pinchSamples, this.capture.secondaryTrackId!)
          const primaryCurrent = this.currentSample(primary, interactionFrame.timestampMs)
          const secondaryCurrent = this.currentSample(secondary, interactionFrame.timestampMs)
          if (pointer?.stale || pointer?.tracked === false || !primaryCurrent) {
            this.capture.twoHandHoldReason = 'primary-evidence-held'
          } else if (!secondary) {
            rotationDebug = this.endTwoHand(transform, inputs, 'secondary-tracking-lost')
          } else if (!secondaryCurrent || secondary.phase === 'ambiguous' || secondary.phase === 'unavailable') {
            this.capture.twoHandHoldReason = 'secondary-evidence-held'
          } else if (secondary.phase === 'open' || !secondary.pinching) {
            rotationDebug = this.endTwoHand(transform, inputs, 'secondary-released')
          } else if (primary.anchor && secondary.anchor) {
            const distance = this.pinchDistance(primary.anchor, secondary.anchor, viewport)
            if (distance >= SPATIAL_INTERACTION_POLICY.minimumTwoHandDistance) {
              this.capture.currentPinchDistance = distance
              this.capture.scaleRatio = distance / this.capture.initialPinchDistance!
              this.capture.targetScale = Math.max(SPATIAL_INTERACTION_POLICY.minimumScale,
                Math.min(SPATIAL_INTERACTION_POLICY.maximumScale,
                  this.capture.initialObjectScale! * this.capture.scaleRatio))
              this.capture.midpoint = {
                x: (primary.anchor.x + secondary.anchor.x) / 2,
                y: (primary.anchor.y + secondary.anchor.y) / 2,
              }
              this.capture.twoHandHoldReason = null
              const amount = 1 - Math.exp(-(dt * 1000) / SPATIAL_INTERACTION_POLICY.scaleSmoothingMs)
              transform.scale += (this.capture.targetScale - transform.scale) * amount
              transform.position = { ...this.capture.initialObjectPosition! }
              transform.quaternion = { ...this.capture.initialObjectQuaternion! }
              this.syncTarget(transform)
            } else {
              this.capture.twoHandHoldReason = 'degenerate-distance'
            }
          }
          if (this.capture.twoHandStartedAtMs !== null) {
            this.depthEstimator.observe(depthEvidence?.trackId === this.capture.primaryTrackId ? depthEvidence : null,
              interactionFrame.timestampMs)
            rotationDebug = {
              ...emptyRotationDebug(), objectQuaternion: transform.quaternion,
              appliedObjectRotation: transform.quaternion, holdReason: 'two-hand-lock', inputEvents: interactionFrame.events.map(({ type }) => type),
            }
          }
        } else {
          const entered = this.beginTwoHand(transform, inputs)
          if (entered) {
            rotationDebug = {
              ...emptyRotationDebug(), objectQuaternion: transform.quaternion,
              appliedObjectRotation: transform.quaternion, holdReason: 'two-hand-lock', inputEvents: interactionFrame.events.map(({ type }) => type),
            }
          } else {
            if (!pinchStart) this.depthEstimator.observe(pointer?.stale ? null : depthEvidence, interactionFrame.timestampMs)
            const move = interactionFrame.events.find((event) => event.type === 'pinchmove' || event.type === 'dragmove')
            const hand = inputs.interactionPose
            const invalidOrientation = Boolean(hand && (hand.trackId !== this.capture.primaryTrackId
              || hand.timestampMs !== interactionFrame.timestampMs))
              || interactionFrame.primaryTrackId !== this.capture.primaryTrackId || Boolean(pointer?.stale) || pointer?.tracked === false
            const holdReason = hand && hand.trackId !== this.capture.primaryTrackId ? 'wrong-pose-track'
              : hand && hand.timestampMs !== interactionFrame.timestampMs ? 'stale-pose-timestamp'
                : interactionFrame.primaryTrackId !== this.capture.primaryTrackId ? 'wrong-primary-track'
                  : pointer?.stale ? 'stale-pointer'
                    : pointer?.tracked === false ? 'untracked-pointer'
                      : !hand ? 'missing-orientation' : null
            const rotation = this.capture.rotation.update(transform.quaternion,
              hand?.quaternion ?? null,
              interactionFrame.timestampMs - this.state.timestampMs, invalidOrientation, holdReason)
            transform.quaternion = rotation.quaternion
            rotationDebug = rotation.debug
            if (move && depthEvidence?.trackId === this.capture.primaryTrackId && !pointer?.stale) {
              const estimate = this.depthEstimator.current()
              const depthRatio = estimate.filteredScaleRatio
              const depthDelta = Math.log(depthRatio)
              const requestedDistance = Math.max(SPATIAL_INTERACTION_POLICY.minimumCameraDistance,
                Math.min(SPATIAL_INTERACTION_POLICY.maximumCameraDistance,
                  this.capture.initialDistance - depthDelta * DEPTH_CONFIG.depthSensitivity))
              const currentDistance = HOLOGRAM_CAMERA.position.z - transform.position.z
              const maximumDistanceStep = DEPTH_CONFIG.maximumWorldZVelocity * dt
              const distance = !estimate.trackingValid ? currentDistance : currentDistance
                + Math.max(-maximumDistanceStep, Math.min(maximumDistanceStep, requestedDistance - currentDistance))
              const pointerNdc = normalizedPointerToNdc(move.position)
              const centerNdc = { x: pointerNdc.x + this.capture.offsetNdc.x, y: pointerNdc.y + this.capture.offsetNdc.y }
              transform = {
                position: unprojectNdcAtDepth(centerNdc, distance, viewport, HOLOGRAM_CAMERA.position, HOLOGRAM_CAMERA.verticalFovDegrees),
                quaternion: { ...transform.quaternion },
                scale: this.capture.scale,
              }
              this.syncTarget(transform)
              events.push({ ...this.event('grabmove', transform, interactionFrame, ray), type: 'grabmove', depthRatio })
            }
            this.depthEstimator.recordWorldZ(interactionFrame.timestampMs, transform.position.z,
              dt > 0 ? (transform.position.z - previousWorldZ) / dt : 0)
          }
        }
        twoHandDebug = this.twoHandDebug(this.capture, transform, pinchSamples)
      }
    }

    const grabbed = mode === 'grabbed'
    const hovered = !grabbed && this.hoveredId === PALM_HOLOGRAM_TARGET_ID
    const lastEvent = events.at(-1)?.type ?? this.state.debug.lastEvent
    const depthEstimate = this.depthEstimator.current()
    const depthRatio = events.find((event) => event.type === 'grabmove')?.depthRatio ?? (grabbed ? this.state.debug.depthRatio : 1)
    this.state = {
      targetId: PALM_HOLOGRAM_TARGET_ID,
      timestampMs: interactionFrame.timestampMs,
      mode,
      interactionState: grabbed && this.capture?.twoHandStartedAtMs !== null ? 'two-hand' : grabbed ? 'grabbed' : hovered ? 'hovering' : 'idle',
      transform,
      anchorTrackId: anchorPose?.trackId ?? null,
      interactionTrackId: interactionFrame.primaryTrackId,
      hovered,
      grabbed,
      visible: Boolean(transform),
      opacity: transform ? 1 : 0,
      cursorState: grabbed ? 'spatial-grabbed' : hovered ? 'spatial-hover' : 'normal',
      events,
      debug: {
        targetId: transform ? PALM_HOLOGRAM_TARGET_ID : null,
        ray,
        grabOffset: this.capture ? { ...this.capture.offsetNdc } : null,
        depthRatio,
        grabDurationMs: this.capture ? interactionFrame.timestampMs - this.capture.startedAtMs : 0,
        lastEvent,
        depth: depthEstimate,
        rotation: { ...rotationDebug, objectQuaternion: transform?.quaternion ?? null,
          appliedObjectRotation: transform?.quaternion ?? null,
          inputEvents: interactionFrame.events.map((event) => event.type) },
        twoHand: twoHandDebug,
      },
    }
    return structuredClone(this.state)
  }

  reset(timestampMs = 0): HologramSemanticState {
    this.capture = null
    this.hoveredId = null
    this.depthEstimator.reset()
    this.state = createInitialHologramState(timestampMs)
    this.registry.update(PALM_HOLOGRAM_TARGET_ID, { enabled: false })
    return structuredClone(this.state)
  }

  dispose(): void {
    this.registry.dispose()
    this.capture = null
    this.hoveredId = null
    this.depthEstimator.reset()
  }

  exportDepthTraceJSON(): string | null {
    return this.depthEstimator.exportTraceJSON()
  }

  private anchoredTransform(pose: SpatialHandPose, viewport: { width: number; height: number }): SpatialTransform {
    const position = ndcToPerspectivePlane(
      pose.anchor,
      viewport.width,
      viewport.height,
      HOLOGRAM_CAMERA.position.z,
      HOLOGRAM_CAMERA.verticalFovDegrees,
    )
    const visibleHeight = 2 * HOLOGRAM_CAMERA.position.z
      * Math.tan((HOLOGRAM_CAMERA.verticalFovDegrees * Math.PI) / 360)
    const scale = pose.scale * visibleHeight
    position.x += pose.normal.x * scale * SPATIAL_POSE_POLICY.hoverScaleRatio
    position.y += pose.normal.y * scale * SPATIAL_POSE_POLICY.hoverScaleRatio
    position.z += pose.normal.z * scale * SPATIAL_POSE_POLICY.hoverScaleRatio
    return { position, quaternion: { ...pose.quaternion }, scale }
  }

  private sampleFor(samples: readonly SemanticPinchSample[], trackId: number): SemanticPinchSample | null {
    return samples.find((sample) => sample.trackId === trackId) ?? null
  }

  private currentSample(sample: SemanticPinchSample | null, timestampMs: number): sample is CurrentPinchSample {
    return Boolean(sample && sample.timestampMs === timestampMs && sample.anchor
      && Number.isFinite(sample.anchor.x) && Number.isFinite(sample.anchor.y))
  }

  private pinchDistance(primary: Position2D, secondary: Position2D, viewport: { width: number; height: number }): number {
    return Math.hypot((secondary.x - primary.x) * viewport.width / viewport.height, secondary.y - primary.y)
  }

  private beginTwoHand(transform: SpatialTransform, inputs: SpatialInteractionInputs): boolean {
    if (!this.capture || inputs.interactionFrame.pointer?.stale) return false
    const samples = inputs.pinchSamples ?? []
    const primary = this.sampleFor(samples, this.capture.primaryTrackId)
    if (!this.currentSample(primary, inputs.interactionFrame.timestampMs) || !primary.pinching) return false
    let selected: { sample: CurrentPinchSample; hitDistance: number } | null = null
    for (const sample of samples) {
      if (sample.trackId === this.capture.primaryTrackId || !sample.acquired || !sample.pinching
        || !this.currentSample(sample, inputs.interactionFrame.timestampMs)) continue
      const ray = perspectiveCameraRay(sample.anchor, inputs.viewport, HOLOGRAM_CAMERA.position,
        HOLOGRAM_CAMERA.verticalFovDegrees)
      const hit = this.registry.hit(PALM_HOLOGRAM_TARGET_ID, ray, 'enter')
      if (!hit) continue
      if (!selected || hit.distance < selected.hitDistance
        || (hit.distance === selected.hitDistance && sample.trackId < selected.sample.trackId)) {
        selected = { sample, hitDistance: hit.distance }
      }
    }
    if (!selected) return false
    const initialDistance = this.pinchDistance(primary.anchor, selected.sample.anchor, inputs.viewport)
    if (initialDistance < SPATIAL_INTERACTION_POLICY.minimumTwoHandDistance) return false
    this.capture.secondaryTrackId = selected.sample.trackId
    this.capture.initialPrimaryAnchor = { ...primary.anchor }
    this.capture.initialSecondaryAnchor = { ...selected.sample.anchor }
    this.capture.initialPinchDistance = initialDistance
    this.capture.currentPinchDistance = initialDistance
    this.capture.initialObjectPosition = { ...transform.position }
    this.capture.initialObjectQuaternion = { ...transform.quaternion }
    this.capture.initialObjectScale = transform.scale
    this.capture.midpoint = {
      x: (primary.anchor.x + selected.sample.anchor.x) / 2,
      y: (primary.anchor.y + selected.sample.anchor.y) / 2,
    }
    this.capture.twoHandStartedAtMs = inputs.interactionFrame.timestampMs
    this.capture.scaleRatio = 1
    this.capture.targetScale = transform.scale
    this.capture.twoHandHoldReason = null
    this.capture.twoHandTransitionReason = 'secondary-acquired'
    this.depthEstimator.endGrab()
    this.depthEstimator.observe(inputs.depthEvidence?.trackId === this.capture.primaryTrackId ? inputs.depthEvidence : null,
      inputs.interactionFrame.timestampMs)
    return true
  }

  private endTwoHand(transform: SpatialTransform, inputs: SpatialInteractionInputs, reason: string) {
    const capture = this.capture!
    capture.scale = transform.scale
    capture.secondaryTrackId = null
    capture.twoHandStartedAtMs = null
    capture.twoHandHoldReason = null
    capture.twoHandTransitionReason = reason
    const pointer = inputs.interactionFrame.pointer
    if (pointer) {
      const pointerNdc = normalizedPointerToNdc(pointer.position)
      const objectNdc = worldPointToNdc(transform.position, inputs.viewport, HOLOGRAM_CAMERA.position,
        HOLOGRAM_CAMERA.verticalFovDegrees)
      capture.offsetNdc = { x: objectNdc.x - pointerNdc.x, y: objectNdc.y - pointerNdc.y }
    }
    capture.initialDistance = HOLOGRAM_CAMERA.position.z - transform.position.z
    capture.rotation = new GrabRotation()
    const hand = inputs.interactionPose
    const validHand = hand?.trackId === capture.primaryTrackId
      && hand.timestampMs === inputs.interactionFrame.timestampMs ? hand : null
    const rotation = capture.rotation.update(transform.quaternion, validHand?.quaternion ?? null, 0, false)
    this.depthEstimator.endGrab()
    const evidence = inputs.depthEvidence?.trackId === capture.primaryTrackId ? inputs.depthEvidence : null
    if (evidence) this.depthEstimator.rebaseGrab(evidence)
    return rotation.debug
  }

  private twoHandDebug(
    capture: GrabCapture,
    transform: SpatialTransform,
    samples: readonly SemanticPinchSample[],
  ): TwoHandDebug {
    const active = capture.twoHandStartedAtMs !== null
    const primary = this.sampleFor(samples, capture.primaryTrackId)
    const secondary = capture.secondaryTrackId === null ? null : this.sampleFor(samples, capture.secondaryTrackId)
    return {
      state: active ? capture.twoHandHoldReason ? 'held' : 'locked'
        : capture.twoHandTransitionReason ? 'transition' : 'inactive',
      primaryTrackId: capture.primaryTrackId,
      secondaryTrackId: capture.secondaryTrackId,
      primaryAnchor: primary?.anchor ? { ...primary.anchor } : capture.initialPrimaryAnchor ? { ...capture.initialPrimaryAnchor } : null,
      secondaryAnchor: secondary?.anchor ? { ...secondary.anchor } : capture.initialSecondaryAnchor ? { ...capture.initialSecondaryAnchor } : null,
      initialDistance: capture.initialPinchDistance,
      currentDistance: capture.currentPinchDistance,
      ratio: capture.scaleRatio,
      initialScale: capture.initialObjectScale,
      targetScale: capture.targetScale,
      appliedScale: transform.scale,
      midpoint: capture.midpoint ? { ...capture.midpoint } : null,
      holdReason: capture.twoHandHoldReason,
      transitionReason: capture.twoHandTransitionReason,
    }
  }

  private syncTarget(transform: SpatialTransform): void {
    const enterRadius = Math.max(SPATIAL_INTERACTION_POLICY.minimumTargetRadius,
      transform.scale * SPATIAL_INTERACTION_POLICY.targetRadiusScale)
    this.registry.update(PALM_HOLOGRAM_TARGET_ID, {
      enabled: true,
      center: transform.position,
      enterRadius,
      exitRadius: enterRadius * SPATIAL_INTERACTION_POLICY.targetExitRadiusScale,
    })
  }

  private updateHover(
    ray: SpatialRay | null,
    transform: SpatialTransform | null,
    frame: SpatialInteractionInputs['interactionFrame'],
    events: SpatialInteractionEvent[],
  ): void {
    let nextId: string | null = null
    if (ray && transform) {
      const retained = this.hoveredId ? this.registry.hit(this.hoveredId, ray, 'exit') : null
      nextId = retained?.target.id ?? this.registry.nearestPositiveHit(ray, 'enter')?.target.id ?? null
    }
    if (nextId === this.hoveredId) return
    if (this.hoveredId && transform) events.push(this.event('spatialleave', transform, frame, ray))
    this.hoveredId = nextId
    if (this.hoveredId && transform) events.push(this.event('spatialenter', transform, frame, ray))
  }

  private event(
    type: 'spatialenter' | 'spatialleave' | 'grabstart' | 'grabmove' | 'grabend' | 'grabcancel',
    transform: SpatialTransform,
    frame: SpatialInteractionInputs['interactionFrame'],
    ray: SpatialRay | null,
  ): SpatialInteractionEvent {
    const base = {
      type,
      targetId: PALM_HOLOGRAM_TARGET_ID,
      position: { ...transform.position },
      timestampMs: frame.timestampMs,
      trackId: this.capture?.primaryTrackId ?? frame.primaryTrackId,
      ...(frame.pointer || frame.events.at(-1)
        ? { pointer: { ...(frame.pointer?.position ?? frame.events.at(-1)!.position) } }
        : {}),
      ...(ray ? { ray: structuredClone(ray) } : {}),
    }
    if (type === 'grabcancel') return { ...base, type, reason: frame.terminationReason ?? 'tracking_lost' }
    if (type === 'grabmove') return { ...base, type, depthRatio: 1 }
    return base as SpatialInteractionEvent
  }
}
