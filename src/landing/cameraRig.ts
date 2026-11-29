export interface RigState {
  x: number
  y: number
}

export interface EntryFlightFrame {
  /** Eased flight progress in [0, 1]. */
  progress: number
  /** Camera travel along its forward axis, in world units. */
  dolly: number
  /** Vertical field of view, in degrees. */
  fov: number
  /** Opacity of the arrival flash in [0, 1]. */
  flash: number
}

export const ENTRY_FLIGHT_MS = 1100

const MAX_DT_MS = 100
const DOLLY_DISTANCE = 38
const FOV_START = 55
const FOV_END = 95
const FLASH_START = 0.7

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

/** Frame-rate independent exponential smoothing of `state` toward `target`. */
export function dampToward(state: RigState, target: RigState, dtMs: number, halfLifeMs = 220): void {
  const dt = Math.min(MAX_DT_MS, Math.max(0, dtMs))
  const keep = Math.pow(0.5, dt / halfLifeMs)
  state.x = target.x + (state.x - target.x) * keep
  state.y = target.y + (state.y - target.y) * keep
}

export function entryFlight(elapsedMs: number): EntryFlightFrame {
  const u = clamp01(elapsedMs / ENTRY_FLIGHT_MS)
  const progress = u * u * u
  return {
    progress,
    dolly: 0 - DOLLY_DISTANCE * progress,
    fov: FOV_START + (FOV_END - FOV_START) * progress,
    flash: u <= FLASH_START ? 0 : (u - FLASH_START) / (1 - FLASH_START),
  }
}
