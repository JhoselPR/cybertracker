import { describe, expect, it } from 'vitest'
import { HandPresenceMonitor, PROLONGED_HAND_LOSS_MS } from '../HandPresenceMonitor'

describe('HandPresenceMonitor', () => {
  it('ignores brief loss, reports prolonged loss once, and clears on recovery', () => {
    const monitor = new HandPresenceMonitor()
    expect(monitor.update(false, 0)).toBeNull()
    expect(monitor.update(false, PROLONGED_HAND_LOSS_MS - 1)).toBeNull()
    expect(monitor.update(false, PROLONGED_HAND_LOSS_MS)).toBe('lost')
    expect(monitor.update(false, PROLONGED_HAND_LOSS_MS + 100)).toBeNull()
    expect(monitor.update(true, PROLONGED_HAND_LOSS_MS + 101)).toBe('detected')
    expect(monitor.update(true, PROLONGED_HAND_LOSS_MS + 102)).toBeNull()
  })
})
