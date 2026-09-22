import { useEffect, useRef } from 'react'
import { useInteractionStore } from '../../hooks/useInteractionStore'
import type { InteractionRuntime } from '../../lib/interaction-bridge'
import type { SpatialInteractionRuntime } from '../../lib/spatial-interaction'
import type { HandPresenceStatus, TrackerStatus } from '../../types/tracking'
import type { SpatialObjectId } from '../../types/spatialWorkspace'
import { attachPointerInput } from '../../lib/hud-interaction'
import { HudButton } from './HudButton'
import { HudPanel } from './HudPanel'
import { SpatialCursor } from './SpatialCursor'
import {
  describeWorkspaceInstruments,
  describeWorkspaceStatus,
  updateWorkspaceButtonSemantics,
  updateWorkspaceInstruments,
} from './workspaceStatus'

interface CyberHudProps {
  runtime: InteractionRuntime
  spatialRuntime: SpatialInteractionRuntime
  trackerStatus: TrackerStatus
  handPresence: HandPresenceStatus
}

const objectIds: SpatialObjectId[] = ['core', 'cube', 'orb']

const trackerPhase = (status: TrackerStatus, handPresence: HandPresenceStatus): string => {
  if (status.kind === 'ready') return handPresence === 'lost' ? 'HAND NOT DETECTED' : 'TRACKING READY'
  return status.kind.replaceAll('-', ' ').toUpperCase()
}

export function CyberHud({ runtime, spatialRuntime, trackerStatus, handPresence }: CyberHudProps) {
  const snapshot = useInteractionStore(runtime)
  const rootRef = useRef<HTMLDivElement>(null)
  const workspaceStatusRef = useRef<HTMLOutputElement>(null)
  const initialPresentation = describeWorkspaceInstruments(spatialRuntime.channel.getSnapshot())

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
    runtime.kernel.openPanel('vision')
  }, [runtime])

  useEffect(() => {
    const updateWorkspace = (state: ReturnType<typeof spatialRuntime.channel.getSnapshot>) => {
      if (workspaceStatusRef.current) workspaceStatusRef.current.textContent = describeWorkspaceStatus(state)
      if (rootRef.current) {
        updateWorkspaceButtonSemantics(rootRef.current, state)
        updateWorkspaceInstruments(rootRef.current, state)
      }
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
      <div className="hud-frame" aria-hidden="true">
        <span className="frame-corner frame-corner-nw" />
        <span className="frame-corner frame-corner-ne" />
        <span className="frame-corner frame-corner-sw" />
        <span className="frame-corner frame-corner-se" />
      </div>

      <header className="workspace-register">
        <span>CYBERTRACKER 1.1</span>
        <span>LOCAL VISION SYSTEM</span>
        <strong role="status" aria-label="Tracker status" aria-atomic="true">{trackerPhase(trackerStatus, handPresence)}</strong>
      </header>

      <section className="object-ledger" aria-labelledby="object-ledger-title">
        <div className="ledger-heading">
          <span>A/01</span>
          <h2 id="object-ledger-title">OBJECT LEDGER</h2>
        </div>
        <p>SELECT NODE / OPEN PALM TO MATERIALIZE</p>
        <div className="object-ledger-rows">
          {objectIds.map((id, index) => {
            const object = initialPresentation.objects.find((candidate) => candidate.id === id)!
            const targetId = `workspace:${id}`
            return (
              <HudButton
                key={id}
                runtime={runtime}
                id={targetId}
                label={`Select ${id.toUpperCase()} for materialization`}
                className="workspace-button object-ledger-button"
                zRank={4000}
                hovered={snapshot.hoveredId === targetId}
                pressed={snapshot.pressedId === targetId}
                captured={snapshot.capturedId === targetId}
                dragging={snapshot.dragTargetId === targetId}
                ariaPressed={object.selected}
                onActivate={() => spatialRuntime.selectForMaterialization(id)}
              >
                <span
                  className="object-ledger-row"
                  data-object-id={id}
                  data-object-state={object.state.toLowerCase().replaceAll(' ', '-')}
                  data-selected={String(object.selected)}
                  data-visible={String(object.visible)}
                  data-pending={String(object.pending)}
                  data-active={String(object.active)}
                >
                  <span className="object-index">0{index + 1}</span>
                  <strong>{id.toUpperCase()}</strong>
                  <span data-object-status>{object.state}</span>
                </span>
              </HudButton>
            )
          })}
        </div>
      </section>

      <div className="camera-field-register" aria-hidden="true">
        <span>B/02 // CAMERA FIELD</span>
        <span>LOCAL PROCESSING</span>
      </div>

      <section className="workspace-controls" aria-labelledby="action-ledger-title">
        <div className="ledger-heading">
          <span>C/03</span>
          <h2 id="action-ledger-title">ACTION LEDGER</h2>
        </div>
        <output ref={workspaceStatusRef} className="workspace-status" aria-label="Workspace object status" aria-live="polite" aria-atomic="true">CORE // SHOW OPEN PALM</output>
        <div className="workspace-actions">
          {workspaceButton('workspace:hide', 'HIDE', () => spatialRuntime.hideSelected())}
          {workspaceButton('workspace:reset', 'RESET', () => spatialRuntime.resetWorkspace())}
        </div>
        <p className="action-guidance">OPEN PALM / MATERIALIZE · POINT / TARGET · PINCH / MOVE</p>
      </section>

      {snapshot.panels.vision.open && (
        <HudPanel
          runtime={runtime}
          panel={snapshot.panels.vision}
          hoveredId={snapshot.hoveredId}
          pressedId={snapshot.pressedId}
          capturedId={snapshot.capturedId}
          dragTargetId={snapshot.dragTargetId}
          title="NODE // INSPECTOR"
        >
          <dl className="node-inspector-readout">
            <div><dt>NODE</dt><dd data-inspector-field="identity">{initialPresentation.inspector.id.toUpperCase()}</dd></div>
            <div><dt>MODE</dt><dd data-inspector-field="mode">{initialPresentation.inspector.mode}</dd></div>
            <div><dt>VISIBILITY</dt><dd data-inspector-field="visibility">{initialPresentation.inspector.visibility}</dd></div>
            <div><dt>RELATIONSHIP</dt><dd data-inspector-field="relationship">{initialPresentation.inspector.relationship}</dd></div>
          </dl>
          <p className="node-inspector-action" data-inspector-field="action">{initialPresentation.inspector.nextAction}</p>
        </HudPanel>
      )}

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
