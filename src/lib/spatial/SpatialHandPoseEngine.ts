import type { EnrichedHand, EnrichedTrackingFrame } from '../../types/gestures'
import type { SpatialHandPose } from '../../types/spatial'
import type { SemanticPinchSample } from '../../types/spatialInteraction'
import { projectSourceToViewport } from '../coordinates'
import type { DepthEvidence } from '../spatial-interaction/depth'
import { SPATIAL_POSE_POLICY } from './config'
import { extractDepthEvidence, extractSpatialHandPose, type SpatialProjectionContext } from './extractSpatialHandPose'
import { SpatialPoseFilter } from './SpatialPoseFilter'

export interface SpatialHandPoseEngineOptions {
  confidenceThreshold: number
}

export interface SpatialSemanticFrame {
  anchorPose: SpatialHandPose | null
  interactionPose: SpatialHandPose | null
  depthEvidence: DepthEvidence | null
  pinchSamples: readonly SemanticPinchSample[]
}

export class SpatialHandPoseEngine {
  private readonly filter = new SpatialPoseFilter()
  private readonly confidenceThreshold: number
  private current: SpatialHandPose | null = null
  private interactionPose: SpatialHandPose | null = null
  private readonly pinchActive = new Map<number, boolean>()

  constructor(options: Partial<SpatialHandPoseEngineOptions> = {}) {
    this.confidenceThreshold = options.confidenceThreshold ?? SPATIAL_POSE_POLICY.openPalmConfidence
    if (!Number.isFinite(this.confidenceThreshold) || this.confidenceThreshold < 0 || this.confidenceThreshold > 1) {
      throw new RangeError('confidenceThreshold must be between zero and one')
    }
  }

  processFrame(frame: EnrichedTrackingFrame, context: SpatialProjectionContext): SpatialHandPose | null {
    const eligible = frame.hands.filter((hand) => this.isEligible(hand))
    const retained = this.current ? eligible.find((hand) => hand.trackId === this.current!.trackId) : undefined
    const ranked = [...eligible].sort((a, b) => (
      b.stableGesture.confidence - a.stableGesture.confidence || a.trackId - b.trackId
    ))
    const ordered = retained ? [retained, ...ranked.filter((hand) => hand !== retained)] : ranked
    let selected: SpatialHandPose | null = null
    for (const hand of ordered) {
      selected = extractSpatialHandPose(hand, frame.timestampMs, context, this.current)
      if (selected) break
    }
    if (!selected) {
      this.current = null
      this.filter.reset()
      return null
    }
    this.current = this.filter.update(selected)
    return this.current
  }

  processSemanticFrame(
    frame: EnrichedTrackingFrame,
    context: SpatialProjectionContext,
    preferredTrackId: number | null,
  ): SpatialSemanticFrame {
    const anchorPose = this.processFrame(frame, context)
    const interactionHand = preferredTrackId === null
      ? null
      : frame.hands.find((hand) => hand.trackId === preferredTrackId) ?? null
    this.interactionPose = interactionHand
      ? extractSpatialHandPose(interactionHand, frame.timestampMs, context, this.interactionPose, true)
      : null
    const pinchSamples = frame.hands.map((hand): SemanticPinchSample => {
      const previous = this.pinchActive.get(hand.trackId)
      const phase = hand.rawGesture.pinchEvidence.phase
      const uncertain = phase === 'ambiguous' || phase === 'unavailable'
      const pinching = uncertain
        ? previous ?? false
        : phase === 'closed' && hand.stableGesture.gesture === 'pinch'
      this.pinchActive.set(hand.trackId, pinching)
      const anchor = hand.rawGesture.anchors.pinch
      let projected = null
      if (anchor && Number.isFinite(anchor.x) && Number.isFinite(anchor.y)) {
        try {
          projected = projectSourceToViewport(anchor, context.sourceWidth, context.sourceHeight,
            context.viewportWidth, context.viewportHeight, context.mirrorX)
        } catch {
          projected = null
        }
      }
      return {
        trackId: hand.trackId,
        timestampMs: frame.timestampMs,
        anchor: projected,
        phase,
        pinching,
        acquired: previous === false && pinching,
      }
    })
    for (const trackId of this.pinchActive.keys()) {
      if (!frame.hands.some((hand) => hand.trackId === trackId)) this.pinchActive.delete(trackId)
    }
    return {
      anchorPose,
      interactionPose: this.interactionPose,
      depthEvidence: interactionHand ? extractDepthEvidence(interactionHand, frame.timestampMs, context) : null,
      pinchSamples,
    }
  }

  reset(): void {
    this.current = null
    this.interactionPose = null
    this.pinchActive.clear()
    this.filter.reset()
  }

  private isEligible(hand: EnrichedHand): boolean {
    return hand.stableGesture.gesture === 'open_palm'
      && hand.stableGesture.confidence >= this.confidenceThreshold
  }
}
