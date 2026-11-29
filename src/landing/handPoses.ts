/**
 * Authored hand poses for the landing hologram.
 *
 * Landmark indices follow MediaPipe's 21-point hand topology. The connections are duplicated
 * here on purpose: importing `lib/vision/handTopology` would pull MediaPipe into the landing
 * chunk. A unit test pins this list to MediaPipe's own.
 *
 * Space: hand-local units, wrist at the origin, fingers pointing +Y, palm facing +Z.
 */

export type HandPoseName = 'palm' | 'pinch' | 'point' | 'victory'

export const LANDING_HAND_CONNECTIONS: readonly (readonly [number, number])[] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
]

export const POSE_CYCLE: readonly HandPoseName[] = ['palm', 'pinch', 'point', 'victory']
export const POSE_HOLD_MS = 1600
export const POSE_BLEND_MS = 700

type Curl = readonly [number, number, number]

interface FingerSpec {
  /** First landmark of the chain (thumb CMC or finger MCP). */
  base: number
  root: readonly [number, number]
  lengths: Curl
  spread: number
}

const THUMB: FingerSpec = { base: 1, root: [-0.14, 0.08], lengths: [0.16, 0.13, 0.11], spread: -1.1 }
const FINGERS: readonly FingerSpec[] = [
  { base: 5, root: [-0.13, 0.42], lengths: [0.2, 0.12, 0.1], spread: -0.12 },
  { base: 9, root: [-0.04, 0.45], lengths: [0.22, 0.14, 0.1], spread: -0.03 },
  { base: 13, root: [0.05, 0.43], lengths: [0.2, 0.13, 0.1], spread: 0.06 },
  { base: 17, root: [0.13, 0.38], lengths: [0.15, 0.1, 0.08], spread: 0.16 },
]

interface PoseSpec {
  thumb: Curl
  fingers: readonly [Curl, Curl, Curl, Curl]
  spreadOffset?: readonly [number, number, number, number]
  pinch?: boolean
}

const OPEN: Curl = [0.05, 0.05, 0.04]
const FIST: Curl = [1.45, 1.6, 1.15]
const TUCKED_THUMB: Curl = [0.55, 0.65, 0.5]

const POSE_SPECS: Record<HandPoseName, PoseSpec> = {
  palm: { thumb: OPEN, fingers: [OPEN, OPEN, OPEN, OPEN] },
  pinch: { thumb: OPEN, fingers: [[0.65, 0.75, 0.55], [0.3, 0.3, 0.2], [0.35, 0.35, 0.25], [0.4, 0.4, 0.3]], pinch: true },
  point: { thumb: TUCKED_THUMB, fingers: [OPEN, FIST, FIST, FIST] },
  victory: { thumb: TUCKED_THUMB, fingers: [OPEN, OPEN, FIST, FIST], spreadOffset: [-0.14, 0.13, 0, 0] },
}

function writeChain(out: Float32Array, finger: FingerSpec, curl: Curl, spread: number): void {
  const dx = Math.sin(spread)
  const dy = Math.cos(spread)
  let x = finger.root[0]
  let y = finger.root[1]
  let z = 0
  let angle = 0
  out.set([x, y, z], finger.base * 3)
  for (let segment = 0; segment < 3; segment += 1) {
    // Each joint bends the finger toward the palm side (+Z) and then back down (-Y).
    angle += curl[segment]
    const cos = Math.cos(angle)
    const length = finger.lengths[segment]
    x += dx * cos * length
    y += dy * cos * length
    z += Math.sin(angle) * length
    out.set([x, y, z], (finger.base + segment + 1) * 3)
  }
}

function buildPose(spec: PoseSpec): Float32Array {
  const out = new Float32Array(63)
  writeChain(out, THUMB, spec.thumb, THUMB.spread)
  FINGERS.forEach((finger, index) => {
    writeChain(out, finger, spec.fingers[index], finger.spread + (spec.spreadOffset?.[index] ?? 0))
  })

  if (spec.pinch) {
    // Bring the thumb tip onto the index tip and bow the thumb's last joint outward.
    const tip = [out[24], out[25], out[26]]
    out.set([tip[0] + 0.02, tip[1] - 0.03, tip[2] + 0.02], 12)
    out.set([(out[6] + out[12]) / 2 - 0.05, (out[7] + out[13]) / 2, (out[8] + out[14]) / 2 + 0.03], 9)
  }
  return out
}

export const HAND_POSES: Record<HandPoseName, Float32Array> = {
  palm: buildPose(POSE_SPECS.palm),
  pinch: buildPose(POSE_SPECS.pinch),
  point: buildPose(POSE_SPECS.point),
  victory: buildPose(POSE_SPECS.victory),
}

const PERIOD_MS = POSE_HOLD_MS + POSE_BLEND_MS
const CYCLE_MS = PERIOD_MS * POSE_CYCLE.length

/** Writes the blended landing pose for `timeMs` into `out` (length 63) and returns the dominant pose. */
export function samplePoseCycle(timeMs: number, out: Float32Array): HandPoseName {
  const t = ((timeMs % CYCLE_MS) + CYCLE_MS) % CYCLE_MS
  const index = Math.floor(t / PERIOD_MS)
  const local = t - index * PERIOD_MS
  const current = POSE_CYCLE[index]
  const from = HAND_POSES[current]

  if (local < POSE_HOLD_MS) {
    out.set(from)
    return current
  }

  const next = POSE_CYCLE[(index + 1) % POSE_CYCLE.length]
  const to = HAND_POSES[next]
  const u = (local - POSE_HOLD_MS) / POSE_BLEND_MS
  const s = u * u * (3 - 2 * u)
  for (let i = 0; i < 63; i += 1) out[i] = from[i] + (to[i] - from[i]) * s
  return s < 0.5 ? current : next
}
