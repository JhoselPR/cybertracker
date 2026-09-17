import { describe, expect, it } from 'vitest'
import { SpatialTargetRegistry } from '../SpatialTargetRegistry'

const ray = { origin: { x: 0, y: 0, z: 5 }, direction: { x: 0, y: 0, z: -1 } }

describe('workspace hit policy', () => {
  it('G/H/I chooses cube or orb by nearest positive intersection and selected then lexical exact ties', () => {
    const registry = new SpatialTargetRegistry()
    registry.register({ id: 'cube', enabled: true, center: { x: 0, y: 0, z: 1 }, enterRadius: 0.5, exitRadius: 0.6 })
    registry.register({ id: 'orb', enabled: true, center: { x: 0, y: 0, z: 2 }, enterRadius: 0.5, exitRadius: 0.6 })
    expect(registry.nearestPositiveHit(ray)?.target.id).toBe('orb')
    registry.update('cube', { center: { x: 0, y: 0, z: 2 } })
    expect(registry.nearestPositiveHit(ray, 'enter', 'orb')?.target.id).toBe('orb')
    expect(registry.nearestPositiveHit(ray, 'enter')?.target.id).toBe('cube')
    registry.update('orb', { enabled: false })
    expect(registry.nearestPositiveHit(ray)?.target.id).toBe('cube')
  })

  it('J never returns an invisible/disabled target', () => {
    const registry = new SpatialTargetRegistry()
    registry.register({ id: 'orb', enabled: false, center: { x: 0, y: 0, z: 4 }, enterRadius: 1, exitRadius: 1.1 })
    expect(registry.nearestPositiveHit(ray)).toBeNull()
  })
})
