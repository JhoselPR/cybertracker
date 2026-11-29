import { Suspense, useMemo, useRef, useState } from 'react'
import { LandingScene, type LandingSceneStatus } from './landing/LandingScene'
import { createWorkspaceBoundary, type WorkspaceBoundary, type WorkspaceLoader } from './workspaceBoundary'

type EntryPhase = 'landing' | 'starting' | 'active'

const loadWorkspace: WorkspaceLoader = () => import('./Workspace')

interface AppViewProps {
  boundary: WorkspaceBoundary
  phase: EntryPhase
  onInitialize: () => void
  onTransitionEnd: () => void
}

const gestures = [
  ['palm', '01', 'PALM'],
  ['pinch', '02', 'PINCH'],
  ['move', '03', 'MOVE'],
  ['rotate', '04', 'ROTATE'],
  ['dual', '05', 'DUAL PINCH'],
] as const

function LandingLedger({ phase, onInitialize, onTransitionEnd }: Pick<AppViewProps, 'phase' | 'onInitialize' | 'onTransitionEnd'>) {
  const starting = phase === 'starting'
  const [sceneStatus, setSceneStatus] = useState<LandingSceneStatus>('loading')
  // The workspace takes over only once both the CSS close and the 3D entry flight have finished.
  const exitRef = useRef({ closed: false, flown: false, done: false })
  const finishWhenReady = () => {
    const exit = exitRef.current
    if (!exit.closed || !exit.flown || exit.done) return
    exit.done = true
    onTransitionEnd()
  }

  return (
    <section
      className="landing-ledger"
      data-transitioning={starting || undefined}
      data-scene={sceneStatus}
      aria-label="Cybertracker spatial interaction protocol"
      onAnimationEnd={(event) => {
        if (event.target !== event.currentTarget || event.animationName !== 'ledger-close') return
        exitRef.current.closed = true
        finishWhenReady()
      }}
    >
      <LandingScene
        entering={starting}
        onStatusChange={setSceneStatus}
        onEntryComplete={() => {
          exitRef.current.flown = true
          finishWhenReady()
        }}
      />
      <div className="landing-region r-closed-frame closed-frame" aria-hidden="true" />
      <p className="landing-region r-product-register product-register"><strong>CYBERTRACKER 1.1</strong> / LOCAL VISION SYSTEM</p>
      <p className="landing-region r-protocol-register protocol-register">SPATIAL INTERACTION PROTOCOL</p>
      <p className="landing-region r-standby-register standby-register">SYSTEM STANDBY</p>
      <p className="access-label">ACCESS // CT-11</p>
      <p className="landing-region r-access-register vertical-register">NO CLOUD UPLINK</p>

      <h1 className="landing-region r-hero-title hero-title"><span>CYBER</span><span>TRACKER</span></h1>
      <p className="landing-region r-hero-premise hero-premise">
        Control a three-node spatial workspace with direct hand gestures. Camera processing stays in this browser session.
      </p>

      <div className="landing-region r-gesture-protocol gesture-frame" aria-hidden="true" />
      <ol className="gesture-list" aria-label="Supported gesture protocol">
        {gestures.map(([slug, index, label]) => (
          <li key={label} className={`landing-region r-gesture-${slug} gesture-cell`}>
            <span>{index}</span>{label}
          </li>
        ))}
      </ol>

      <div className="landing-region r-hand-vector-diagram vector-field" aria-hidden="true">
        <span className="vector-plane vector-plane-a" />
        <span className="vector-plane vector-plane-b" />
        <span className="vector-plane vector-plane-c" />
        <svg className="hand-hologram" viewBox="0 0 420 520" fill="none">
          <g className="hand-aura">
            <path d="M82 456 35 315 73 126 180 35 322 78 387 221 350 405 226 493Z" />
            <path d="m48 351 319-176M84 450 332 77M35 315l315 90M73 126l277 279" />
          </g>
          <g className="hand-wire">
            <path d="M132 438c-17-51-31-101-37-151-3-23 7-38 24-38 13 0 21 10 27 25l20 48-36-175c-5-26 5-43 24-46 18-2 29 11 34 34l23 118-13-166c-2-27 10-44 29-45 20-1 30 14 32 40l10 166 8-135c2-24 14-38 33-36 18 2 27 17 24 42l-13 137 16-89c4-23 17-34 34-31 18 4 25 20 20 43l-27 142c-9 48-25 89-54 123-28 34-64 55-110 59-55 5-100-13-118-55Z" />
            <path d="m146 274 31 88m34-109 11 101m47-106-7 105m59-67-24 84M177 362l45-8 40-1 35 17m-165 68 65-76 73 103m-53-102-20 103m65-112 8 111" />
          </g>
          <g className="hand-joints">
            <circle cx="132" cy="438" r="6" /><circle cx="177" cy="362" r="6" /><circle cx="146" cy="274" r="6" />
            <circle cx="130" cy="147" r="6" /><circle cx="211" cy="253" r="6" /><circle cx="198" cy="87" r="6" />
            <circle cx="262" cy="353" r="6" /><circle cx="269" cy="248" r="6" /><circle cx="277" cy="113" r="6" />
            <circle cx="297" cy="370" r="6" /><circle cx="321" cy="286" r="6" /><circle cx="337" cy="197" r="6" />
            <circle cx="197" cy="466" r="6" /><circle cx="270" cy="465" r="6" />
          </g>
          <path className="hand-target" d="M171 330h102M222 279v102" />
          <circle className="hand-target" cx="222" cy="330" r="38" />
        </svg>
        <span className="vector-coordinate coordinate-a">GESTURE INPUT</span>
        <span className="vector-coordinate coordinate-b">LOCAL / OPTICAL</span>
        <span className="vector-coordinate coordinate-c">03 NODES</span>
      </div>
      <p className="landing-region r-hand-vector-label vector-label">HAND VECTOR / ACQUISITION FIELD</p>

      <aside className="landing-region r-preflight-rail preflight-rail" aria-hidden="true" />
      <h2 className="landing-region r-preflight-title preflight-title">PRE-FLIGHT / REQUIRED CONDITIONS</h2>
      <div className="landing-region r-camera-requirement requirement requirement-camera"><i>+</i><strong>CAMERA PERMISSION</strong><span>Requested after initialization</span></div>
      <div className="landing-region r-tracking-requirement requirement requirement-tracking"><i>+</i><strong>HAND TRACKING</strong><span>Local model / browser runtime</span></div>
      <div className="landing-region r-spatial-requirement requirement requirement-spatial"><i>+</i><strong>SPATIAL ENGINE</strong><span>CORE / CUBE / ORB</span></div>
      <div className="landing-region r-graphics-requirement requirement requirement-graphics"><i>+</i><strong>GRAPHICS LAYER</strong><span>WebGL2 context required</span></div>

      <button className="landing-region r-initialize-interface initialize-interface" type="button" onClick={onInitialize} disabled={starting} autoFocus>
        <span>{starting ? 'INITIALIZING LOCAL VISION' : 'INITIALIZE INTERFACE'}</span><kbd>{starting ? '[ ACTIVE ]' : '[ ENTER ]'}</kbd>
      </button>
      <p className="landing-region r-camera-note camera-note">CAMERA ACCESS REQUIRED<br />WEBGL2 + FIRST-LOAD MODEL DOWNLOAD</p>
      <p className="landing-region r-node-ledger-register node-register">NODE LEDGER // 000–003</p>
      {starting && (
        <div className="boot-sequence" role="status" aria-live="polite">
          <span className="boot-mark" aria-hidden="true" />
          <strong>INITIALIZING LOCAL VISION</strong>
          <small>LOADING HAND TRACKING</small>
        </div>
      )}
    </section>
  )
}

export function AppView({ boundary, phase, onInitialize, onTransitionEnd }: AppViewProps) {
  const Runtime = boundary.Component
  return (
    <main className="application-shell" data-phase={phase}>
      {phase !== 'landing' && (
        <Suspense fallback={(
          <section className="runtime-loading" role="status">
            <span className="runtime-loading-mark" aria-hidden="true" />
            <strong>INITIALIZING LOCAL VISION</strong>
            <small>LOADING HAND TRACKING</small>
          </section>
        )}>
          <Runtime />
        </Suspense>
      )}
      {phase !== 'active' && (
        <LandingLedger phase={phase} onInitialize={onInitialize} onTransitionEnd={onTransitionEnd} />
      )}
    </main>
  )
}

export function App() {
  const boundary = useMemo(() => createWorkspaceBoundary(loadWorkspace), [])
  const [phase, setPhase] = useState<EntryPhase>('landing')
  const initialize = () => {
    void boundary.preload()
    setPhase('starting')
  }

  return (
    <AppView
      boundary={boundary}
      phase={phase}
      onInitialize={initialize}
      onTransitionEnd={() => setPhase('active')}
    />
  )
}
