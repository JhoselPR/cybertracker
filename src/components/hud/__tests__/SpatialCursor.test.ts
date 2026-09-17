import { describe, expect, it } from 'vitest'
import type { UiInputFrame } from '../../../lib/interaction-bridge'
import { paintSpatialCursor, resolveCursorVisualState } from '../paintSpatialCursor'

describe('paintSpatialCursor', () => {
  it('uses the imperative semantic dataset path without React state', () => {
    const cursor = { dataset: {}, style: {} } as HTMLDivElement
    const frame: UiInputFrame = {
      source: 'hand',
      timestampMs: 1,
      pointer: {
        position: { x: 0.25, y: 0.75 },
        state: 'pinching',
        visible: true,
        anchorSource: 'pinch',
        quality: 'tracked',
      },
      events: [],
    }
    paintSpatialCursor(cursor, frame, 'spatial-grabbed', { width: 1000, height: 500 })
    expect(cursor.dataset.state).toBe('grabbed')
    expect(cursor.style.transform).toBe('translate3d(250px, 375px, 0)')
    expect(cursor.style.visibility).toBe('visible')
  })

  it('resolves idle, pointing, hover, grabbed, and two-hand states', () => {
    const base = {
      source: 'hand', timestampMs: 1, events: [],
      pointer: { position: { x: 0, y: 0 }, state: 'idle', visible: true, anchorSource: 'aim', quality: 'tracked' },
    } as UiInputFrame
    expect(resolveCursorVisualState(base, 'normal')).toBe('idle')
    expect(resolveCursorVisualState({ ...base, pointer: { ...base.pointer!, state: 'pointing' } }, 'normal')).toBe('pointing')
    expect(resolveCursorVisualState(base, 'spatial-hover')).toBe('hover')
    expect(resolveCursorVisualState(base, 'spatial-grabbed')).toBe('grabbed')
    expect(resolveCursorVisualState(base, 'two-hand')).toBe('two-hand')
  })
})
