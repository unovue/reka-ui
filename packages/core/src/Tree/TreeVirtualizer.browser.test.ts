import type { FlattenedItem } from './TreeRoot.vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref, shallowRef } from 'vue'
import { TreeItem, TreeRoot, TreeVirtualizer } from '.'

const ROW_HEIGHT = 32
type Item = { id: string, label: string, children?: Item[] }

const allItems: Item[] = Array.from({ length: 100 }, (_, index) => ({
  id: `folder-${index}`,
  label: `Folder ${index}`,
  children: Array.from({ length: 10 }, (_, childIndex) => ({
    id: `folder-${index}-item-${childIndex}`,
    label: `Item ${index}.${childIndex}`,
  })),
}))

async function settle() {
  await nextTick()
  await new Promise(resolve => requestAnimationFrame(resolve))
  await nextTick()
}

function getTree() {
  return document.querySelector<HTMLElement>('[role="tree"]')!
}

function renderedIndexes() {
  return Array.from(
    document.querySelectorAll<HTMLElement>('[data-reka-virtualizer] > [data-index]'),
    item => Number(item.dataset.index),
  )
}

describe('given a virtualized Tree, in a real browser', () => {
  it('updates the loading slot when its state changes without changing the tree items', async () => {
    const loading = ref(true)
    const wrapper = mount(defineComponent({
      setup: () => () => h(TreeRoot, {
        items: allItems.slice(0, 2),
        getKey: (item: Item) => item.id,
        style: 'height: 100px; overflow: auto; list-style: none; margin: 0; padding: 0;',
      }, () => h(TreeVirtualizer, {
        hasMore: true,
        estimateSize: ROW_HEIGHT,
      }, {
        default: ({ item }: { item: FlattenedItem<Item> }) => h(
          TreeItem,
          { ...item.bind, style: `height: ${ROW_HEIGHT}px;` },
          () => item.value.label,
        ),
        loading: () => loading.value
          ? h('div', { 'data-testid': 'loading' }, 'Loading...')
          : h('button', { 'data-testid': 'retry' }, 'Retry'),
      })),
    }), { attachTo: document.body })

    await expect.poll(() => document.querySelector('[data-testid="loading"]')).not.toBeNull()
    loading.value = false
    await expect.poll(() => document.querySelector('[data-testid="retry"]')).not.toBeNull()
    wrapper.unmount()
  })

  it('does not load another chunk by default', async () => {
    const events: string[] = []
    const wrapper = mount(defineComponent({
      setup: () => () => h(TreeRoot, {
        items: allItems,
        getKey: (item: Item) => item.id,
        style: 'height: 100px; overflow: auto; list-style: none; margin: 0; padding: 0;',
      }, () => h(TreeVirtualizer, {
        estimateSize: ROW_HEIGHT,
        onLoadMore: () => events.push('load-more'),
        onInfiniteScroll: () => events.push('infinite-scroll'),
      }, {
        default: ({ item }: { item: FlattenedItem<Item> }) => h(
          TreeItem,
          { ...item.bind, style: `height: ${ROW_HEIGHT}px;` },
          () => item.value.label,
        ),
      })),
    }), { attachTo: document.body })

    await expect.poll(() => renderedIndexes().length).toBeGreaterThan(0)
    getTree().scrollTop = getTree().scrollHeight
    await settle()

    expect(events).toEqual([])
    expect(document.querySelector('[data-testid="loading-row"]')).toBeNull()
    wrapper.unmount()
  })

  it('emits infiniteScroll again after more items are appended, without a chunk-size limit', async () => {
    const finalItems = allItems.slice(0, 75)
    const shown = shallowRef<Item[]>(finalItems.slice(0, 25))
    const requestedCounts: number[] = []
    let currentCount = shown.value.length

    const wrapper = mount(defineComponent({
      setup: () => () => h(TreeRoot, {
        items: shown.value,
        getKey: (item: Item) => item.id,
        style: 'height: 100px; overflow: auto; list-style: none; margin: 0; padding: 0;',
      }, () => h(TreeVirtualizer, {
        infiniteScroll: true,
        estimateSize: ROW_HEIGHT,
        onInfiniteScroll: () => requestedCounts.push(currentCount),
      }, {
        default: ({ item }: { item: FlattenedItem<Item> }) => h(
          TreeItem,
          { ...item.bind, style: `height: ${ROW_HEIGHT}px;` },
          () => item.value.label,
        ),
      })),
    }), { attachTo: document.body })

    await expect.poll(() => renderedIndexes().length).toBeGreaterThan(0)
    getTree().scrollTop = getTree().scrollHeight
    await expect.poll(() => requestedCounts).toEqual([25])
    await settle()

    getTree().scrollTop = 0
    await expect.poll(() => renderedIndexes()).not.toContain(24)
    getTree().scrollTop = getTree().scrollHeight
    await expect.poll(() => requestedCounts).toEqual([25, 25])

    currentCount = finalItems.length
    shown.value = finalItems
    await settle()
    getTree().scrollTop = getTree().scrollHeight
    await expect.poll(() => requestedCounts).toEqual([25, 25, 75])
    expect(document.querySelector('[data-testid="loading-row"]')).toBeNull()
    wrapper.unmount()
  })

  it('emits bounded loadMore chunks repeatedly without enabling infiniteScroll', async () => {
    const shown = shallowRef<Item[]>(allItems.slice(0, 50))
    const loadedChunks: number[] = []
    const hasMore = ref(true)
    function loadMore(chunkSize: number) {
      loadedChunks.push(chunkSize)
      const nextLength = Math.min(shown.value.length + chunkSize, allItems.length)
      shown.value = allItems.slice(0, nextLength)
      hasMore.value = nextLength < allItems.length
    }

    const wrapper = mount(defineComponent({
      setup: () => () => h(TreeRoot, {
        items: shown.value,
        getKey: (item: Item) => item.id,
        style: 'height: 100px; overflow: auto; list-style: none; margin: 0; padding: 0;',
      }, () => h(TreeVirtualizer, {
        hasMore: hasMore.value,
        loadMoreChunkSize: 25,
        estimateSize: (index: number) => {
          expect(index).toBeLessThan(shown.value.length)
          return ROW_HEIGHT
        },
        onLoadMore: loadMore,
      }, {
        default: ({ item }: { item: FlattenedItem<Item> }) => h(
          TreeItem,
          { ...item.bind, style: `height: ${ROW_HEIGHT}px;` },
          () => item.value.label,
        ),
        loading: () => h('div', { 'data-testid': 'loading-row', 'style': `height: ${ROW_HEIGHT}px;` }, 'Loading more...'),
      })),
    }), { attachTo: document.body })

    await expect.poll(() => renderedIndexes().length).toBeGreaterThan(0)

    await userEvent.wheel(getTree(), { delta: { y: 200 }, times: 10 })
    await expect.poll(() => loadedChunks.length).toBeGreaterThanOrEqual(1)
    await expect.poll(() => shown.value.length).toBeGreaterThanOrEqual(75)
    await settle()

    getTree().scrollTop = getTree().scrollHeight
    await expect.poll(() => loadedChunks).toEqual([25, 25])
    await expect.poll(() => shown.value.length).toBe(allItems.length)
    await settle()
    expect(loadedChunks).toEqual([25, 25])
    expect(hasMore.value).toBe(false)
    expect(document.querySelector('[data-testid="loading-row"]')).toBeNull()

    getTree().scrollTop = getTree().scrollHeight
    await settle()
    expect(loadedChunks).toEqual([25, 25])
    wrapper.unmount()
  })

  it('keeps its position when another chunk loads on scroll', async () => {
    const shown = shallowRef<Item[]>(allItems.slice(0, 25))
    const hasMore = ref(true)
    function loadMore(chunkSize: number) {
      shown.value = allItems.slice(0, shown.value.length + chunkSize)
      hasMore.value = false
    }

    const wrapper = mount(defineComponent({
      setup: () => () => h('div', { style: 'display: flex; flex-direction: column; align-items: center; width: 100%;' }, [
        h(TreeRoot, {
          items: shown.value,
          getKey: (item: Item) => item.id,
          style: 'width: 256px; height: 100px; overflow: auto; overflow-x: hidden; list-style: none; margin: 0; padding: 0;',
        }, () => h(TreeVirtualizer, {
          estimateSize: ROW_HEIGHT,
          overscan: 2,
          hasMore: hasMore.value,
          loadMoreChunkSize: 25,
          onLoadMore: loadMore,
        }, {
          default: ({ item }: { item: FlattenedItem<Item> }) => h(
            TreeItem,
            { ...item.bind, style: `height: ${ROW_HEIGHT}px; width: 100%;` },
            () => item.value.label,
          ),
          loading: () => h('div', { 'data-testid': 'loading-row', 'style': `height: ${ROW_HEIGHT}px;` }, 'Loading more...'),
        })),
      ]),
    }), { attachTo: document.body })

    const tree = getTree()
    const initialLeft = tree.getBoundingClientRect().left
    const initialWidth = tree.getBoundingClientRect().width
    await expect.poll(() => renderedIndexes().length).toBeGreaterThan(0)
    await userEvent.wheel(tree, { delta: { y: 200 }, times: 5 })

    await expect.poll(() => shown.value.length).toBe(50)
    await settle()
    expect(tree.getBoundingClientRect().left).toBeCloseTo(initialLeft, 0)
    expect(tree.getBoundingClientRect().width).toBe(initialWidth)
    expect(document.querySelector('[data-testid="loading-row"]')).toBeNull()
    wrapper.unmount()
  })
})
