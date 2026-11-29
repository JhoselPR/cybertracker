/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const hudPanelSource = readFileSync(new URL('../components/hud/HudPanel.tsx', import.meta.url), 'utf8')
const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8')

const ruleFor = (selector: string): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return styles.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`))?.[1] ?? ''
}

describe('Cybertracker motion contract', () => {
  it('keeps activation and state motion finite and within the approved timing bands', () => {
    expect(ruleFor('.landing-ledger[data-transitioning="true"]')).toContain('1100ms')
    expect(ruleFor('.tracker-shell')).toContain('workspace-activate 160ms')
    expect(ruleFor('.object-ledger-row')).toContain('140ms')
    expect(ruleFor('.hud-panel')).toContain('transform 200ms')
    expect(styles).toContain('@keyframes workspace-activate')
  })

  it('keeps direct cursor and inspector drag movement free of interpolation', () => {
    expect(ruleFor('.spatial-cursor')).not.toContain('transition')
    expect(ruleFor('.hud-panel[data-direct-manipulation="true"]')).toContain('transition: none')
    expect(hudPanelSource).toContain("panelNode.dataset.directManipulation = 'true'")
    expect(hudPanelSource).toContain('delete panelNode.dataset.directManipulation')
  })

  it('renders destination states immediately when reduced motion is requested', () => {
    const reducedMotion = styles.slice(styles.indexOf('@media (prefers-reduced-motion: reduce)'))

    expect(reducedMotion).toContain('.tracker-shell')
    expect(reducedMotion).toContain('.hud-panel[data-direct-manipulation="true"]')
    expect(reducedMotion).toContain('animation-duration: 1ms')
    expect(reducedMotion).toContain('transition: none')
  })

  it('stills the immersive landing overlay when reduced motion is requested', () => {
    const immersive = styles.slice(styles.indexOf('/* Immersive landing'))
    const reducedMotion = immersive.slice(immersive.indexOf('@media (prefers-reduced-motion: reduce)'))

    expect(immersive).toContain('.landing-scene')
    expect(reducedMotion).toContain('.hero-title span')
    expect(reducedMotion).toContain('animation: none')
    expect(reducedMotion).toContain('transform: none')
  })
})
