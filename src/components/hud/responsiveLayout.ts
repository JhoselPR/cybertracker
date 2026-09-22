export type InspectorLayout = 'portrait-docked' | 'landscape-docked' | 'free'

export function inspectorLayoutForViewport(width: number, height: number): InspectorLayout {
  if (width <= 480 && height >= width) return 'portrait-docked'
  if (height <= 430 && width > height) return 'landscape-docked'
  return 'free'
}
