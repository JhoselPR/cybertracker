export type TowerAccent = 'cyan' | 'magenta' | 'blue' | 'amber'

export interface Tower {
  x: number
  z: number
  width: number
  depth: number
  height: number
  accent: TowerAccent
}

export interface CityOptions {
  seed: number
  count: number
  radius: number
  clearRadius: number
}

const ACCENTS: readonly TowerAccent[] = ['cyan', 'cyan', 'blue', 'blue', 'magenta', 'amber']
const MIN_HEIGHT = 4
const MAX_HEIGHT = 60

/** mulberry32: small, fast, deterministic PRNG returning values in [0, 1). */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6D2B79F5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function generateCity({ seed, count, radius, clearRadius }: CityOptions): Tower[] {
  const random = createRandom(seed)
  const towers: Tower[] = []
  const span = radius - clearRadius

  while (towers.length < count) {
    const x = (random() * 2 - 1) * radius
    const z = (random() * 2 - 1) * radius
    const distance = Math.hypot(x, z)
    if (distance < clearRadius || distance > radius) continue

    // Towers grow taller away from the hand corridor so the skyline frames the centre.
    const outward = span > 0 ? (distance - clearRadius) / span : 1
    const r = random()
    const height = MIN_HEIGHT + (MAX_HEIGHT - MIN_HEIGHT) * r * r * (0.35 + 0.65 * outward)
    towers.push({
      x,
      z,
      width: 2.2 + random() * 4.5,
      depth: 2.2 + random() * 4.5,
      height,
      accent: ACCENTS[Math.floor(random() * ACCENTS.length)],
    })
  }
  return towers
}
