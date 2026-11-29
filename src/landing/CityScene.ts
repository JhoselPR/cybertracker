import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { dampToward, ENTRY_FLIGHT_MS, entryFlight, type RigState } from './cameraRig'
import { createRandom, generateCity, type TowerAccent } from './cityLayout'
import { LANDING_HAND_CONNECTIONS, samplePoseCycle } from './handPoses'
import { QualityGovernor, type QualityTier } from './qualityGovernor'

export interface CitySceneOptions {
  reducedMotion: boolean
  mobile: boolean
  /** Called once if the browser drops the WebGL context, so the landing can fall back to its SVG hand. */
  onContextLost?: () => void
}

const FOG_COLOR = new THREE.Color('#050a1c')
const ACCENT_HEX: Record<TowerAccent, string> = {
  cyan: '#38e8ff',
  magenta: '#ff3cc7',
  blue: '#287dff',
  amber: '#f1b94a',
}
const RAIN_BY_TIER: Record<QualityTier, number> = { high: 2500, medium: 1200, low: 500 }
const BLOOM_BY_TIER: Record<QualityTier, number> = { high: 1.1, medium: 0.7, low: 0 }
const RAIN_MAX = RAIN_BY_TIER.high
const RAIN_AREA = 46
const RAIN_HEIGHT = 42
const TRAFFIC_COUNT = 40
const HAND_SCALE = 7
const HAND_ORIGIN = new THREE.Vector3(0, 1.5, 0)
const CAMERA_RADIUS = 22
const CAMERA_TARGET = new THREE.Vector3(0, 5, 0)
/** Landscape: the hand sits right of centre, clear of the title column. */
const LANDSCAPE_VIEW_SHIFT = 0.15
/** Portrait: the hand drops into the gap between the pre-flight list and the CTA. */
const PORTRAIT_VIEW_DROP = 0.2

const TOWER_VERTEX = /* glsl */ `
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying float vLocalY;
  varying vec3 vAccent;
  void main() {
    mat4 world = modelMatrix * instanceMatrix;
    vec4 position4 = world * vec4(position, 1.0);
    vWorld = position4.xyz;
    vNormal = normalize(mat3(world) * normal);
    vLocalY = position.y;
    vAccent = instanceColor;
    gl_Position = projectionMatrix * viewMatrix * position4;
  }
`

const TOWER_FRAGMENT = /* glsl */ `
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uTime;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying float vLocalY;
  varying vec3 vAccent;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  void main() {
    vec3 n = normalize(vNormal);
    vec3 color = vec3(0.006, 0.011, 0.028);
    if (abs(n.y) < 0.5) {
      float u = abs(n.x) > 0.5 ? vWorld.z : vWorld.x;
      vec2 cell = vec2(u / 0.85, vWorld.y / 1.25);
      vec2 id = floor(cell);
      vec2 f = fract(cell);
      float pane = step(0.2, f.x) * step(f.x, 0.8) * step(0.28, f.y) * step(f.y, 0.72);
      float seed = hash(id + n.xz * 13.0);
      float lit = step(0.64, seed);
      float flicker = 0.8 + 0.2 * sin(uTime * 0.7 + seed * 50.0);
      vec3 tint = mix(vAccent, vec3(1.0, 0.78, 0.52), step(0.93, seed));
      color += pane * lit * tint * 0.85 * flicker;
      // Thin vertical neon seam on some facades.
      float seam = step(0.985, fract(u * 0.12 + hash(n.xz + floor(vWorld.xz * 0.02)) ));
      color += seam * vAccent * 0.9;
    }
    color += vAccent * smoothstep(0.965, 1.0, vLocalY) * 1.8;
    float distance = length(vWorld - cameraPosition);
    float fog = 1.0 - exp(-pow(uFogDensity * distance, 2.0));
    gl_FragColor = vec4(mix(color, uFogColor, fog), 1.0);
  }
`

function accentColor(accent: TowerAccent, intensity = 1): THREE.Color {
  return new THREE.Color(ACCENT_HEX[accent]).multiplyScalar(intensity)
}

export class CityScene {
  private readonly canvas: HTMLCanvasElement
  private readonly options: CitySceneOptions
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400)
  private readonly composer: EffectComposer
  private readonly bloom: UnrealBloomPass
  private readonly outputPass = new OutputPass()
  private readonly governor: QualityGovernor
  private readonly random = createRandom(0x51A7)

  private readonly towerMaterial: THREE.ShaderMaterial
  private readonly rain: THREE.LineSegments
  private readonly rainPositions: Float32Array
  private readonly traffic: THREE.InstancedMesh
  private readonly trafficLanes: { axis: 'x' | 'z'; offset: number; height: number; speed: number; phase: number }[] = []
  private readonly searchlights: THREE.Mesh[] = []
  private readonly motes: THREE.Points
  private readonly hand = new THREE.Group()
  private readonly bones: THREE.InstancedMesh
  private readonly joints: THREE.InstancedMesh
  private readonly halo: THREE.Group

  private readonly pose = new Float32Array(63)
  private readonly rig: RigState = { x: 0, y: 0 }
  private readonly pointer: RigState = { x: 0, y: 0 }
  private readonly scratch = {
    matrix: new THREE.Matrix4(),
    position: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    scale: new THREE.Vector3(),
    a: new THREE.Vector3(),
    b: new THREE.Vector3(),
    up: new THREE.Vector3(0, 1, 0),
  }

  private viewWidth = 1
  private viewHeight = 1
  private appliedViewShift = Number.NaN
  private frame: number | null = null
  private lastFrameMs: number | null = null
  private elapsedMs = 0
  private appliedTier: QualityTier
  private entryStartMs: number | null = null
  private entryPromise: Promise<void> | null = null
  private resolveEntry: (() => void) | null = null
  private entryFallback: ReturnType<typeof setTimeout> | null = null
  private isDisposed = false

  constructor(canvas: HTMLCanvasElement, options: CitySceneOptions) {
    this.canvas = canvas
    this.options = options
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
    this.renderer.setClearColor(FOG_COLOR, 1)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.15

    this.scene.background = FOG_COLOR
    this.scene.fog = new THREE.FogExp2(FOG_COLOR, 0.022)

    this.governor = new QualityGovernor(options.mobile ? 'medium' : 'high')
    this.appliedTier = this.governor.tier

    this.towerMaterial = this.buildTowers()
    this.buildGround()
    this.buildSigns()
    this.buildSearchlights()
    ;({ rain: this.rain, positions: this.rainPositions } = this.buildRain())
    this.traffic = this.buildTraffic()
    this.motes = this.buildMotes()
    ;({ bones: this.bones, joints: this.joints, halo: this.halo } = this.buildHand())

    this.composer = new EffectComposer(this.renderer)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), BLOOM_BY_TIER[this.appliedTier], 0.65, 0.12)
    this.composer.addPass(this.bloom)
    this.composer.addPass(this.outputPass)
    this.applyTier(this.appliedTier)

    canvas.addEventListener('webglcontextlost', this.handleContextLost)
    const { width, height } = canvas.getBoundingClientRect()
    this.resize(width || window.innerWidth, height || window.innerHeight)
  }

  get disposed(): boolean {
    return this.isDisposed
  }

  start(): void {
    if (this.isDisposed) return
    this.update(0)
    this.composer.render()
    if (this.options.reducedMotion || this.frame !== null) return
    this.frame = requestAnimationFrame(this.tick)
  }

  setPointer(nx: number, ny: number): void {
    this.pointer.x = Math.max(-1, Math.min(1, nx))
    this.pointer.y = Math.max(-1, Math.min(1, ny))
  }

  resize(width: number, height: number): void {
    if (this.isDisposed || width <= 0 || height <= 0) return
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5)
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(width, height, false)
    this.composer.setPixelRatio(ratio)
    this.composer.setSize(width, height)
    this.viewWidth = width
    this.viewHeight = height
    this.camera.aspect = width / height
    this.appliedViewShift = Number.NaN
    this.updateCamera(0)
    if (this.options.reducedMotion || this.frame === null) this.composer.render()
  }

  beginEntry(): Promise<void> {
    if (this.entryPromise) return this.entryPromise
    if (this.options.reducedMotion || this.isDisposed || this.frame === null) {
      this.entryPromise = Promise.resolve()
      return this.entryPromise
    }
    this.entryStartMs = this.elapsedMs
    this.entryPromise = new Promise<void>((resolve) => {
      this.resolveEntry = resolve
    })
    // rAF stops in hidden tabs; never let the flight hold the workspace hostage.
    this.entryFallback = setTimeout(() => this.finishEntry(), ENTRY_FLIGHT_MS + 400)
    return this.entryPromise
  }

  dispose(): void {
    if (this.isDisposed) return
    this.isDisposed = true
    if (this.frame !== null) cancelAnimationFrame(this.frame)
    this.frame = null
    this.finishEntry()
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost)

    const textures = new Set<THREE.Texture>()
    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh
      mesh.geometry?.dispose()
      const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []
      for (const material of materials) {
        const map = (material as THREE.MeshBasicMaterial).map
        if (map) textures.add(map)
        material.dispose()
      }
      if (object instanceof THREE.InstancedMesh) object.dispose()
    })
    textures.forEach((texture) => texture.dispose())
    this.bloom.dispose()
    this.outputPass.dispose()
    this.composer.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }

  private readonly handleContextLost = (event: Event) => {
    event.preventDefault()
    if (this.frame !== null) cancelAnimationFrame(this.frame)
    this.frame = null
    this.finishEntry()
    this.options.onContextLost?.()
  }

  private readonly tick = (now: number) => {
    if (this.isDisposed) return
    this.frame = requestAnimationFrame(this.tick)
    const dt = this.lastFrameMs === null ? 16 : Math.min(100, Math.max(0, now - this.lastFrameMs))
    this.lastFrameMs = now
    if (document.hidden) return

    const tier = this.governor.sample(dt)
    if (tier !== this.appliedTier) this.applyTier(tier)
    this.update(dt)
    this.composer.render()

    if (this.entryStartMs !== null && this.elapsedMs - this.entryStartMs >= ENTRY_FLIGHT_MS) this.finishEntry()
  }

  private finishEntry(): void {
    if (this.entryFallback !== null) clearTimeout(this.entryFallback)
    this.entryFallback = null
    const resolve = this.resolveEntry
    this.resolveEntry = null
    resolve?.()
  }

  private applyTier(tier: QualityTier): void {
    this.appliedTier = tier
    this.rain.geometry.setDrawRange(0, RAIN_BY_TIER[tier] * 2)
    this.bloom.enabled = BLOOM_BY_TIER[tier] > 0
    this.bloom.strength = BLOOM_BY_TIER[tier]
  }

  private update(dtMs: number): void {
    this.elapsedMs += dtMs
    const t = this.elapsedMs
    const seconds = t / 1000
    this.towerMaterial.uniforms.uTime.value = seconds

    this.updateCamera(dtMs)
    this.updateHand(t)
    this.updateRain(dtMs / 1000)
    this.updateTraffic(seconds)

    this.searchlights.forEach((beam, index) => {
      beam.rotation.z = Math.sin(seconds * 0.25 + index * 2.1) * 0.35
      beam.rotation.x = Math.cos(seconds * 0.19 + index * 1.3) * 0.2
    })
    this.motes.rotation.y = seconds * 0.05
    this.motes.position.y = Math.sin(seconds * 0.4) * 0.3
  }

  private updateCamera(dtMs: number): void {
    dampToward(this.rig, this.pointer, dtMs)
    const seconds = this.elapsedMs / 1000
    const flight = this.entryStartMs === null ? entryFlight(0) : entryFlight(this.elapsedMs - this.entryStartMs)
    const sway = Math.sin(seconds * 0.07) * 0.32 + this.rig.x * 0.22
    const radius = CAMERA_RADIUS + flight.dolly
    this.camera.position.set(
      Math.sin(sway) * radius + this.rig.x * 2.5,
      6.8 - this.rig.y * 2.2 + Math.sin(seconds * 0.23) * 0.35 - flight.progress * 1.6,
      Math.cos(sway) * radius,
    )
    // Ease the framing back to centre during the flight so the camera dives straight into the hand.
    const aspect = this.viewWidth / this.viewHeight
    const settle = 1 - flight.progress
    const shiftX = aspect > 1.1 ? LANDSCAPE_VIEW_SHIFT * settle : 0
    const shiftY = aspect < 0.9 ? PORTRAIT_VIEW_DROP * settle : 0
    const shift = shiftX + shiftY
    if (this.camera.fov !== flight.fov || shift !== this.appliedViewShift) {
      this.camera.fov = flight.fov
      this.appliedViewShift = shift
      if (shift > 0) this.camera.setViewOffset(this.viewWidth, this.viewHeight, -shiftX * this.viewWidth, -shiftY * this.viewHeight, this.viewWidth, this.viewHeight)
      else this.camera.clearViewOffset()
      this.camera.updateProjectionMatrix()
    }
    this.camera.lookAt(CAMERA_TARGET)
    this.camera.rotateZ(-this.rig.x * 0.04)
    this.canvas.parentElement?.style.setProperty('--entry-flash', flight.flash.toFixed(3))
  }

  private updateHand(timeMs: number): void {
    samplePoseCycle(timeMs, this.pose)
    const seconds = timeMs / 1000
    this.hand.rotation.y = Math.sin(seconds * 0.35) * 0.55
    this.hand.position.y = HAND_ORIGIN.y + Math.sin(seconds * 0.9) * 0.18
    this.halo.rotation.z = seconds * 0.6

    const { matrix, position, quaternion, scale, a, b, up } = this.scratch
    LANDING_HAND_CONNECTIONS.forEach(([start, end], index) => {
      a.fromArray(this.pose, start * 3)
      b.fromArray(this.pose, end * 3)
      position.addVectors(a, b).multiplyScalar(0.5)
      b.sub(a)
      const length = b.length()
      quaternion.setFromUnitVectors(up, length > 0 ? b.divideScalar(length) : up)
      scale.set(1, length, 1)
      this.bones.setMatrixAt(index, matrix.compose(position, quaternion, scale))
    })
    this.bones.instanceMatrix.needsUpdate = true

    quaternion.identity()
    for (let index = 0; index < 21; index += 1) {
      const tip = index === 4 || index === 8 || index === 12 || index === 16 || index === 20
      position.fromArray(this.pose, index * 3)
      scale.setScalar(tip ? 1.35 : 1)
      this.joints.setMatrixAt(index, matrix.compose(position, quaternion, scale))
    }
    this.joints.instanceMatrix.needsUpdate = true
  }

  private updateRain(dt: number): void {
    const positions = this.rainPositions
    const fall = 34 * dt
    const drift = 4 * dt
    const count = RAIN_BY_TIER[this.appliedTier]
    for (let i = 0; i < count; i += 1) {
      const o = i * 6
      positions[o + 1] -= fall
      positions[o + 4] -= fall
      positions[o] += drift
      positions[o + 3] += drift
      if (positions[o + 4] < 0) {
        const x = (this.random() * 2 - 1) * RAIN_AREA
        const z = (this.random() * 2 - 1) * RAIN_AREA
        const y = RAIN_HEIGHT * (0.8 + this.random() * 0.2)
        positions.set([x, y, z, x + 0.1, y - 0.9, z], o)
      }
    }
    this.rain.geometry.attributes.position.needsUpdate = true
  }

  private updateTraffic(seconds: number): void {
    const { matrix, position, quaternion, scale } = this.scratch
    const span = 240
    this.trafficLanes.forEach((lane, index) => {
      const travel = ((lane.phase + seconds * lane.speed) % span + span) % span - span / 2
      if (lane.axis === 'x') position.set(travel, lane.height, lane.offset)
      else position.set(lane.offset, lane.height, travel)
      quaternion.setFromAxisAngle(this.scratch.up, lane.axis === 'x' ? 0 : Math.PI / 2)
      scale.set(1, 1, 1)
      this.traffic.setMatrixAt(index, matrix.compose(position, quaternion, scale))
    })
    this.traffic.instanceMatrix.needsUpdate = true
  }

  private buildTowers(): THREE.ShaderMaterial {
    const towers = generateCity({ seed: 0xC7B3, count: this.options.mobile ? 160 : 420, radius: 140, clearRadius: 14 })
    const geometry = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
    const material = new THREE.ShaderMaterial({
      vertexShader: TOWER_VERTEX,
      fragmentShader: TOWER_FRAGMENT,
      uniforms: {
        uFogColor: { value: FOG_COLOR.clone() },
        uFogDensity: { value: 0.022 },
        uTime: { value: 0 },
      },
    })
    const mesh = new THREE.InstancedMesh(geometry, material, towers.length)
    const matrix = new THREE.Matrix4()
    towers.forEach((tower, index) => {
      matrix.makeScale(tower.width, tower.height, tower.depth).setPosition(tower.x, 0, tower.z)
      mesh.setMatrixAt(index, matrix)
      mesh.setColorAt(index, accentColor(tower.accent))
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.frustumCulled = false
    this.scene.add(mesh)
    return material
  }

  private buildGround(): void {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#02040c' }),
    )
    this.scene.add(ground)

    const grid = new THREE.GridHelper(420, 168, new THREE.Color('#38e8ff'), new THREE.Color('#287dff'))
    const gridMaterial = grid.material as THREE.LineBasicMaterial
    gridMaterial.transparent = true
    gridMaterial.opacity = 0.32
    grid.position.y = 0.02
    this.scene.add(grid)
  }

  private buildSigns(): void {
    const towers = generateCity({ seed: 0xC7B3, count: this.options.mobile ? 160 : 420, radius: 140, clearRadius: 14 })
      .filter((tower) => tower.height > 22)
      .slice(0, 48)
    const geometry = new THREE.PlaneGeometry(1, 1)
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false })
    const signs = new THREE.InstancedMesh(geometry, material, towers.length)
    const matrix = new THREE.Matrix4()
    const rotation = new THREE.Matrix4()
    towers.forEach((tower, index) => {
      const vertical = index % 3 !== 0
      const width = vertical ? 0.7 : tower.width * 0.8
      const height = vertical ? tower.height * (0.25 + this.random() * 0.3) : 1.1
      const y = vertical ? tower.height * 0.45 + this.random() * tower.height * 0.2 : tower.height * (0.5 + this.random() * 0.35)
      // Face the sign toward the centre so the camera sees most of them.
      const facing = Math.atan2(-tower.x, -tower.z)
      const offset = Math.max(tower.width, tower.depth) * 0.55
      rotation.makeRotationY(facing)
      matrix.makeScale(width, height, 1).premultiply(rotation)
      matrix.setPosition(tower.x + Math.sin(facing) * offset, y, tower.z + Math.cos(facing) * offset)
      signs.setMatrixAt(index, matrix)
      signs.setColorAt(index, accentColor(index % 4 === 0 ? 'magenta' : tower.accent, 2.4))
    })
    signs.instanceMatrix.needsUpdate = true
    signs.frustumCulled = false
    this.scene.add(signs)
  }

  private buildSearchlights(): void {
    const geometry = new THREE.ConeGeometry(7, 140, 24, 1, true).translate(0, -70, 0).rotateX(Math.PI)
    const spots: [number, number, TowerAccent][] = [[-58, -70, 'cyan'], [64, -84, 'magenta'], [-20, -120, 'blue']]
    for (const [x, z, accent] of spots) {
      const beam = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
        color: accentColor(accent, 0.5),
        transparent: true,
        opacity: 0.07,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      }))
      beam.position.set(x, 0, z)
      this.searchlights.push(beam)
      this.scene.add(beam)
    }
  }

  private buildRain(): { rain: THREE.LineSegments; positions: Float32Array } {
    const positions = new Float32Array(RAIN_MAX * 6)
    for (let i = 0; i < RAIN_MAX; i += 1) {
      const x = (this.random() * 2 - 1) * RAIN_AREA
      const z = (this.random() * 2 - 1) * RAIN_AREA
      const y = this.random() * RAIN_HEIGHT
      positions.set([x, y, z, x + 0.1, y - 0.9, z], i * 6)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage))
    const rain = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
      color: new THREE.Color('#9fdcff'),
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }))
    rain.frustumCulled = false
    this.scene.add(rain)
    return { rain, positions }
  }

  private buildTraffic(): THREE.InstancedMesh {
    const geometry = new THREE.BoxGeometry(2.2, 0.16, 0.16)
    const material = new THREE.MeshBasicMaterial({ toneMapped: false })
    const traffic = new THREE.InstancedMesh(geometry, material, TRAFFIC_COUNT)
    const heights = [11, 17, 26]
    for (let index = 0; index < TRAFFIC_COUNT; index += 1) {
      const forward = index % 2 === 0
      this.trafficLanes.push({
        axis: index % 3 === 0 ? 'z' : 'x',
        offset: (this.random() * 2 - 1) * 90 + (this.random() < 0.5 ? -18 : 18),
        height: heights[index % heights.length] + this.random() * 2,
        speed: (forward ? 1 : -1) * (16 + this.random() * 22),
        phase: this.random() * 240,
      })
      traffic.setColorAt(index, accentColor(forward ? 'cyan' : 'amber', forward ? 2.2 : 2.8))
    }
    traffic.frustumCulled = false
    this.scene.add(traffic)
    return traffic
  }

  private buildMotes(): THREE.Points {
    const count = this.options.mobile ? 220 : 520
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    const palette = [accentColor('cyan', 1.6), accentColor('magenta', 1.6), accentColor('blue', 1.4)]
    for (let i = 0; i < count; i += 1) {
      const angle = this.random() * Math.PI * 2
      const radius = 3 + this.random() * 11
      positions.set([Math.cos(angle) * radius, this.random() * 16, Math.sin(angle) * radius], i * 3)
      const color = palette[i % palette.length]
      colors.set([color.r, color.g, color.b], i * 3)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    const motes = new THREE.Points(geometry, new THREE.PointsMaterial({
      size: 0.09,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }))
    this.scene.add(motes)
    return motes
  }

  private buildHand(): { bones: THREE.InstancedMesh; joints: THREE.InstancedMesh; halo: THREE.Group } {
    this.hand.position.copy(HAND_ORIGIN)
    this.hand.scale.setScalar(HAND_SCALE)

    const bones = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.011, 0.011, 1, 6, 1, true),
      new THREE.MeshBasicMaterial({ color: accentColor('cyan', 2.1), toneMapped: false }),
      LANDING_HAND_CONNECTIONS.length,
    )
    const joints = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.021, 1),
      new THREE.MeshBasicMaterial({ color: accentColor('magenta', 1.9), toneMapped: false }),
      21,
    )
    bones.frustumCulled = false
    joints.frustumCulled = false
    this.hand.add(bones, joints)

    // Holographic projector: rotating rings and a faint scan column under the hand.
    const halo = new THREE.Group()
    const ringMaterial = (accent: TowerAccent, opacity: number) => new THREE.MeshBasicMaterial({
      color: accentColor(accent, 1.8),
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
    const outer = new THREE.Mesh(new THREE.RingGeometry(3.1, 3.18, 96, 1, 0, Math.PI * 1.6), ringMaterial('cyan', 0.9))
    const inner = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.34, 64), ringMaterial('magenta', 0.7))
    const ticks = new THREE.Mesh(new THREE.RingGeometry(3.4, 3.7, 48, 1), ringMaterial('blue', 0.25))
    inner.rotation.z = Math.PI / 5
    halo.add(outer, inner, ticks)
    halo.rotation.x = -Math.PI / 2
    halo.position.set(0, 0.05, 0)

    const column = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 3.2, 9, 48, 1, true).translate(0, 4.5, 0),
      new THREE.MeshBasicMaterial({
        color: accentColor('cyan', 0.6),
        transparent: true,
        opacity: 0.032,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    )
    this.scene.add(this.hand, halo, column)
    return { bones, joints, halo }
  }
}
