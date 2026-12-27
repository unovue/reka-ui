import type { DOMWrapper, VueWrapper } from '@vue/test-utils'
import { mount } from '@vue/test-utils'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { computed, defineComponent, h, nextTick, ref } from 'vue'
import { ColorSwatchPickerRoot } from '@/ColorSwatchPicker'
import { ComboboxRoot } from '@/Combobox'
import { useKbd } from '@/shared'
import { handleSubmit } from '@/test'
import { ListboxContent, ListboxFilter, ListboxItem, ListboxItemIndicator, ListboxRoot, ListboxVirtualizer } from '.'
import Listbox from './story/_Listbox.vue'

describe('given default Listbox', () => {
  const kbd = useKbd()
  let wrapper: VueWrapper<InstanceType<typeof Listbox>>
  let content: DOMWrapper<Element>
  let items: DOMWrapper<Element>[]

  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()

  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(Listbox, { attachTo: document.body })
    content = wrapper.find('[role=listbox]')
    items = wrapper.findAll('[role=option]')
  })

  it('should pass axe accessibility tests', async () => {
    expect(await axe(wrapper.element)).toHaveNoViolations()
  })
  // TODO: add make sure to select first item when have ListboxFilter

  describe('when focus on content', () => {
    beforeEach(async () => {
      await content.trigger('focus')
    })

    it('should pass the focus to the first item', () => {
      expect(document.activeElement).toBe(items[0].element)
    })

    it('should have highlighted state on first item', () => {
      expect(items[0].attributes('data-highlighted')).toBe('')
    })

    it('should emit `highlight` event', () => {
      expect(wrapper.emitted('highlight')?.[0]?.[0]).toBeTruthy()
    })

    it('should highlight and select item when clicked', async () => {
      const item = items[2]
      await item.trigger('click')
      expect(item.attributes('aria-selected')).toBe('true')
      expect(item.attributes('data-state')).toBe('checked')
    })

    describe('after pressing `Enter`', async () => {
      beforeEach(async () => {
        await content.trigger('keydown', { key: kbd.ENTER })
      })

      it('should select the highlighted item', () => {
        const item = items[0]
        expect(item.attributes('data-highlighted')).toBe('')
        expect(item.attributes('aria-selected')).toBe('true')
        expect(item.attributes('data-state')).toBe('checked')
      })

      it('should emit `update:modelValue` event', () => {
        expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toBe(items[0].text())
      })

      it('should deselect after pressing `Enter`', async () => {
        await content.trigger('keydown', { key: kbd.ENTER })
        const item = items[0]
        expect(item.attributes('data-highlighted')).toBe('')
        expect(item.attributes('aria-selected')).toBe('false')
        expect(item.attributes('data-state')).toBe('unchecked')
      })

      describe('after selecting other item and press `Enter`', async () => {
        beforeEach(async () => {
          await content.trigger('keydown', { key: kbd.ARROW_DOWN })
          await content.trigger('keydown', { key: kbd.ARROW_DOWN })
          await content.trigger('keydown', { key: kbd.ENTER })
        })

        it('should select the third item', () => {
          const item = items[0]
          const newItem = items[2]
          expect(item.attributes('aria-selected')).toBe('false')
          expect(item.attributes('data-state')).toBe('unchecked')
          expect(newItem.attributes('aria-selected')).toBe('true')
          expect(newItem.attributes('data-state')).toBe('checked')
        })
      })
    })
  })

  // Test: useTypeAhead
  describe('when typing letter', async () => {
    beforeEach(async () => {
      await content.trigger('keydown', { key: 'b' })
    })

    it('should highlight text starting with B', () => {
      const item = items.find(i => i.text().startsWith('B'))
      expect(document.activeElement).toBe(item?.element)
    })
  })

  describe('when holding `Shift` before typing a letter', async () => {
    beforeEach(async () => {
      await content.trigger('keydown', { key: 'Shift', shiftKey: true })
      await content.trigger('keydown', { key: 'B', shiftKey: true })
    })

    it('should ignore the named key and highlight text starting with B', () => {
      const item = items.find(i => i.text().startsWith('B'))
      expect(document.activeElement).toBe(item?.element)
    })
  })

  describe('when selection behavior `replace`', () => {
    beforeEach(() => {
      wrapper.setProps({ selectionBehavior: 'replace' })
    })

    it('should not toggle off the selected value', async () => {
      const item = items[0]
      await item.trigger('click')
      await item.trigger('click')
      expect(document.activeElement).toBe(item.element)
    })

    it('should select and replace another item', async () => {
      const item = items[0]
      const newItem = items[1]
      await item.trigger('click')
      expect(document.activeElement).toBe(item.element)
      await newItem.trigger('click')
      expect(document.activeElement).toBe(newItem.element)
    })
  })
})

describe('given a Listbox with hover highlighting', () => {
  it('emits the highlighted item without querying the collection', async () => {
    const wrapper = mount(ListboxRoot, {
      attachTo: document.body,
      props: { highlightOnHover: true },
      slots: {
        default: () => h(ListboxContent, null, {
          default: () => ['first', 'second', 'third'].map(value =>
            h(ListboxItem, { value }, () => value)),
        }),
      },
    })
    await nextTick()
    await nextTick()

    const content = wrapper.find('[role=listbox]')
    const items = wrapper.findAll('[role=option]')
    const querySpy = vi.spyOn(content.element, 'querySelectorAll')
    try {
      for (const item of items.slice(1)) {
        await item.trigger('pointermove', { pointerType: 'mouse' })
        expect(wrapper.emitted('highlight')?.at(-1)?.[0]).toEqual({
          ref: item.element,
          value: item.text(),
        })
        expect(item.attributes('data-highlighted')).toBe('')
      }
      expect(querySpy).not.toHaveBeenCalled()

      const eventCount = wrapper.emitted('highlight')?.length
      await items[2].trigger('pointermove', { pointerType: 'mouse' })
      expect(wrapper.emitted('highlight')).toHaveLength(eventCount!)
      expect(querySpy).not.toHaveBeenCalled()
    }
    finally {
      querySpy.mockRestore()
      wrapper.unmount()
    }
  })
})

describe('given a Listbox on initial mount', () => {
  let wrapper: VueWrapper<InstanceType<typeof Listbox>>
  let scrollSpy: ReturnType<typeof vi.fn>

  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()

  beforeEach(async () => {
    scrollSpy = vi.fn()
    window.HTMLElement.prototype.scrollIntoView = scrollSpy
    document.body.innerHTML = ''
    wrapper = mount(Listbox, { attachTo: document.body })
    // let the immediate watcher's highlight cycle resolve
    await nextTick()
    await nextTick()
  })

  it('should highlight the first item without scrolling the page or stealing focus', () => {
    const items = wrapper.findAll('[role=option]')
    // the item is highlighted for keyboard entry...
    expect(items[0].attributes('data-highlighted')).toBe('')
    // ...but the mount highlight must not focus it or scroll it into view,
    // otherwise a Listbox below the fold scrolls the whole page on load.
    expect(scrollSpy).not.toHaveBeenCalled()
    expect(document.activeElement).not.toBe(items[0].element)
  })

  it('should focus and scroll once the user interacts', async () => {
    await wrapper.find('[role=listbox]').trigger('focus')
    const items = wrapper.findAll('[role=option]')
    expect(document.activeElement).toBe(items[0].element)
    expect(scrollSpy).toHaveBeenCalled()
  })
})

describe('given a virtualized Listbox on initial mount', () => {
  let scrollSpy: ReturnType<typeof vi.fn>

  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()
  window.HTMLElement.prototype.scrollTo = vi.fn()
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  // jsdom reports zero-sized rects, so `@tanstack/virtual-core` would render no
  // items. Give the virtualizer a non-zero viewport so items actually mount.
  const originalGetBoundingClientRect = window.HTMLElement.prototype.getBoundingClientRect
  beforeAll(() => {
    window.HTMLElement.prototype.getBoundingClientRect = function () {
      return { width: 200, height: 200, top: 0, left: 0, right: 200, bottom: 200, x: 0, y: 0, toJSON() {} }
    }
  })
  afterAll(() => {
    window.HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect
  })

  const VirtualListbox = defineComponent({
    props: { multiple: Boolean, loop: Boolean, count: { type: Number, default: 100 }, disabled: { type: Array, default: () => [] }, modelValue: { type: null, default: undefined } },
    setup(props) {
      const options = Array.from({ length: props.count }, (_, i) => ({ label: `Item ${i}`, value: i }))
      return () => h(ListboxRoot, { multiple: props.multiple, loop: props.loop, modelValue: props.modelValue }, () =>
        h(ListboxContent, { style: 'height: 200px; overflow: auto' }, () =>
          h(ListboxVirtualizer, { options, textContent: (o: any) => o.label }, {
            default: ({ option }: any) => h(ListboxItem, { value: option, disabled: props.disabled.includes(option.value) }, () => option.label),
          })))
    },
  })

  async function flush() {
    // watcher → nextTick → highlightSelected (await nextTick) → virtualFocusHook → rAF
    await nextTick()
    await nextTick()
    await new Promise(resolve => requestAnimationFrame(() => resolve(null)))
    await nextTick()
  }

  beforeEach(() => {
    scrollSpy = vi.fn()
    window.HTMLElement.prototype.scrollIntoView = scrollSpy
    document.body.innerHTML = ''
  })

  it('should highlight the first item without scrolling the page or stealing focus', async () => {
    const wrapper = mount(VirtualListbox, { props: { multiple: true }, attachTo: document.body })
    await flush()

    const items = wrapper.findAll('[role=option]')
    expect(items.length).toBeGreaterThan(0)
    // the first item is highlighted for keyboard entry...
    expect(items[0].attributes('data-highlighted')).toBe('')
    // ...but the mount highlight must not focus it or scroll, otherwise a
    // virtualized Listbox below the fold scrolls the whole page on load.
    expect(scrollSpy).not.toHaveBeenCalled()
    expect(document.activeElement).not.toBe(items[0].element)
  })

  it('should highlight a pre-selected item on mount without scrolling the page or stealing focus', async () => {
    // A selected value below the fold must not pull the page to the listbox on
    // mount. The checked item is brought into the internal scroll container
    // (`scrollToIndex`) and made the roving-tabindex target, but it is neither
    // focused nor scrolled into view at the document level.
    // `modelValue` is the option object (items hold the whole option as value);
    // it matches option #3 structurally via the default `isEqual` comparison.
    const wrapper = mount(VirtualListbox, { props: { modelValue: { label: 'Item 3', value: 3 } }, attachTo: document.body })
    await flush()

    const checked = wrapper.find('[data-index="3"]')
    expect(checked.exists()).toBe(true)
    // the checked item (not the first item) becomes the highlight target...
    expect(checked.attributes('data-highlighted')).toBe('')
    expect(wrapper.find('[data-index="0"]').attributes('data-highlighted')).toBeUndefined()
    // ...without focusing it or scrolling the page.
    expect(scrollSpy).not.toHaveBeenCalled()
    expect(document.activeElement).not.toBe(checked.element)
  })

  it('should scroll a pre-selected item below the view only as far as needed, like a non-virtual listbox', async () => {
    // `ListboxRoot` uses `scrollIntoView({ block: 'nearest' })` for a non-virtual list, so a
    // selected option below the view lands on the bottom edge, not the top edge.
    const rect = window.HTMLElement.prototype.getBoundingClientRect
    window.HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
      const height = this.getAttribute('role') === 'option' ? 28 : 200
      return { width: 200, height, top: 0, left: 0, right: 200, bottom: height, x: 0, y: 0, toJSON() {} }
    }
    const scrollTo = vi.fn()
    window.HTMLElement.prototype.scrollTo = scrollTo
    // jsdom has no layout: the virtualizer clamps the offset to `scrollHeight - height`.
    const scrollHeight = vi.spyOn(window.HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(100 * 28)
    try {
      mount(VirtualListbox, { props: { modelValue: { label: 'Item 50', value: 50 } }, attachTo: document.body })
      await flush()

      const tops = scrollTo.mock.calls.map(([options]) => options.top)
      expect(tops.length).toBeGreaterThan(0)
      // the end of option #50 (51 * 28) at the bottom edge of the 200px viewport
      expect(tops.at(-1)).toBe(51 * 28 - 200)
    }
    finally {
      window.HTMLElement.prototype.getBoundingClientRect = rect
      window.HTMLElement.prototype.scrollTo = vi.fn()
      scrollHeight.mockRestore()
    }
  })

  it('should focus and scroll the first item when the user enters the listbox', async () => {
    // Entry focus (`onEnter`) is user-driven, so focusing and scrolling the
    // first item into view is expected here — unlike the mount highlight above.
    const wrapper = mount(VirtualListbox, { props: { multiple: true }, attachTo: document.body })
    await flush()
    scrollSpy.mockClear()

    await wrapper.find('[role=listbox]').trigger('focus')
    const items = wrapper.findAll('[role=option]')
    expect(document.activeElement).toBe(items[0].element)
    expect(scrollSpy).toHaveBeenCalled()
  })

  it('should ignore named keys in typeahead', async () => {
    const wrapper = mount(VirtualListbox, { props: { count: 5 }, attachTo: document.body })
    await flush()
    const content = wrapper.find('[role=listbox]')
    await content.trigger('focus')
    expect(document.activeElement?.getAttribute('data-index')).toBe('0')

    await content.trigger('keydown', { key: 'Shift', shiftKey: true })
    await content.trigger('keydown', { key: 'I', shiftKey: true })
    await new Promise(resolve => requestAnimationFrame(() => resolve(null)))
    await nextTick()
    expect(document.activeElement?.getAttribute('data-index')).toBe('1')
  })

  describe('with `loop`', () => {
    const kbd = useKbd()

    async function press(content: DOMWrapper<Element>, key: string) {
      await content.trigger('keydown', { key })
      await new Promise(resolve => requestAnimationFrame(() => resolve(null)))
      await nextTick()
    }

    it('should wrap from the first option to the last on `ArrowUp`', async () => {
      const wrapper = mount(VirtualListbox, { props: { loop: true, count: 5 }, attachTo: document.body })
      await flush()
      const content = wrapper.find('[role=listbox]')
      await content.trigger('focus')

      await press(content, kbd.ARROW_UP)
      expect(document.activeElement?.getAttribute('data-index')).toBe('4')
    })

    it('should wrap from the last option to the first on `ArrowDown`', async () => {
      const wrapper = mount(VirtualListbox, { props: { loop: true, count: 5 }, attachTo: document.body })
      await flush()
      const content = wrapper.find('[role=listbox]')
      await content.trigger('focus')

      await press(content, kbd.END)
      expect(document.activeElement?.getAttribute('data-index')).toBe('4')
      await press(content, kbd.ARROW_DOWN)
      expect(document.activeElement?.getAttribute('data-index')).toBe('0')
    })

    it('should wrap past disabled boundary options', async () => {
      const wrapper = mount(VirtualListbox, { props: { loop: true, count: 5, disabled: [0, 4] }, attachTo: document.body })
      await flush()
      const content = wrapper.find('[role=listbox]')
      await content.trigger('focus')
      expect(document.activeElement?.getAttribute('data-index')).toBe('1')

      await press(content, kbd.ARROW_UP)
      expect(document.activeElement?.getAttribute('data-index')).toBe('3')
      await press(content, kbd.ARROW_DOWN)
      expect(document.activeElement?.getAttribute('data-index')).toBe('1')
    })

    it('should not wrap at the end of the rendered window', async () => {
      // jsdom never scrolls, so only the first window of the 100 options is rendered.
      const wrapper = mount(VirtualListbox, { props: { loop: true }, attachTo: document.body })
      await flush()
      const content = wrapper.find('[role=listbox]')
      await content.trigger('focus')

      const rendered = wrapper.findAll('[role=option]')
      const lastRendered = rendered.at(-1)!.attributes('data-index')
      expect(Number(lastRendered)).toBeLessThan(99)

      await press(content, kbd.END)
      expect(document.activeElement?.getAttribute('data-index')).toBe(lastRendered)
      await press(content, kbd.ARROW_DOWN)
      expect(document.activeElement?.getAttribute('data-index')).toBe(lastRendered)
    })
  })
})

describe('given multiple `true` Listbox', () => {
  const kbd = useKbd()
  let wrapper: VueWrapper<InstanceType<typeof Listbox>>
  let content: DOMWrapper<Element>
  let items: DOMWrapper<Element>[]

  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()

  beforeEach(async () => {
    document.body.innerHTML = ''
    wrapper = mount(Listbox, { props: { multiple: true, selectionBehavior: 'toggle' }, attachTo: document.body })
    await nextTick()
    content = wrapper.find('[role=listbox]')
    items = wrapper.findAll('[role=option]')
    await content.trigger('focus')
  })

  it('should select multiple items', async () => {
    await content.trigger('keydown', { key: kbd.ENTER })
    await content.trigger('keydown', { key: kbd.ARROW_DOWN })
    await content.trigger('keydown', { key: kbd.ENTER })
    await content.trigger('keydown', { key: kbd.ARROW_DOWN })
    await content.trigger('keydown', { key: kbd.ENTER })
    await content.trigger('keydown', { key: kbd.ARROW_DOWN })
    await content.trigger('keydown', { key: kbd.ARROW_DOWN })
    await content.trigger('keydown', { key: kbd.ENTER })

    expect(items[0].attributes('aria-selected')).toBe('true')
    expect(items[1].attributes('aria-selected')).toBe('true')
    expect(items[2].attributes('aria-selected')).toBe('true')
    expect(items[3].attributes('aria-selected')).toBe('false')
    expect(items[4].attributes('aria-selected')).toBe('true')
  })

  it('should emit `update:modelValue` event', async () => {
    await content.trigger('keydown', { key: kbd.ENTER })
    await content.trigger('keydown', { key: kbd.ARROW_DOWN })
    await content.trigger('keydown', { key: kbd.ENTER })
    await content.trigger('keydown', { key: kbd.ARROW_UP })
    await content.trigger('keydown', { key: kbd.ENTER })
    expect(wrapper.emitted('update:modelValue')).toEqual([
      [[items[0].text()]],
      [[items[0].text(), items[1].text()]],
      [[items[1].text()]],
    ])
  })

  describe('when selection behavior `replace`', () => {
    beforeEach(async () => {
      wrapper.setProps({ selectionBehavior: 'replace' })
      await nextTick()
      await items[0].trigger('click')
    })

    it('should not toggle off the selected value', async () => {
      const item = items[0]
      await item.trigger('click')
      expect(document.activeElement).toBe(item.element)
    })

    it('should select and replace another item', async () => {
      const item = items[0]
      const newItem = items[1]
      expect(document.activeElement).toBe(item.element)
      await newItem.trigger('click')
      expect(document.activeElement).toBe(newItem.element)
    })

    it('should emit `update:modelValue` event', async () => {
      await content.trigger('keydown', { key: kbd.ENTER })
      await content.trigger('keydown', { key: kbd.ARROW_DOWN })
      await content.trigger('keydown', { key: kbd.ENTER })
      expect(wrapper.emitted('update:modelValue')).toEqual([
        [[items[0].text()]],
        [[items[0].text()]], // there's a bug here, it shouldn't emit the same value twice
        [[items[1].text()]],
      ])
    })

    describe('when keypress Shift + ArrowDown', () => {
      it('should select the next item', async () => {
        await content.trigger('keydown.shift', { key: kbd.ARROW_DOWN })
        expect(items[0].attributes('aria-selected')).toBe('true')
        expect(items[1].attributes('aria-selected')).toBe('true')
        expect(items[2].attributes('aria-selected')).toBe('false')
      })

      it('should select more items', async () => {
        for (let i = 0; i <= 10; i++)
          await content.trigger('keydown.shift', { key: kbd.ARROW_DOWN })
        for (let i = 0; i <= 10; i++)
          expect(items[i].attributes('aria-selected')).toBe('true')
      })
    })
  })
})

describe('given a Listbox with `loop`', () => {
  const kbd = useKbd()

  window.HTMLElement.prototype.scrollIntoView = vi.fn()

  function setup(loop: boolean) {
    document.body.innerHTML = ''
    const wrapper = mount(Listbox, { props: { loop }, attachTo: document.body })
    return { wrapper, content: wrapper.find('[role=listbox]'), items: wrapper.findAll('[role=option]') }
  }

  it('should wrap from the last item to the first on `ArrowDown`', async () => {
    const { content, items } = setup(true)
    await content.trigger('focus')
    await content.trigger('keydown', { key: kbd.END })
    expect(items.at(-1)!.attributes('data-highlighted')).toBe('')

    await content.trigger('keydown', { key: kbd.ARROW_DOWN })
    expect(items[0].attributes('data-highlighted')).toBe('')
    expect(document.activeElement).toBe(items[0].element)
  })

  it('should wrap from the first item to the last on `ArrowUp`', async () => {
    const { content, items } = setup(true)
    await content.trigger('focus')
    expect(items[0].attributes('data-highlighted')).toBe('')

    await content.trigger('keydown', { key: kbd.ARROW_UP })
    expect(items.at(-1)!.attributes('data-highlighted')).toBe('')
    expect(document.activeElement).toBe(items.at(-1)!.element)
  })

  it('should stay on the boundary items without `loop`', async () => {
    const { content, items } = setup(false)
    await content.trigger('focus')
    await content.trigger('keydown', { key: kbd.ARROW_UP })
    expect(items[0].attributes('data-highlighted')).toBe('')

    await content.trigger('keydown', { key: kbd.END })
    await content.trigger('keydown', { key: kbd.ARROW_DOWN })
    expect(items.at(-1)!.attributes('data-highlighted')).toBe('')
  })
})

describe('given horizontal Listbox', () => {
  const kbd = useKbd()
  let wrapper: VueWrapper<InstanceType<typeof Listbox>>
  let content: DOMWrapper<Element>
  let items: DOMWrapper<Element>[]

  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()

  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(Listbox, { attachTo: document.body, props: { orientation: 'horizontal' } })
    content = wrapper.find('[role=listbox]')
    items = wrapper.findAll('[role=option]')
  })

  it('should pass axe accessibility tests', async () => {
    expect(await axe(wrapper.element)).toHaveNoViolations()
  })

  describe('when focus on content', () => {
    beforeEach(async () => {
      await content.trigger('focus')
    })

    it('should pass the focus to the first item', () => {
      expect(document.activeElement).toBe(items[0].element)
    })

    it('should have highlighted state on first item', () => {
      expect(items[0].attributes('data-highlighted')).toBe('')
    })

    it('should emit `highlight` event', () => {
      expect(wrapper.emitted('highlight')?.[0]?.[0]).toBeTruthy()
    })

    it('should highlight and select item when clicked', async () => {
      const item = items[2]
      await item.trigger('click')
      expect(item.attributes('aria-selected')).toBe('true')
      expect(item.attributes('data-state')).toBe('checked')
    })

    describe('after pressing `Enter`', async () => {
      beforeEach(async () => {
        await content.trigger('keydown', { key: kbd.ENTER })
      })

      it('should select the highlighted item', () => {
        const item = items[0]
        expect(item.attributes('data-highlighted')).toBe('')
        expect(item.attributes('aria-selected')).toBe('true')
        expect(item.attributes('data-state')).toBe('checked')
      })

      it('should emit `update:modelValue` event', () => {
        expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toBe(items[0].text())
      })

      it('should deselect after pressing `Enter`', async () => {
        await content.trigger('keydown', { key: kbd.ENTER })
        const item = items[0]
        expect(item.attributes('data-highlighted')).toBe('')
        expect(item.attributes('aria-selected')).toBe('false')
        expect(item.attributes('data-state')).toBe('unchecked')
      })

      describe('after selecting other item and press `Enter`', async () => {
        beforeEach(async () => {
          await content.trigger('keydown', { key: kbd.ARROW_RIGHT })
          await content.trigger('keydown', { key: kbd.ARROW_RIGHT })
          await content.trigger('keydown', { key: kbd.ENTER })
        })

        it('should select the third item', () => {
          const item = items[0]
          const newItem = items[2]
          expect(item.attributes('aria-selected')).toBe('false')
          expect(item.attributes('data-state')).toBe('unchecked')
          expect(newItem.attributes('aria-selected')).toBe('true')
          expect(newItem.attributes('data-state')).toBe('checked')
        })
      })
    })
  })
})

// Regression test for https://github.com/unovue/reka-ui/issues/2644
// `v-memo` on ListboxItem must invalidate when `disabled` (or
// `rootContext.focusable.value`) changes, otherwise `data-disabled` / `disabled`
// attributes go stale and the item still participates in keyboard navigation.
describe('given ListboxItem with reactive `disabled` prop', () => {
  it('should update DOM attributes when `disabled` toggles without highlight/selection change', async () => {
    const isDisabled = ref(false)
    const ReactiveDisabledListbox = defineComponent({
      setup() {
        return () =>
          h(ListboxRoot, null, {
            default: () => [
              h(ListboxItem, { value: { id: 1 }, disabled: isDisabled.value }, () => 'toggleable'),
              h(ListboxItem, { value: { id: 2 } }, () => 'other'),
            ],
          })
      },
    })

    const wrapper = mount(ReactiveDisabledListbox, { attachTo: document.body })
    const items = wrapper.findAll('[role=option]')

    expect(items[0].attributes('data-disabled')).toBeUndefined()
    expect(items[0].attributes('disabled')).toBeUndefined()
    expect(items[0].attributes('aria-disabled')).toBeUndefined()

    isDisabled.value = true
    await nextTick()

    expect(items[0].attributes('data-disabled')).toBe('')
    expect(items[0].attributes('disabled')).toBe('')
    expect(items[0].attributes('aria-disabled')).toBe('true')

    isDisabled.value = false
    await nextTick()

    expect(items[0].attributes('data-disabled')).toBeUndefined()
    expect(items[0].attributes('disabled')).toBeUndefined()
    expect(items[0].attributes('aria-disabled')).toBeUndefined()
  })
})

// Regression test for https://github.com/unovue/reka-ui/issues/2904
// The VNode memoized by ListboxItem's `v-memo` spreads `$attrs`, so the memo
// must also invalidate when a fallthrough attribute changes. Otherwise a
// surviving virtualizer row whose `option` changes after filtering keeps the
// previous option's attributes (`data-testid`, `aria-setsize`, ...) while its
// slot content updates.
describe('given ListboxItem with reactive fallthrough attrs', () => {
  it('should update DOM attributes when an attr changes without highlight/selection change', async () => {
    const testId = ref('option-a')
    const ReactiveAttrListbox = defineComponent({
      setup() {
        return () =>
          h(ListboxRoot, null, {
            default: () => [
              h(ListboxItem, { 'value': { id: 1 }, 'data-testid': testId.value }, () => 'first'),
              h(ListboxItem, { value: { id: 2 } }, () => 'other'),
            ],
          })
      },
    })

    const wrapper = mount(ReactiveAttrListbox, { attachTo: document.body })
    const items = wrapper.findAll('[role=option]')
    expect(items[0].attributes('data-testid')).toBe('option-a')

    testId.value = 'option-b'
    await nextTick()

    expect(items[0].attributes('data-testid')).toBe('option-b')
  })

  it('should update DOM attributes when an attr key changes while its value stays the same', async () => {
    const attrName = ref('data-variant-a')
    const ReactiveAttrKeyListbox = defineComponent({
      setup() {
        return () =>
          h(ListboxRoot, null, {
            default: () => [
              h(ListboxItem, { value: { id: 1 }, [attrName.value]: 'same' }, () => 'first'),
              h(ListboxItem, { value: { id: 2 } }, () => 'other'),
            ],
          })
      },
    })

    const wrapper = mount(ReactiveAttrKeyListbox, { attachTo: document.body })
    const items = wrapper.findAll('[role=option]')
    expect(items[0].attributes('data-variant-a')).toBe('same')

    attrName.value = 'data-variant-b'
    await nextTick()

    expect(items[0].attributes('data-variant-a')).toBeUndefined()
    expect(items[0].attributes('data-variant-b')).toBe('same')
  })

  it('should re-render a surviving virtualizer row when filtering shrinks the options', async () => {
    const originalGetBoundingClientRect = window.HTMLElement.prototype.getBoundingClientRect
    window.HTMLElement.prototype.getBoundingClientRect = function () {
      return { width: 200, height: 200, top: 0, left: 0, right: 200, bottom: 200, x: 0, y: 0, toJSON() {} } as DOMRect
    }

    try {
      const options = ref([
        { label: 'cdi', value: 'cdi' },
        { label: 'alpha', value: 'alpha' },
        { label: 'default', value: 'default' },
      ])
      const VirtualFilterListbox = defineComponent({
        setup() {
          return () =>
            h(ListboxRoot, null, () =>
              h(ListboxContent, { style: 'height: 200px; overflow: auto' }, () =>
                h(ListboxVirtualizer, { options: options.value, textContent: (o: any) => o.label }, {
                  default: ({ option }: any) =>
                    h(ListboxItem, { 'value': option, 'data-testid': `option-${option.label}` }, () => option.label),
                })))
        },
      })

      const wrapper = mount(VirtualFilterListbox, { attachTo: document.body })
      await nextTick()
      expect(wrapper.find('[data-index="0"]').attributes('data-testid')).toBe('option-cdi')

      // a filter that keeps only the last option: index 0 survives but maps to a different option
      options.value = [{ label: 'default', value: 'default' }]
      await nextTick()

      const survivor = wrapper.find('[data-index="0"]')
      expect(survivor.text()).toBe('default')
      expect(survivor.attributes('data-testid')).toBe('option-default')
      expect(survivor.attributes('aria-setsize')).toBe('1')
    }
    finally {
      window.HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect
    }
  })
})

describe('given a Listbox whose highlighted item leaves the document', () => {
  window.HTMLElement.prototype.scrollIntoView = vi.fn()

  const Fixture = defineComponent({
    props: {
      options: { type: Array as () => string[], default: () => ['Apple', 'Banana', 'Cherry'] },
      withFilter: Boolean,
    },
    setup(props) {
      const search = ref('')
      const items = computed(() => props.options.filter(item => item.toLowerCase().includes(search.value.toLowerCase())))
      return () => h(ListboxRoot, null, () => [
        props.withFilter
          ? h(ListboxFilter, { 'data-testid': 'filter', 'modelValue': search.value, 'onUpdate:modelValue': (value: string) => search.value = value })
          : null,
        h(ListboxContent, { 'data-testid': 'content' }, () => items.value.map(item => h(ListboxItem, { key: item, value: item }, () => item))),
      ])
    },
  })

  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('should remove aria-activedescendant when the filter term matches no item', async () => {
    const wrapper = mount(Fixture, { attachTo: document.body, props: { withFilter: true } })
    const filter = wrapper.find('[data-testid="filter"]')
    await filter.trigger('keydown', { key: 'ArrowDown' })
    expect(filter.attributes('aria-activedescendant')).toBeTruthy()

    await filter.setValue('zzz')
    await nextTick()

    expect(wrapper.findAll('[role="option"]')).toHaveLength(0)
    expect(filter.attributes('aria-activedescendant')).toBeUndefined()
    wrapper.unmount()
  })

  it('should keep the content in the tab order when the highlighted item is removed', async () => {
    const wrapper = mount(Fixture, { attachTo: document.body })
    const content = wrapper.find('[data-testid="content"]')
    await content.trigger('focus')
    expect(content.attributes('tabindex')).toBe('-1')
    expect(wrapper.find('[role="option"]').attributes('tabindex')).toBe('0')

    await wrapper.setProps({ options: ['Banana', 'Cherry'] })

    expect(content.attributes('tabindex')).toBe('0')
    wrapper.unmount()
  })
})

describe('given a Listbox unmounted by a click handler inside an item', () => {
  it('should ignore the click once it reaches the unmounted item', async () => {
    const visible = ref(true)
    const Fixture = defineComponent({
      setup() {
        return () => visible.value
          ? h(ListboxRoot, null, () => h(ListboxContent, null, () => h(ListboxItem, { value: 'a' }, () => h('button', { onClick: () => visible.value = false }, 'Remove'))))
          : null
      },
    })
    const wrapper = mount(Fixture, { attachTo: document.body })
    const button = wrapper.find('button').element
    const onRejection = vi.fn()
    process.on('unhandledRejection', onRejection)

    button.dispatchEvent(new MouseEvent('click', { bubbles: false }))
    await nextTick()
    expect(wrapper.find('[role="option"]').exists()).toBe(false)
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await new Promise(resolve => setTimeout(resolve))

    process.off('unhandledRejection', onRejection)
    expect(onRejection).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})

describe('given Listbox in a form', async () => {
  let items: DOMWrapper<Element>[]

  const wrapper = mount({
    props: ['handleSubmit'],
    components: { Listbox },
    template: '<form @submit="handleSubmit"><Listbox name="test" default-value="Afghanistan" /></form>',
  }, {
    props: { handleSubmit },
  })

  beforeEach(() => {
    items = wrapper.findAll('[role=option]')
  })

  afterAll(() => {
    document.body.innerHTML = ''
  })

  it('should have hidden input field', async () => {
    expect(wrapper.find('input[data-hidden]').exists()).toBe(true)
  })

  describe('after selecting option and clicking submit button', () => {
    beforeEach(async () => {
      await wrapper.find('form').trigger('submit')
    })

    it('should trigger submit once', () => {
      expect(handleSubmit).toHaveBeenCalledTimes(1)
      expect(handleSubmit.mock.results[0].value).toStrictEqual({ test: items[0].text() })
    })
  })

  describe('after selecting other option and click submit button again', () => {
    beforeEach(async () => {
      await items[4].trigger('click')
      await wrapper.find('form').trigger('submit')
    })

    it('should trigger submit once', () => {
      expect(handleSubmit).toHaveBeenCalledTimes(1)
      expect(handleSubmit.mock.results[0].value).toStrictEqual({ test: items[4].text() })
    })
  })
})

describe('given Listbox with ListboxFilter handling IME composition', () => {
  let wrapper: VueWrapper
  let input: DOMWrapper<HTMLInputElement>
  let updates: string[]

  window.HTMLElement.prototype.scrollIntoView = vi.fn()

  const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36'

  beforeEach(() => {
    document.body.innerHTML = ''
    updates = []
    const search = ref('')
    wrapper = mount(defineComponent({
      setup() {
        return () => h(ListboxRoot, {}, {
          default: () => [
            h(ListboxFilter, {
              'modelValue': search.value,
              'onUpdate:modelValue': (v: string) => {
                updates.push(v)
                search.value = v
              },
            }),
            h(ListboxContent, {}, {
              default: () => ['Apple', 'Banana'].map(i => h(ListboxItem, { value: i }, { default: () => i })),
            }),
          ],
        })
      },
    }), { attachTo: document.body })
    input = wrapper.find('input')
  })

  afterEach(() => {
    delete (window.navigator as { userAgent?: string }).userAgent
  })

  it('should not update modelValue during plain-text composition off Android (desktop Pinyin preedit)', async () => {
    await input.trigger('compositionstart')
    input.element.dispatchEvent(new CompositionEvent('compositionupdate', { data: 'xiang', bubbles: true }))
    input.element.value = 'xiang'
    await input.trigger('input')

    expect(updates).toEqual([])
  })

  it('should update modelValue live during plain-text (autocorrect) composition on Android', async () => {
    Object.defineProperty(window.navigator, 'userAgent', { value: ANDROID_UA, configurable: true })

    await input.trigger('compositionstart')
    input.element.dispatchEvent(new CompositionEvent('compositionupdate', { data: 'Br', bubbles: true }))
    input.element.value = 'Br'
    await input.trigger('input')

    expect(updates).toEqual(['Br'])
  })

  it('should not update modelValue during CJK IME composition on Android until compositionend', async () => {
    Object.defineProperty(window.navigator, 'userAgent', { value: ANDROID_UA, configurable: true })

    await input.trigger('compositionstart')
    input.element.dispatchEvent(new CompositionEvent('compositionupdate', { data: 'かんじ', bubbles: true }))
    input.element.value = 'かんじ'
    await input.trigger('input')

    expect(updates).toEqual([])

    await input.trigger('compositionend')
    await nextTick()

    expect(updates).toEqual(['かんじ'])
  })
})

describe('given ListboxItem slot props and ListboxItemIndicator', () => {
  function mountListbox(forceMount = false) {
    return mount(defineComponent({
      setup() {
        const modelValue = ref('a')
        return () => h(ListboxRoot, {
          'modelValue': modelValue.value,
          'onUpdate:modelValue': (v: any) => { modelValue.value = v },
        }, () => h(ListboxContent, () => ['a', 'b'].map(value =>
          h(ListboxItem, { value }, {
            default: ({ selected }: { selected: boolean }) => [
              h('span', { 'data-testid': `label-${value}` }, `${value}:${selected}`),
              h(ListboxItemIndicator, { 'forceMount': forceMount, 'data-testid': `indicator-${value}` }, () => '✓'),
            ],
          }),
        )))
      },
    }), { attachTo: document.body })
  }

  window.HTMLElement.prototype.scrollIntoView = vi.fn()

  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('should expose `selected` slot prop', async () => {
    const wrapper = mountListbox()
    expect(wrapper.find('[data-testid=label-a]').text()).toBe('a:true')
    expect(wrapper.find('[data-testid=label-b]').text()).toBe('b:false')

    await wrapper.findAll('[role=option]')[1].trigger('click')
    expect(wrapper.find('[data-testid=label-a]').text()).toBe('a:false')
    expect(wrapper.find('[data-testid=label-b]').text()).toBe('b:true')
  })

  it('should only mount the indicator of the selected item', async () => {
    const wrapper = mountListbox()
    expect(wrapper.find('[data-testid=indicator-a]').exists()).toBe(true)
    expect(wrapper.find('[data-testid=indicator-b]').exists()).toBe(false)

    await wrapper.findAll('[role=option]')[1].trigger('click')
    expect(wrapper.find('[data-testid=indicator-a]').exists()).toBe(false)
    expect(wrapper.find('[data-testid=indicator-b]').exists()).toBe(true)
  })

  it('should keep indicators mounted with `forceMount` and reflect `data-state`', async () => {
    const wrapper = mountListbox(true)
    const a = wrapper.find('[data-testid=indicator-a]')
    const b = wrapper.find('[data-testid=indicator-b]')
    expect(a.attributes('data-state')).toBe('checked')
    expect(b.attributes('data-state')).toBe('unchecked')
    expect(a.attributes('forcemount')).toBeUndefined()
    expect(a.attributes('aria-hidden')).toBe('true')
  })
})

describe('given a Listbox driven by `highlightItem` from a sibling input', () => {
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
  window.HTMLElement.prototype.scrollTo = vi.fn()
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  const originalGetBoundingClientRect = window.HTMLElement.prototype.getBoundingClientRect
  beforeAll(() => {
    // jsdom reports zero-sized rects; give the virtualizer a viewport so its items mount.
    window.HTMLElement.prototype.getBoundingClientRect = function () {
      return { width: 200, height: 200, top: 0, left: 0, right: 200, bottom: 200, x: 0, y: 0, toJSON() {} }
    }
  })
  afterAll(() => {
    window.HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect
  })

  const options = Array.from({ length: 50 }, (_, i) => `Item ${i}`)

  function mountListbox(virtual: boolean, disabled: string[] = []) {
    const listbox = ref<InstanceType<typeof ListboxRoot>>()
    const shown = ref(options)
    const onHighlight = vi.fn()
    const item = (option: string) => h(ListboxItem, { key: option, value: option, disabled: disabled.includes(option) }, () => option)
    const wrapper = mount(defineComponent({
      setup() {
        return () => [
          h('input', { 'data-testid': 'search' }),
          h(ListboxRoot, { ref: listbox, onHighlight }, () =>
            h(ListboxContent, { style: 'height: 200px; overflow: auto' }, () => virtual
              ? h(ListboxVirtualizer, { options: shown.value }, {
                  default: ({ option }: any) => item(option),
                })
              : shown.value.map(item))),
        ]
      },
    }), { attachTo: document.body })
    return { wrapper, listbox, shown, onHighlight }
  }

  async function flush() {
    await nextTick()
    await nextTick()
    await new Promise(resolve => requestAnimationFrame(() => resolve(null)))
    await nextTick()
  }

  beforeEach(() => {
    document.body.innerHTML = ''
  })

  describe.each([['non-virtual', false], ['virtual', true]])('%s', (_, virtual) => {
    it('should highlight the item without moving focus with `{ focus: false }`', async () => {
      const { wrapper, listbox, onHighlight } = mountListbox(virtual as boolean)
      await flush()
      const input = wrapper.find('[data-testid=search]').element as HTMLInputElement
      input.focus()

      listbox.value!.highlightItem('Item 3', { focus: false })
      await flush()

      const item = wrapper.findAll('[role=option]').find(i => i.text() === 'Item 3')!
      expect(item.attributes('data-highlighted')).toBe('')
      expect(listbox.value!.highlightedElement).toBe(item.element)
      expect(onHighlight).toHaveBeenLastCalledWith(expect.objectContaining({ value: 'Item 3' }))
      expect(document.activeElement).toBe(input)
    })

    it('should still move focus to the item by default', async () => {
      const { wrapper, listbox } = mountListbox(virtual as boolean)
      await flush()
      const input = wrapper.find('[data-testid=search]').element as HTMLInputElement
      input.focus()

      listbox.value!.highlightItem('Item 3')
      await flush()

      const item = wrapper.findAll('[role=option]').find(i => i.text() === 'Item 3')!
      expect(item.attributes('data-highlighted')).toBe('')
      expect(document.activeElement).toBe(item.element)
    })

    it('should not highlight a disabled item', async () => {
      const { wrapper, listbox } = mountListbox(virtual as boolean, ['Item 3'])
      await flush()
      const highlighted = listbox.value!.highlightedElement

      listbox.value!.highlightItem('Item 3', { focus: false })
      await flush()

      const item = wrapper.findAll('[role=option]').find(i => i.text() === 'Item 3')!
      expect(item.attributes('data-highlighted')).toBeUndefined()
      expect(listbox.value!.highlightedElement).toBe(highlighted)
    })

    it('should highlight the requested item when the options are reordered before it renders', async () => {
      const { wrapper, listbox, shown } = mountListbox(virtual as boolean)
      await flush()

      listbox.value!.highlightItem('Item 1', { focus: false })
      shown.value = ['Item 0', 'Item 2', 'Item 1', ...options.slice(3)]
      await flush()

      const highlighted = wrapper.findAll('[data-highlighted]')
      expect(highlighted.map(i => i.text())).toEqual(['Item 1'])
    })
  })
})

describe('given a Listbox with `keepFocusOnValueChange`', () => {
  window.HTMLElement.prototype.scrollIntoView = vi.fn()

  function mountListbox(keepFocusOnValueChange?: boolean) {
    const selected = ref<string>()
    const wrapper = mount(defineComponent({
      setup() {
        return () => [
          h('input', { 'data-testid': 'search', 'aria-label': 'Search' }),
          h(ListboxRoot, {
            keepFocusOnValueChange,
            'modelValue': selected.value,
            'onUpdate:modelValue': (value: string) => { selected.value = value },
          }, () => h(ListboxContent, { 'aria-label': 'Fruits' }, () =>
            ['Apple', 'Banana', 'Cherry'].map(value => h(ListboxItem, { key: value, value }, () => value)))),
        ]
      },
    }), { attachTo: document.body })
    return { wrapper, selected }
  }

  async function flush() {
    for (let i = 0; i < 3; i++) await nextTick()
  }

  beforeEach(() => {
    document.body.innerHTML = ''
    vi.mocked(window.HTMLElement.prototype.scrollIntoView).mockClear()
  })

  it('should pass axe accessibility tests', async () => {
    const { wrapper } = mountListbox(true)
    await flush()
    expect(await axe(wrapper.element.parentElement!)).toHaveNoViolations()
  })

  it.each([
    ['keeps focus on the input', true],
    ['moves focus to the item by default', undefined],
  ])('%s when the value changes programmatically', async (_, keepFocusOnValueChange) => {
    const { wrapper, selected } = mountListbox(keepFocusOnValueChange)
    await flush()
    const input = wrapper.find('[data-testid=search]').element as HTMLInputElement
    input.focus()

    selected.value = 'Cherry'
    await flush()

    const cherry = wrapper.findAll('[role=option]').find(i => i.text() === 'Cherry')!
    expect(cherry.attributes('data-highlighted')).toBe('')
    expect(document.activeElement).toBe(keepFocusOnValueChange ? input : cherry.element)
    expect(window.HTMLElement.prototype.scrollIntoView).toHaveBeenCalledTimes(keepFocusOnValueChange ? 0 : 1)
  })

  it('is not a prop of the components built on Listbox', () => {
    expect(ListboxRoot.props).toHaveProperty('keepFocusOnValueChange')
    expect(ComboboxRoot.props).toHaveProperty('highlightOnHover')
    expect(ComboboxRoot.props).not.toHaveProperty('keepFocusOnValueChange')
    expect(ColorSwatchPickerRoot.props).toHaveProperty('loop')
    expect(ColorSwatchPickerRoot.props).not.toHaveProperty('keepFocusOnValueChange')
  })
})

describe('given a multiple Listbox with `max`', () => {
  const kbd = useKbd()
  let wrapper: VueWrapper<InstanceType<typeof Listbox>>
  let content: DOMWrapper<Element>
  let items: DOMWrapper<Element>[]

  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()

  async function setup(props: Record<string, unknown>) {
    document.body.innerHTML = ''
    wrapper = mount(Listbox, { props: { multiple: true, ...props }, attachTo: document.body })
    await nextTick()
    content = wrapper.find('[role=listbox]')
    items = wrapper.findAll('[role=option]')
    await content.trigger('focus')
  }

  const selected = () => items.filter(i => i.attributes('aria-selected') === 'true').map(i => i.text())

  it('should block a click that goes over `max` and emit `invalid`', async () => {
    await setup({ max: 2 })
    await items[0].trigger('click')
    await items[1].trigger('click')
    await items[2].trigger('click')
    expect(selected()).toEqual([items[0].text(), items[1].text()])
    expect(wrapper.emitted('invalid')).toEqual([[items[2].text()]])
  })

  it('should block `Enter` that goes over `max` and still allow deselecting', async () => {
    await setup({ max: 1 })
    await content.trigger('keydown', { key: kbd.ENTER })
    await content.trigger('keydown', { key: kbd.ARROW_DOWN })
    await content.trigger('keydown', { key: kbd.ENTER })
    expect(selected()).toEqual([items[0].text()])
    expect(wrapper.emitted('invalid')).toEqual([[items[1].text()]])

    await items[0].trigger('click')
    expect(selected()).toEqual([])
  })

  it('should block select-all that goes over `max`', async () => {
    await setup({ max: 2 })
    await content.trigger('keydown', { key: 'a', ctrlKey: true })
    expect(selected()).toEqual([])
    expect(wrapper.emitted('invalid')).toEqual([[items[2].text()]])
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('should block a `Shift` range selection that goes over `max`', async () => {
    await setup({ max: 2, selectionBehavior: 'replace' })
    await items[0].trigger('click')
    await content.trigger('keydown.shift', { key: kbd.ARROW_DOWN })
    expect(selected()).toEqual([items[0].text(), items[1].text()])
    await content.trigger('keydown.shift', { key: kbd.ARROW_DOWN })
    expect(selected()).toEqual([items[0].text(), items[1].text()])
    expect(wrapper.emitted('invalid')).toEqual([[items[2].text()]])
  })

  it('should still highlight a programmatic change after a click blocked by `max`', async () => {
    await setup({ max: 1, modelValue: [] })
    const first = items[0].text()
    await wrapper.setProps({ modelValue: [first] })
    await new Promise(r => setTimeout(r, 5))
    await items[1].trigger('click')
    expect(wrapper.emitted('invalid')).toEqual([[items[1].text()]])
    await new Promise(r => setTimeout(r, 5))
    await wrapper.setProps({ modelValue: [items[3].text()] })
    await nextTick()
    await nextTick()
    await nextTick()
    expect(items[3].attributes('data-highlighted')).toBe('')
  })

  it('should select all with a non-Latin keyboard layout', async () => {
    await setup({})
    // The physical A key on a Russian layout
    await content.trigger('keydown', { key: 'ф', code: 'KeyA', ctrlKey: true })
    expect(selected()).toHaveLength(items.length)
  })

  it('should not select all when a Latin layout has another letter on the A key', async () => {
    await setup({})
    // The physical A key on AZERTY is Q
    await content.trigger('keydown', { key: 'q', code: 'KeyA', ctrlKey: true })
    expect(selected()).toEqual([])
  })

  it('should not select all when `Alt` types a character with the A key', async () => {
    await setup({})
    // Option+A on macOS
    await content.trigger('keydown', { key: 'å', code: 'KeyA', altKey: true })
    // AltGr+A on a Polish layout on Windows
    await content.trigger('keydown', { key: 'ą', code: 'KeyA', altKey: true, ctrlKey: true })
    expect(selected()).toEqual([])
  })

  it('should not limit the selection without `max`', async () => {
    await setup({})
    await content.trigger('keydown', { key: 'a', ctrlKey: true })
    expect(selected()).toHaveLength(items.length)
    expect(wrapper.emitted('invalid')).toBeUndefined()
  })
})

describe('given a virtualized multiple Listbox with `max`', () => {
  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
  window.HTMLElement.prototype.scrollTo = vi.fn()
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  const originalGetBoundingClientRect = window.HTMLElement.prototype.getBoundingClientRect
  beforeAll(() => {
    window.HTMLElement.prototype.getBoundingClientRect = function () {
      return { width: 200, height: 200, top: 0, left: 0, right: 200, bottom: 200, x: 0, y: 0, toJSON() {} }
    }
  })
  afterAll(() => {
    window.HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect
  })

  const options = Array.from({ length: 10 }, (_, i) => `Item ${i}`)
  const onInvalid = vi.fn()
  const onUpdate = vi.fn()
  const VirtualListbox = defineComponent({
    props: { max: { type: Number, default: 0 }, selectionBehavior: { type: String, default: 'toggle' } },
    setup(props) {
      return () => h(ListboxRoot, { 'multiple': true, 'max': props.max, 'selectionBehavior': props.selectionBehavior as any, 'onInvalid': onInvalid, 'onUpdate:modelValue': onUpdate }, () =>
        h(ListboxContent, { style: 'height: 200px; overflow: auto' }, () =>
          h(ListboxVirtualizer, { options }, {
            default: ({ option }: any) => h(ListboxItem, { value: option }, () => option),
          })))
    },
  })

  async function flush() {
    await nextTick()
    await nextTick()
    await new Promise(resolve => requestAnimationFrame(() => resolve(null)))
    await nextTick()
  }

  beforeEach(() => {
    onInvalid.mockClear()
    onUpdate.mockClear()
    document.body.innerHTML = ''
  })

  it('should block select-all that goes over `max`', async () => {
    const wrapper = mount(VirtualListbox, { props: { max: 3 }, attachTo: document.body })
    await flush()
    const content = wrapper.find('[role=listbox]')
    await content.trigger('focus')
    await content.trigger('keydown', { key: 'a', ctrlKey: true })
    expect(onUpdate).not.toHaveBeenCalled()
    expect(onInvalid).toHaveBeenCalledWith('Item 3')
  })

  it('should block a `Shift` range selection that goes over `max`', async () => {
    const wrapper = mount(VirtualListbox, { props: { max: 2, selectionBehavior: 'replace' }, attachTo: document.body })
    await flush()
    const content = wrapper.find('[role=listbox]')
    await content.trigger('focus')
    await wrapper.find('[data-index="0"]').trigger('click')
    await content.trigger('keydown', { key: 'End', shiftKey: true })
    await flush()
    expect(onUpdate).toHaveBeenLastCalledWith(['Item 0'])
    expect(onInvalid).toHaveBeenCalledWith('Item 2')
  })

  it('should select all with a non-Latin keyboard layout', async () => {
    const wrapper = mount(VirtualListbox, { attachTo: document.body })
    await flush()
    const content = wrapper.find('[role=listbox]')
    await content.trigger('focus')
    // The physical A key on a Russian layout
    await content.trigger('keydown', { key: 'ф', code: 'KeyA', ctrlKey: true })
    expect(onUpdate).toHaveBeenLastCalledWith(options)
  })

  it('should not limit select-all without `max`', async () => {
    const wrapper = mount(VirtualListbox, { attachTo: document.body })
    await flush()
    const content = wrapper.find('[role=listbox]')
    await content.trigger('focus')
    await content.trigger('keydown', { key: 'a', ctrlKey: true })
    expect(onUpdate).toHaveBeenLastCalledWith(options)
    expect(onInvalid).not.toHaveBeenCalled()
  })
})

describe('given a multiple Listbox with `replace` selection and numeric values', () => {
  const kbd = useKbd()

  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()

  // Each case clicks the option at `index`, then extends the range with `Shift` + `key`.
  // One case starts the range at `0`, the other ends it at `0`.
  it.each([
    ['from', 0, kbd.ARROW_DOWN],
    ['up to', 1, kbd.ARROW_UP],
  ])('should extend the selection %s `0` with `Shift` + arrow', async (_, index, key) => {
    document.body.innerHTML = ''
    const onUpdate = vi.fn()
    const wrapper = mount(defineComponent({
      setup: () => () => h(ListboxRoot, { 'multiple': true, 'selectionBehavior': 'replace', 'onUpdate:modelValue': onUpdate }, () =>
        h(ListboxContent, null, () => [0, 1, 2, 3].map(n => h(ListboxItem, { key: n, value: n }, () => `Item ${n}`)))),
    }), { attachTo: document.body })
    await nextTick()
    const content = wrapper.find('[role=listbox]')
    await content.trigger('focus')
    await wrapper.findAll('[role=option]')[index].trigger('click')
    await content.trigger('keydown', { key, shiftKey: true })
    expect(onUpdate).toHaveBeenLastCalledWith([0, 1])
  })
})

describe('given a virtualized multiple Listbox with `replace` selection and numeric values', () => {
  const kbd = useKbd()

  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
  window.HTMLElement.prototype.scrollTo = vi.fn()
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  const originalGetBoundingClientRect = window.HTMLElement.prototype.getBoundingClientRect
  beforeAll(() => {
    window.HTMLElement.prototype.getBoundingClientRect = function () {
      return { width: 200, height: 200, top: 0, left: 0, right: 200, bottom: 200, x: 0, y: 0, toJSON() {} }
    }
  })
  afterAll(() => {
    window.HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect
  })

  const options = Array.from({ length: 10 }, (_, i) => i)

  async function flush() {
    await nextTick()
    await nextTick()
    await new Promise(resolve => requestAnimationFrame(() => resolve(null)))
    await nextTick()
  }

  it.each([
    ['from', 0, kbd.ARROW_DOWN],
    ['up to', 1, kbd.ARROW_UP],
  ])('should extend the selection %s `0` with `Shift` + arrow', async (_, index, key) => {
    document.body.innerHTML = ''
    const onUpdate = vi.fn()
    const wrapper = mount(defineComponent({
      setup: () => () => h(ListboxRoot, { 'multiple': true, 'selectionBehavior': 'replace', 'onUpdate:modelValue': onUpdate }, () =>
        h(ListboxContent, { style: 'height: 200px; overflow: auto' }, () =>
          h(ListboxVirtualizer, { options, textContent: (option: number) => `Item ${option}` }, {
            default: ({ option }: any) => h(ListboxItem, { value: option }, () => `Item ${option}`),
          }))),
    }), { attachTo: document.body })
    await flush()
    const content = wrapper.find('[role=listbox]')
    await content.trigger('focus')
    await wrapper.find(`[data-index="${index}"]`).trigger('click')
    await content.trigger('keydown', { key, shiftKey: true })
    await flush()
    expect(onUpdate).toHaveBeenLastCalledWith([0, 1])
  })
})
