import type { UiInputFrame } from '../../lib/interaction-bridge'
import type { SpatialCursorState } from '../../types/spatialInteraction'

export type CursorVisualState = 'idle' | 'pointing' | 'hover' | 'grabbed' | 'two-hand'

export function resolveCursorVisualState(
  frame: UiInputFrame | null,
  spatialState: SpatialCursorState,
): CursorVisualState {
  if (spatialState === 'two-hand') return 'two-hand'
  if (spatialState === 'spatial-grabbed') return 'grabbed'
  if (spatialState === 'spatial-hover') return 'hover'
  if (frame?.pointer?.state === 'pointing') return 'pointing'
  if (frame?.pointer?.state === 'pinching' || frame?.pointer?.state === 'dragging') return 'grabbed'
  return 'idle'
}

export function paintSpatialCursor(
  cursor: HTMLDivElement,
  frame: UiInputFrame | null,
  spatialState: SpatialCursorState,
  viewport: { width: number; height: number },
): void {
  const pointer = frame?.pointer
  cursor.dataset.state = resolveCursorVisualState(frame, spatialState)
  if (!pointer?.visible) {
    cursor.style.visibility = 'hidden'
    return
  }
  cursor.style.visibility = 'visible'
  cursor.style.transform = `translate3d(${pointer.position.x * viewport.width}px, ${pointer.position.y * viewport.height}px, 0)`
  cursor.dataset.quality = pointer.quality
}
