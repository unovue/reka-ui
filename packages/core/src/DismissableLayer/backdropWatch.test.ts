import { render } from '@testing-library/vue'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, shallowRef } from 'vue'
import { INTERNAL_BACKDROP_ATTRIBUTE } from './internalBackdrop'
import { useDismissableLayer } from './useDismissableLayer'

const backdrop = () => document.querySelector(`[${INTERNAL_BACKDROP_ATTRIBUTE}]`)

describe('the internal backdrop watch', () => {
  it('reads no backdrop option while the backdrop is off', async () => {
    const cutoutSource = shallowRef<HTMLElement | null>(null)
    const backdropCutout = vi.fn(() => cutoutSource.value)
    const backdropBefore = vi.fn(() => null)
    const { unmount } = render(defineComponent({
      setup() {
        const element = shallowRef<HTMLElement>()
        useDismissableLayer({ element, disableOutsidePointerEvents: () => false, backdropCutout, backdropBefore })
        return () => h('div', { ref: element }, 'layer')
      },
    }))
    await nextTick()
    cutoutSource.value = document.createElement('button')
    await nextTick()

    expect(backdropCutout).not.toHaveBeenCalled()
    expect(backdropBefore).not.toHaveBeenCalled()
    expect(backdrop()).toBeNull()
    unmount()
  })

  it('reads them once the backdrop is turned on, mounts it, and removes it when turned off', async () => {
    const disable = shallowRef(false)
    const backdropCutout = vi.fn(() => null)
    const { unmount } = render(defineComponent({
      setup() {
        const element = shallowRef<HTMLElement>()
        useDismissableLayer({ element, disableOutsidePointerEvents: () => disable.value, backdropCutout })
        return () => h('div', { ref: element }, 'layer')
      },
    }))
    await nextTick()
    expect(backdrop()).toBeNull()

    disable.value = true
    await nextTick()
    expect(backdropCutout).toHaveBeenCalled()
    expect(backdrop()).not.toBeNull()

    disable.value = false
    await nextTick()
    expect(backdrop()).toBeNull()

    disable.value = true
    await nextTick()
    expect(backdrop()).not.toBeNull()
    unmount()
    expect(backdrop()).toBeNull()
  })

  it('removes the backdrop when the layer stops being present, and mounts it again when it is back', async () => {
    const present = shallowRef(true)
    const { unmount } = render(defineComponent({
      setup() {
        const element = shallowRef<HTMLElement>()
        useDismissableLayer({ element, disableOutsidePointerEvents: () => true, present: () => present.value })
        return () => h('div', { ref: element }, 'layer')
      },
    }))
    await nextTick()
    expect(backdrop()).not.toBeNull()

    present.value = false
    await nextTick()
    expect(backdrop()).toBeNull()

    present.value = true
    await nextTick()
    expect(backdrop()).not.toBeNull()
    unmount()
    expect(backdrop()).toBeNull()
  })
})
