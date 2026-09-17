import { describe, expect, it, vi } from 'vitest'
import { createSpatialInteractionRuntime } from '..'

describe('SpatialInteractionRuntime workspace commands', () => {
  it('publishes selection, hide, and reset commands synchronously without React state', () => {
    const runtime = createSpatialInteractionRuntime()
    const subscriber = vi.fn()
    const unsubscribe = runtime.channel.subscribe(subscriber)

    runtime.selectForMaterialization('cube')
    expect(runtime.channel.getSnapshot().workspace).toMatchObject({
      selectedObjectId: 'cube', pendingMaterializationObjectId: 'cube', grabbedObjectId: null,
    })

    runtime.hideSelected()
    expect(runtime.channel.getSnapshot().workspace.objects.find(({ id }) => id === 'cube')).toMatchObject({ visible: false })

    runtime.resetWorkspace(42)
    expect(runtime.channel.getSnapshot()).toMatchObject({
      timestampMs: 42,
      workspace: { selectedObjectId: 'core', pendingMaterializationObjectId: 'core' },
    })
    expect(subscriber).toHaveBeenCalledTimes(4)
    unsubscribe()
    runtime.dispose()
  })
})
