import { describe, expect, it } from 'vitest'
import { dampToward, ENTRY_FLIGHT_MS, entryFlight } from '../cameraRig'

describe('dampToward', () => {
  it('covers exactly half the distance after one half-life', () => {
    const state = { x: 0, y: 0 }
    dampToward(state, { x: 1, y: -2 }, 80, 80)
    expect(state.x).toBeCloseTo(0.5, 6)
    expect(state.y).toBeCloseTo(-1, 6)
  })

  it('never overshoots the target', () => {
    const state = { x: 0, y: 0 }
    for (let i = 0; i < 200; i += 1) dampToward(state, { x: 1, y: 1 }, 100)
    expect(state.x).toBeLessThanOrEqual(1)
    expect(state.y).toBeLessThanOrEqual(1)
  })

  it('clamps a long frame gap to 100ms so resuming a hidden tab does not jump', () => {
    const clamped = { x: 0, y: 0 }
    const reference = { x: 0, y: 0 }
    dampToward(clamped, { x: 1, y: 1 }, 5000)
    dampToward(reference, { x: 1, y: 1 }, 100)
    expect(clamped).toEqual(reference)
  })
})

describe('entryFlight', () => {
  it('starts at rest', () => {
    expect(entryFlight(0)).toEqual({ progress: 0, dolly: 0, fov: 55, flash: 0 })
  })

  it('ends at the destination and stays there', () => {
    const end = { progress: 1, dolly: -38, fov: 95, flash: 1 }
    expect(entryFlight(ENTRY_FLIGHT_MS)).toEqual(end)
    expect(entryFlight(ENTRY_FLIGHT_MS * 3)).toEqual(end)
  })

  it('keeps the flash dark until 70% of the flight', () => {
    expect(entryFlight(0.69 * ENTRY_FLIGHT_MS).flash).toBe(0)
    expect(entryFlight(0.85 * ENTRY_FLIGHT_MS).flash).toBeGreaterThan(0)
  })

  it('lasts 1100ms', () => {
    expect(ENTRY_FLIGHT_MS).toBe(1100)
  })
})
