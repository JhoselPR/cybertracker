import type { HandPresenceStatus } from '../../types/tracking'

export const PROLONGED_HAND_LOSS_MS = 900

export class HandPresenceMonitor {
  private missingSinceMs: number | null = null
  private status: HandPresenceStatus = 'detected'

  update(hasHands: boolean, timestampMs: number): HandPresenceStatus | null {
    if (hasHands) {
      this.missingSinceMs = null
      if (this.status === 'lost') {
        this.status = 'detected'
        return this.status
      }
      return null
    }
    this.missingSinceMs ??= timestampMs
    if (this.status === 'detected' && timestampMs - this.missingSinceMs >= PROLONGED_HAND_LOSS_MS) {
      this.status = 'lost'
      return this.status
    }
    return null
  }

  reset(): void {
    this.missingSinceMs = null
    this.status = 'detected'
  }
}
