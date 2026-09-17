import type { HologramSemanticState } from '../../types/spatialInteraction'
import { createInitialHologramState } from './SpatialInteractionEngine'

export type HologramStateSubscriber = (state: Readonly<HologramSemanticState>) => void

const clone = (state: HologramSemanticState): HologramSemanticState => structuredClone(state)

export class SpatialWorkspaceStateChannel {
  private readonly subscribers = new Set<HologramStateSubscriber>()
  private latest: HologramSemanticState

  constructor(initialState: HologramSemanticState) {
    this.latest = clone(initialState)
  }

  subscribe(subscriber: HologramStateSubscriber): () => void {
    this.subscribers.add(subscriber)
    this.notify(subscriber)
    return () => this.subscribers.delete(subscriber)
  }

  publish(state: HologramSemanticState): void {
    this.latest = clone(state)
    for (const subscriber of [...this.subscribers]) this.notify(subscriber)
  }

  getSnapshot(): Readonly<HologramSemanticState> {
    return clone(this.latest)
  }

  dispose(): void {
    this.publish(createInitialHologramState(this.latest.timestampMs))
    this.subscribers.clear()
  }

  private notify(subscriber: HologramStateSubscriber): void {
    try {
      subscriber(clone(this.latest))
    } catch (error) {
      console.error('Hologram state subscriber failed', error)
    }
  }
}

/** Compatibility alias for Iterations 5–8 consumers. */
export { SpatialWorkspaceStateChannel as HologramStateChannel }
