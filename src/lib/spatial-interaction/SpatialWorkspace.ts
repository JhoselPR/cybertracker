import type { SpatialTransform } from '../../types/spatialInteraction'
import type {
  SpatialObject,
  SpatialObjectId,
  SpatialObjectMode,
  SpatialWorkspaceSnapshot,
} from '../../types/spatialWorkspace'
import { SPATIAL_INTERACTION_POLICY } from './camera'

// Radii follow the procedural meshes: CORE rings reach 0.84 units, CUBE corners
// reach 0.69, and ORB nodes reach 0.76. The ergonomic minimum still wins at
// very small object scales.
export const SPATIAL_OBJECT_DEFINITIONS = Object.freeze([
  { id: 'core', type: 'core', baseInteractionRadius: 0.84 },
  { id: 'cube', type: 'cube', baseInteractionRadius: 0.69 },
  { id: 'orb', type: 'orb', baseInteractionRadius: 0.76 },
] as const)

const copyTransform = (transform: SpatialTransform | null): SpatialTransform | null => transform ? ({
  position: { ...transform.position },
  quaternion: { ...transform.quaternion },
  scale: transform.scale,
}) : null

const copyObject = (object: SpatialObject): SpatialObject => ({ ...object, transform: copyTransform(object.transform) })

export class SpatialWorkspace {
  private readonly objects = new Map<SpatialObjectId, SpatialObject>()
  private hoveredObjectId: SpatialObjectId | null = null
  private grabbedObjectId: SpatialObjectId | null = null
  private selectedObjectId: SpatialObjectId | null = 'core'
  private pendingMaterializationObjectId: SpatialObjectId | null = 'core'

  constructor() {
    this.restoreObjects()
  }

  getObject(id: SpatialObjectId): Readonly<SpatialObject> {
    const object = this.objects.get(id)
    if (!object) throw new RangeError(`Unknown spatial object: ${id}`)
    return copyObject(object)
  }

  getObjects(): readonly Readonly<SpatialObject>[] {
    return SPATIAL_OBJECT_DEFINITIONS.map(({ id }) => this.getObject(id))
  }

  updateTransform(id: SpatialObjectId, transform: SpatialTransform, mode?: SpatialObjectMode): void {
    const object = this.requireObject(id)
    object.transform = copyTransform(transform)
    if (mode) object.mode = mode
    object.effectiveRadius = Math.max(
      SPATIAL_INTERACTION_POLICY.minimumTargetRadius,
      object.baseInteractionRadius * transform.scale,
    )
  }

  setVisible(id: SpatialObjectId, visible: boolean): void {
    const object = this.requireObject(id)
    object.visible = visible
    object.opacity = visible ? 1 : 0
    if (!visible) object.mode = 'hidden'
  }

  selectForMaterialization(id: SpatialObjectId): void {
    if (this.grabbedObjectId) this.setGrabbed(null)
    const anchored = this.getMutableObjects().find((object) => object.mode === 'palm-anchored')
    if (anchored) anchored.mode = 'free'
    this.selectedObjectId = id
    this.pendingMaterializationObjectId = id
  }

  materialize(id: SpatialObjectId, transform: SpatialTransform): void {
    for (const object of this.getMutableObjects()) {
      if (object.id !== id && object.mode === 'palm-anchored') object.mode = 'free'
    }
    this.updateTransform(id, transform, 'palm-anchored')
    this.setVisible(id, true)
    this.selectedObjectId = id
    this.pendingMaterializationObjectId = null
  }

  hideSelected(): SpatialObjectId | null {
    const id = this.selectedObjectId
    if (!id) return null
    this.setVisible(id, false)
    if (this.hoveredObjectId === id) this.hoveredObjectId = null
    if (this.grabbedObjectId === id) this.grabbedObjectId = null
    if (this.pendingMaterializationObjectId === id) this.pendingMaterializationObjectId = null
    return id
  }

  setHovered(id: SpatialObjectId | null): void {
    this.hoveredObjectId = id
  }

  setGrabbed(id: SpatialObjectId | null): void {
    if (this.grabbedObjectId && this.grabbedObjectId !== id) {
      const previous = this.requireObject(this.grabbedObjectId)
      if (previous.visible) previous.mode = 'free'
    }
    this.grabbedObjectId = id
    if (id) {
      const object = this.requireObject(id)
      object.mode = 'grabbed'
      this.selectedObjectId = id
      this.pendingMaterializationObjectId = null
    }
  }

  releaseGrab(): void {
    if (this.grabbedObjectId) this.requireObject(this.grabbedObjectId).mode = 'free'
    this.grabbedObjectId = null
  }

  reset(): void {
    this.objects.clear()
    this.restoreObjects()
    this.hoveredObjectId = null
    this.grabbedObjectId = null
    this.selectedObjectId = 'core'
    this.pendingMaterializationObjectId = 'core'
  }

  snapshot(): SpatialWorkspaceSnapshot {
    return {
      objects: this.getObjects(),
      hoveredObjectId: this.hoveredObjectId,
      grabbedObjectId: this.grabbedObjectId,
      selectedObjectId: this.selectedObjectId,
      pendingMaterializationObjectId: this.pendingMaterializationObjectId,
    }
  }

  private requireObject(id: SpatialObjectId): SpatialObject {
    const object = this.objects.get(id)
    if (!object) throw new RangeError(`Unknown spatial object: ${id}`)
    return object
  }

  private getMutableObjects(): SpatialObject[] {
    return [...this.objects.values()]
  }

  private restoreObjects(): void {
    for (const definition of SPATIAL_OBJECT_DEFINITIONS) {
      this.objects.set(definition.id, {
        ...definition,
        transform: null,
        mode: 'hidden',
        visible: false,
        opacity: 0,
        effectiveRadius: SPATIAL_INTERACTION_POLICY.minimumTargetRadius,
      })
    }
  }
}
