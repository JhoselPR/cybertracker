import type { TrackerStatus } from '../types/tracking'
import { getTrackerStatusPresentation } from '../lib/operational/trackerStatus'

interface StatusOverlayProps {
  status: Exclude<TrackerStatus, { kind: 'ready' }>
  onRetry: () => void
}

export function StatusOverlay({ status, onRetry }: StatusOverlayProps) {
  const presentation = getTrackerStatusPresentation(status)

  return (
    <section className="status-overlay" role={presentation.loading ? 'status' : 'alert'} aria-labelledby="tracker-status-title">
      {presentation.loading && <div className="status-mark" aria-hidden="true" />}
      <h1 id="tracker-status-title">{presentation.title}</h1>
      <p>{presentation.message}</p>
      {presentation.retryable && (
        <button type="button" onClick={onRetry}>
          Retry
        </button>
      )}
    </section>
  )
}
