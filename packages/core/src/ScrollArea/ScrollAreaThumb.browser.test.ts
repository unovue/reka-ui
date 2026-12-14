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

  it.each(['thumb', 'viewport'] as const)('keeps a type="scroll" scrollbar mounted during a drag that pauses over the %s', async (destination) => {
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
    const previousUserSelect = document.body.style.webkitUserSelect
    try {
      // A type="scroll" scrollbar only mounts once the viewport scrolls.
      await userEvent.wheel(viewport, { delta: { y: 100 }, times: 3 })
      await expect.poll(() => viewport.scrollTop).toBeGreaterThan(0)
      const scrollbar = () => wrapper.find('[data-testid=scrollbar]')
      const thumb = () => wrapper.find('[data-testid=thumb]')
      await expect.poll(() => scrollbar().exists()).toBe(true)

      const thumbBox = thumb().element.getBoundingClientRect()
      const thumbX = thumbBox.left + thumbBox.width / 2
      const thumbY = thumbBox.top + thumbBox.height / 2
      const viewportBox = viewport.getBoundingClientRect()
      const outsideScrollbar = destination === 'viewport'
      const releaseX = outsideScrollbar ? viewportBox.left + viewportBox.width / 2 : thumbX
      const releaseY = outsideScrollbar ? viewportBox.top + viewportBox.height / 2 : thumbY
      if (outsideScrollbar)
        expect(scrollbar().element.contains(document.elementFromPoint(releaseX, releaseY))).toBe(false)

      // Releasing over the viewport requires native pointer capture to route pointerup.
      const drag = commands.mouseDrag(thumbX, thumbY, releaseX, releaseY, 1, 2000)
      try {
        await expect.poll(() => document.body.style.webkitUserSelect).toBe('none')
        await wait(1000)
        expect(scrollbar().exists()).toBe(true)
        expect(scrollbar().attributes('data-state')).toBe('visible')
        expect(thumb().exists()).toBe(true)
      }
      finally {
        await drag
      }
      expect(document.body.style.webkitUserSelect).toBe(previousUserSelect)

      if (!outsideScrollbar) {
        expect(scrollbar().exists()).toBe(true)
        expect(scrollbar().attributes('data-state')).toBe('visible')
        expect(thumb().exists()).toBe(true)
        await userEvent.hover(viewport)
      }
      await expect.poll(() => scrollbar().exists(), { timeout: 3000 }).toBe(false)
    }
    finally {
      wrapper.unmount()
      document.body.style.webkitUserSelect = previousUserSelect
    }
  })

  it('keeps a force-mounted type="scroll" scrollbar visible during a drag that starts where the pointer already rested', async () => {
    // The pointer enters the scrollbar while it is hidden, where the state
    // machine ignores POINTER_ENTER, so a paused drag used to hide it again.
    const wrapper = mount(defineComponent({
      setup: () => () => h(ScrollAreaRoot, { type: 'scroll', scrollHideDelay: 800, style: 'width: 200px; height: 200px; margin: 20px;' }, () => [
        h(ScrollAreaViewport, { style: 'width: 100%; height: 100%;' }, () => h('div', { style: 'width: 2000px; height: 2000px;' })),
        h(ScrollAreaScrollbar, { 'orientation': 'vertical', 'forceMount': true, 'data-testid': 'scrollbar', 'style': 'width: 10px; height: 200px; top: 0; right: 0;' }, () => h(ScrollAreaThumb, { 'data-testid': 'thumb' })),
      ]),
    }), { attachTo: document.body })
    const viewport = wrapper.get('[data-reka-scroll-area-viewport]').element as HTMLElement
    const scrollbar = wrapper.get('[data-testid=scrollbar]')
    const previousUserSelect = document.body.style.webkitUserSelect
    try {
      expect(scrollbar.attributes('data-state')).toBe('hidden')
      const box = scrollbar.element.getBoundingClientRect()
      const x = box.left + box.width / 2
      const y = box.top + 5
      await commands.wheelAt(x, y, 300)
      await expect.poll(() => scrollbar.attributes('data-state')).toBe('visible')

      // Press the track without moving the pointer first.
      const drag = commands.mouseDrag(x, y, x, y, 1, 2000)
      try {
        await expect.poll(() => document.body.style.webkitUserSelect).toBe('none')
        await wait(1400)
        expect(scrollbar.attributes('data-state')).toBe('visible')
      }
      finally {
        await drag
      }
      expect(document.body.style.webkitUserSelect).toBe(previousUserSelect)

      await userEvent.hover(viewport)
      await expect.poll(() => scrollbar.attributes('data-state'), { timeout: 3000 }).toBe('hidden')
    }
    finally {
      wrapper.unmount()
      document.body.style.webkitUserSelect = previousUserSelect
    }
  })

  it('hides a type="scroll" scrollbar again after it unmounted under the pointer', async () => {
    // An element removed under the pointer gets no pointerleave. The pointer
    // must not count as still resting on the scrollbar the next time it mounts.
    const style = document.createElement('style')
    style.textContent = '@keyframes scrollbar-exit { from { opacity: 1 } to { opacity: 0 } } [data-testid=scrollbar][data-state=hidden] { animation: scrollbar-exit 1500ms linear }'
    document.head.append(style)
    const wrapper = mount(defineComponent({
      setup: () => () => h(ScrollAreaRoot, { type: 'scroll', scrollHideDelay: 300, style: 'width: 200px; height: 200px; margin: 20px;' }, () => [
        h(ScrollAreaViewport, { style: 'width: 100%; height: 100%;' }, () => h('div', { style: 'width: 2000px; height: 2000px;' })),
        h(ScrollAreaScrollbar, { 'orientation': 'vertical', 'data-testid': 'scrollbar', 'style': 'width: 10px; height: 200px; top: 0; right: 0;' }, () => h(ScrollAreaThumb)),
      ]),
    }), { attachTo: document.body })
    const viewport = wrapper.get('[data-reka-scroll-area-viewport]').element as HTMLElement
    const scrollbar = () => wrapper.find('[data-testid=scrollbar]')
    try {
      const box = viewport.getBoundingClientRect()
      await commands.wheelAt(box.left + 50, box.top + 50, 300)
      // Enter the scrollbar while it plays its exit animation, then let it unmount.
      await expect.poll(() => scrollbar().exists() && scrollbar().attributes('data-state')).toBe('hidden')
      await userEvent.hover(scrollbar().element)
      await expect.poll(() => scrollbar().exists(), { timeout: 4000 }).toBe(false)

      await commands.wheelAt(box.left + 50, box.top + 50, 300)
      await expect.poll(() => scrollbar().exists()).toBe(true)
      await expect.poll(() => scrollbar().attributes('data-state'), { timeout: 2000 }).toBe('hidden')
    }
    finally {
      wrapper.unmount()
      style.remove()
    }
  })
})
