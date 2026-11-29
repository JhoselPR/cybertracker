import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import appSource from '../App.tsx?raw'
import { AppView } from '../App'
import { createWorkspaceBoundary } from '../workspaceBoundary'

const renderAppView = (
  boundary: ReturnType<typeof createWorkspaceBoundary>,
  phase: 'landing' | 'starting',
) => renderToStaticMarkup(
  <AppView boundary={boundary} phase={phase} onInitialize={() => undefined} onTransitionEnd={() => undefined} />,
)

describe('Cybertracker 1.1 entry boundary', () => {
  it('renders the landing ledger without importing or mounting the workspace runtime', () => {
    const loadWorkspace = vi.fn(async () => ({ default: () => <div data-testid="workspace-runtime" /> }))
    const boundary = createWorkspaceBoundary(loadWorkspace)

    const html = renderAppView(boundary, 'landing')

    expect(html).toContain('INITIALIZE INTERFACE')
    expect(html).toContain('CAMERA PERMISSION')
    expect(html).not.toContain('BLACKSITE CLEARANCE LEDGER')
    expect(html).not.toContain('<video')
    expect(html).not.toContain('<canvas')
    expect(html).toContain('class="landing-scene"')
    expect(html).toContain('data-scene="loading"')
    expect(html).not.toContain('workspace-runtime')
    expect(loadWorkspace).not.toHaveBeenCalled()
  })

  it('starts loading immediately and mounts the runtime boundary as soon as its module resolves', async () => {
    const loadWorkspace = vi.fn(async () => ({ default: () => <div data-testid="workspace-runtime" /> }))
    const boundary = createWorkspaceBoundary(loadWorkspace)

    const loading = boundary.preload()

    expect(loadWorkspace).toHaveBeenCalledTimes(1)
    expect(renderAppView(boundary, 'starting')).toContain('LOADING HAND TRACKING')
    await loading
    await Promise.resolve()
    expect(renderAppView(boundary, 'starting')).toContain('workspace-runtime')
    expect(loadWorkspace).toHaveBeenCalledTimes(1)
  })

  it('keeps runtime-heavy modules behind the dynamic workspace import', () => {
    expect(appSource).toContain("import('./Workspace')")
    expect(appSource).not.toMatch(/from ['"].*(?:useHandTracking|PalmHologram|mediapipe|three)/)
  })
})
