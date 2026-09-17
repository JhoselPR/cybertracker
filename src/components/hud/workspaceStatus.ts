import type { HologramSemanticState } from '../../types/spatialInteraction'
import type { SpatialObjectId } from '../../types/spatialWorkspace'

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
