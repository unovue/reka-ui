import type { FlattenedItem } from '.'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { TreeItem, TreeRoot } from '.'

interface Node { id: string, children?: Node[] }

// Optimisation-pinning: selecting or expanding an item re-renders the items
// whose own state changed (and mounts new children), not every visible item.
function mountTree(items: Node[], rootProps: Record<string, unknown> = {}) {
  const renders = new Map<string, number>()
  // Each row is its own component, as a consumer's item component would be. A
  // re-render of the list (new `flattenItems`) reaches a row only through its
  // props, which stay equal for an existing row, so a row re-renders only when
  // the tree's state for that row changes.
  const Row = defineComponent({
    props: {
      id: { type: String, required: true },
      value: { type: Object as () => Node, required: true },
      level: { type: Number, required: true },
    },
    setup: props => () => h(TreeItem, { value: props.value, level: props.level }, () => {
      renders.set(props.id, (renders.get(props.id) ?? 0) + 1)
      return props.id
    }),
  })
  const wrapper = mount(defineComponent({
    setup: () => () => h(TreeRoot, { items, getKey: (n: Record<string, any>) => n.id, ...rootProps }, {
      default: ({ flattenItems }: { flattenItems: FlattenedItem<Node>[] }) =>
        flattenItems.map(item => h(Row, { key: item._id, id: item._id, value: item.value, level: item.level })),
    }),
  }), { attachTo: document.body })
  return { wrapper, renders, rendered: () => [...renders].flatMap(([id, n]) => n ? [id] : []) }
}

describe('tree render counts', () => {
  it('re-renders only the old and the new item on a selection change', async () => {
    const items = Array.from({ length: 20 }, (_: unknown, i: number) => ({ id: `n-${i}` }))
    const { wrapper, renders, rendered } = mountTree(items, { defaultValue: items[2] })
    await nextTick()
    renders.clear()

    await wrapper.findAll('[role=treeitem]')[11].trigger('click')
    await nextTick()
    expect(wrapper.find('[aria-selected=true]').text()).toBe('n-11')
    expect(rendered()).toEqual(['n-2', 'n-11'])
    wrapper.unmount()
  })

  it('re-renders only the toggled item and mounts its children on expand', async () => {
    const items: Node[] = Array.from({ length: 20 }, (_: unknown, i: number) => ({
      id: `n-${i}`,
      children: i === 11 ? [{ id: 'n-11-a' }, { id: 'n-11-b' }] : undefined,
    }))
    const { wrapper, renders, rendered } = mountTree(items)
    await nextTick()
    renders.clear()

    await wrapper.findAll('[role=treeitem]')[11].trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    expect(wrapper.findAll('[role=treeitem]').map(i => i.text())).toContain('n-11-a')
    expect(rendered().sort()).toEqual(['n-11', 'n-11-a', 'n-11-b'])
    wrapper.unmount()
  })
})
