import { useEffect, useRef, useState } from 'react'
import { DebugPanel } from './components/DebugPanel'
import { PalmHologram } from './components/PalmHologram'
import { OnboardingDialog } from './components/OnboardingDialog'
import { StatusOverlay } from './components/StatusOverlay'
import { CyberHud } from './components/hud/CyberHud'
import { useHandTracking } from './hooks/useHandTracking'
import { useInteractionStore } from './hooks/useInteractionStore'
import { createInteractionRuntime } from './lib/interaction-bridge'
import { createSpatialInteractionRuntime } from './lib/spatial-interaction'
import type { PalmHologramStatus } from './lib/rendering/connectPalmHologram'

function disposeAfterStrictModeProbe(
  lifecycleEpochRef: { current: number },
  epoch: number,
  dispose: () => void,
): void {
  queueMicrotask(() => {
    if (lifecycleEpochRef.current === epoch) dispose()
  })
}

export default function Workspace() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [runtime] = useState(createInteractionRuntime)
  const [spatialRuntime] = useState(createSpatialInteractionRuntime)
  const [onboardingOpen, setOnboardingOpen] = useState(true)
  const [rendererStatus, setRendererStatus] = useState<PalmHologramStatus>('initializing')
  const snapshot = useInteractionStore(runtime)
  const debugEnabledRef = useRef(snapshot.debug)
  useEffect(() => {
    debugEnabledRef.current = snapshot.debug
  }, [snapshot.debug])
  useEffect(() => {
    if (!import.meta.env.DEV || !snapshot.debug) return
    const resetHologram = (event: KeyboardEvent) => {
      const target = event.target
      if (event.key.toLowerCase() !== 'r' || (target instanceof HTMLElement
        && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)))) return
      spatialRuntime.reset(event.timeStamp)
    }
    window.addEventListener('keydown', resetHologram)
    return () => window.removeEventListener('keydown', resetHologram)
  }, [snapshot.debug, spatialRuntime])
  const lifecycleEpochRef = useRef(0)
  useEffect(() => {
    const epoch = ++lifecycleEpochRef.current
    return () => disposeAfterStrictModeProbe(lifecycleEpochRef, epoch, () => {
      // React development StrictMode remounts effects; only dispose a runtime that stayed unmounted.
      spatialRuntime.dispose()
      runtime.dispose()
    })
  }, [runtime, spatialRuntime])
  const { status, debug, handPresence, retry } = useHandTracking(
    videoRef,
    canvasRef,
    runtime,
    spatialRuntime,
    debugEnabledRef,
  )
  const dismissOnboarding = () => {
    setOnboardingOpen(false)
    queueMicrotask(() => document.querySelector<HTMLButtonElement>('[data-target-id="workspace:core"]')?.focus())
  }

  return (
    <main className="tracker-shell">
      <video
        ref={videoRef}
        className="camera-feed"
        autoPlay
        muted
        playsInline
        aria-label="Front-facing camera feed"
      />
      {import.meta.env.DEV && (
        <canvas ref={canvasRef} className="tracking-layer" data-visible={snapshot.debug || undefined} aria-hidden="true" />
      )}
      <PalmHologram
        channel={spatialRuntime.channel}
        debug={snapshot.debug}
        enabled={status.kind === 'ready'}
        onStatus={setRendererStatus}
      />
      <CyberHud
        runtime={runtime}
        spatialRuntime={spatialRuntime}
        trackerStatus={status}
        handPresence={handPresence}
      />

      {status.kind === 'ready' && handPresence === 'lost' && (
        <p className="tracking-loss-notice" role="status">HAND NOT DETECTED</p>
      )}
      {status.kind === 'ready' && (rendererStatus === 'failed' || rendererStatus === 'context-lost') && (
        <p className="renderer-notice" role="status">
          {rendererStatus === 'context-lost' ? '3D workspace paused while graphics recover.' : '3D workspace is unavailable. Camera controls remain active.'}
        </p>
      )}
      {onboardingOpen && <OnboardingDialog onDismiss={dismissOnboarding} />}

      {import.meta.env.DEV && status.kind === 'ready' && snapshot.debug ? (
        <DebugPanel
          snapshot={debug}
          semantics={snapshot}
          getDepthTraceJSON={spatialRuntime.exportDepthTraceJSON}
        />
      ) : status.kind !== 'ready' ? (
        <StatusOverlay status={status} onRetry={retry} />
      ) : null}
    </main>
  )
}
