import type { VueWrapper } from '@vue/test-utils'
import type { PropType } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { mount } from '@vue/test-utils'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { defineComponent, h, nextTick } from 'vue'
import { sleep } from '@/test'
import ScrollAreaCorner from './ScrollAreaCorner.vue'
import ScrollAreaRoot from './ScrollAreaRoot.vue'
import ScrollAreaScrollbar from './ScrollAreaScrollbar.vue'
import ScrollAreaThumb from './ScrollAreaThumb.vue'
import ScrollAreaViewport from './ScrollAreaViewport.vue'
import ScrollAreaVirtualizer from './ScrollAreaVirtualizer.vue'
import ScrollArea from './story/_ScrollArea.vue'

describe('given a ScrollAreaViewport', () => {
  it('renders a camelCase tabIndex only once during SSR', async () => {
    const html = await renderToString(h(ScrollAreaRoot, null, () => h(ScrollAreaViewport, { tabIndex: -1 })))
    expect(html.match(/\btabindex="[^"]*"/g)).toEqual(['tabindex="-1"'])
  })

  it.each([
    { attrs: {}, expected: '0' },
    { attrs: { tabindex: '-1' }, expected: '-1' },
    { attrs: { tabindex: null }, expected: undefined },
  ])('renders $expected for viewport attributes $attrs', ({ attrs, expected }) => {
    const wrapper = mount(ScrollAreaRoot, {
      slots: { default: () => h(ScrollAreaViewport, attrs as Record<string, unknown>) },
    })

    expect(wrapper.get('[data-reka-scroll-area-viewport]').attributes('tabindex')).toBe(expected)
    wrapper.unmount()
  })

  it('keeps tabindex after the other viewport attributes', () => {
    const wrapper = mount(ScrollAreaRoot, {
      slots: { default: () => h(ScrollAreaViewport, { 'class': 'viewport', 'aria-label': 'list' }) },
    })

    expect(wrapper.get('[data-reka-scroll-area-viewport]').element.getAttributeNames().at(-1)).toBe('tabindex')
    wrapper.unmount()
  })
})

describe('given a virtualized ScrollArea', () => {
  const options = Array.from({ length: 100 }, (_, index) => `Item ${index}`)
  const originalGetBoundingClientRect = window.HTMLElement.prototype.getBoundingClientRect
  // offset of the virtualizer inside the viewport's content
  let virtualizerOffset = 0

  beforeAll(() => {
    // jsdom has no ResizeObserver; v3's scroll area parts observe their elements
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    window.HTMLElement.prototype.getBoundingClientRect = function () {
      const top = this.hasAttribute('data-reka-virtualizer') ? virtualizerOffset : 0
      return { width: 200, height: 200, top, left: 0, right: 200, bottom: top + 200, x: 0, y: top, toJSON() {} }
    }
  })

  afterEach(() => {
    virtualizerOffset = 0
    document.body.innerHTML = ''
  })

  afterAll(() => {
    vi.unstubAllGlobals()
    window.HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect
  })

  const VirtualScrollArea = defineComponent({
    props: {
      options: { type: Array, default: () => options },
      estimateSize: { type: [Number, Function] as PropType<number | ((index: number) => number)>, default: 25 },
      overscan: { type: Number, default: undefined },
      horizontal: { type: Boolean, default: false },
      dir: { type: String as PropType<'ltr' | 'rtl'>, default: undefined },
      withSlot: { type: Boolean, default: true },
    },
    setup(props) {
      return () => h(ScrollAreaRoot, { dir: props.dir }, {
        default: () => h(ScrollAreaViewport, { style: 'width: 200px; height: 200px' }, {
          default: () => h(ScrollAreaVirtualizer, {
            options: props.options,
            estimateSize: props.estimateSize,
            overscan: props.overscan,
            horizontal: props.horizontal,
          }, props.withSlot
            ? { default: ({ option, virtualItem }: any) => h('div', { 'data-testid': 'item' }, `${virtualItem.index}:${option}`) }
            : undefined),
        }),
      })
    },
  })

  async function flush() {
    await new Promise(resolve => requestAnimationFrame(() => resolve(null)))
    await sleep(0)
  }

  it('should pass axe accessibility tests', async () => {
    const wrapper = mount(VirtualScrollArea, { attachTo: document.body })
    await flush()

    expect(await axe(wrapper.element)).toHaveNoViolations()
  })

  it('renders only the visible subset with matching slot data', async () => {
    const wrapper = mount(VirtualScrollArea, { attachTo: document.body })
    await flush()

    const items = wrapper.findAll('[data-testid="item"]')
    // 8 visible (200px / 25px) + 12 overscan
    expect(items.length).toBe(20)
    expect(items[0].text()).toBe('0:Item 0')
    expect(wrapper.find('[data-reka-virtualizer]').attributes('style')).toContain('height: 2500px')
  })

  it('stretches items across the viewport', async () => {
    const wrapper = mount(VirtualScrollArea, { attachTo: document.body })
    await flush()

    const style = wrapper.findAll('[data-testid="item"]')[1].attributes('style')
    expect(style).toContain('left: 0px')
    expect(style).toContain('right: 0px')
    expect(style).toContain('translateY(25px)')
  })

  it('supports horizontal virtualization', async () => {
    const wrapper = mount(VirtualScrollArea, { attachTo: document.body, props: { horizontal: true } })
    await flush()

    const virtualizer = wrapper.find('[data-reka-virtualizer]')
    expect(virtualizer.attributes('style')).toContain('width: 2500px')
    expect(virtualizer.attributes('style')).not.toContain('height')

    const style = wrapper.findAll('[data-testid="item"]')[1].attributes('style')
    expect(style).toContain('left: 0px')
    expect(style).not.toContain('right')
    expect(style).toContain('translateX(25px)')
  })

  it('mirrors horizontal items in RTL', async () => {
    const wrapper = mount(VirtualScrollArea, { attachTo: document.body, props: { horizontal: true, dir: 'rtl' } })
    await flush()

    const style = wrapper.findAll('[data-testid="item"]')[1].attributes('style')
    expect(style).toContain('right: 0px')
    expect(style).not.toContain('left')
    expect(style).toContain('translateX(-25px)')
  })

  it('scrolls to the mirrored offset in RTL', async () => {
    const wrapper = mount(VirtualScrollArea, { attachTo: document.body, props: { horizontal: true, dir: 'rtl' } })
    await flush()

    const viewport = wrapper.find('[data-reka-scroll-area-viewport]').element as HTMLElement
    const scrollTo = vi.fn()
    viewport.scrollTo = scrollTo
    // jsdom has no layout, and the virtualizer clamps to the scrollable range
    Object.defineProperty(viewport, 'scrollWidth', { value: 2500 })
    Object.defineProperty(viewport, 'clientWidth', { value: 200 })

    const { virtualizer } = wrapper.findComponent(ScrollAreaVirtualizer).vm as any
    virtualizer.scrollToOffset(500)
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ left: -500 }))
  })

  it('offsets items by the content rendered before the virtualizer', async () => {
    virtualizerOffset = 300
    const wrapper = mount(VirtualScrollArea, { attachTo: document.body })
    await flush()

    const items = wrapper.findAll('[data-testid="item"]')
    // nothing is within the 200px viewport yet, so only the overscan is rendered
    expect(items.length).toBe(13)
    expect(items[0].attributes('style')).toContain('translateY(0px)')
    expect(wrapper.find('[data-reka-virtualizer]').attributes('style')).toContain('height: 2500px')
  })

  it('reacts to options, overscan and estimateSize changes', async () => {
    const wrapper = mount(VirtualScrollArea, { attachTo: document.body, props: { overscan: 1 } })
    await flush()
    expect(wrapper.findAll('[data-testid="item"]').length).toBe(9)

    await wrapper.setProps({ overscan: 4 })
    await flush()
    expect(wrapper.findAll('[data-testid="item"]').length).toBe(12)

    await wrapper.setProps({ estimateSize: 50 })
    await flush()
    expect(wrapper.find('[data-reka-virtualizer]').attributes('style')).toContain('height: 5000px')

    await wrapper.setProps({ options: options.slice(0, 10) })
    await flush()
    expect(wrapper.find('[data-reka-virtualizer]').attributes('style')).toContain('height: 500px')
  })

  it('keeps the measured sizes when the estimateSize callback is replaced, until measure() is called', async () => {
    const wrapper = mount(VirtualScrollArea, { attachTo: document.body, props: { estimateSize: () => 25 } })
    await flush()
    const { virtualizer } = wrapper.findComponent(ScrollAreaVirtualizer).vm as any
    const measure = vi.spyOn(virtualizer, 'measure')
    expect(wrapper.find('[data-reka-virtualizer]').attributes('style')).toContain('height: 2500px')

    // an inline callback is a new function on every render of the parent
    await wrapper.setProps({ estimateSize: () => 50 })
    await flush()
    expect(measure).not.toHaveBeenCalled()
    expect(wrapper.find('[data-reka-virtualizer]').attributes('style')).toContain('height: 2500px')

    virtualizer.measure()
    await flush()
    expect(wrapper.find('[data-reka-virtualizer]').attributes('style')).toContain('height: 5000px')
  })

  it('keeps the row of the focused element in the rendered range and releases it on blur', async () => {
    const wrapper = mount(defineComponent({
      setup: () => () => h(ScrollAreaRoot, null, {
        default: () => h(ScrollAreaViewport, { style: 'width: 200px; height: 200px' }, {
          default: () => h(ScrollAreaVirtualizer, { options, estimateSize: 25, overscan: 1 }, {
            default: ({ option }: any) => h('div', { 'data-testid': 'item' }, h('button', option)),
          }),
        }),
      }),
    }), { attachTo: document.body })
    await flush()
    const indexes = () => wrapper.findAll('[data-testid="item"]').map(item => Number(item.attributes('data-index')))
    expect(indexes()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8])

    const button = wrapper.find('[data-index="2"] button').element as HTMLButtonElement
    button.focus()
    const viewport = wrapper.find('[data-reka-scroll-area-viewport]').element as HTMLElement
    viewport.scrollTop = 1000
    await wrapper.find('[data-reka-scroll-area-viewport]').trigger('scroll')
    await flush()

    expect(indexes()).toEqual([1, 2, 3, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48])
    expect(document.activeElement).toBe(button)
    expect(wrapper.find('[data-index="2"]').attributes('style')).toContain('translateY(50px)')
    expect(wrapper.find('[data-reka-virtualizer]').attributes('style')).toContain('height: 2500px')

    button.blur()
    await flush()
    expect(indexes()).toEqual([39, 40, 41, 42, 43, 44, 45, 46, 47, 48])
  })

  it('updates when the default slot is added or removed', async () => {
    const wrapper = mount(VirtualScrollArea, { attachTo: document.body, props: { withSlot: false } })
    await flush()

    const virtualizer = wrapper.find('[data-reka-virtualizer]')
    expect(virtualizer.element.children.length).toBe(0)
    expect(virtualizer.attributes('style')).toContain('height: 2500px')

    await wrapper.setProps({ withSlot: true })
    expect(wrapper.findAll('[data-testid="item"]').length).toBe(20)

    await wrapper.setProps({ withSlot: false })
    expect(virtualizer.element.children.length).toBe(0)
  })

  it('exposes the virtualizer instance', async () => {
    const wrapper = mount(VirtualScrollArea, { attachTo: document.body })
    await flush()

    const { virtualizer } = wrapper.findComponent(ScrollAreaVirtualizer).vm as any
    expect(virtualizer.getTotalSize()).toBe(2500)
    expect(virtualizer.options.count).toBe(100)
  })
})

describe('given default ScrollArea', () => {
  let wrapper: VueWrapper<InstanceType<typeof ScrollArea>>

  beforeEach(() => {
    wrapper = mount(ScrollArea, { attachTo: document.body })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 500 })
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, value: 500 })
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 2000 })
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, value: 2000 })
  })

  it('should pass axe accessibility tests', async () => {
    expect(await axe(wrapper.element)).toHaveNoViolations()
  })

  it('should render content, but not scrollbar', () => {
    expect(wrapper.html()).toMatchSnapshot()
    expect(wrapper.html()).not.toContain('data-orientation="vertical"')
  })

  describe('on hover', () => {
    beforeEach(async () => {
      vi.useFakeTimers()
      await wrapper.trigger('pointerenter')
      await vi.advanceTimersByTimeAsync(100)
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('should render scrollbar', () => {
      expect(wrapper.html()).toMatchSnapshot()
    })
  })
})

describe('given prop:type="always" ScrollArea', () => {
  let wrapper: VueWrapper<InstanceType<typeof ScrollArea>>

  beforeEach(() => {
    wrapper = mount(ScrollArea, { attachTo: document.body, props: { type: 'always' } })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 500 })
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, value: 500 })
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 2000 })
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, value: 2000 })
  })

  it('should pass axe accessibility tests', async () => {
    expect(await axe(wrapper.element)).toHaveNoViolations()
  })

  it('should render content and scrollbar', () => {
    expect(wrapper.html()).toMatchSnapshot()
    expect(wrapper.html()).toContain('data-orientation="vertical"')
  })
})

describe('when ScrollArea receives and loses focus', () => {
  it.each([
    { type: 'hover', staysVisibleAfterBlur: false },
    { type: 'scroll', staysVisibleAfterBlur: false },
    { type: 'glimpse', staysVisibleAfterBlur: false },
    { type: 'auto', staysVisibleAfterBlur: true },
  ] as const)(
    'keeps $type scrollbars visible while focused',
    async ({ type, staysVisibleAfterBlur }) => {
      Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 500 })
      Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, value: 500 })
      Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 2000 })
      Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, value: 2000 })

      const wrapper = mount(ScrollArea, {
        attachTo: document.body,
        props: { type },
      })
      await sleep(20)
      const viewport = wrapper.find('[data-reka-scroll-area-viewport]').element as HTMLElement

      viewport.focus()
      await nextTick()
      await sleep(20)
      expect(wrapper.find('[data-orientation="vertical"]').exists()).toBe(true)
      expect(wrapper.find('[data-orientation="vertical"]').attributes('data-state')).toBe('open')

      const outside = document.createElement('button')
      document.body.appendChild(outside)
      outside.focus()
      await nextTick()
      await sleep(700)
      expect(wrapper.find('[data-orientation="vertical"]').exists()).toBe(staysVisibleAfterBlur)

      outside.remove()
      wrapper.unmount()
    },
  )

  it.each(['hover', 'scroll', 'glimpse', 'auto'] as const)(
    'does not show a horizontal scrollbar without horizontal overflow for %s',
    async (type) => {
      Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 500 })
      Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, value: 500 })
      Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 2000 })
      Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, value: 500 })

      const wrapper = mount(ScrollAreaRoot, {
        attachTo: document.body,
        props: { type },
        slots: {
          default: () => [
            h(ScrollAreaViewport, { style: 'width: 500px; height: 500px;' }, () =>
              h('div', { style: 'width: 500px; height: 2000px;' })),
            h(ScrollAreaScrollbar, { orientation: 'vertical' }, () => h(ScrollAreaThumb)),
            h(ScrollAreaScrollbar, { orientation: 'horizontal' }, () => h(ScrollAreaThumb)),
          ],
        },
      })

      const viewport = wrapper.find('[data-reka-scroll-area-viewport]').element as HTMLElement
      viewport.focus()
      await sleep(20)

      expect(wrapper.find('[data-orientation="vertical"]').exists()).toBe(true)
      expect(wrapper.find('[data-orientation="horizontal"]').exists()).toBe(false)

      wrapper.unmount()
    },
  )

  it('keeps a scroll-type scrollbar mounted during a press after focus leaves', async () => {
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 500 })
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, value: 500 })
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 2000 })
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, value: 2000 })

    const wrapper = mount(ScrollArea, {
      attachTo: document.body,
      props: { type: 'scroll' },
    })
    await sleep(20)

    const originalSetPointerCapture = HTMLElement.prototype.setPointerCapture
    const originalReleasePointerCapture = HTMLElement.prototype.releasePointerCapture
    const originalHasPointerCapture = HTMLElement.prototype.hasPointerCapture
    HTMLElement.prototype.setPointerCapture = vi.fn()
    HTMLElement.prototype.releasePointerCapture = vi.fn()
    HTMLElement.prototype.hasPointerCapture = vi.fn(() => false)
    let outside: HTMLButtonElement | undefined

    try {
      const viewport = wrapper.find('[data-reka-scroll-area-viewport]').element as HTMLElement
      viewport.focus()
      await nextTick()

      const scrollbar = wrapper.find('[data-orientation="vertical"]')
      expect(scrollbar.exists()).toBe(true)

      await scrollbar.trigger('pointerdown', { button: 0, pointerId: 1 })
      await scrollbar.trigger('pointerdown', { button: 0, pointerId: 2 })

      await wrapper.find('[data-orientation="vertical"]').trigger('pointerup', {
        button: 0,
        pointerId: 2,
      })
      await nextTick()
      expect(wrapper.find('[data-orientation="vertical"]').exists()).toBe(true)

      outside = document.createElement('button')
      document.body.appendChild(outside)
      outside.focus()
      await nextTick()

      expect(wrapper.find('[data-orientation="vertical"]').exists()).toBe(true)

      await wrapper.find('[data-orientation="vertical"]').trigger('pointerup', {
        button: 0,
        pointerId: 1,
      })
      await nextTick()

      outside.remove()
    }
    finally {
      outside?.remove()
      wrapper.unmount()
      HTMLElement.prototype.setPointerCapture = originalSetPointerCapture
      HTMLElement.prototype.releasePointerCapture = originalReleasePointerCapture
      HTMLElement.prototype.hasPointerCapture = originalHasPointerCapture
    }
  })

  it('resets a scroll-type press state when the scrollbar orientation changes', async () => {
    const OrientationScrollArea = defineComponent({
      props: {
        orientation: {
          type: String as PropType<'vertical' | 'horizontal'>,
          required: true,
        },
      },
      setup(props) {
        return () => h(ScrollAreaRoot, { type: 'scroll' }, () => [
          h(ScrollAreaViewport, { style: 'width: 500px; height: 500px;' }, () =>
            h('div', { style: 'width: 500px; height: 2000px;' })),
          h(ScrollAreaScrollbar, { orientation: props.orientation }, () => h(ScrollAreaThumb)),
        ])
      },
    })

    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 500 })
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, value: 500 })
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 2000 })
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, value: 500 })

    const wrapper = mount(OrientationScrollArea, {
      attachTo: document.body,
      props: { orientation: 'vertical' },
    })
    await sleep(20)

    Object.defineProperty(HTMLElement.prototype, 'scrollTop', { configurable: true, writable: true, value: 40 })
    await wrapper.find('[data-reka-scroll-area-viewport]').trigger('scroll')
    await sleep(20)
    expect(wrapper.find('[data-orientation="vertical"]').exists()).toBe(true)

    const originalSetPointerCapture = HTMLElement.prototype.setPointerCapture
    const originalReleasePointerCapture = HTMLElement.prototype.releasePointerCapture
    const originalHasPointerCapture = HTMLElement.prototype.hasPointerCapture
    HTMLElement.prototype.setPointerCapture = vi.fn()
    HTMLElement.prototype.releasePointerCapture = vi.fn()
    HTMLElement.prototype.hasPointerCapture = vi.fn(() => false)

    try {
      await wrapper.find('[data-orientation="vertical"]').trigger('pointerdown', { button: 0, pointerId: 1 })
      await wrapper.setProps({ orientation: 'horizontal' })
      await nextTick()
      await wrapper.setProps({ orientation: 'vertical' })
      await nextTick()

      await wrapper.find('[data-orientation="vertical"]').trigger('pointerdown', { button: 0, pointerId: 2 })
      await wrapper.find('[data-orientation="vertical"]').trigger('pointerup', { button: 0, pointerId: 2 })
      await wrapper.find('[data-orientation="vertical"]').trigger('pointerleave')
      await nextTick()
      await sleep(700)

      expect(wrapper.find('[data-orientation="vertical"]').exists()).toBe(false)
    }
    finally {
      wrapper.unmount()
      HTMLElement.prototype.setPointerCapture = originalSetPointerCapture
      HTMLElement.prototype.releasePointerCapture = originalReleasePointerCapture
      HTMLElement.prototype.hasPointerCapture = originalHasPointerCapture
    }
  })

  it('rechecks overflow when the scrollbar orientation changes', async () => {
    const OrientationScrollArea = defineComponent({
      props: {
        orientation: {
          type: String as PropType<'vertical' | 'horizontal'>,
          required: true,
        },
      },
      setup(props) {
        return () => h(ScrollAreaRoot, { type: 'scroll' }, () => [
          h(ScrollAreaViewport, { style: 'width: 500px; height: 500px;' }, () =>
            h('div', { style: 'width: 500px; height: 2000px;' })),
          h(ScrollAreaScrollbar, { orientation: props.orientation }, () => h(ScrollAreaThumb)),
        ])
      },
    })

    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 500 })
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, value: 500 })
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 2000 })
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, value: 500 })

    const wrapper = mount(OrientationScrollArea, {
      attachTo: document.body,
      props: { orientation: 'vertical' },
    })
    await sleep(20)

    const viewport = wrapper.find('[data-reka-scroll-area-viewport]').element as HTMLElement
    viewport.focus()
    await sleep(20)
    expect(wrapper.find('[data-orientation="vertical"]').exists()).toBe(true)

    await wrapper.setProps({ orientation: 'horizontal' })
    await sleep(20)
    expect(wrapper.find('[data-orientation="horizontal"]').exists()).toBe(false)

    wrapper.unmount()
  })

  it('preserves focus when focus moves to another descendant', async () => {
    const wrapper = mount(ScrollAreaRoot, {
      attachTo: document.body,
      props: { type: 'hover' },
      slots: {
        default: () => [
          h(ScrollAreaViewport, null, {
            default: () => h('button', { 'data-testid': 'inside' }, 'Inside'),
          }),
          h(ScrollAreaScrollbar, { orientation: 'vertical' }, () => h(ScrollAreaThumb)),
        ],
      },
    })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 500 })
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, value: 500 })
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 2000 })
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, value: 2000 })

    const viewport = wrapper.find('[data-reka-scroll-area-viewport]').element as HTMLElement
    const inside = wrapper.find('[data-testid="inside"]').element as HTMLButtonElement

    viewport.focus()
    await nextTick()
    await sleep(20)
    inside.focus()
    await nextTick()
    expect(wrapper.find('[data-orientation="vertical"]').exists()).toBe(true)
    expect(wrapper.find('[data-orientation="vertical"]').attributes('data-state')).toBe('open')

    const outside = document.createElement('button')
    document.body.appendChild(outside)
    outside.focus()
    await nextTick()
    await sleep(700)
    expect(wrapper.find('[data-orientation="vertical"]').exists()).toBe(false)

    outside.remove()
    wrapper.unmount()
  })
})

describe('given a visible scrollbar', () => {
  // A non-passive wheel listener on the document makes WebKit wait for the main thread
  // before scrolling anything on the page, so the scrollbar listens on itself.
  it('listens for wheel events on the scrollbar, not on the document', async () => {
    const documentListener = vi.spyOn(document, 'addEventListener')
    const elementListener = vi.spyOn(HTMLElement.prototype, 'addEventListener')
    const wrapper = mount(ScrollArea, { attachTo: document.body, props: { type: 'always' } })
    await nextTick()

    expect(documentListener.mock.calls.filter(([type]) => type === 'wheel')).toEqual([])
    const scrollbars = Array.from(wrapper.element.querySelectorAll('[data-scrollbarimpl]'))
    const wheelOnScrollbar = elementListener.mock.contexts
      .map((context, index) => [context, elementListener.mock.calls[index]] as const)
      .filter(([context, [type]]) => type === 'wheel' && scrollbars.includes(context as Element))
    expect(wheelOnScrollbar.length).toBeGreaterThan(0)
    for (const [, [, , options]] of wheelOnScrollbar)
      expect(options).toMatchObject({ passive: false })

    wrapper.unmount()
    documentListener.mockRestore()
    elementListener.mockRestore()
  })
})

describe('given prop:type="scroll" ScrollArea', () => {
  let wrapper: VueWrapper<InstanceType<typeof ScrollArea>>

  beforeEach(() => {
    wrapper = mount(ScrollArea, { attachTo: document.body, props: { type: 'scroll' } })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 500 })
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, value: 500 })
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 2000 })
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, value: 2000 })
    Object.defineProperty(HTMLElement.prototype, 'scrollTop', { configurable: true, value: 20 })
  })

  it('should pass axe accessibility tests', async () => {
    expect(await axe(wrapper.element)).toHaveNoViolations()
  })

  it('should render content and scrollbar', () => {
    expect(wrapper.html()).toMatchSnapshot()
    expect(wrapper.html()).not.toContain('data-orientation="vertical"')
  })

  describe('on scroll', () => {
    beforeEach(async () => {
      vi.useFakeTimers()
      Object.defineProperty(HTMLElement.prototype, 'scrollTop', { configurable: true, value: 40 })
      await wrapper.find('[data-reka-scroll-area-viewport]').trigger('scroll')
      await vi.advanceTimersByTimeAsync(10)
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('should render scrollbar', () => {
      expect(wrapper.html()).toContain('data-orientation="vertical"')
      expect(wrapper.html()).toMatchSnapshot()
    })
  })

  describe('when the pointer rests on the scrollbar', () => {
    it('keeps it mounted past scrollHideDelay until the pointer leaves', async () => {
      Object.defineProperty(HTMLElement.prototype, 'scrollTop', { configurable: true, value: 40 })
      await wrapper.find('[data-reka-scroll-area-viewport]').trigger('scroll')
      await sleep(10)
      expect(wrapper.find('[data-orientation="vertical"]').exists()).toBe(true)

      // A thumb drag can pause for longer than scrollHideDelay. Holding the
      // pointer over the scrollbar must keep it mounted: once it unmounts, the
      // pending pointerup is lost and document.body.style.webkitUserSelect
      // stays "none", leaving the page unselectable (issue #3612).
      await wrapper.find('[data-orientation="vertical"]').trigger('pointerenter')
      await sleep(900)
      expect(wrapper.find('[data-orientation="vertical"]').attributes('data-state'))
        .toBe('open')

      await wrapper.find('[data-orientation="vertical"]').trigger('pointerleave')
      await sleep(900)
      expect(wrapper.find('[data-orientation="vertical"]').exists()).toBe(false)
    })
  })
})

describe('given prop:type="hover" ScrollArea with both scrollbars and a corner', () => {
  // ScrollAreaCornerImpl sizes itself from a ResizeObserver bound to the
  // scrollbar elements. jsdom has no ResizeObserver, so provide a minimal mock
  // that fires its callback immediately on observe (matching a browser's
  // initial dispatch) so the corner can compute its size and render.
  let originalResizeObserver: typeof globalThis.ResizeObserver

  const BothScrollArea = defineComponent({
    props: ['type'],
    setup(props) {
      return () =>
        h(ScrollAreaRoot, { type: props.type, style: 'width: 200px; height: 200px; overflow: hidden;' }, () => [
          h(ScrollAreaViewport, { style: 'width: 100%; height: 100%;' }, () =>
            h('div', { style: 'width: 1000px; height: 1000px;' })),
          h(ScrollAreaScrollbar, { orientation: 'vertical' }, () => h(ScrollAreaThumb)),
          h(ScrollAreaScrollbar, { orientation: 'horizontal' }, () => h(ScrollAreaThumb)),
          h(ScrollAreaCorner, null, () => h('span', { 'data-testid': 'corner-content' })),
        ])
    },
  })

  let wrapper: VueWrapper<InstanceType<typeof BothScrollArea>>

  beforeEach(() => {
    originalResizeObserver = globalThis.ResizeObserver
    globalThis.ResizeObserver = class {
      private cb: ResizeObserverCallback
      constructor(cb: ResizeObserverCallback) {
        this.cb = cb
      }

      observe(target: Element) {
        this.cb([{ target } as ResizeObserverEntry], this as unknown as ResizeObserver)
      }

      unobserve() {}
      disconnect() {}
    }

    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 10 })
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, value: 10 })
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 2000 })
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, value: 2000 })

    // The hide delay (`scrollHideDelay`, 600 ms) is a timer: drive it.
    vi.useFakeTimers()
    wrapper = mount(BothScrollArea, { attachTo: document.body, props: { type: 'hover' } })
  })

  afterEach(() => {
    globalThis.ResizeObserver = originalResizeObserver
    wrapper?.unmount()
    vi.useRealTimers()
  })

  it('keeps the corner in sync with the scrollbars across repeated hover cycles', async () => {
    // 1st cycle: enter -> corner appears
    await wrapper.trigger('pointerenter')
    await vi.advanceTimersByTimeAsync(100)
    expect(wrapper.find('[data-testid="corner-content"]').exists()).toBe(true)

    // leave -> scrollbars hide and the corner is removed alongside them
    await wrapper.trigger('pointerleave')
    await vi.advanceTimersByTimeAsync(700)
    expect(wrapper.find('[data-testid="corner-content"]').exists()).toBe(false)

    // 2nd cycle: enter again -> corner must re-appear (regression #2669)
    await wrapper.trigger('pointerenter')
    await vi.advanceTimersByTimeAsync(100)
    expect(wrapper.find('[data-testid="corner-content"]').exists()).toBe(true)
  })
})

describe('given prop:type="always" ScrollArea thumb state', () => {
  let originalResizeObserver: typeof globalThis.ResizeObserver

  beforeEach(() => {
    originalResizeObserver = globalThis.ResizeObserver
    // Fire the callback on observe so the scrollbar measures its sizes (jsdom has no ResizeObserver).
    globalThis.ResizeObserver = class {
      constructor(private cb: ResizeObserverCallback) {}
      observe(target: Element) {
        this.cb([{ target } as ResizeObserverEntry], this as unknown as ResizeObserver)
      }

      unobserve() {}
      disconnect() {}
    }
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 500 })
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, value: 500 })
  })

  afterEach(() => {
    globalThis.ResizeObserver = originalResizeObserver
    vi.useRealTimers()
  })

  it.each([
    { content: 500, state: 'closed' },
    { content: 2000, state: 'open' },
  ])('sets data-state="$state" when the content height is $content', async ({ content, state }) => {
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: content })
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, value: content })

    vi.useFakeTimers()
    const wrapper = mount(ScrollArea, { attachTo: document.body, props: { type: 'always' } })
    await vi.advanceTimersByTimeAsync(100)

    expect(wrapper.find('[data-orientation="vertical"] > div').attributes('data-state')).toBe(state)
    wrapper.unmount()
  })
})

describe('given a visible scrollbar unmounted during a drag', () => {
  // A non-passive wheel listener on the document makes WebKit wait for the main thread
  // before scrolling anything on the page, so the scrollbar listens on itself.
  it('listens for wheel events on the scrollbar, not on the document', async () => {
    // jsdom has no ResizeObserver
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    onTestFinished(() => {
      vi.unstubAllGlobals()
    })
    const documentListener = vi.spyOn(document, 'addEventListener')
    const elementListener = vi.spyOn(HTMLElement.prototype, 'addEventListener')
    const wrapper = mount(ScrollArea, { attachTo: document.body, props: { type: 'always' } })
    await nextTick()

    expect(documentListener.mock.calls.filter(([type]) => type === 'wheel')).toEqual([])
    const scrollbars = Array.from(wrapper.element.querySelectorAll('[data-scrollbarimpl]'))
    const wheelOnScrollbar = elementListener.mock.contexts
      .map((context, index) => [context, elementListener.mock.calls[index]] as const)
      .filter(([context, [type]]) => type === 'wheel' && scrollbars.includes(context as Element))
    expect(wheelOnScrollbar.length).toBeGreaterThan(0)
    for (const [, [, , options]] of wheelOnScrollbar)
      expect(options).toMatchObject({ passive: false })

    wrapper.unmount()
    documentListener.mockRestore()
    elementListener.mockRestore()
  })
})

describe('given a scrollbar dragged before a viewport is mounted', () => {
  it('does not throw on pointer down and up', async () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    onTestFinished(() => {
      vi.unstubAllGlobals()
    })
    const errors: unknown[] = []
    const wrapper = mount(ScrollAreaRoot, {
      attachTo: document.body,
      props: { type: 'always' },
      slots: { default: () => h(ScrollAreaScrollbar, { orientation: 'vertical' }, () => h(ScrollAreaThumb)) },
      global: { config: { errorHandler: error => errors.push(error) } },
    })
    await nextTick()
    const scrollbar = wrapper.find('[data-scrollbarimpl]')
    expect(scrollbar.exists()).toBe(true)
    const element = scrollbar.element as HTMLElement
    element.setPointerCapture = () => {}
    element.hasPointerCapture = () => false
    await scrollbar.trigger('pointerdown', { button: 0, pointerId: 1 })
    await scrollbar.trigger('pointerup', { button: 0, pointerId: 1 })
    expect(errors.map(String)).toEqual([])
    wrapper.unmount()
  })
})
