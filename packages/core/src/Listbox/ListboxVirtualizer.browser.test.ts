import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref, shallowRef } from 'vue'
import { ListboxContent, ListboxItem, ListboxRoot, ListboxVirtualizer } from '.'

const ROW_HEIGHT = 28
const options = Array.from({ length: 420 }, (_, index) => `Option ${index}`)

function mountListbox(initial: string[]) {
  const shown = shallowRef(initial)
  const selected = ref<string>()
  const Fixture = defineComponent({
    setup() {
      return () => h(ListboxRoot, {
        'modelValue': selected.value,
        'onUpdate:modelValue': (value: unknown) => { selected.value = value as string },
      }, () => h(ListboxContent, {
        'data-testid': 'content',
        'style': { height: '280px', overflow: 'auto' },
      }, () => h(ListboxVirtualizer, { options: shown.value, estimateSize: ROW_HEIGHT }, {
        default: ({ option }: { option: string }) => h(ListboxItem, { value: option, style: { height: `${ROW_HEIGHT}px` } }, () => option),
      })))
    },
  })
  mount(Fixture, { attachTo: document.body })
  return { shown, selected }
}

async function settle() {
  await nextTick()
  await new Promise(resolve => requestAnimationFrame(resolve))
  await nextTick()
}

const content = () => document.querySelector<HTMLElement>('[data-testid="content"]')!
const renderedIndexes = () => Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'), option => Number(option.dataset.index))

// The highlighted row is the one that has the focus and the tab stop.
function highlight() {
  return {
    highlighted: Array.from(document.querySelectorAll('[data-highlighted]'), option => option.textContent),
    focused: document.activeElement?.getAttribute('role') === 'option' ? document.activeElement.textContent : null,
    tabStop: Array.from(document.querySelectorAll('[role="option"][tabindex="0"]'), option => option.textContent),
  }
}

async function highlightWithArrowDown(text: string, presses: number) {
  // The first option has the tab stop once the list is mounted. A click would select it.
  await expect.poll(() => highlight().tabStop).toEqual(['Option 0'])
  await userEvent.tab()
  await userEvent.keyboard('{ArrowDown}'.repeat(presses))
  await expect.poll(() => highlight().focused).toBe(text)
}

const on = (text: string) => ({ highlighted: [text], focused: text, tabStop: [text] })

describe('given a virtualized Listbox whose options change, in a real browser', () => {
  it('keeps the highlight and the focus on its option when options before it are removed', async () => {
    const { shown, selected } = mountListbox(['Option 0', 'B', 'C'])
    await highlightWithArrowDown('B', 1)

    shown.value = ['B', 'C']
    await settle()
    expect(highlight()).toEqual(on('B'))

    shown.value = ['B']
    await settle()
    expect(highlight()).toEqual(on('B'))

    await userEvent.keyboard('{Enter}')
    expect(selected.value).toBe('B')
  })

  it('keeps the highlight and the focus on its option when an option is inserted before it', async () => {
    const { shown, selected } = mountListbox(options)
    await highlightWithArrowDown('Option 5', 5)

    shown.value = ['New', ...options]
    await settle()
    expect(highlight()).toEqual(on('Option 5'))

    await userEvent.keyboard('{Enter}')
    expect(selected.value).toBe('Option 5')
  })

  it('keeps the highlight and the focus on its option, without scrolling, when the list is sorted the other way', async () => {
    const { shown, selected } = mountListbox(options)
    await highlightWithArrowDown('Option 5', 5)

    shown.value = options.toReversed()
    await settle()
    expect(renderedIndexes()).not.toContain(200)
    expect(highlight()).toEqual(on('Option 5'))
    expect(content().scrollTop).toBe(0)

    await userEvent.keyboard('{Enter}')
    expect(selected.value).toBe('Option 5')
  })

  it('moves on from the new position of the highlighted option', async () => {
    const { shown } = mountListbox(options)
    await highlightWithArrowDown('Option 5', 5)

    shown.value = options.slice(3)
    await settle()
    await userEvent.keyboard('{ArrowDown}')
    await expect.poll(() => highlight()).toEqual(on('Option 6'))
  })

  it('releases the highlight when its option is removed', async () => {
    const { shown, selected } = mountListbox(options)
    await highlightWithArrowDown('Option 5', 5)

    shown.value = options.filter(option => option !== 'Option 5')
    await settle()
    expect(highlight().highlighted).toEqual([])
    expect(highlight().tabStop).toEqual([])

    await userEvent.keyboard('{Enter}')
    expect(selected.value).toBeUndefined()
  })

  it.each([
    { order: 'before', focusFirst: true },
    { order: 'after', focusFirst: false },
  ])('does not restore the highlight when the focus leaves the list $order the options change, in the same tick', async ({ focusFirst }) => {
    const outside = document.createElement('button')
    try {
      const { shown } = mountListbox(options)
      document.body.append(outside)
      await highlightWithArrowDown('Option 5', 5)

      if (focusFirst)
        outside.focus()
      shown.value = options.slice(3)
      if (!focusFirst)
        outside.focus()
      await settle()

      expect(document.activeElement).toBe(outside)
      expect(highlight()).toEqual({ highlighted: [], focused: null, tabStop: [] })
    }
    finally {
      outside.remove()
    }
  })

  it('keeps the highlight on its option when the options are replaced while its row is out of view', async () => {
    const { shown, selected } = mountListbox(options)
    await highlightWithArrowDown('Option 5', 5)
    content().scrollTop = 5000
    await expect.poll(renderedIndexes).toContain(190)
    expect(highlight()).toEqual(on('Option 5'))

    shown.value = options.slice(3)
    await settle()
    expect(highlight()).toEqual(on('Option 5'))

    await userEvent.keyboard('{Enter}')
    expect(selected.value).toBe('Option 5')
  })
})

describe('a horizontal virtualized Listbox', () => {
  it.each(['ltr', 'rtl'] as const)('lays out and scrolls options in %s order', async (dir) => {
    const itemWidth = 60
    mount(() => h(ListboxRoot, { orientation: 'horizontal', dir }, () =>
      h(ListboxContent, {
        'data-testid': 'content',
        'style': { width: '240px', height: '60px', overflow: 'auto', paddingInline: '12px' },
      }, () => h(ListboxVirtualizer, { options, estimateSize: itemWidth }, {
        default: ({ option }: { option: string }) => h(ListboxItem, {
          value: option,
          style: { width: `${itemWidth}px` },
        }, () => option),
      }))), { attachTo: document.body })

    await expect.poll(() => highlight().tabStop).toEqual(['Option 0'])
    const viewport = content()
    const rect = (index: number) => viewport.querySelector<HTMLElement>(`[data-index="${index}"]`)!.getBoundingClientRect()
    expect(rect(1).left - rect(0).left).toBe(dir === 'rtl' ? -itemWidth : itemWidth)
    expect(rect(1).top).toBe(rect(0).top)
    expect(viewport.scrollWidth).toBeGreaterThanOrEqual(options.length * itemWidth)
    expect(viewport.scrollHeight).toBe(viewport.clientHeight)

    await userEvent.tab()
    await userEvent.keyboard('{End}')
    await expect.poll(() => highlight().focused).toBe(options.at(-1))
    const last = rect(options.length - 1)
    const bounds = viewport.getBoundingClientRect()
    expect(last.left).toBeGreaterThanOrEqual(bounds.left)
    expect(last.right).toBeLessThanOrEqual(bounds.right)
  })
})

describe('given a virtualized Listbox with a border and a selected option below the view, in a real browser', () => {
  it.each([
    { orientation: 'vertical', index: 50 },
    { orientation: 'vertical', index: 419 },
    { orientation: 'horizontal', index: 50 },
    { orientation: 'horizontal', index: 419 },
    { orientation: 'horizontal', index: 50, dir: 'rtl' },
    { orientation: 'horizontal', index: 419, dir: 'rtl' },
  ] as const)('shows the whole option $index of a $orientation list', async ({ orientation, index, ...props }) => {
    const horizontal = orientation === 'horizontal'
    const size = horizontal ? { width: '100px', height: '30px' } : { height: `${ROW_HEIGHT}px` }
    mount(defineComponent({
      setup() {
        return () => h(ListboxRoot, { modelValue: `Option ${index}`, orientation, ...props }, () => h(ListboxContent, {
          'data-testid': 'content',
          'style': { boxSizing: 'border-box', width: '300px', height: '200px', overflow: 'auto', border: '10px solid', padding: '4px' },
        }, () => h(ListboxVirtualizer, { options, estimateSize: horizontal ? 100 : ROW_HEIGHT }, {
          default: ({ option }: { option: string }) => h(ListboxItem, { value: option, style: size }, () => option),
        })))
      },
    }), { attachTo: document.body })
    const row = () => document.querySelector<HTMLElement>('[role="option"][data-state="checked"]')
    await expect.poll(row).toBeTruthy()
    await settle()

    const bounds = content().getBoundingClientRect()
    const rect = row()!.getBoundingClientRect()
    const [start, end, viewStart, viewEnd] = horizontal
      ? [rect.left, rect.right, bounds.left + 10, bounds.left + 10 + content().clientWidth]
      : [rect.top, rect.bottom, bounds.top + 10, bounds.top + 10 + content().clientHeight]
    expect(start).toBeGreaterThanOrEqual(viewStart)
    expect(end).toBeLessThanOrEqual(viewEnd)
  })

  it('shows the selected option when the options change right after mount', async () => {
    const current = ref(options)
    const wrapper = mount(defineComponent({
      setup() {
        return () => h(ListboxRoot, { modelValue: 'Option 50' }, () => h(ListboxContent, {
          'data-testid': 'content',
          'style': { width: '300px', height: '200px', overflow: 'auto' },
        }, () => h(ListboxVirtualizer, { options: current.value, estimateSize: ROW_HEIGHT }, {
          default: ({ option }: { option: string }) => h(ListboxItem, { value: option, style: { height: `${ROW_HEIGHT}px` } }, () => option),
        })))
      },
    }), { attachTo: document.body })
    await nextTick()
    current.value = options.slice(8)
    const row = () => document.querySelector<HTMLElement>('[role="option"][data-state="checked"]')
    await expect.poll(row).toBeTruthy()
    await settle()

    const rect = row()!.getBoundingClientRect()
    const bounds = content().getBoundingClientRect()
    expect(rect.top).toBeGreaterThanOrEqual(bounds.top)
    expect(rect.bottom).toBeLessThanOrEqual(bounds.bottom)
    wrapper.unmount()
  })

  it('shows the first of several selected options, not the first one in the list', async () => {
    const wrapper = mount(defineComponent({
      setup() {
        return () => h(ListboxRoot, { modelValue: ['Option 50', 'Option 43'], multiple: true }, () => h(ListboxContent, {
          'data-testid': 'content',
          'style': { width: '300px', height: '200px', overflow: 'auto' },
        }, () => h(ListboxVirtualizer, { options, estimateSize: ROW_HEIGHT }, {
          default: ({ option }: { option: string }) => h(ListboxItem, { value: option, style: { height: `${ROW_HEIGHT}px` } }, () => option),
        })))
      },
    }), { attachTo: document.body })
    const checked = () => [...document.querySelectorAll<HTMLElement>('[role="option"][data-state="checked"]')]
    await expect.poll(() => checked().length).toBe(2)
    await settle()

    const row = checked().find(el => el.textContent === 'Option 50')!.getBoundingClientRect()
    const bounds = content().getBoundingClientRect()
    expect(row.top).toBeGreaterThanOrEqual(bounds.top)
    expect(row.bottom).toBeLessThanOrEqual(bounds.bottom)
    wrapper.unmount()
  })

  it('shows the whole option above a horizontal scrollbar, and leaves the page where it is', async () => {
    // Playwright hides the scrollbars in headless mode, so take their 15px off the visible height here.
    const { get } = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight')!
    const clientHeight = vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) {
      return get!.call(this) - (this === content() ? 15 : 0)
    })
    const wrapper = mount(defineComponent({
      setup() {
        return () => h('div', { style: { paddingTop: '3000px' } }, h(ListboxRoot, { modelValue: 'Option 50' }, () => h(ListboxContent, {
          'data-testid': 'content',
          'style': { width: '300px', height: '200px', overflow: 'auto' },
        }, () => h(ListboxVirtualizer, { options, estimateSize: ROW_HEIGHT }, {
          default: ({ option }: { option: string }) => h(ListboxItem, { value: option, style: { width: '600px', height: `${ROW_HEIGHT}px` } }, () => option),
        }))))
      },
    }), { attachTo: document.body })
    const row = () => document.querySelector<HTMLElement>('[role="option"][data-state="checked"]')
    await expect.poll(row).toBeTruthy()
    await settle()

    expect(row()!.getBoundingClientRect().bottom).toBeLessThanOrEqual(content().getBoundingClientRect().top + content().clientHeight)
    expect(window.scrollY).toBe(0)
    wrapper.unmount()
    clientHeight.mockRestore()
  })
})

describe('given a virtualized multiple Listbox with disabled options, in a real browser', () => {
  it('leaves disabled options out of select-all, rendered or not', async () => {
    const disabled = new Set(['Option 1', 'Option 400'])
    const selected = ref<string[]>([])
    mount(defineComponent({
      setup: () => () => h(ListboxRoot, {
        'multiple': true,
        'modelValue': selected.value,
        'onUpdate:modelValue': (value: unknown) => { selected.value = value as string[] },
      }, () => h(ListboxContent, {
        'data-testid': 'content',
        'style': { height: '280px', overflow: 'auto' },
      }, () => h(ListboxVirtualizer, { options, estimateSize: ROW_HEIGHT }, {
        default: ({ option }: { option: string }) => h(ListboxItem, { value: option, disabled: disabled.has(option), style: { height: `${ROW_HEIGHT}px` } }, () => option),
      }))),
    }), { attachTo: document.body })
    await expect.poll(() => highlight().tabStop).toEqual(['Option 0'])
    expect(renderedIndexes()).not.toContain(400)
    await userEvent.tab()
    await userEvent.keyboard('{Control>}a{/Control}')

    await expect.poll(() => selected.value.length).toBe(options.length - disabled.size)
    expect(selected.value).not.toContain('Option 1')
    expect(selected.value).not.toContain('Option 400')
  })
})
