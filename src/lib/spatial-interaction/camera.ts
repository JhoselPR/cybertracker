import type { SpatialVector3 } from '../../types/spatial'

export const HOLOGRAM_CAMERA = Object.freeze({
  position: Object.freeze<SpatialVector3>({ x: 0, y: 0, z: 5 }),
  verticalFovDegrees: 42,
  near: 0.1,
  far: 20,
})

export const SPATIAL_INTERACTION_POLICY = Object.freeze({
  targetRadiusScale: 0.82,
  targetExitRadiusScale: 1.15,
  minimumTargetRadius: 0.12,
  minimumCameraDistance: 0.45,
  maximumCameraDistance: 12,
  // Palm anchoring currently yields about 0.17..2.11 world scale. These absolute
  // limits preserve roughly 0.25x..4x experimentation at those observed extremes.
  minimumScale: 0.04,
  maximumScale: 8.5,
  scaleSmoothingMs: 70,
  minimumTwoHandDistance: 0.01,
})

/** @deprecated Use the selected workspace object id. */
export const PALM_HOLOGRAM_TARGET_ID = 'core'
