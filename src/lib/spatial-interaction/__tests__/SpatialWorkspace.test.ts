import { describe, expect, it } from 'vitest'
import { SpatialWorkspace } from '../SpatialWorkspace'
import { SPATIAL_INTERACTION_POLICY } from '../camera'

const identity = { x: 0, y: 0, z: 0, w: 1 }
const transform = (x: number, scale = 1) => ({
  position: { x, y: 0, z: 0 }, quaternion: identity, scale,
})

describe('SpatialWorkspace inventory and persistence', () => {
  it('A registers exactly the core, cube, and orb singletons', () => {
    const workspace = new SpatialWorkspace()
    expect(workspace.getObjects().map(({ id }) => id)).toEqual(['core', 'cube', 'orb'])
  })

  it('B/C stores independent transforms and updating cube leaves core and orb unchanged', () => {
    const workspace = new SpatialWorkspace()
    workspace.materialize('core', transform(1))
    workspace.materialize('orb', transform(3))
    workspace.materialize('cube', transform(2))
    const beforeCore = workspace.getObject('core')
    const beforeOrb = workspace.getObject('orb')
    workspace.updateTransform('cube', transform(4), 'free')
    expect(workspace.getObject('cube').transform?.position.x).toBe(4)
    expect(workspace.getObject('core')).toEqual(beforeCore)
    expect(workspace.getObject('orb')).toEqual(beforeOrb)
  })

  it('D/E hides without deleting a transform and explicit materialization replaces it with a fresh pose', () => {
    const workspace = new SpatialWorkspace()
    workspace.materialize('cube', transform(2))
    workspace.hideSelected()
    expect(workspace.getObject('cube')).toMatchObject({ visible: false, mode: 'hidden', transform: transform(2) })
    workspace.materialize('cube', transform(8))
    expect(workspace.getObject('cube')).toMatchObject({ visible: true, mode: 'palm-anchored', transform: transform(8) })
  })

  it('F reset restores three hidden objects and queues CORE', () => {
    const workspace = new SpatialWorkspace()
    workspace.materialize('orb', transform(3))
    workspace.reset()
    expect(workspace.snapshot()).toMatchObject({
      selectedObjectId: 'core', pendingMaterializationObjectId: 'core',
      hoveredObjectId: null, grabbedObjectId: null,
    })
    expect(workspace.getObjects().every(({ visible, transform: value, mode }) => !visible && value === null && mode === 'hidden')).toBe(true)
  })

  it('K computes a type-specific scaled radius with an ergonomic minimum', () => {
    const workspace = new SpatialWorkspace()
    workspace.materialize('cube', transform(0, 0.01))
    expect(workspace.getObject('cube').effectiveRadius).toBe(SPATIAL_INTERACTION_POLICY.minimumTargetRadius)
    workspace.updateTransform('cube', transform(0, 2))
    expect(workspace.getObject('cube').effectiveRadius).toBeCloseTo(1.38)
    expect(workspace.getObject('orb').effectiveRadius).toBe(SPATIAL_INTERACTION_POLICY.minimumTargetRadius)
  })
})
