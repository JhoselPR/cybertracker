import { useEffect, useRef } from 'react'
import type { CityScene } from './CityScene'
import { finishSceneEntry } from './entryLifecycle'

export type LandingSceneStatus = 'loading' | 'ready' | 'unavailable'

interface LandingSceneProps {
  entering: boolean
  onEntryComplete: () => void
  onStatusChange: (status: LandingSceneStatus) => void
}

const ORIENTATION_RANGE_DEG = 30
const clampUnit = (value: number) => Math.max(-1, Math.min(1, value))

function supportsWebGL2(): boolean {
  try {
    const probe = document.createElement('canvas')
    const context = probe.getContext('webgl2')
    context?.getExtension('WEBGL_lose_context')?.loseContext()
    return Boolean(context)
  } catch {
    return false
  }
}

/** iOS gates motion sensors behind a permission prompt; the landing never asks for it. */
function orientationAvailableWithoutPrompt(): boolean {
  if (typeof DeviceOrientationEvent === 'undefined') return false
  const gated = DeviceOrientationEvent as unknown as { requestPermission?: unknown }
  return typeof gated.requestPermission !== 'function'
}

export function LandingScene({ entering, onEntryComplete, onStatusChange }: LandingSceneProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<CityScene | null>(null)
  const enteringRef = useRef(false)
  const entryStartedRef = useRef(false)
  const callbacksRef = useRef({ onEntryComplete, onStatusChange })

  useEffect(() => {
    callbacksRef.current = { onEntryComplete, onStatusChange }
  })

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const section = host.parentElement
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const mobile = window.matchMedia('(pointer: coarse)').matches
    let cancelled = false
    let canvas: HTMLCanvasElement | null = null

    const applyPointer = (nx: number, ny: number) => {
      section?.style.setProperty('--tilt-x', nx.toFixed(3))
      section?.style.setProperty('--tilt-y', ny.toFixed(3))
      sceneRef.current?.setPointer(nx, ny)
    }
    const handlePointer = (event: PointerEvent) => {
      applyPointer((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1)
    }
    const handleOrientation = (event: DeviceOrientationEvent) => {
      if (event.gamma === null || event.beta === null) return
      // A phone is usually held tilted ~45° toward the viewer.
      applyPointer(clampUnit(event.gamma / ORIENTATION_RANGE_DEG), clampUnit((event.beta - 45) / ORIENTATION_RANGE_DEG))
    }
    const useOrientation = !reducedMotion && orientationAvailableWithoutPrompt()
    if (!reducedMotion) window.addEventListener('pointermove', handlePointer, { passive: true })
    if (useOrientation) window.addEventListener('deviceorientation', handleOrientation)

    const resizeObserver = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      sceneRef.current?.resize(width, height)
    })
    resizeObserver.observe(host)

    if (!supportsWebGL2()) {
      callbacksRef.current.onStatusChange('unavailable')
    } else {
      import('./CityScene')
        .then(({ CityScene }) => {
          // Unmounted, or the user already entered: never build a scene nobody will see.
          if (cancelled || enteringRef.current) return
          canvas = document.createElement('canvas')
          canvas.className = 'landing-scene-canvas'
          host.appendChild(canvas)
          try {
            const scene = new CityScene(canvas, {
              reducedMotion,
              mobile,
              onContextLost: () => callbacksRef.current.onStatusChange('unavailable'),
            })
            sceneRef.current = scene
            scene.start()
            callbacksRef.current.onStatusChange('ready')
          } catch {
            canvas.remove()
            canvas = null
            callbacksRef.current.onStatusChange('unavailable')
          }
        })
        .catch(() => {
          if (!cancelled) callbacksRef.current.onStatusChange('unavailable')
        })
    }

    return () => {
      cancelled = true
      window.removeEventListener('pointermove', handlePointer)
      if (useOrientation) window.removeEventListener('deviceorientation', handleOrientation)
      resizeObserver.disconnect()
      sceneRef.current?.dispose()
      sceneRef.current = null
      canvas?.remove()
    }
  }, [])

  useEffect(() => {
    if (!entering || entryStartedRef.current) return
    enteringRef.current = true
    entryStartedRef.current = true
    const scene = sceneRef.current
    if (!scene) {
      callbacksRef.current.onEntryComplete()
      return
    }
    void scene.beginEntry().then(() => {
      if (sceneRef.current === scene) sceneRef.current = null
      finishSceneEntry(scene, () => callbacksRef.current.onEntryComplete())
    })
  }, [entering])

  return (
    <div ref={hostRef} className="landing-scene" aria-hidden="true">
      <div className="landing-entry-flash" />
    </div>
  )
}
