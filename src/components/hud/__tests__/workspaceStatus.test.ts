import { describe, expect, it } from 'vitest'
import { createInitialHologramState } from '../../../lib/spatial-interaction'
import { describeWorkspaceInstruments, describeWorkspaceStatus } from '../workspaceStatus'

describe('describeWorkspaceStatus', () => {
  const initial = createInitialHologramState()

  it('describes pending, hidden, anchored, targeted, grabbed, two-hand, and placed states truthfully', () => {
    expect(describeWorkspaceStatus(initial)).toBe('CORE // SHOW OPEN PALM')
    const visibleCore = initial.workspace.objects.map((object) => object.id === 'core'
      ? { ...object, visible: true, mode: 'palm-anchored' as const, transform: { position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 }, scale: 1 } }
      : object)
    const anchored = { ...initial, workspace: { ...initial.workspace, pendingMaterializationObjectId: null, objects: visibleCore } }
    expect(describeWorkspaceStatus(anchored)).toBe('CORE // PALM-ANCHORED')
    expect(describeWorkspaceStatus({ ...anchored, hoveredObjectId: 'core' })).toBe('CORE // TARGETED')
    expect(describeWorkspaceStatus({ ...anchored, grabbedObjectId: 'core' })).toBe('CORE // GRABBED')
    expect(describeWorkspaceStatus({ ...anchored, grabbedObjectId: 'core', interactionState: 'two-hand' })).toBe('CORE // TWO-HAND RESIZING')
    const placed = visibleCore.map((object) => object.id === 'core' ? { ...object, mode: 'free' as const } : object)
    expect(describeWorkspaceStatus({ ...anchored, workspace: { ...anchored.workspace, objects: placed } })).toBe('CORE // PLACED')
    const hidden = initial.workspace.objects.map((object) => ({ ...object }))
    expect(describeWorkspaceStatus({ ...initial, workspace: { ...initial.workspace, pendingMaterializationObjectId: null, objects: hidden } })).toBe('CORE // HIDDEN')
  })

  it('builds the object ledger and inspector from authoritative workspace state', () => {
    const presentation = describeWorkspaceInstruments(initial)

    expect(presentation.objects).toEqual([
      { id: 'core', selected: true, visible: false, pending: true, active: false, state: 'AWAITING PLACEMENT' },
      { id: 'cube', selected: false, visible: false, pending: false, active: false, state: 'HIDDEN' },
      { id: 'orb', selected: false, visible: false, pending: false, active: false, state: 'HIDDEN' },
    ])
    expect(presentation.inspector).toEqual({
      id: 'core',
      mode: 'HIDDEN',
      visibility: 'HIDDEN',
      relationship: 'AWAITING PLACEMENT',
      nextAction: 'SHOW OPEN PALM TO MATERIALIZE CORE',
    })
  })

  it('gives captured state precedence and truthful manipulation guidance', () => {
    const objects = initial.workspace.objects.map((object) => object.id === 'core'
      ? {
          ...object,
          visible: true,
          mode: 'grabbed' as const,
          transform: { position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 }, scale: 1 },
        }
      : object)
    const grabbed = {
      ...initial,
      selectedObjectId: 'cube' as const,
      grabbedObjectId: 'core' as const,
      interactionState: 'two-hand' as const,
      workspace: {
        ...initial.workspace,
        selectedObjectId: 'cube' as const,
        pendingMaterializationObjectId: null,
        grabbedObjectId: 'core' as const,
        objects,
      },
    }

    const presentation = describeWorkspaceInstruments(grabbed)

    expect(presentation.objects[0]).toMatchObject({ active: true, state: 'TWO-HAND' })
    expect(presentation.objects[1]).toMatchObject({ selected: true, state: 'HIDDEN' })
    expect(presentation.inspector).toEqual({
      id: 'core',
      mode: 'GRABBED',
      visibility: 'VISIBLE',
      relationship: 'TWO-HAND',
      nextAction: 'MOVE HANDS APART OR TOGETHER TO RESIZE CORE',
    })
  })
})
