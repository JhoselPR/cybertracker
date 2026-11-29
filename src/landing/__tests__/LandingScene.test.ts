/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import citySceneSource from '../CityScene.ts?raw'
import landingSceneSource from '../LandingScene.tsx?raw'

const styles = readFileSync(new URL('../../styles.css', import.meta.url), 'utf8')

describe('LandingScene boundary', () => {
  it('loads the Three.js scene only through a dynamic import', () => {
    expect(landingSceneSource).toContain("import('./CityScene')")
    expect(landingSceneSource).not.toMatch(/from ['"]three['"]/)
    expect(landingSceneSource).not.toMatch(/import\s+\{[^}]*\}\s+from ['"]\.\/CityScene['"]/)
  })

  it('never reaches MediaPipe or the hand tracking runtime', () => {
    expect(landingSceneSource).not.toContain('handTopology')
    expect(landingSceneSource).not.toContain('mediapipe')
    expect(landingSceneSource).not.toContain('useHandTracking')
  })

  it('disposes the scene on unmount and hands the entry over through finishSceneEntry', () => {
    expect(landingSceneSource).toContain('sceneRef.current?.dispose()')
    expect(landingSceneSource).toContain('finishSceneEntry(scene,')
  })

  it('falls back to the SVG hand when the WebGL context is lost', () => {
    expect(landingSceneSource).toMatch(/onContextLost:\s*\(\)\s*=>\s*callbacksRef\.current\.onStatusChange\('unavailable'\)/)
    expect(citySceneSource).toMatch(/handleContextLost[\s\S]*?this\.options\.onContextLost\?\.\(\)/)
    expect(styles).toContain('.landing-ledger:not([data-scene="ready"]) .landing-scene-canvas { display: none; }')
  })

  it('never prompts for motion-sensor permission', () => {
    expect(landingSceneSource).not.toMatch(/requestPermission\(/)
  })
})
