import { useCallback, useEffect, useState, type RefObject } from 'react'
import type { InteractionRuntime } from '../lib/interaction-bridge'
import { GestureEngine } from '../lib/gestures'
import { InteractionEngine } from '../lib/interaction'
import { clearTrackingCanvas, drawTrackingFrame } from '../lib/rendering/drawHands'
import { HandPresenceMonitor } from '../lib/operational/HandPresenceMonitor'
import { classifyCameraStartError } from '../lib/operational/trackerStatus'
import type { SpatialInteractionRuntime } from '../lib/spatial-interaction'
import { createHandTracker, type HandTracker } from '../lib/vision/handTracker'
import { watchMediaStreamEnd } from '../lib/vision/watchMediaStream'
import type { HandPresenceStatus, TrackerStatus, TrackingDebugSnapshot } from '../types/tracking'

const DEBUG_UPDATE_INTERVAL_MS = 250
const FPS_SAMPLE_INTERVAL_MS = 500

const EMPTY_DEBUG: TrackingDebugSnapshot = { fps: 0, hands: [], interaction: null, spatialInteraction: null }

export function useHandTracking(
  videoRef: RefObject<HTMLVideoElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  runtime: InteractionRuntime,
  spatialRuntime: SpatialInteractionRuntime,
  debugEnabledRef: RefObject<boolean>,
) {
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState<TrackerStatus>({
    kind: 'requesting-camera',
  })
  const [debug, setDebug] = useState<TrackingDebugSnapshot>(EMPTY_DEBUG)
  const [handPresence, setHandPresence] = useState<HandPresenceStatus>('detected')

  const retry = useCallback(() => setAttempt((value) => value + 1), [])

  useEffect(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video) return

    let cancelled = false
    let stream: MediaStream | null = null
    let tracker: HandTracker | null = null
    const gestureEngine = new GestureEngine()
    const interactionEngine = new InteractionEngine()
    let animationFrame = 0
    let stopped = false
    let previousVideoTime = -1
    let lastDebugUpdate = 0
    let fpsWindowStart = performance.now()
    let inferenceCount = 0
    let fps = 0
    let canvasHasDiagnostics = false
    let detachStreamEnd: () => void = () => undefined
    let startupPhase: 'camera' | 'tracker' = 'camera'
    const handPresenceMonitor = new HandPresenceMonitor()

    runtime.reset()
    spatialRuntime.reset()
    setStatus({ kind: 'requesting-camera' })
    setDebug(EMPTY_DEBUG)
    setHandPresence('detected')

    const stop = () => {
      if (stopped) return
      stopped = true

      if (animationFrame) {
        cancelAnimationFrame(animationFrame)
        animationFrame = 0
      }

      const activeStream = stream
      const activeTracker = tracker
      stream = null
      tracker = null
      detachStreamEnd()
      detachStreamEnd = () => undefined
      handPresenceMonitor.reset()
      gestureEngine.dispose()
      interactionEngine.dispose()
      runtime.reset()
      spatialRuntime.reset()

      if (video.srcObject === activeStream) video.srcObject = null
      activeStream?.getTracks().forEach((track) => {
        try {
          track.stop()
        } catch {
          // Continue releasing the remaining resources after a teardown failure.
        }
      })

      try {
        activeTracker?.close()
      } catch {
        // MediaPipe teardown is best-effort; the remaining cleanup must still run.
      }

      if (canvas) {
        try {
          clearTrackingCanvas(canvas)
        } catch {
          // A lost canvas context must not prevent the lifecycle from stopping.
        }
      }
    }

    const start = async () => {
      try {
        const acquiredStream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'user' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        })
        if (cancelled) {
          acquiredStream.getTracks().forEach((track) => track.stop())
          return
        }
        stream = acquiredStream
        detachStreamEnd = watchMediaStreamEnd(acquiredStream, () => {
          if (cancelled || stopped) return
          stop()
          setStatus({ kind: 'camera-stopped' })
        })

        video.srcObject = stream
        await video.play()
        if (cancelled) return stop()

        startupPhase = 'tracker'
        setStatus({ kind: 'loading-tracker' })
        const createdTracker = await createHandTracker()
        if (cancelled) {
          createdTracker.close()
          return
        }
        tracker = createdTracker

        setStatus({ kind: 'ready' })

        const detect = (now: number) => {
          if (cancelled) return

          try {
            if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.currentTime !== previousVideoTime) {
              previousVideoTime = video.currentTime
              const frame = tracker!.detect(video, now)
              const enrichedFrame = gestureEngine.processFrame(frame, {
                aspectRatio: video.videoWidth / video.videoHeight,
              })
              const presenceTransition = handPresenceMonitor.update(enrichedFrame.hands.length > 0, now)
              if (presenceTransition) setHandPresence(presenceTransition)
              const projectionContext = {
                sourceWidth: video.videoWidth,
                sourceHeight: video.videoHeight,
                viewportWidth: (canvas ?? video).clientWidth,
                viewportHeight: (canvas ?? video).clientHeight,
                mirrorX: true,
              }
              const interactionFrame = interactionEngine.processFrame(enrichedFrame, projectionContext)
              const spatialInputs = spatialRuntime.poseEngine.processSemanticFrame(
                enrichedFrame,
                projectionContext,
                interactionFrame.primaryTrackId,
              )
              const spatialInteraction = spatialRuntime.engine.processFrame({
                interactionFrame,
                ...spatialInputs,
                viewport: { width: (canvas ?? video).clientWidth, height: (canvas ?? video).clientHeight },
                debugEnabled: debugEnabledRef.current,
              })
              spatialRuntime.channel.publish(spatialInteraction)
              runtime.bridge.publishInteractionFrame(interactionFrame)
              if (import.meta.env.DEV && debugEnabledRef.current && canvas) {
                drawTrackingFrame(canvas, video, enrichedFrame, interactionFrame)
                canvasHasDiagnostics = true
              } else if (canvasHasDiagnostics && canvas) {
                clearTrackingCanvas(canvas)
                canvasHasDiagnostics = false
                setDebug(EMPTY_DEBUG)
              }
              inferenceCount += 1

              const fpsElapsed = now - fpsWindowStart
              if (fpsElapsed >= FPS_SAMPLE_INTERVAL_MS) {
                fps = (inferenceCount * 1000) / fpsElapsed
                inferenceCount = 0
                fpsWindowStart = now
              }

              if (debugEnabledRef.current && now - lastDebugUpdate >= DEBUG_UPDATE_INTERVAL_MS) {
                // This low-frequency snapshot is diagnostics, not the authoritative event channel.
                setDebug({ fps, hands: enrichedFrame.hands, interaction: interactionFrame, spatialInteraction })
                lastDebugUpdate = now
              }
            }

            animationFrame = requestAnimationFrame(detect)
          } catch (error) {
            stop()
            if (cancelled) return
            if (import.meta.env.DEV) console.error('Hand tracking runtime stopped', error)
            setStatus({ kind: 'tracking-error' })
          }
        }

        animationFrame = requestAnimationFrame(detect)
      } catch (error) {
        if (cancelled) return
        stop()
        if (import.meta.env.DEV) console.error(`Cybertracker ${startupPhase} startup failed`, error)
        setStatus(startupPhase === 'camera' ? classifyCameraStartError(error) : { kind: 'tracking-error' })
      }
    }

    void start()

    return () => {
      cancelled = true
      stop()
    }
  }, [attempt, canvasRef, debugEnabledRef, runtime, spatialRuntime, videoRef])

  return { status, debug, handPresence, retry }
}
