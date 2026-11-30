import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { ToggleGroupItem, ToggleGroupRoot } from '.'

// Optimisation-pinning: a press re-renders only the items whose pressed state
// changed, not every item of the group.
function mountGroup(rootProps: Record<string, unknown>) {
  const count = 20
  const renders: number[] = Array.from<number>({ length: count }).fill(0)
  // The items live in their own component, so a re-render of the root's slot
  // (it passes `modelValue` as a slot prop) does not reach them through their parent.
  const Items = defineComponent({
    setup: () => () => Array.from({ length: count }, (_: unknown, i: number) =>
      h(ToggleGroupItem, { key: i, value: `t-${i}` }, () => {
        renders[i]++
        return `Toggle ${i}`
      })),
  })
  const wrapper = mount(defineComponent({
    setup: () => () => h(ToggleGroupRoot, rootProps, () => h(Items)),
  }), { attachTo: document.body })
  return { wrapper, renders }
}

describe('toggle group render counts', () => {
  it('re-renders only the old and the new item on a single selection change', async () => {
    const { wrapper, renders } = mountGroup({ type: 'single', defaultValue: 't-2' })
    await nextTick()
    renders.fill(0)

    await wrapper.findAll('[aria-pressed]')[11].trigger('click')
    await nextTick()
    expect(wrapper.findAll('[aria-pressed=true]').map(b => b.text())).toEqual(['Toggle 11'])
    expect(renders.flatMap((n, i) => n ? [i] : [])).toEqual([2, 11])
    wrapper.unmount()
  })

  it('re-renders only the pressed item when adding to a multiple selection', async () => {
    const { wrapper, renders } = mountGroup({ type: 'multiple', defaultValue: ['t-2'] })
    await nextTick()
    renders.fill(0)

    await wrapper.findAll('[aria-pressed]')[11].trigger('click')
    await nextTick()
    expect(wrapper.findAll('[aria-pressed=true]').map(b => b.text())).toEqual(['Toggle 2', 'Toggle 11'])
    expect(renders.flatMap((n, i) => n ? [i] : [])).toEqual([11])
    wrapper.unmount()
  })
})
