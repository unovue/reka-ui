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
  it('resets a pressed touch or pen pointer when orientation changes', async () => {
    const OrientationScrollArea = defineComponent({
      props: {
        orientation: {
          type: String,
          required: true,
        },
      },
      setup(props) {
        return () => h(ScrollAreaRoot, { type: 'scroll', style: 'width: 200px; height: 200px;' }, () => [
          h(ScrollAreaViewport, { style: 'width: 200px; height: 200px;' }, () =>
            h('div', { style: 'width: 200px; height: 2000px;' })),
          h(ScrollAreaScrollbar, { orientation: props.orientation as 'vertical' | 'horizontal', style: 'width: 10px; height: 200px;' }, () =>
            h(ScrollAreaThumb, { 'data-testid': 'orientation-thumb' })),
        ])
      },
    })

    const wrapper = mount(OrientationScrollArea, {
      props: { orientation: 'vertical' },
      attachTo: document.body,
    })
    const viewport = wrapper.get('[data-reka-scroll-area-viewport]').element as HTMLElement
    try {
      await userEvent.wheel(viewport, { delta: { y: 100 }, times: 3 })
      await expect.poll(() => viewport.scrollTop).toBeGreaterThan(0)
      await expect.poll(() => wrapper.find('[data-orientation="vertical"]').exists()).toBe(true)
      const scrollbar = () => wrapper.find<HTMLElement>('[data-orientation="vertical"]').element
      const pointer = (type: 'pointerdown' | 'pointerup', pointerId: number, pointerType: 'touch' | 'pen') => {
        const element = scrollbar()
        if (type === 'pointerdown')
          vi.spyOn(element, 'setPointerCapture').mockImplementation(() => {})
        element.dispatchEvent(new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          composed: true,
          pointerId,
          pointerType,
          isPrimary: true,
          button: 0,
          buttons: type === 'pointerdown' ? 1 : 0,
        }))
      }

      pointer('pointerdown', 11, 'touch')
      await wrapper.setProps({ orientation: 'horizontal' })
      await wrapper.setProps({ orientation: 'vertical' })
      await expect.poll(() => wrapper.find('[data-orientation="vertical"]').exists()).toBe(true)

      pointer('pointerdown', 12, 'pen')
      pointer('pointerup', 12, 'pen')
      scrollbar().dispatchEvent(new PointerEvent('pointerleave', { bubbles: true, pointerId: 12 }))
      await expect.poll(() => wrapper.find('[data-orientation="vertical"]').exists()).toBe(false)
    }
    finally {
      wrapper.unmount()
    }
  })

  function mountDragScrollbars() {
    const previousSelect = document.body.style.webkitUserSelect
    document.body.style.webkitUserSelect = 'text'
    const wrapper = mount(ScrollAreaRoot, {
      props: { type: 'always' },
      attachTo: document.body,
      slots: { default: () => [
        h(ScrollAreaViewport, { style: 'scroll-behavior: smooth' }),
        h(ScrollAreaScrollbar, { orientation: 'horizontal' }),
        h(ScrollAreaScrollbar, { orientation: 'vertical' }),
      ] },
    })
    const viewport = wrapper.get<HTMLElement>('[data-reka-scroll-area-viewport]').element
    const scrollbars = wrapper.findAll<HTMLElement>('[data-scrollbarimpl]').map(({ element }) => {
      // Synthetic pointer events have no browser-owned pointer to capture.
      vi.spyOn(element, 'setPointerCapture').mockImplementation(() => {})
      return element
    })
    return {
      viewport,
      wrapper,
      pointer(type: string, pointerId = 1, index = 0) {
        scrollbars[index]!.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId }))
      },
      cleanup() {
        if (scrollbars[0]!.isConnected)
          wrapper.unmount()
        document.body.style.webkitUserSelect = previousSelect
      },
    }
  }

  it.each(['pointerup', 'pointercancel', 'lostpointercapture', 'unmount'])('restores drag styles on %s', (end) => {
    const { pointer, viewport, wrapper, cleanup } = mountDragScrollbars()
    try {
      pointer('pointerdown')
      expect(document.body.style.webkitUserSelect).toBe('none')
      expect(viewport.style.scrollBehavior).toBe('auto')
      if (end === 'pointerup') {
        pointer('pointerup', 2)
        expect(document.body.style.webkitUserSelect).toBe('none')
      }

      if (end === 'unmount')
        wrapper.unmount()
      else
        pointer(end)
      expect(document.body.style.webkitUserSelect).toBe('text')
      expect(viewport.style.scrollBehavior).toBe('smooth')
      document.body.style.webkitUserSelect = 'all'
      pointer('pointerup')
      expect(document.body.style.webkitUserSelect).toBe('all')
    }
    finally {
      cleanup()
    }
  })

  it('keeps shared drag styles until both scrollbars finish', () => {
    const { pointer, viewport, cleanup } = mountDragScrollbars()
    try {
      pointer('pointerdown', 1, 0)
      pointer('pointerdown', 2, 1)
      pointer('pointercancel', 1, 0)
      expect(document.body.style.webkitUserSelect).toBe('none')
      expect(viewport.style.scrollBehavior).toBe('auto')
      pointer('pointerup', 2, 1)
      expect(document.body.style.webkitUserSelect).toBe('text')
      expect(viewport.style.scrollBehavior).toBe('smooth')
    }
    finally {
      cleanup()
    }
  })

  it('drags the thumb from its grabbed point', async () => {
    const wrapper = mount(ScrollAreaRoot, {
      props: { type: 'always', style: 'width: 200px; height: 200px' },
      attachTo: document.body,
      slots: { default: () => [
        h(ScrollAreaViewport, { style: 'width: 100%; height: 100%' }, () => h('div', { style: 'height: 2000px' })),
        h(ScrollAreaScrollbar, { style: 'width: 10px; height: 200px' }, () => h(ScrollAreaThumb, { 'data-testid': 'thumb' })),
      ] },
    })
    try {
      const viewport = wrapper.get<HTMLElement>('[data-reka-scroll-area-viewport]').element
      const thumb = wrapper.get<HTMLElement>('[data-testid=thumb]').element
      await expect.poll(() => thumb.offsetHeight).toBe(20)
      const { x, y } = thumb.getBoundingClientRect()
      await commands.mouseDrag(x + 2, y + 2, x + 2, y + 32, 4)
      expect(viewport.scrollTop).toBeCloseTo(300, -1)
    }
    finally {
      wrapper.unmount()
    }
  })

  it('restores text selection when the scroll area unmounts while its thumb is held', async () => {
    const wrapper = mount(ScrollAreaRoot, {
      props: { type: 'always', style: 'width: 200px; height: 200px' },
      attachTo: document.body,
      slots: { default: () => [
        h(ScrollAreaViewport, { style: 'width: 100%; height: 100%' }, () => h('div', { style: 'height: 2000px' })),
        h(ScrollAreaScrollbar, { style: 'width: 10px; height: 200px' }, () => h(ScrollAreaThumb, { 'data-testid': 'thumb' })),
      ] },
    })
    const previousSelect = document.body.style.webkitUserSelect
    let unmounted = false
    try {
      const thumb = wrapper.get<HTMLElement>('[data-testid=thumb]').element
      await expect.poll(() => thumb.offsetHeight).toBe(20)
      const { x, y } = thumb.getBoundingClientRect()
      // A real press, so the scrollbar holds the browser's pointer capture.
      const drag = commands.mouseDrag(x + 2, y + 2, x + 2, y + 12, 2, 500)
      try {
        await expect.poll(() => document.body.style.webkitUserSelect).toBe('none')
        wrapper.unmount()
        unmounted = true
        expect(document.body.style.webkitUserSelect).toBe(previousSelect)
      }
      finally {
        await drag
      }
      expect(document.body.style.webkitUserSelect).toBe(previousSelect)
    }
    finally {
      if (!unmounted)
        wrapper.unmount()
      document.body.style.webkitUserSelect = previousSelect
    }
  })

  it('positions a thumb that mounts after the viewport has scrolled', async () => {
    const wrapper = mount(defineComponent({
      props: { hasThumb: Boolean },
      setup: props => () => h(ScrollAreaRoot, { type: 'always', style: 'width: 200px; height: 200px' }, () => [
        h(ScrollAreaViewport, { style: 'width: 100%; height: 100%' }, () => h('div', { style: 'height: 2000px' })),
        h(ScrollAreaScrollbar, { style: 'width: 10px; height: 200px' }, () => props.hasThumb ? h(ScrollAreaThumb, { 'data-testid': 'thumb' }) : undefined),
      ]),
    }), { attachTo: document.body })
    try {
      const viewport = wrapper.get<HTMLElement>('[data-reka-scroll-area-viewport]').element
      await expect.poll(() => viewport.scrollHeight).toBe(2000)
      await wait(100)
      viewport.scrollTop = 900
      await wait(100)
      await wrapper.setProps({ hasThumb: true })
      await expect.poll(() => wrapper.find<HTMLElement>('[data-testid=thumb]').element?.style.transform).toBe('translate3d(0px, 90px, 0px)')
    }
    finally {
      wrapper.unmount()
    }
  })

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
