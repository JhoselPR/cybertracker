import { describe, expect, it, vi } from 'vitest'
import { finishSceneEntry } from '../entryLifecycle'

describe('finishSceneEntry', () => {
  it('disposes the scene once and then completes the entry', () => {
    const order: string[] = []
    finishSceneEntry({ dispose: () => order.push('dispose') }, () => order.push('complete'))
    expect(order).toEqual(['dispose', 'complete'])
  })

  it('still completes the entry when dispose throws, so the user is never stranded on the landing', () => {
    const onComplete = vi.fn()
    const failing = { dispose: () => { throw new Error('GL driver edge case') } }
    expect(() => finishSceneEntry(failing, onComplete)).not.toThrow()
    expect(onComplete).toHaveBeenCalledTimes(1)
  })
})
