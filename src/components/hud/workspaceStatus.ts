import type { HologramSemanticState } from '../../types/spatialInteraction'
import type { SpatialObjectId } from '../../types/spatialWorkspace'

export interface WorkspaceObjectPresentation {
  id: SpatialObjectId
  selected: boolean
  visible: boolean
  pending: boolean
  active: boolean
  state: string
}

export interface WorkspaceInspectorPresentation {
  id: SpatialObjectId
  mode: string
  visibility: 'VISIBLE' | 'HIDDEN'
  relationship: string
  nextAction: string
}

export interface WorkspaceInstrumentPresentation {
  objects: WorkspaceObjectPresentation[]
  inspector: WorkspaceInspectorPresentation
}

const objectState = (state: Readonly<HologramSemanticState>, id: SpatialObjectId): string => {
  const object = state.workspace.objects.find((candidate) => candidate.id === id)
  if (state.grabbedObjectId === id) return state.interactionState === 'two-hand' ? 'TWO-HAND' : 'GRABBED'
  if (state.hoveredObjectId === id) return 'TARGETED'
  if (state.workspace.pendingMaterializationObjectId === id) return 'AWAITING PLACEMENT'
  if (!object?.visible || object.mode === 'hidden') return 'HIDDEN'
  if (object.mode === 'palm-anchored') return 'PALM-ANCHORED'
  return state.selectedObjectId === id ? 'SELECTED' : 'PLACED'
}

const nextAction = (state: Readonly<HologramSemanticState>, id: SpatialObjectId, mode: string): string => {
  const label = id.toUpperCase()
  if (state.grabbedObjectId === id && state.interactionState === 'two-hand') {
    return `MOVE HANDS APART OR TOGETHER TO RESIZE ${label}`
  }
  if (state.grabbedObjectId === id) return `RELEASE PINCH TO PLACE ${label}`
  if (state.workspace.pendingMaterializationObjectId === id) return `SHOW OPEN PALM TO MATERIALIZE ${label}`
  if (state.hoveredObjectId === id) return `PINCH TO GRAB ${label}`
  if (mode === 'HIDDEN') return `SELECT ${label} TO MATERIALIZE IT`
  return `POINT AT ${label}, THEN PINCH TO GRAB`
}

export function describeWorkspaceInstruments(state: Readonly<HologramSemanticState>): WorkspaceInstrumentPresentation {
  const objects = state.workspace.objects.map((object) => ({
    id: object.id,
    selected: state.selectedObjectId === object.id,
    visible: object.visible,
    pending: state.workspace.pendingMaterializationObjectId === object.id,
    active: state.hoveredObjectId === object.id || state.grabbedObjectId === object.id,
    state: objectState(state, object.id),
  }))
  const inspectorId = state.grabbedObjectId ?? state.selectedObjectId ?? state.workspace.selectedObjectId ?? 'core'
  const inspected = state.workspace.objects.find((object) => object.id === inspectorId)
  const mode = (inspected?.mode ?? 'hidden').toUpperCase()
  return {
    objects,
    inspector: {
      id: inspectorId,
      mode,
      visibility: inspected?.visible ? 'VISIBLE' : 'HIDDEN',
      relationship: objectState(state, inspectorId),
      nextAction: nextAction(state, inspectorId, mode),
    },
  }
}

export function describeWorkspaceStatus(state: Readonly<HologramSemanticState>): string {
  const id = state.grabbedObjectId ?? state.hoveredObjectId ?? state.selectedObjectId
  if (!id) return 'NO OBJECT SELECTED'
  const label = id.toUpperCase()
  if (state.interactionState === 'two-hand' && state.grabbedObjectId === id) return `${label} // TWO-HAND RESIZING`
  if (state.grabbedObjectId === id) return `${label} // GRABBED`
  if (state.hoveredObjectId === id) return `${label} // TARGETED`
  if (state.workspace.pendingMaterializationObjectId === id) return `${label} // SHOW OPEN PALM`
  const object = state.workspace.objects.find((candidate) => candidate.id === id)
  if (!object || !object.visible || object.mode === 'hidden') return `${label} // HIDDEN`
  if (object.mode === 'palm-anchored') return `${label} // PALM-ANCHORED`
  return `${label} // PLACED`
}

export function updateWorkspaceButtonSemantics(root: HTMLElement, state: Readonly<HologramSemanticState>): void {
  for (const id of ['core', 'cube', 'orb'] as SpatialObjectId[]) {
    const button = root.querySelector<HTMLButtonElement>(`[data-target-id="workspace:${id}"]`)
    if (!button) continue
    const selected = state.selectedObjectId === id
    const pending = state.workspace.pendingMaterializationObjectId === id
    button.setAttribute('aria-pressed', String(selected))
    if (selected) button.dataset.selected = 'true'
    else delete button.dataset.selected
    if (pending) button.dataset.pending = 'true'
    else delete button.dataset.pending
  }
}

export function updateWorkspaceInstruments(root: HTMLElement, state: Readonly<HologramSemanticState>): void {
  const presentation = describeWorkspaceInstruments(state)
  for (const object of presentation.objects) {
    const row = root.querySelector<HTMLElement>(`[data-object-id="${object.id}"]`)
    if (!row) continue
    row.dataset.objectState = object.state.toLowerCase().replaceAll(' ', '-')
    row.dataset.selected = String(object.selected)
    row.dataset.visible = String(object.visible)
    row.dataset.pending = String(object.pending)
    row.dataset.active = String(object.active)
    const status = row.querySelector<HTMLElement>('[data-object-status]')
    if (status) status.textContent = object.state
  }
  const fields = {
    identity: presentation.inspector.id.toUpperCase(),
    mode: presentation.inspector.mode,
    visibility: presentation.inspector.visibility,
    relationship: presentation.inspector.relationship,
    action: presentation.inspector.nextAction,
  }
  for (const [field, value] of Object.entries(fields)) {
    const node = root.querySelector<HTMLElement>(`[data-inspector-field="${field}"]`)
    if (node) node.textContent = value
  }
}
