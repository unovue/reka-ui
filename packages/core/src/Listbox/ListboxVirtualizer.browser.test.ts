import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref, shallowRef } from 'vue'
import { ListboxContent, ListboxItem, ListboxRoot, ListboxVirtualizer } from '.'

const ROW_HEIGHT = 28
const options = Array.from({ length: 420 }, (_, index) => `Option ${index}`)

function mountListbox(
  initial: string[],
  onLoadMore?: (chunkSize: number) => void,
  hasMore = false,
  infiniteScroll = false,
  onInfiniteScroll?: () => void,
  loadMoreChunkSize = 25,
  estimateSize: number | ((index: number) => number) = ROW_HEIGHT,
) {
  const shown = shallowRef(initial)
  const selected = ref<string>()
  const canLoadMore = ref(hasMore)
  const Fixture = defineComponent({
    setup() {
      return () => h(ListboxRoot, {
        'modelValue': selected.value,
        'onUpdate:modelValue': (value: string) => { selected.value = value },
      }, () => h(ListboxContent, {
        'data-testid': 'content',
        'style': { height: '280px', overflow: 'auto' },
      }, () => h(ListboxVirtualizer, { options: shown.value, estimateSize, hasMore: canLoadMore.value, infiniteScroll, loadMoreChunkSize, onLoadMore, onInfiniteScroll }, {
        default: ({ option }: { option: string }) => h(ListboxItem, { value: option, style: { height: `${ROW_HEIGHT}px` } }, () => option),
        loading: () => h('div', { 'data-testid': 'loading-row', 'style': { height: `${ROW_HEIGHT}px` } }, 'Loading more...'),
      })))
    },
  })
  mount(Fixture, { attachTo: document.body })
  return { shown, selected, canLoadMore }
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
  it('updates the loading slot when its state changes without changing the options', async () => {
    const loading = ref(true)
    const wrapper = mount(defineComponent({
      setup: () => () => h(ListboxRoot, {}, () => h(ListboxContent, {
        style: 'height: 280px; overflow: auto;',
      }, () => h(ListboxVirtualizer, {
        options: options.slice(0, 10),
        hasMore: true,
        estimateSize: ROW_HEIGHT,
      }, {
        default: ({ option }: { option: string }) => h(ListboxItem, { value: option }, () => option),
        loading: () => loading.value
          ? h('div', { 'data-testid': 'loading' }, 'Loading...')
          : h('button', { 'data-testid': 'retry' }, 'Retry'),
      }))),
    }), { attachTo: document.body })

    await expect.poll(() => document.querySelector('[data-testid="loading"]')).not.toBeNull()
    loading.value = false
    await expect.poll(() => document.querySelector('[data-testid="retry"]')).not.toBeNull()
    wrapper.unmount()
  })

  it('does not load another chunk by default', async () => {
    const events: string[] = []
    mountListbox(
      options,
      () => events.push('load-more'),
      false,
      false,
      () => events.push('infinite-scroll'),
    )
    await expect.poll(() => renderedIndexes().length).toBeGreaterThan(0)

    content().scrollTop = content().scrollHeight
    await settle()

    expect(events).toEqual([])
    expect(content().querySelector('[data-testid="loading-row"]')).toBeNull()
  })

  it('loads successive bounded chunks without enabling infiniteScroll', async () => {
    const loadedCounts: number[] = []
    let currentCount = 100
    const { shown } = mountListbox(
      options.slice(0, currentCount),
      () => loadedCounts.push(currentCount),
      true,
      false,
      undefined,
      25,
      (index) => {
        expect(index).toBeLessThan(currentCount)
        return ROW_HEIGHT
      },
    )
    await expect.poll(() => renderedIndexes().length).toBeGreaterThan(0)

    content().scrollTop = content().scrollHeight
    await expect.poll(() => loadedCounts).toEqual([100])

    currentCount = 200
    shown.value = options.slice(0, currentCount)
    await settle()
    content().scrollTop = content().scrollHeight
    await expect.poll(() => loadedCounts).toEqual([100, 200])

    expect(loadedCounts).toEqual([100, 200])
  })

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

  it('keeps infinite-scroll and load-more independent when both are enabled', async () => {
    const loadedCounts: number[] = []
    const infiniteCounts: number[] = []
    let currentCount = 100
    const { shown, canLoadMore } = mountListbox(
      options.slice(0, currentCount),
      () => loadedCounts.push(currentCount),
      true,
      true,
      () => infiniteCounts.push(currentCount),
    )

    await settle()
    expect(loadedCounts).toEqual([])
    expect(infiniteCounts).toEqual([])

    content().scrollTop = content().scrollHeight
    await expect.poll(() => loadedCounts).toEqual([100])
    await expect.poll(() => infiniteCounts).toEqual([100])
    await expect.poll(() => content().querySelector('[data-testid="loading-row"]')).not.toBeNull()
    await settle()
    expect(loadedCounts).toEqual([100])

    currentCount = 200
    shown.value = options.slice(0, currentCount)
    await settle()
    expect(loadedCounts).toEqual([100])

    content().scrollTop = content().scrollHeight
    await expect.poll(() => loadedCounts).toEqual([100, 200])
    await expect.poll(() => infiniteCounts).toEqual([100, 200])
    canLoadMore.value = false
    await settle()
    expect(content().querySelector('[data-testid="loading-row"]')).toBeNull()
  })

  it('emits successive infiniteScroll events without a chunk-size limit or loader row', async () => {
    const requestedCounts: number[] = []
    let currentCount = 100
    const { shown } = mountListbox(options.slice(0, currentCount), undefined, false, true, () => requestedCounts.push(currentCount))

    await settle()
    content().scrollTop = content().scrollHeight
    await expect.poll(() => requestedCounts).toEqual([100])
    expect(content().querySelector('[data-testid="loading-row"]')).toBeNull()

    currentCount = 200
    shown.value = options.slice(0, currentCount)
    await settle()
    content().scrollTop = content().scrollHeight
    await expect.poll(() => requestedCounts).toEqual([100, 200])
  })

  it('emits again when the load-more and infinite-scroll markers re-enter the rendered range', async () => {
    const loadedCounts: number[] = []
    const infiniteCounts: number[] = []
    mountListbox(
      options.slice(0, 100),
      () => loadedCounts.push(100),
      true,
      true,
      () => infiniteCounts.push(100),
    )

    content().scrollTop = content().scrollHeight
    await expect.poll(() => loadedCounts).toEqual([100])
    await expect.poll(() => infiniteCounts).toEqual([100])

    content().scrollTop = 0
    await expect.poll(() => renderedIndexes()).not.toContain(99)
    await expect.poll(() => content().querySelector('[data-testid="loading-row"]')).toBeNull()

    content().scrollTop = content().scrollHeight
    await expect.poll(() => loadedCounts).toEqual([100, 100])
    await expect.poll(() => infiniteCounts).toEqual([100, 100])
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
