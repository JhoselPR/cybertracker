export type QualityTier = 'high' | 'medium' | 'low'

const WINDOW_FRAMES = 60
const SLOW_FRAME_MS = 24
const LOWER: Record<QualityTier, QualityTier> = { high: 'medium', medium: 'low', low: 'low' }

/** Lowers render quality one tier at a time when frames stay slow. It never raises it again. */
export class QualityGovernor {
  private current: QualityTier
  private frames = 0
  private totalMs = 0

  constructor(initial: QualityTier) {
    this.current = initial
  }

  get tier(): QualityTier {
    return this.current
  }

  sample(dtMs: number): QualityTier {
    this.frames += 1
    this.totalMs += dtMs
    if (this.frames >= WINDOW_FRAMES) {
      if (this.totalMs / this.frames > SLOW_FRAME_MS) this.current = LOWER[this.current]
      this.frames = 0
      this.totalMs = 0
    }
    return this.current
  }
}
