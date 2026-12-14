import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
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

  it('scrolls the viewport on a horizontal swipe over the horizontal scrollbar', async () => {
    const wrapper = mount(defineComponent({
      setup: () => () => h(ScrollAreaRoot, { type: 'always', style: 'width: 200px; height: 200px;' }, () => [
        h(ScrollAreaViewport, { style: 'width: 100%; height: 100%;' }, () => h('div', { style: 'width: 2000px; height: 2000px;' })),
        h(ScrollAreaScrollbar, { 'orientation': 'horizontal', 'data-testid': 'scrollbar', 'style': 'width: 200px; height: 10px;' }, () => h(ScrollAreaThumb)),
      ]),
    }), { attachTo: document.body })
    const viewport = wrapper.get('[data-reka-scroll-area-viewport]').element as HTMLElement
    const scrollbar = wrapper.get('[data-testid=scrollbar]').element as HTMLElement
    try {
      // A horizontal trackpad swipe reports its movement on `deltaX`.
      await userEvent.wheel(scrollbar, { delta: { x: 100 }, times: 3 })
      await expect.poll(() => viewport.scrollLeft).toBeGreaterThan(0)
      expect(viewport.scrollTop).toBe(0)
    }
    finally {
      wrapper.unmount()
    }
  })

  it.each([
    { name: 'a vertical wheel', delta: { y: 100 } },
    { name: 'a horizontal swipe', delta: { x: 100 } },
  ])('keeps the page from scrolling on $name over the horizontal scrollbar in RTL', async ({ delta }) => {
    // In RTL `scrollLeft` runs from 0 down to -max.
    const wrapper = mount(defineComponent({
      setup: () => () => h('div', { style: 'width: 3000px; height: 3000px;' }, h(ScrollAreaRoot, { type: 'always', dir: 'rtl', style: 'width: 200px; height: 200px;' }, () => [
        h(ScrollAreaViewport, { style: 'width: 100%; height: 100%;' }, () => h('div', { style: 'width: 2000px; height: 2000px;' })),
        h(ScrollAreaScrollbar, { 'orientation': 'horizontal', 'data-testid': 'scrollbar', 'style': 'width: 200px; height: 10px;' }, () => h(ScrollAreaThumb)),
      ])),
    }), { attachTo: document.body })
    const viewport = wrapper.get('[data-reka-scroll-area-viewport]').element as HTMLElement
    const scrollbar = wrapper.get('[data-testid=scrollbar]').element as HTMLElement
    try {
      viewport.scrollLeft = -500
      await expect.poll(() => viewport.scrollLeft).toBe(-500)
      await userEvent.wheel(scrollbar, { delta })
      await expect.poll(() => viewport.scrollLeft).toBe(-400)
      await wait(200)
      expect([window.scrollX, window.scrollY]).toEqual([0, 0])

      // At the end of the range the wheel is left to the page.
      viewport.scrollLeft = 0
      await userEvent.wheel(scrollbar, { delta })
      await expect.poll(() => window.scrollX + window.scrollY).toBe(100)
      expect(viewport.scrollLeft).toBe(0)
    }
    finally {
      wrapper.unmount()
      window.scrollTo(0, 0)
    }
  })
})
