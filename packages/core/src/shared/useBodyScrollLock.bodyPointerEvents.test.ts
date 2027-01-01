import type { Ref } from 'vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it, onTestFinished } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { ConfigProvider } from '@/ConfigProvider'
import { useBodyScrollLock } from './useBodyScrollLock'

// Locks under different `ConfigProvider`s share one stack: the body style applies
// while any lock held asks for it, and the guard alone otherwise.
function mountLock(bodyPointerEvents: boolean) {
  let locked!: Ref<boolean>
  const Lock = defineComponent({
    setup() {
      locked = useBodyScrollLock(false)
      return () => null
    },
  })
  const wrapper = mount(() => h(ConfigProvider, { bodyPointerEvents }, () => h(Lock)), { attachTo: document.body })
  onTestFinished(() => wrapper.unmount())
  return { locked, wrapper }
}

describe('useBodyScrollLock with bodyPointerEvents', () => {
  it('should follow the locks held, whichever provider created the stack', async () => {
    const guarded = mountLock(false)
    const styled = mountLock(true)

    guarded.locked.value = true
    await nextTick()
    await nextTick()
    expect(document.body.style.overflow).toBe('hidden')
    expect(document.body.style.pointerEvents).toBe('')

    styled.locked.value = true
    await nextTick()
    expect(document.body.style.pointerEvents).toBe('none')

    styled.locked.value = false
    await nextTick()
    expect(document.body.style.pointerEvents).toBe('')

    guarded.locked.value = false
    await nextTick()
    expect(document.body.style.overflow).toBe('')
    expect(document.body.style.pointerEvents).toBe('')
  })
})
