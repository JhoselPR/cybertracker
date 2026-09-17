import * as THREE from 'three'
import type { HologramSemanticState } from '../../types/spatialInteraction'
import type { SpatialObject, SpatialObjectId } from '../../types/spatialWorkspace'
import { HOLOGRAM_CAMERA } from '../spatial-interaction'
import { SpatialPresenceController } from '../spatial'
import type { PalmHologramStatus } from './connectPalmHologram'
import { HologramFrameLoop } from './HologramFrameLoop'

interface RenderObject {
  root: THREE.Group
  body: THREE.Group
  accents: THREE.Group
  debug: THREE.Group
  presence: SpatialPresenceController<SpatialObject>
  materials: Set<THREE.Material>
  feedback: ObjectFeedback
}

const OBJECT_IDS: readonly SpatialObjectId[] = ['core', 'cube', 'orb']
export type ObjectFeedback = 'free' | 'palm-anchored' | 'hovered' | 'grabbed' | 'two-hand'

export function objectFeedbackFor(state: Readonly<HologramSemanticState>, id: SpatialObjectId): ObjectFeedback {
  if (state.grabbedObjectId === id && state.interactionState === 'two-hand') return 'two-hand'
  if (state.grabbedObjectId === id) return 'grabbed'
  if (state.hoveredObjectId === id) return 'hovered'
  return state.workspace.objects.find((object) => object.id === id)?.mode === 'palm-anchored'
    ? 'palm-anchored' : 'free'
}

const FEEDBACK_STYLE: Record<ObjectFeedback, { opacity: number; color: THREE.Color | null; mix: number }> = {
  free: { opacity: 0.72, color: null, mix: 0 },
  'palm-anchored': { opacity: 0.86, color: new THREE.Color(0x70f6ff), mix: 0.08 },
  hovered: { opacity: 1, color: new THREE.Color(0xffc86b), mix: 0.34 },
  grabbed: { opacity: 1, color: new THREE.Color(0xff7ac8), mix: 0.3 },
  'two-hand': { opacity: 1, color: new THREE.Color(0xffffff), mix: 0.38 },
}

export class SpatialWorkspaceRenderer {
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(
    HOLOGRAM_CAMERA.verticalFovDegrees, 1, HOLOGRAM_CAMERA.near, HOLOGRAM_CAMERA.far,
  )
  private readonly objects = new Map<SpatialObjectId, RenderObject>()
  private readonly geometries = new Set<THREE.BufferGeometry>()
  private readonly materials = new Set<THREE.Material>()
  private readonly textures = new Set<THREE.Texture>()
  private readonly baseOpacity = new Map<THREE.Material, number>()
  private readonly baseColor = new Map<THREE.Material, THREE.Color>()
  private readonly resizeObserver: ResizeObserver | null
  private readonly frameLoop: HologramFrameLoop
  private disposed = false
  private debugEnabled = false
  private renderedVisibleFrame = false

  constructor(private readonly canvas: HTMLCanvasElement, onStatus: (status: PalmHologramStatus) => void) {
    const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })
    if (!context?.getContextAttributes()) throw new Error('WebGL2 is unavailable')
    this.renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true, powerPreference: 'low-power' })
    this.renderer.setClearColor(0x000000, 0)
    this.camera.position.set(HOLOGRAM_CAMERA.position.x, HOLOGRAM_CAMERA.position.y, HOLOGRAM_CAMERA.position.z)
    for (const id of OBJECT_IDS) this.createObject(id)
    this.frameLoop = new HologramFrameLoop(this.renderFrame, this.resize, onStatus)
    canvas.addEventListener('webglcontextlost', this.handleContextLost)
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored)
    window.addEventListener('resize', this.resize)
    this.resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(this.resize)
    this.resizeObserver?.observe(canvas)
    this.resize()
    this.frameLoop.start()
  }

  setState(state: Readonly<HologramSemanticState>): void {
    const now = performance.now()
    const hasWorkspaceObject = state.workspace.objects.some((object) => object.visible && object.transform)
    for (const object of state.workspace.objects) {
      const renderObject = this.objects.get(object.id)
      if (renderObject) renderObject.feedback = objectFeedbackFor(state, object.id)
      const fallback = !hasWorkspaceObject && object.id === state.selectedObjectId && state.visible && state.transform
        ? { ...object, visible: true, opacity: state.opacity, transform: state.transform }
        : null
      renderObject?.presence.setTarget(object.visible && object.transform ? object as SpatialObject : fallback, now)
    }
  }

  setDebug(enabled: boolean): void {
    if (this.disposed) return
    this.debugEnabled = import.meta.env.DEV && enabled
    for (const [id, object] of this.objects) {
      if (this.debugEnabled && object.debug.children.length === 0) this.buildDebug(object, id)
      object.debug.visible = this.debugEnabled && object.root.visible
    }
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.frameLoop.dispose()
    this.resizeObserver?.disconnect()
    window.removeEventListener('resize', this.resize)
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost)
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored)
    this.geometries.forEach((geometry) => geometry.dispose())
    this.materials.forEach((material) => material.dispose())
    this.textures.forEach((texture) => texture.dispose())
    this.objects.forEach((object) => object.presence.reset())
    this.renderer.dispose()
  }

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault()
    this.frameLoop.contextLost()
  }
  private readonly handleContextRestored = (): void => this.frameLoop.contextRestored()

  private readonly resize = (): void => {
    if (this.disposed) return
    const width = Math.max(1, this.canvas.clientWidth)
    const height = Math.max(1, this.canvas.clientHeight)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }

  private readonly renderFrame = (nowMs: number): void => {
    if (this.disposed) return
    let anyVisible = false
    const seconds = nowMs / 1000
    for (const [id, object] of this.objects) {
      const presence = object.presence.sample(nowMs)
      object.root.visible = presence.visible && Boolean(presence.pose?.transform)
      if (!object.root.visible || !presence.pose?.transform) continue
      anyVisible = true
      const semantic = presence.pose
      const transform = semantic.transform!
      object.root.position.set(transform.position.x, transform.position.y, transform.position.z)
      object.root.quaternion.set(transform.quaternion.x, transform.quaternion.y, transform.quaternion.z, transform.quaternion.w)
      object.root.scale.setScalar(transform.scale * presence.scaleMultiplier)
      object.debug.visible = this.debugEnabled
      this.applyFeedback(object, presence.opacity * semantic.opacity)
      object.body.rotation.set(seconds * 0.22, seconds * (id === 'cube' ? -0.26 : 0.34), seconds * 0.14)
      object.accents.rotation.z = seconds * (id === 'orb' ? -0.34 : 0.46)
      object.accents.rotation.x = Math.sin(seconds * 0.37) * 0.16
    }
    if (anyVisible || this.renderedVisibleFrame) this.renderer.render(this.scene, this.camera)
    this.renderedVisibleFrame = anyVisible
  }

  private createObject(id: SpatialObjectId): void {
    const root = new THREE.Group()
    const body = new THREE.Group()
    const accents = new THREE.Group()
    const debug = new THREE.Group()
    const renderObject: RenderObject = {
      root, body, accents, debug,
      presence: new SpatialPresenceController<SpatialObject>(() => id),
      materials: new Set(),
      feedback: 'free',
    }
    root.name = `workspace-${id}`
    root.visible = false
    debug.visible = false
    root.add(body, accents, debug)
    this.scene.add(root)
    this.objects.set(id, renderObject)
    if (id === 'core') this.buildCore(renderObject)
    else if (id === 'cube') this.buildCube(renderObject)
    else this.buildOrb(renderObject)
  }

  private buildCore(object: RenderObject): void {
    const cyan = 0x70f6ff
    const blue = 0x35aeea
    const amber = 0xffc86b
    object.body.add(this.mesh(new THREE.IcosahedronGeometry(0.48, 1), { color: cyan, wireframe: true }, 0.72, object))
    object.body.add(this.mesh(new THREE.OctahedronGeometry(0.26, 0), { color: blue, wireframe: true }, 0.38, object))
    object.body.add(this.mesh(new THREE.SphereGeometry(0.58, 12, 8), { color: blue, side: THREE.BackSide }, 0.065, object))
    const ringGeometry = this.geometry(new THREE.TorusGeometry(0.67, 0.012, 4, 48))
    ;[[0.18, 0.58, 0], [1.12, -0.32, 0.8], [-0.72, 0.22, 1.45]].forEach(([x, y, z], index) => {
      const ring = this.mesh(ringGeometry, { color: index === 2 ? amber : cyan }, 0.44 - index * 0.06, object)
      ring.rotation.set(x, y, z)
      object.accents.add(ring)
    })
    const nodeGeometry = this.geometry(new THREE.SphereGeometry(0.035, 6, 4))
    for (let index = 0; index < 5; index += 1) {
      const pivot = new THREE.Group()
      const node = this.mesh(nodeGeometry, { color: index % 2 ? amber : cyan }, 0.72, object)
      node.position.x = 0.76 + (index % 2) * 0.08
      pivot.rotation.set(index * 0.56, index * 1.21, index * 0.83)
      pivot.add(node)
      object.accents.add(pivot)
    }
  }

  private buildCube(object: RenderObject): void {
    object.body.add(this.mesh(new THREE.BoxGeometry(0.78, 0.78, 0.78), { color: 0x70f6ff, wireframe: true }, 0.72, object))
    object.body.add(this.mesh(new THREE.OctahedronGeometry(0.22, 0), { color: 0xffc86b, wireframe: true }, 0.58, object))
    const frame = this.mesh(new THREE.BoxGeometry(0.58, 0.58, 0.58), { color: 0x35aeea, wireframe: true }, 0.28, object)
    frame.rotation.set(0.4, 0.55, 0.2)
    object.accents.add(frame)
  }

  private buildOrb(object: RenderObject): void {
    object.body.add(this.mesh(new THREE.IcosahedronGeometry(0.52, 1), { color: 0x35aeea, wireframe: true }, 0.68, object))
    const ringGeometry = this.geometry(new THREE.TorusGeometry(0.66, 0.014, 4, 40))
    const first = this.mesh(ringGeometry, { color: 0x70f6ff }, 0.48, object)
    first.rotation.x = 0.72
    const second = this.mesh(ringGeometry, { color: 0xffc86b }, 0.38, object)
    second.rotation.set(-0.52, 0.4, 0.9)
    object.accents.add(first, second)
    const nodeGeometry = this.geometry(new THREE.SphereGeometry(0.045, 6, 4))
    for (const x of [-0.74, 0.74]) {
      const node = this.mesh(nodeGeometry, { color: 0xffc86b }, 0.78, object)
      node.position.x = x
      object.accents.add(node)
    }
  }

  private buildDebug(object: RenderObject, id: SpatialObjectId): void {
    const axes = new THREE.AxesHelper(0.45)
    const axesMaterials = Array.isArray(axes.material) ? axes.material : [axes.material]
    axesMaterials.forEach((material) => this.trackMaterial(material, 0.9, object))
    this.geometries.add(axes.geometry)
    object.debug.add(axes)
    let labelTexture: THREE.CanvasTexture | null = null
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas')
      canvas.width = 256
      canvas.height = 64
      const context = canvas.getContext('2d')
      if (context) {
        context.clearRect(0, 0, canvas.width, canvas.height)
        context.fillStyle = '#d9fbff'
        context.font = '700 32px ui-monospace, monospace'
        context.textAlign = 'center'
        context.textBaseline = 'middle'
        context.fillText(id.toUpperCase(), canvas.width / 2, canvas.height / 2)
        labelTexture = new THREE.CanvasTexture(canvas)
        this.textures.add(labelTexture)
      }
    }
    const label = new THREE.Sprite(this.trackMaterial(new THREE.SpriteMaterial({
      color: 0xd9fbff,
      depthWrite: false,
      map: labelTexture,
    }), 0.9, object))
    label.name = `debug-label-${id.toUpperCase()}`
    label.userData.label = id.toUpperCase()
    label.position.set(0, 0.88, 0)
    label.scale.set(0.42, 0.12, 1)
    object.debug.add(label)
  }

  private mesh(
    geometry: THREE.BufferGeometry,
    parameters: THREE.MeshBasicMaterialParameters,
    opacity: number,
    object: RenderObject,
  ): THREE.Mesh {
    return new THREE.Mesh(this.geometry(geometry), this.trackMaterial(new THREE.MeshBasicMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...parameters, opacity,
    }), opacity, object))
  }

  private geometry<T extends THREE.BufferGeometry>(geometry: T): T {
    this.geometries.add(geometry)
    return geometry
  }

  private trackMaterial<T extends THREE.Material>(material: T, opacity: number, object: RenderObject): T {
    material.transparent = true
    this.materials.add(material)
    object.materials.add(material)
    this.baseOpacity.set(material, opacity)
    if ('color' in material && material.color instanceof THREE.Color) this.baseColor.set(material, material.color.clone())
    return material
  }

  private applyFeedback(object: RenderObject, opacity: number): void {
    const style = FEEDBACK_STYLE[object.feedback]
    for (const material of object.materials) {
      if ('opacity' in material) material.opacity = (this.baseOpacity.get(material) ?? 1) * opacity * style.opacity
      const base = this.baseColor.get(material)
      if (base && 'color' in material && material.color instanceof THREE.Color) {
        material.color.copy(base)
        if (style.color !== null) material.color.lerp(style.color, style.mix)
      }
    }
  }
}

/** Compatibility name retained for imports from Iterations 5–8. */
export { SpatialWorkspaceRenderer as PalmHologramRenderer }
