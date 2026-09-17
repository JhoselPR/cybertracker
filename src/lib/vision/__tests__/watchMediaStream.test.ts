import { describe, expect, it, vi } from 'vitest'
import { watchMediaStreamEnd } from '../watchMediaStream'

describe('watchMediaStreamEnd', () => {
  it('reports one interruption and detaches all track listeners', () => {
    const first = new EventTarget()
    const second = new EventTarget()
    const stream = { getVideoTracks: () => [first, second] } as unknown as MediaStream
    const onEnded = vi.fn()
    const cleanup = watchMediaStreamEnd(stream, onEnded)

    first.dispatchEvent(new Event('ended'))
    second.dispatchEvent(new Event('ended'))
    cleanup()

    expect(onEnded).toHaveBeenCalledOnce()
  })

  it('does not report teardown as an interruption', () => {
    const track = new EventTarget()
    const onEnded = vi.fn()
    const cleanup = watchMediaStreamEnd({ getVideoTracks: () => [track] } as unknown as MediaStream, onEnded)
    cleanup()
    track.dispatchEvent(new Event('ended'))
    expect(onEnded).not.toHaveBeenCalled()
  })
})
