import { describe, expect, it } from 'vitest'
import { QualityGovernor } from '../qualityGovernor'

const feed = (governor: QualityGovernor, frames: number, dtMs: number) => {
  for (let i = 0; i < frames; i += 1) governor.sample(dtMs)
  return governor.tier
}

describe('QualityGovernor', () => {
  it('stays high at 60fps', () => {
    expect(feed(new QualityGovernor('high'), 60, 16)).toBe('high')
  })

  it('drops one tier per slow 60-frame window', () => {
    const governor = new QualityGovernor('high')
    expect(feed(governor, 60, 30)).toBe('medium')
    expect(feed(governor, 60, 30)).toBe('low')
  })

  it('never drops below low', () => {
    const governor = new QualityGovernor('low')
    expect(feed(governor, 180, 40)).toBe('low')
  })

  it('never raises the tier again once it dropped', () => {
    const governor = new QualityGovernor('high')
    feed(governor, 120, 30)
    expect(feed(governor, 60, 10)).toBe('low')
  })
})
