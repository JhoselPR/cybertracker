import type { TrackerStatus } from '../../types/tracking'

export interface TrackerStatusPresentation {
  title: string
  message: string
  loading: boolean
  retryable: boolean
}

const PRESENTATIONS: Record<TrackerStatus['kind'], TrackerStatusPresentation> = {
  'requesting-camera': {
    title: 'Starting camera',
    message: 'Allow camera access to enter the workspace.',
    loading: true,
    retryable: false,
  },
  'loading-tracker': {
    title: 'Loading hand tracking',
    message: 'Preparing local hand tracking.',
    loading: true,
    retryable: false,
  },
  ready: { title: 'Ready', message: 'Camera and hand tracking are ready.', loading: false, retryable: false },
  'permission-denied': {
    title: 'Camera permission needed',
    message: 'Allow camera access in your browser, then retry.',
    loading: false,
    retryable: true,
  },
  'camera-unavailable': {
    title: 'Camera unavailable',
    message: 'Use HTTPS or localhost, and check that another app is not using the camera.',
    loading: false,
    retryable: true,
  },
  'camera-stopped': {
    title: 'Camera stopped',
    message: 'The camera stream ended. Retry to restart the workspace.',
    loading: false,
    retryable: true,
  },
  'tracking-error': {
    title: 'Hand tracking unavailable',
    message: 'Hand tracking stopped. Retry to restart the camera and tracker.',
    loading: false,
    retryable: true,
  },
}

export function getTrackerStatusPresentation(status: TrackerStatus): TrackerStatusPresentation {
  return PRESENTATIONS[status.kind]
}

export function classifyCameraStartError(error: unknown, secureContext = globalThis.isSecureContext): TrackerStatus {
  const name = error instanceof DOMException || error instanceof Error ? error.name : ''
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') return { kind: 'permission-denied' }
  if (!secureContext || ['NotFoundError', 'NotReadableError', 'AbortError', 'OverconstrainedError', 'SecurityError']
    .includes(name)) return { kind: 'camera-unavailable' }
  return { kind: 'camera-unavailable' }
}
