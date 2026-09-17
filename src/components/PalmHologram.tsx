import { useEffect, useRef, useState } from 'react'
import type { HologramStateChannel } from '../lib/spatial-interaction'
import {
  connectPalmHologram,
  type PalmHologramConnection,
  type PalmHologramStatus,
} from '../lib/rendering/connectPalmHologram'

interface PalmHologramProps {
  channel: HologramStateChannel
  debug: boolean
  enabled: boolean
  onStatus?: (status: PalmHologramStatus) => void
}

export function PalmHologram({ channel, debug, enabled, onStatus }: PalmHologramProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const connectionRef = useRef<PalmHologramConnection | null>(null)
  const [rendererStatus, setRendererStatus] = useState<PalmHologramStatus>('initializing')

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !enabled) return
    setRendererStatus('initializing')
    const connection = connectPalmHologram(canvas, channel, false, undefined, (status) => {
      setRendererStatus(status)
      onStatus?.(status)
    })
    connectionRef.current = connection
    return () => {
      connection.dispose()
      if (connectionRef.current === connection) connectionRef.current = null
    }
  }, [channel, enabled, onStatus])

  useEffect(() => {
    connectionRef.current?.setDebug(debug)
  }, [debug])

  const status = enabled ? rendererStatus : 'initializing'
  return <canvas ref={canvasRef} className="hologram-layer" data-status={status} aria-hidden="true" />
}
