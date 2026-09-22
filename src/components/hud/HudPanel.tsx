import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { HudPanelState, InteractionRuntime, UiPoint } from '../../lib/interaction-bridge'
import { HudButton } from './HudButton'
import { inspectorLayoutForViewport, type InspectorLayout } from './responsiveLayout'

interface HudPanelProps {
  runtime: InteractionRuntime
  panel: Readonly<HudPanelState>
  hoveredId: string | null
  pressedId: string | null
  capturedId: string | null
  dragTargetId: string | null
  title: string
  children: ReactNode
}

export function HudPanel({ runtime, panel, hoveredId, pressedId, capturedId, dragTargetId, title, children }: HudPanelProps) {
  const panelRef = useRef<HTMLElement>(null)
  const headerRef = useRef<HTMLDivElement>(null)
  const positionRef = useRef(panel.position)
  const [layout, setLayout] = useState<InspectorLayout>(() => typeof window === 'undefined'
    ? 'free'
    : inspectorLayoutForViewport(window.innerWidth, window.innerHeight))
  const layoutRef = useRef(layout)
  const [collapsed, setCollapsed] = useState(layout === 'portrait-docked')
  const headerId = `panel-header:${panel.id}`
  const closeId = `panel-close:${panel.id}`

  const applyPosition = (position: UiPoint): void => {
    const node = panelRef.current
    if (node) node.style.transform = `translate3d(${position.x * window.innerWidth}px, ${position.y * window.innerHeight}px, 0)`
  }

  useLayoutEffect(() => {
    positionRef.current = panel.position
    if (layout === 'free') applyPosition(panel.position)
    else panelRef.current?.style.removeProperty('transform')
    runtime.kernel.registry.invalidate(headerId)
  }, [headerId, layout, panel.position, runtime])

  useEffect(() => {
    const updateLayout = () => {
      const nextLayout = inspectorLayoutForViewport(window.innerWidth, window.innerHeight)
      if (nextLayout === layoutRef.current) return
      layoutRef.current = nextLayout
      setLayout(nextLayout)
      setCollapsed(nextLayout === 'portrait-docked')
    }
    window.addEventListener('resize', updateLayout)
    return () => window.removeEventListener('resize', updateLayout)
  }, [])

  useEffect(() => {
    const header = headerRef.current
    const panelNode = panelRef.current
    if (!header || !panelNode || layout !== 'free') return
    const unregister = runtime.kernel.registerTarget({
      id: headerId,
      kind: 'panel-header',
      zRank: 0,
      enabled: true,
      element: header,
      getBounds: () => header.getBoundingClientRect(),
      panelDrag: {
        panelId: panel.id,
        measure: () => ({
          width: panelNode.offsetWidth,
          height: panelNode.offsetHeight,
          headerHeight: header.offsetHeight,
        }),
        applyLivePosition: (position) => position ? applyPosition(position) : applyPosition(positionRef.current),
        onDragStart: () => { panelNode.dataset.directManipulation = 'true' },
        onDragEnd: () => { delete panelNode.dataset.directManipulation },
        onDragCancel: () => { delete panelNode.dataset.directManipulation },
      },
    })
    runtime.kernel.handleViewportChange()
    return () => {
      delete panelNode.dataset.directManipulation
      unregister()
    }
  }, [headerId, layout, panel.id, runtime])

  useEffect(() => {
    runtime.kernel.registry.update(headerId, { zRank: panel.z * 1000 })
  }, [headerId, panel.z, runtime])

  return (
    <section
      ref={panelRef}
      className="hud-panel"
      style={{ zIndex: panel.z + 20 }}
      aria-labelledby={`${panel.id}-title`}
      data-layout={layout}
      data-collapsed={collapsed || undefined}
    >
      <div
        ref={headerRef}
        className="hud-panel-header"
        data-hovered={hoveredId === headerId || undefined}
        data-captured={capturedId === headerId || undefined}
        data-dragging={dragTargetId === headerId || undefined}
      >
        <span className="panel-index" aria-hidden="true">{panel.id.slice(0, 2).toUpperCase()}</span>
        <h2 id={`${panel.id}-title`}>{title}</h2>
        <HudButton
          runtime={runtime}
          id={closeId}
          label={layout === 'free' ? `Close ${title} panel` : `${collapsed ? 'Expand' : 'Collapse'} ${title} panel`}
          className="panel-close"
          kind="control"
          zRank={panel.z * 1000 + 1}
          hovered={hoveredId === closeId}
          pressed={pressedId === closeId}
          captured={capturedId === closeId}
          dragging={dragTargetId === closeId}
          ariaExpanded={layout === 'free' ? undefined : !collapsed}
          onActivate={() => layout === 'free' ? runtime.kernel.closePanel(panel.id) : setCollapsed((value) => !value)}
        >
          <span aria-hidden="true">{layout === 'free' ? 'CLOSE' : collapsed ? 'EXPAND' : 'COLLAPSE'}</span>
        </HudButton>
      </div>
      <div className="hud-panel-content" hidden={collapsed}>{children}</div>
    </section>
  )
}
