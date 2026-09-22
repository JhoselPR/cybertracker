/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { inspectorLayoutForViewport } from '../components/hud/responsiveLayout'

const cyberHudSource = readFileSync(new URL('../components/hud/CyberHud.tsx', import.meta.url), 'utf8')
const debugPanelSource = readFileSync(new URL('../components/DebugPanel.tsx', import.meta.url), 'utf8')
const hudButtonSource = readFileSync(new URL('../components/hud/HudButton.tsx', import.meta.url), 'utf8')
const hudPanelSource = readFileSync(new URL('../components/hud/HudPanel.tsx', import.meta.url), 'utf8')
const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8')

describe('Cybertracker responsive and accessibility contract', () => {
  it('docks the inspector only in constrained portrait and compact landscape layouts', () => {
    expect(inspectorLayoutForViewport(320, 568)).toBe('portrait-docked')
    expect(inspectorLayoutForViewport(390, 844)).toBe('portrait-docked')
    expect(inspectorLayoutForViewport(568, 320)).toBe('landscape-docked')
    expect(inspectorLayoutForViewport(768, 1024)).toBe('free')
    expect(inspectorLayoutForViewport(1200, 800)).toBe('free')
    expect(inspectorLayoutForViewport(1440, 900)).toBe('free')
  })

  it('keeps docked inspectors collapsible and removes free-drag semantics', () => {
    expect(hudPanelSource).toContain('data-layout={layout}')
    expect(hudPanelSource).toContain("ariaExpanded={layout === 'free' ? undefined : !collapsed}")
    expect(hudButtonSource).toContain('aria-expanded={ariaExpanded}')
    expect(hudPanelSource).toContain("layout === 'free'")
    expect(hudPanelSource).toContain("collapsed ? 'EXPAND' : 'COLLAPSE'")
  })

  it('defines explicit portrait, compact-landscape, tablet, and desktop compositions', () => {
    expect(styles).toContain('@media (max-width: 480px) and (orientation: portrait)')
    expect(styles).toContain('@media (max-height: 430px) and (orientation: landscape)')
    expect(styles).toContain('@media (min-width: 700px) and (max-width: 1023px)')
    expect(styles).toContain('@media (min-width: 1200px)')
    expect(styles).toContain('env(safe-area-inset-bottom)')
    expect(styles).not.toContain('scale: .')
  })

  it('uses scoped atomic live regions and preserves semantic source order', () => {
    const registerIndex = cyberHudSource.indexOf('className="workspace-register"')
    const objectsIndex = cyberHudSource.indexOf('className="object-ledger"')
    const actionsIndex = cyberHudSource.indexOf('className="workspace-controls"')
    const inspectorIndex = cyberHudSource.indexOf('<HudPanel')

    expect(cyberHudSource).toContain('aria-live="polite" aria-atomic="true"')
    expect(registerIndex).toBeGreaterThan(-1)
    expect(objectsIndex).toBeGreaterThan(registerIndex)
    expect(actionsIndex).toBeGreaterThan(objectsIndex)
    expect(inspectorIndex).toBeGreaterThan(actionsIndex)
  })

  it('keeps the 320px registers separate and the DEV trace action reachable at 44px', () => {
    expect(styles).toContain('.product-register { top: 16px; left: 16px; right: 16px; width: auto; height: auto; font-size: 12px; line-height: 1.25; white-space: normal; }')
    expect(styles).toContain('.debug-depth-actions button {\n  min-width: 44px;\n  min-height: 44px;')
    expect(debugPanelSource.indexOf('className="debug-depth-actions"'))
      .toBeLessThan(debugPanelSource.indexOf('className="debug-interaction"'))
  })
})
