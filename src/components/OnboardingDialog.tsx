import { useEffect, useRef } from 'react'
import { wrappedDialogFocusIndex } from '../lib/operational/dialogFocus'

interface OnboardingDialogProps {
  onDismiss: () => void
}

const STEPS = [
  ['Open your palm', 'Materialize the selected object above your hand.'],
  ['Point', 'Aim the cursor at an object or workspace control.'],
  ['Pinch and move', 'Grab, position, and release an object.'],
  ['Rotate while pinching', 'Turn your hand to rotate the grabbed object.'],
  ['Add a second pinch', 'Move two pinches apart or together to resize.'],
  ['Manage the workspace', 'Select CORE, CUBE, or ORB; use HIDE or RESET when needed.'],
] as const

export function OnboardingDialog({ onDismiss }: OnboardingDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const startRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    startRef.current?.focus()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onDismiss()
        return
      }
      if (event.key !== 'Tab') return
      const focusable = [...(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])]
      if (focusable.length === 0) return
      const currentIndex = focusable.indexOf(document.activeElement as HTMLElement)
      const nextIndex = wrappedDialogFocusIndex(focusable.length, currentIndex, event.shiftKey)
      if (nextIndex !== null) {
        event.preventDefault()
        focusable[nextIndex].focus()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onDismiss])

  return (
    <div className="onboarding-backdrop">
      <div
        ref={dialogRef}
        className="onboarding-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        aria-describedby="onboarding-description"
      >
        <button type="button" className="onboarding-close" aria-label="Close introduction" onClick={onDismiss}>Close</button>
        <h1 id="onboarding-title">Control the spatial workspace</h1>
        <p id="onboarding-description">Use deliberate hand gestures in view of your camera.</p>
        <ol>
          {STEPS.map(([title, detail]) => <li key={title}><strong>{title}</strong><span>{detail}</span></li>)}
        </ol>
        <button ref={startRef} type="button" className="onboarding-start" onClick={onDismiss}>Start exploring</button>
      </div>
    </div>
  )
}
