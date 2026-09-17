import { useEffect, useRef } from 'react'
import { useInteractionStore } from '../../hooks/useInteractionStore'
import type { InteractionRuntime } from '../../lib/interaction-bridge'
import type { SpatialInteractionRuntime } from '../../lib/spatial-interaction'
import type { SpatialObjectId } from '../../types/spatialWorkspace'
import { attachPointerInput } from '../../lib/hud-interaction'
import { HudButton } from './HudButton'
import { SpatialCursor } from './SpatialCursor'
import { describeWorkspaceStatus, updateWorkspaceButtonSemantics } from './workspaceStatus'

interface CyberHudProps {
  runtime: InteractionRuntime
  spatialRuntime: SpatialInteractionRuntime
}

export function CyberHud({ runtime, spatialRuntime }: CyberHudProps) {
  const snapshot = useInteractionStore(runtime)
  const rootRef = useRef<HTMLDivElement>(null)
  const workspaceStatusRef = useRef<HTMLOutputElement>(null)

  useEffect(() => {
    const node = rootRef.current
    if (!node) return
    const disconnectBounds = runtime.kernel.connect()
    const detachPointer = attachPointerInput(node, runtime)
    return () => {
      detachPointer()
      disconnectBounds()
    }
  }, [runtime])

  useEffect(() => {
    const updateWorkspace = (state: ReturnType<typeof spatialRuntime.channel.getSnapshot>) => {
    if (workspaceStatusRef.current) {
      workspaceStatusRef.current.textContent = describeWorkspaceStatus(state)
    }
    if (rootRef.current) updateWorkspaceButtonSemantics(rootRef.current, state)
    }
    updateWorkspace(spatialRuntime.channel.getSnapshot())
    return spatialRuntime.channel.subscribe(updateWorkspace)
  }, [spatialRuntime])

  const workspaceButton = (id: string, label: string, activate: () => void, disabled = false) => (
    <HudButton
      key={id}
      runtime={runtime}
      id={id}
      label={label}
      className="workspace-button"
      zRank={4000}
      hovered={snapshot.hoveredId === id}
      pressed={snapshot.pressedId === id}
      captured={snapshot.capturedId === id}
      dragging={snapshot.dragTargetId === id}
      disabled={disabled}
      onActivate={activate}
    />
  )

  return (
    <div ref={rootRef} className="cyber-hud">
      <div className="hud-atmosphere" aria-hidden="true" />
      <div className="hud-frame" aria-hidden="true">
        <span className="frame-corner frame-corner-nw" />
        <span className="frame-corner frame-corner-ne" />
        <span className="frame-corner frame-corner-sw" />
        <span className="frame-corner frame-corner-se" />
        <span className="central-zone"><i /></span>
      </div>

      <section className="workspace-controls" aria-label="Spatial workspace">
        <span className="workspace-title">WORKSPACE</span>
        <div className="workspace-actions">
          {(['core', 'cube', 'orb'] as SpatialObjectId[]).map((id) => workspaceButton(
            `workspace:${id}`,
            id.toUpperCase(),
            () => spatialRuntime.selectForMaterialization(id),
          ))}
          {workspaceButton('workspace:hide', 'HIDE', () => spatialRuntime.hideSelected())}
          {workspaceButton('workspace:reset', 'RESET', () => spatialRuntime.resetWorkspace())}
        </div>
        <output ref={workspaceStatusRef} className="workspace-status" aria-live="polite">CORE // SHOW OPEN PALM</output>
      </section>

      <div className="hud-readout">
        <span>CYBERTRACKER 1.0 // LOCAL VISION</span>
        {snapshot.hoveredId && <strong>TARGET LOCKED</strong>}
      </div>

      {import.meta.env.DEV && <HudButton
        runtime={runtime}
        id="debug-toggle"
        label={`${snapshot.debug ? 'Hide' : 'Show'} diagnostics`}
        className="debug-toggle"
        zRank={5000}
        hovered={snapshot.hoveredId === 'debug-toggle'}
        pressed={snapshot.pressedId === 'debug-toggle'}
        captured={snapshot.capturedId === 'debug-toggle'}
        dragging={snapshot.dragTargetId === 'debug-toggle'}
        onActivate={() => runtime.kernel.toggleDebug()}
      >
        <span>DIAGNOSTICS {snapshot.debug ? 'ON' : 'OFF'}</span>
      </HudButton>}

      <SpatialCursor runtime={runtime} spatialChannel={spatialRuntime.channel} />
    </div>
  )
}
