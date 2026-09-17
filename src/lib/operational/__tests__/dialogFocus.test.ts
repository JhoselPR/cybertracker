import { describe, expect, it } from 'vitest'
import { wrappedDialogFocusIndex } from '../dialogFocus'

describe('wrappedDialogFocusIndex', () => {
  it('contains forward and backward focus at dialog boundaries', () => {
    expect(wrappedDialogFocusIndex(2, 1, false)).toBe(0)
    expect(wrappedDialogFocusIndex(2, 0, true)).toBe(1)
    expect(wrappedDialogFocusIndex(2, 0, false)).toBeNull()
    expect(wrappedDialogFocusIndex(0, 0, false)).toBeNull()
  })
})
