import { describe, expect, it } from 'vitest'
import { classifyCameraStartError, getTrackerStatusPresentation } from '../trackerStatus'

describe('tracker operational status', () => {
  it.each([
    ['NotAllowedError', 'permission-denied'],
    ['NotFoundError', 'camera-unavailable'],
    ['NotReadableError', 'camera-unavailable'],
    ['SecurityError', 'camera-unavailable'],
  ])('classifies %s without exposing technical details', (name, kind) => {
    const error = new DOMException('private device and runtime detail', name)
    const status = classifyCameraStartError(error, true)
    const copy = getTrackerStatusPresentation(status)
    expect(status.kind).toBe(kind)
    expect(`${copy.title} ${copy.message}`).not.toContain(error.message)
  })

  it('classifies an insecure context as camera unavailable with stable copy', () => {
    const status = classifyCameraStartError(new Error('browser-specific failure'), false)
    expect(status).toEqual({ kind: 'camera-unavailable' })
    expect(getTrackerStatusPresentation(status).message).toContain('HTTPS or localhost')
  })
})
