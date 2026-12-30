import type { DOMWrapper, VueWrapper } from '@vue/test-utils'
import type { Mock } from 'vitest'
import type { GenericComponentInstance } from '@/shared/types'
import { mount } from '@vue/test-utils'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { computed, defineComponent, h, nextTick, ref } from 'vue'
import { ColorSwatchPickerItem, ColorSwatchPickerRoot } from '@/ColorSwatchPicker'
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
  let scrollSpy: Mock<HTMLElement['scrollIntoView']>

  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()

  beforeEach(async () => {
    scrollSpy = vi.fn<HTMLElement['scrollIntoView']>()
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
  let scrollSpy: Mock<HTMLElement['scrollIntoView']>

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
    props: { multiple: Boolean, loop: Boolean, count: { type: Number, default: 100 }, disabled: { type: Array, default: () => [] }, modelValue: { type: null, default: undefined }, selectionBehavior: { type: String, default: undefined }, getNavigationIntent: { type: Function, default: undefined }, labels: { type: Array, default: undefined } },
    setup(props) {
      const options = Array.from({ length: props.count }, (_, i) => ({ label: (props.labels?.[i] as string | undefined) ?? `Item ${i}`, value: i }))
      return () => h(ListboxRoot, { multiple: props.multiple, loop: props.loop, modelValue: props.modelValue, selectionBehavior: props.selectionBehavior as any, getNavigationIntent: props.getNavigationIntent as any }, () =>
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
    scrollSpy = vi.fn<HTMLElement['scrollIntoView']>()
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

    it('should report a Shift range across the loop boundary as `range-select` with the keydown', async () => {
      const wrapper = mount(VirtualListbox, { props: { loop: true, multiple: true, selectionBehavior: 'replace', count: 5 }, attachTo: document.body })
      await flush()
      const content = wrapper.find('[role=listbox]')
      await content.trigger('focus')

      // Pressing the last option anchors the range on it and highlights it.
      await wrapper.find('[data-index="4"]').trigger('click')
      const event = new KeyboardEvent('keydown', { key: kbd.ARROW_DOWN, shiftKey: true, bubbles: true, cancelable: true })
      content.element.dispatchEvent(event)
      await new Promise(resolve => requestAnimationFrame(() => resolve(null)))
      await nextTick()

      const emitted = wrapper.findComponent(ListboxRoot).emitted('update:modelValue')!
      const [value, details] = emitted.at(-1) as [Array<{ value: number }>, { reason: string, event?: Event }]
      expect(value.map(o => o.value)).toEqual([0, 1, 2, 3, 4])
      expect(details.reason).toBe('range-select')
      expect(details.event).toBe(event)
    })
  })

  describe('with `getNavigationIntent`', () => {
    async function press(content: DOMWrapper<Element>, key: string) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      content.element.dispatchEvent(event)
      await new Promise(resolve => requestAnimationFrame(() => resolve(null)))
      await nextTick()
      return event
    }

    it('should not move on Home/End when the override opts them out with `null`', async () => {
      const getNavigationIntent = (event: KeyboardEvent) => (event.key === 'Home' || event.key === 'End') ? null : undefined
      const wrapper = mount(VirtualListbox, { props: { count: 5, getNavigationIntent }, attachTo: document.body })
      await flush()
      const content = wrapper.find('[role=listbox]')
      await content.trigger('focus')
      expect(document.activeElement?.getAttribute('data-index')).toBe('0')

      const end = await press(content, 'End')
      expect(end.defaultPrevented).toBe(false)
      expect(document.activeElement?.getAttribute('data-index')).toBe('0')
      await press(content, 'ArrowDown')
      await press(content, 'Home')
      expect(document.activeElement?.getAttribute('data-index')).toBe('1')
    })

    it('should honour a custom key mapping instead of treating the key as typeahead', async () => {
      // Option 3 starts with "j": if the virtualizer re-derived the intent from
      // `event.key`, the mapped `j` would also run typeahead and jump there.
      const getNavigationIntent = (event: KeyboardEvent) => event.key === 'j' ? 'next' : event.key === 'k' ? 'prev' : undefined
      const wrapper = mount(VirtualListbox, { props: { count: 5, getNavigationIntent, labels: ['Item 0', 'Item 1', 'Item 2', 'jump', 'Item 4'] }, attachTo: document.body })
      await flush()
      const content = wrapper.find('[role=listbox]')
      await content.trigger('focus')

      const j = await press(content, 'j')
      expect(j.defaultPrevented).toBe(true)
      expect(document.activeElement?.getAttribute('data-index')).toBe('1')
      await press(content, 'j')
      expect(document.activeElement?.getAttribute('data-index')).toBe('2')
      await press(content, 'k')
      expect(document.activeElement?.getAttribute('data-index')).toBe('1')
    })
  })
})

describe('given a Listbox with a `getNavigationIntent` override', () => {
  window.HTMLElement.prototype.scrollIntoView = vi.fn()

  function mountListbox(getNavigationIntent: (event: KeyboardEvent) => any, withFilter = false) {
    document.body.innerHTML = ''
    return mount(defineComponent({
      setup() {
        return () => h(ListboxRoot, { getNavigationIntent }, () => [
          withFilter ? h(ListboxFilter, { autoFocus: true }) : null,
          h(ListboxContent, { 'aria-label': 'Letters' }, () => ['a', 'b', 'c'].map(value => h(ListboxItem, { value }, () => value))),
        ])
      },
    }), { attachTo: document.body })
  }

  it('`null` for Enter suppresses the Enter selection on the content', async () => {
    const wrapper = mountListbox(event => event.key === 'Enter' ? null : undefined)
    const content = wrapper.find('[role=listbox]')
    await content.trigger('focus')
    await content.trigger('keydown', { key: 'Enter' })
    expect(wrapper.findComponent(ListboxRoot).emitted('update:modelValue')).toBeUndefined()
    wrapper.unmount()
  })

  it('`null` for Enter suppresses the Enter selection in the filter', async () => {
    const wrapper = mountListbox(event => event.key === 'Enter' ? null : undefined, true)
    const items = wrapper.findAll('[role=option]')
    await vi.waitFor(() => expect(items[0].attributes('data-highlighted')).toBe(''))
    await wrapper.find('input').trigger('keydown', { key: 'Enter' })
    expect(wrapper.findComponent(ListboxRoot).emitted('update:modelValue')).toBeUndefined()
    wrapper.unmount()
  })

  it('leaves unmodified printable keys in the filter to the text input', async () => {
    const getNavigationIntent = vi.fn((event: KeyboardEvent) => event.key === 'j' ? 'next' as const : undefined)
    const wrapper = mountListbox(getNavigationIntent, true)
    const items = wrapper.findAll('[role=option]')
    await vi.waitFor(() => expect(items[0].attributes('data-highlighted')).toBe(''))
    const j = new KeyboardEvent('keydown', { key: 'j', bubbles: true, cancelable: true })
    wrapper.find('input').element.dispatchEvent(j)
    await nextTick()
    expect(j.defaultPrevented).toBe(false)
    expect(getNavigationIntent).not.toHaveBeenCalledWith(j)
    expect(items[0].attributes('data-highlighted')).toBe('')
    // A modified key still reaches the override.
    await wrapper.find('input').trigger('keydown', { key: 'n', ctrlKey: true })
    expect(getNavigationIntent).toHaveBeenCalledWith(expect.objectContaining({ key: 'n', ctrlKey: true }))
    wrapper.unmount()
  })

  it('a `\'select\'` intent for Space does not toggle the focused item twice', async () => {
    const wrapper = mountListbox(event => event.key === ' ' ? 'select' : undefined)
    const content = wrapper.find('[role=listbox]')
    await content.trigger('focus')
    const items = wrapper.findAll('[role=option]')
    await items[0].trigger('keydown', { key: ' ' })
    expect(wrapper.findComponent(ListboxRoot).emitted('update:modelValue')?.map(args => args[0])).toEqual(['a'])
    expect(items[0].attributes('aria-selected')).toBe('true')
    wrapper.unmount()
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
    // v3: the second emit argument is the `ChangeEventDetails`; only the value is asserted here.
    expect(wrapper.emitted('update:modelValue')?.map(args => args[0])).toEqual([
      [items[0].text()],
      [items[0].text(), items[1].text()],
      [items[1].text()],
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
      // v3: the second emit argument is the `ChangeEventDetails`; only the value is asserted here.
      // v3: re-selecting the current value emits nothing, also for a multiple selection.
      expect(wrapper.emitted('update:modelValue')?.map(args => args[0])).toEqual([
        [items[0].text()],
        [items[1].text()],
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

describe('given horizontal Listbox with a filter', () => {
  it('leaves ArrowLeft/ArrowRight to the text input instead of navigating', async () => {
    document.body.innerHTML = ''
    const wrapper = mount(defineComponent({
      setup() {
        return () => h(ListboxRoot, { orientation: 'horizontal' }, () => [
          h(ListboxFilter, { autoFocus: true }),
          h(ListboxContent, { 'aria-label': 'Letters' }, () => ['a', 'b', 'c'].map(value => h(ListboxItem, { value }, () => value))),
        ])
      },
    }), { attachTo: document.body })
    const filter = wrapper.find('input')
    const items = wrapper.findAll('[role=option]')
    // The mount highlight lands on the first item (nothing is selected). It is
    // queued through two `nextTick`s inside `highlightSelected`, so wait for it.
    await vi.waitFor(() => expect(items[0].attributes('data-highlighted')).toBe(''))
    // ArrowRight would map to `next` in a horizontal listbox; the caret keeps it
    // (no highlight move, default not prevented). End still navigates.
    const right = new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true, bubbles: true })
    filter.element.dispatchEvent(right)
    await nextTick()
    expect(right.defaultPrevented).toBe(false)
    expect(items[0].attributes('data-highlighted')).toBe('')
    expect(items[1].attributes('data-highlighted')).toBeUndefined()
    await filter.trigger('keydown', { key: 'End' })
    expect(items[2].attributes('data-highlighted')).toBe('')
    await filter.trigger('keydown', { key: 'ArrowLeft' })
    expect(items[2].attributes('data-highlighted')).toBe('')
    expect(items[1].attributes('data-highlighted')).toBeUndefined()
    wrapper.unmount()
  })
})

describe('given multiple `replace` Listbox with an initial selection', () => {
  it('pressing the selected item anchors a following Shift+Arrow range on it', async () => {
    document.body.innerHTML = ''
    const wrapper = mount(defineComponent({
      setup() {
        return () => h(ListboxRoot, { multiple: true, selectionBehavior: 'replace', defaultValue: ['b'] }, () =>
          h(ListboxContent, { 'aria-label': 'Letters' }, () => ['a', 'b', 'c', 'd'].map(value => h(ListboxItem, { value }, () => value))))
      },
    }), { attachTo: document.body })
    const items = wrapper.findAll('[role=option]')
    await vi.waitFor(() => expect(items[1].attributes('data-highlighted')).toBe(''))
    // Re-pressing the current selection emits nothing, but it still anchors the range.
    await items[1].trigger('click')
    await wrapper.find('[role=listbox]').trigger('keydown', { key: 'ArrowDown', shiftKey: true })
    expect(wrapper.findComponent(ListboxRoot).emitted('update:modelValue')?.map(args => args[0])).toEqual([
      ['b', 'c'],
    ])
    wrapper.unmount()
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
// ListboxItem must re-render when `disabled` (or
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
// ListboxItem spreads `$attrs`, so it must re-render when a fallthrough
// attribute changes. Otherwise a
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

describe('listboxItem attribute forwarding', () => {
  it.each([false, true])('chains consumer listeners once (asChild=%s) and preserves attributes', async (asChild) => {
    const click = vi.fn()
    const select = vi.fn()
    const wrapper = mount(() => h(ListboxRoot, {}, () => h(ListboxContent, {}, () => h(ListboxItem, {
      'value': 'red',
      asChild,
      'onClick': click,
      'onSelect': select,
      'aria-label': 'Red',
      'class': 'custom-option',
      'style': { color: 'red' },
    }, () => asChild ? h('button', {}, 'Red') : 'Red'))))
    try {
      const item = wrapper.find('[role=option]')
      await item.trigger('click')
      expect(click).toHaveBeenCalledOnce()
      expect(select).toHaveBeenCalledOnce()
      expect(item.attributes('aria-selected')).toBe('true')
      expect(item.attributes('aria-label')).toBe('Red')
      expect(item.classes()).toContain('custom-option')
      expect(item.attributes('style')).toContain('color: red')
    }
    finally {
      wrapper.unmount()
    }
  })

  it.each([false, true])('updates forwarded attributes after mount (asChild=%s)', async (asChild) => {
    const label = ref('Red')
    const ReactiveAttributeListbox = defineComponent({
      setup() {
        return () => h(ListboxRoot, {}, () => h(ListboxContent, {}, () => h(ListboxItem, {
          'value': 'red',
          asChild,
          'aria-label': label.value,
        }, () => asChild ? h('button', {}, 'Red') : 'Red')))
      },
    })
    const wrapper = mount(ReactiveAttributeListbox)

    try {
      expect(wrapper.find('[role=option]').attributes('aria-label')).toBe('Red')

      label.value = 'Rouge'
      await nextTick()

      expect(wrapper.find('[role=option]').attributes('aria-label')).toBe('Rouge')
    }
    finally {
      wrapper.unmount()
    }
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
    const listbox = ref<GenericComponentInstance<typeof ListboxRoot>>()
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

describe('given a Listbox whose value changes programmatically (`keepFocusOnValueChange`)', () => {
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
            'onUpdate:modelValue': (value: unknown) => { selected.value = value as string },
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
    ['keeps focus on the input by default', undefined],
    ['moves focus to the item with `false`', false],
  ])('%s when the value changes programmatically', async (_, keepFocusOnValueChange) => {
    const { wrapper, selected } = mountListbox(keepFocusOnValueChange)
    await flush()
    const input = wrapper.find('[data-testid=search]').element as HTMLInputElement
    input.focus()

    selected.value = 'Cherry'
    await flush()

    const cherry = wrapper.findAll('[role=option]').find(i => i.text() === 'Cherry')!
    expect(cherry.attributes('data-highlighted')).toBe('')
    expect(document.activeElement).toBe(keepFocusOnValueChange === false ? cherry.element : input)
    expect(window.HTMLElement.prototype.scrollIntoView).toHaveBeenCalledTimes(keepFocusOnValueChange === false ? 1 : 0)
  })

  const propsOf = (component: unknown) => (component as { props: Record<string, unknown> }).props

  it('is a prop of ColorSwatchPicker, not of Combobox', () => {
    expect(propsOf(ListboxRoot)).toHaveProperty('keepFocusOnValueChange')
    expect(propsOf(ComboboxRoot)).toHaveProperty('highlightOnHover')
    expect(propsOf(ComboboxRoot)).not.toHaveProperty('keepFocusOnValueChange')
    expect(propsOf(ColorSwatchPickerRoot)).toHaveProperty('keepFocusOnValueChange')
  })

  it.each([
    ['keeps focus on the input by default', undefined],
    ['moves focus to the swatch with `false`', false],
  ])('colorSwatchPicker %s when the value changes programmatically', async (_, keepFocusOnValueChange) => {
    const selected = ref<string>()
    const wrapper = mount(defineComponent({
      setup() {
        return () => [
          h('input', { 'data-testid': 'search', 'aria-label': 'Search' }),
          h(ColorSwatchPickerRoot, {
            keepFocusOnValueChange,
            'modelValue': selected.value,
            'onUpdate:modelValue': (value: unknown) => { selected.value = value as string },
          }, () => ['#ff0000', '#00ff00', '#0000ff'].map(value => h(ColorSwatchPickerItem, { key: value, value }, () => value))),
        ]
      },
    }), { attachTo: document.body })
    await flush()
    const input = wrapper.find('[data-testid=search]').element as HTMLInputElement
    input.focus()

    selected.value = '#0000ff'
    await flush()

    const blue = wrapper.findAll('[role=option]').at(2)!
    expect(blue.attributes('data-highlighted')).toBe('')
    expect(document.activeElement).toBe(keepFocusOnValueChange === false ? blue.element : input)
    wrapper.unmount()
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
    // v3 emits `(value, details)`.
    expect(onUpdate).toHaveBeenLastCalledWith(['Item 0'], expect.anything())
    expect(onInvalid).toHaveBeenCalledWith('Item 2')
  })

  it('should select all with a non-Latin keyboard layout', async () => {
    const wrapper = mount(VirtualListbox, { attachTo: document.body })
    await flush()
    const content = wrapper.find('[role=listbox]')
    await content.trigger('focus')
    // The physical A key on a Russian layout
    await content.trigger('keydown', { key: 'ф', code: 'KeyA', ctrlKey: true })
    expect(onUpdate).toHaveBeenLastCalledWith(options, expect.objectContaining({ reason: 'select-all' }))
  })

  it('should not limit select-all without `max`', async () => {
    const wrapper = mount(VirtualListbox, { attachTo: document.body })
    await flush()
    const content = wrapper.find('[role=listbox]')
    await content.trigger('focus')
    await content.trigger('keydown', { key: 'a', ctrlKey: true })
    expect(onUpdate).toHaveBeenLastCalledWith(options, expect.objectContaining({ reason: 'select-all' }))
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
    expect(onUpdate).toHaveBeenLastCalledWith([0, 1], expect.anything())
  })

  it('matches the range with `by`, and keeps the selection when its start is gone', async () => {
    document.body.innerHTML = ''
    const onUpdate = vi.fn()
    const values = ref<(number | string)[]>([0, 1, 2])
    const wrapper = mount(defineComponent({
      setup: () => () => h(ListboxRoot, { 'multiple': true, 'selectionBehavior': 'replace', 'by': (a: any, b: any) => Number(a) === Number(b), 'onUpdate:modelValue': onUpdate }, () =>
        h(ListboxContent, null, () => values.value.map((value, n) => h(ListboxItem, { key: n, value }, () => `Item ${n}`)))),
    }), { attachTo: document.body })
    await nextTick()
    const content = wrapper.find('[role=listbox]')
    await content.trigger('focus')
    await wrapper.findAll('[role=option]')[0].trigger('click')

    values.value = ['0', '1', '2']
    await nextTick()
    await content.trigger('keydown', { key: kbd.ARROW_DOWN, shiftKey: true })
    expect(onUpdate).toHaveBeenLastCalledWith(['0', '1'], expect.anything())

    onUpdate.mockClear()
    values.value = ['7', '8', '9']
    await nextTick()
    await content.trigger('keydown', { key: kbd.ARROW_DOWN, shiftKey: true })
    expect(onUpdate).not.toHaveBeenCalled()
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
          h(ListboxVirtualizer, { options, textContent: (option: any) => `Item ${option}` }, {
            default: ({ option }: any) => h(ListboxItem, { value: option }, () => `Item ${option}`),
          }))),
    }), { attachTo: document.body })
    await flush()
    const content = wrapper.find('[role=listbox]')
    await content.trigger('focus')
    await wrapper.find(`[data-index="${index}"]`).trigger('click')
    await content.trigger('keydown', { key, shiftKey: true })
    await flush()
    expect(onUpdate).toHaveBeenLastCalledWith([0, 1], expect.anything())
  })

  async function mountRange(props: Record<string, unknown>, isDisabled: (option: any) => boolean = () => false) {
    document.body.innerHTML = ''
    const onUpdate = vi.fn()
    const list = ref(props)
    const wrapper = mount(defineComponent({
      setup: () => () => h(ListboxRoot, { 'multiple': true, 'selectionBehavior': 'replace', 'by': (a: any, b: any) => Number(a) === Number(b), 'onUpdate:modelValue': onUpdate }, () =>
        h(ListboxContent, { style: 'height: 200px; overflow: auto' }, () =>
          h(ListboxVirtualizer as any, { textContent: (option: any) => `Item ${option}`, ...list.value }, {
            default: ({ option }: any) => h(ListboxItem, { value: option, disabled: isDisabled(option) }, () => `Item ${option}`),
          }))),
    }), { attachTo: document.body })
    await flush()
    const content = wrapper.find('[role=listbox]')
    await content.trigger('focus')
    const extend = async (key: string) => {
      await content.trigger('keydown', { key, shiftKey: true })
      await flush()
    }
    return { wrapper, onUpdate, list, extend }
  }

  it('leaves disabled options out of the range, also those that are not rendered', async () => {
    const many = Array.from({ length: 100 }, (_, i) => i)
    const { wrapper, onUpdate, extend } = await mountRange({ options: many }, option => option === 1 || option === 60)
    expect(wrapper.find('[data-index="60"]').exists()).toBe(false)
    await wrapper.find('[data-index="0"]').trigger('click')
    await extend(kbd.ARROW_DOWN)
    expect(onUpdate).toHaveBeenLastCalledWith([0, 2], expect.anything())
    await extend(kbd.END)
    expect(onUpdate).toHaveBeenLastCalledWith(many.filter(option => option !== 1 && option !== 60), expect.anything())
  })

  it('leaves out an option that a wrapper component disables', async () => {
    document.body.innerHTML = ''
    const onUpdate = vi.fn()
    const Item = defineComponent({
      props: ['option'],
      setup: (props: any) => () => h(ListboxItem, { value: props.option, disabled: props.option === 1 }, () => `Item ${props.option}`),
    })
    const wrapper = mount(defineComponent({
      setup: () => () => h(ListboxRoot, { 'multiple': true, 'selectionBehavior': 'replace', 'onUpdate:modelValue': onUpdate }, () =>
        h(ListboxContent, { style: 'height: 200px; overflow: auto' }, () =>
          h(ListboxVirtualizer, { options: [0, 1, 2], textContent: (option: any) => `Item ${option}` }, {
            default: ({ option }: any) => h(Item, { option }),
          }))),
    }), { attachTo: document.body })
    await flush()
    const content = wrapper.find('[role=listbox]')
    await content.trigger('focus')
    await wrapper.find('[data-index="0"]').trigger('click')
    await content.trigger('keydown', { key: kbd.END, shiftKey: true })
    expect(onUpdate).toHaveBeenLastCalledWith([0, 2], expect.anything())
  })

  it('leaves the options of a disabled group out of the range', async () => {
    const { wrapper, onUpdate, extend } = await mountRange({
      grouped: true,
      options: [{ label: 'A', options: [0, 1] }, { label: 'B', options: [2, 3], disabled: true }, { label: 'C', options: [4, 5] }],
    })
    await wrapper.find('[data-index="1"]').trigger('click')
    await extend(kbd.END)
    expect(onUpdate).toHaveBeenLastCalledWith([0, 1, 4, 5], expect.anything())
  })

  it('matches the range with `by`, and keeps the selection when its start is gone', async () => {
    const { wrapper, onUpdate, list, extend } = await mountRange({ options: [0, 1, 2] })
    await wrapper.find('[data-index="0"]').trigger('click')
    list.value = { options: ['0', '1', '2'] }
    await flush()
    await extend(kbd.ARROW_DOWN)
    expect(onUpdate).toHaveBeenLastCalledWith(['0', '1'], expect.anything())

    onUpdate.mockClear()
    list.value = { options: ['7', '8', '9'] }
    await flush()
    await extend(kbd.END)
    expect(onUpdate).not.toHaveBeenCalled()
  })
})
