import { describe, expect, it } from 'vitest'
import { createRandom, generateCity } from '../cityLayout'

const options = { seed: 0xC7B3, count: 240, radius: 140, clearRadius: 14 }

describe('createRandom', () => {
  it('produces a repeatable sequence in [0, 1)', () => {
    const a = createRandom(42)
    const b = createRandom(42)
    for (let i = 0; i < 50; i += 1) {
      const value = a()
      expect(value).toBe(b())
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThan(1)
    }
  })
})

describe('generateCity', () => {
  it('is deterministic for the same options', () => {
    expect(generateCity(options)).toEqual(generateCity(options))
  })

  it('returns exactly the requested tower count', () => {
    expect(generateCity(options)).toHaveLength(240)
    expect(generateCity({ ...options, count: 7 })).toHaveLength(7)
  })

  it('keeps the central hand corridor clear and every tower inside the radius', () => {
    for (const tower of generateCity(options)) {
      const distance = Math.hypot(tower.x, tower.z)
      expect(distance).toBeGreaterThanOrEqual(options.clearRadius)
      expect(distance).toBeLessThanOrEqual(options.radius)
    }
  })

  it('bounds tower heights between 4 and 60', () => {
    for (const tower of generateCity(options)) {
      expect(tower.height).toBeGreaterThanOrEqual(4)
      expect(tower.height).toBeLessThanOrEqual(60)
    }
  })

  it('uses all four accent colors in a dense city', () => {
    const accents = new Set(generateCity({ ...options, count: 200 }).map((tower) => tower.accent))
    expect([...accents].sort()).toEqual(['amber', 'blue', 'cyan', 'magenta'])
  })
})
