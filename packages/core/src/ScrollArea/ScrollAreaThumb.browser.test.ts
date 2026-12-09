import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { commands, userEvent } from 'vitest/browser'
import { defineComponent, h } from 'vue'
import { ScrollAreaRoot, ScrollAreaScrollbar, ScrollAreaThumb, ScrollAreaViewport } from '.'

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve))

describe('scroll area thumb in a real browser', () => {
  it.each(['vertical', 'horizontal'] as const)('tracks %s wheel scrolling before and after an idle period', async (orientation) => {
    const wrapper = mount(defineComponent({
      setup: () => () => h(ScrollAreaRoot, { type: 'always', style: 'width: 200px; height: 200px;' }, () => [
        h(ScrollAreaViewport, { style: 'width: 100%; height: 100%;' }, () => h('div', { style: 'width: 2000px; height: 2000px;' })),
        h(ScrollAreaScrollbar, { orientation, style: orientation === 'vertical' ? 'width: 10px; height: 200px;' : 'width: 200px; height: 10px;' }, () => h(ScrollAreaThumb, { 'data-testid': 'thumb' })),
      ]),
    }), { attachTo: document.body })
    const viewport = wrapper.get('[data-reka-scroll-area-viewport]').element as HTMLElement
    const thumb = wrapper.get('[data-testid=thumb]').element as HTMLElement
    const offset = orientation === 'vertical' ? 'scrollTop' : 'scrollLeft'
    try {
      await expect.poll(() => thumb.style.transform).not.toBe('')
      const axis = orientation === 'vertical' ? 'm42' : 'm41'
      const thumbOffset = () => new DOMMatrixReadOnly(thumb.style.transform)[axis]
      const expectedOffset = () => viewport[offset] / 10
      const delta = orientation === 'vertical' ? { y: 100 } : { x: 100 }
      await userEvent.wheel(viewport, { delta, times: 3 })
      await expect.poll(() => viewport[offset]).toBeGreaterThan(0)
      await expect.poll(() => Math.abs(thumbOffset() - expectedOffset())).toBeLessThan(0.1)
      await wait(200)

      const firstPosition = viewport[offset]
      await userEvent.wheel(viewport, { delta, times: 3 })
      await expect.poll(() => viewport[offset]).toBeGreaterThan(firstPosition)
      await expect.poll(() => Math.abs(thumbOffset() - expectedOffset())).toBeLessThan(0.1)
    }
    finally {
      wrapper.unmount()
    }
  })

  it('stops its frame loop once wheel scrolling settles', async () => {
    const raf = vi.spyOn(window, 'requestAnimationFrame')
    const loopFrames = () => raf.mock.calls.filter(([callback]) => callback.name === 'loop').length
    const wrapper = mount(defineComponent({
      setup: () => () => h(ScrollAreaRoot, { type: 'always', style: 'width: 200px; height: 200px;' }, () => [
        h(ScrollAreaViewport, { style: 'width: 100%; height: 100%;' }, () => h('div', { style: 'height: 2000px;' })),
        h(ScrollAreaScrollbar, { orientation: 'vertical', style: 'width: 10px; height: 200px;' }, () => h(ScrollAreaThumb)),
      ]),
    }), { attachTo: document.body })
    const viewport = wrapper.get('[data-reka-scroll-area-viewport]').element as HTMLElement
    try {
      await userEvent.wheel(viewport, { delta: { y: 100 }, times: 3 })
      await expect.poll(() => viewport.scrollTop).toBeGreaterThan(0)
      // The loop ran while scrolling, so the name filter below is not vacuous.
      expect(loopFrames()).toBeGreaterThan(0)

      // Settled: a few frames pass without the loop asking for another one.
      await expect.poll(async () => {
        const before = loopFrames()
        for (let i = 0; i < 5; i++)
          await nextFrame()
        return loopFrames() - before
      }, { timeout: 3000 }).toBe(0)
    }
    finally {
      wrapper.unmount()
      raf.mockRestore()
    }
  })
})

describe('scroll area scrollbar in a real browser', () => {
  it.each(['vertical', 'horizontal'] as const)('scrolls the viewport when the wheel is used over the %s scrollbar', async (orientation) => {
    const wrapper = mount(defineComponent({
      setup: () => () => h(ScrollAreaRoot, { type: 'always', style: 'width: 200px; height: 200px;' }, () => [
        h(ScrollAreaViewport, { style: 'width: 100%; height: 100%;' }, () => h('div', { style: 'width: 2000px; height: 2000px;' })),
        h(ScrollAreaScrollbar, { 'orientation': orientation, 'data-testid': 'scrollbar', 'style': orientation === 'vertical' ? 'width: 10px; height: 200px;' : 'width: 200px; height: 10px;' }, () => h(ScrollAreaThumb)),
      ]),
    }), { attachTo: document.body })
    const viewport = wrapper.get('[data-reka-scroll-area-viewport]').element as HTMLElement
    const scrollbar = wrapper.get('[data-testid=scrollbar]').element as HTMLElement
    const offset = orientation === 'vertical' ? 'scrollTop' : 'scrollLeft'
    try {
      // The scrollbar maps the vertical wheel delta onto its own axis.
      await userEvent.wheel(scrollbar, { delta: { y: 100 }, times: 3 })
      await expect.poll(() => viewport[offset]).toBeGreaterThan(0)
    }
    finally {
      wrapper.unmount()
    }
  })

  it('keeps a type="scroll" scrollbar mounted while a thumb drag pauses, and restores text selection', async () => {
    // Issue #3612: a drag that pauses for longer than scrollHideDelay used to
    // unmount the scrollbar, so the pending pointerup never restored
    // document.body.style.webkitUserSelect and the page stayed unselectable.
    const wrapper = mount(defineComponent({
      setup: () => () => h(ScrollAreaRoot, { type: 'scroll', scrollHideDelay: 800, style: 'width: 200px; height: 200px; margin: 20px;' }, () => [
        h(ScrollAreaViewport, { style: 'width: 100%; height: 100%;' }, () => h('div', { style: 'width: 2000px; height: 2000px;' })),
        h(ScrollAreaScrollbar, { 'orientation': 'vertical', 'data-testid': 'scrollbar', 'style': 'width: 10px; height: 200px;' }, () => h(ScrollAreaThumb, { 'data-testid': 'thumb' })),
      ]),
    }), { attachTo: document.body })
    const viewport = wrapper.get('[data-reka-scroll-area-viewport]').element as HTMLElement
    try {
      // A type="scroll" scrollbar only mounts once the viewport scrolls.
      await userEvent.wheel(viewport, { delta: { y: 100 }, times: 3 })
      await expect.poll(() => viewport.scrollTop).toBeGreaterThan(0)
      const scrollbar = () => wrapper.find('[data-testid=scrollbar]')
      const thumb = () => wrapper.find('[data-testid=thumb]')
      await expect.poll(() => scrollbar().exists()).toBe(true)

      // Hold the thumb with a real pointer drag, then pause past scrollHideDelay
      // while the drag is live. The hold has to be a genuine press: dispatching
      // pointerup straight at the thumb would call the release handler itself,
      // so the test would pass even if pointer capture stopped routing the
      // release to the thumb.
      const thumbBox = thumb().element.getBoundingClientRect()
      const thumbX = thumbBox.left + thumbBox.width / 2
      const thumbY = thumbBox.top + thumbBox.height / 2

      const drag = commands.mouseDrag(thumbX, thumbY, thumbX, thumbY, 1, 2000)
      // While the pointer is held down the page must be marked unselectable.
      await expect.poll(() => document.body.style.webkitUserSelect).toBe('none')
      // The hold outlasts scrollHideDelay, so the scrollbar and its thumb have to
      // stay mounted while the drag is paused; otherwise the release is lost.
      await wait(1000)
      expect(scrollbar().exists()).toBe(true)
      expect(scrollbar().attributes('data-state')).toBe('visible')
      expect(thumb().exists()).toBe(true)
      await drag
      expect(document.body.style.webkitUserSelect).toBe('')

      // Released while still hovered: selectable again, and the scrollbar survives.
      expect(scrollbar().exists()).toBe(true)
      expect(scrollbar().attributes('data-state')).toBe('visible')
      expect(thumb().exists()).toBe(true)

      // A trusted pointer move off the scrollbar is what lets it hide again.
      await userEvent.hover(viewport)
      await expect.poll(() => scrollbar().exists(), { timeout: 3000 }).toBe(false)
    }
    finally {
      wrapper.unmount()
    }
  })
})
