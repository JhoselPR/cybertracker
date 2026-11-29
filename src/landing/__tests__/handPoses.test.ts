import { describe, expect, it } from 'vitest'
import { HAND_CONNECTIONS } from '../../lib/vision/handTopology'
import {
  HAND_POSES,
  LANDING_HAND_CONNECTIONS,
  POSE_BLEND_MS,
  POSE_CYCLE,
  POSE_HOLD_MS,
  samplePoseCycle,
  type HandPoseName,
} from '../handPoses'

const point = (pose: Float32Array, index: number) => [pose[index * 3], pose[index * 3 + 1], pose[index * 3 + 2]]
const distance = (pose: Float32Array, a: number, b: number) => {
  const [ax, ay, az] = point(pose, a)
  const [bx, by, bz] = point(pose, b)
  return Math.hypot(ax - bx, ay - by, az - bz)
}

describe('landing hand topology', () => {
  it('matches the MediaPipe hand connections exactly', () => {
    expect(LANDING_HAND_CONNECTIONS).toEqual(HAND_CONNECTIONS)
  })
})

describe('landing hand poses', () => {
  it('defines 21 xyz landmarks per pose with the wrist at the origin', () => {
    for (const name of POSE_CYCLE) {
      const pose = HAND_POSES[name]
      expect(pose).toHaveLength(63)
      expect(point(pose, 0)).toEqual([0, 0, 0])
    }
  })

  it('closes the thumb and index tips in pinch and spreads them in palm', () => {
    expect(distance(HAND_POSES.pinch, 4, 8)).toBeLessThan(0.15)
    expect(distance(HAND_POSES.palm, 4, 8)).toBeGreaterThan(0.6)
  })

  it('cycles palm, pinch, point, victory', () => {
    expect(POSE_CYCLE).toEqual(['palm', 'pinch', 'point', 'victory'] satisfies HandPoseName[])
  })
})

describe('samplePoseCycle', () => {
  it('starts on the exact palm pose', () => {
    const out = new Float32Array(63)
    expect(samplePoseCycle(0, out)).toBe('palm')
    expect(Array.from(out)).toEqual(Array.from(HAND_POSES.palm))
  })

  it('blends between palm and pinch halfway through the first transition', () => {
    const out = new Float32Array(63)
    samplePoseCycle(POSE_HOLD_MS + POSE_BLEND_MS / 2, out)
    for (let i = 0; i < 63; i += 1) {
      const low = Math.min(HAND_POSES.palm[i], HAND_POSES.pinch[i]) - 1e-6
      const high = Math.max(HAND_POSES.palm[i], HAND_POSES.pinch[i]) + 1e-6
      expect(out[i]).toBeGreaterThanOrEqual(low)
      expect(out[i]).toBeLessThanOrEqual(high)
    }
    expect(Array.from(out)).not.toEqual(Array.from(HAND_POSES.palm))
    expect(Array.from(out)).not.toEqual(Array.from(HAND_POSES.pinch))
  })

  it('wraps back to palm after a full cycle', () => {
    const out = new Float32Array(63)
    expect(samplePoseCycle(4 * (POSE_HOLD_MS + POSE_BLEND_MS), out)).toBe('palm')
    expect(Array.from(out)).toEqual(Array.from(HAND_POSES.palm))
  })

  it('holds pinch during its hold window', () => {
    const out = new Float32Array(63)
    expect(samplePoseCycle(POSE_HOLD_MS + POSE_BLEND_MS + 10, out)).toBe('pinch')
    expect(Array.from(out)).toEqual(Array.from(HAND_POSES.pinch))
  })
})
