import type { SpatialTransform } from './spatialInteraction'

export type SpatialObjectId = 'core' | 'cube' | 'orb'
export type SpatialObjectType = 'core' | 'cube' | 'orb'
export type SpatialObjectMode = 'hidden' | 'palm-anchored' | 'grabbed' | 'free'

export interface SpatialObject {
  id: SpatialObjectId
  type: SpatialObjectType
  transform: SpatialTransform | null
  mode: SpatialObjectMode
  visible: boolean
  opacity: number
  baseInteractionRadius: number
  effectiveRadius: number
}

export interface SpatialWorkspaceSnapshot {
  objects: readonly Readonly<SpatialObject>[]
  hoveredObjectId: SpatialObjectId | null
  grabbedObjectId: SpatialObjectId | null
  selectedObjectId: SpatialObjectId | null
  pendingMaterializationObjectId: SpatialObjectId | null
}
