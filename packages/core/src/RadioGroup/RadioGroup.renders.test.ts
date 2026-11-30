import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { RadioGroupItem, RadioGroupRoot } from '.'

// Optimisation-pinning: a selection change re-renders the item that was
// unchecked and the item that was checked, not every item of the group.
describe('radio group render counts', () => {
  it('re-renders only the old and the new item on a selection change', async () => {
    const count = 20
    const renders: number[] = Array.from<number>({ length: count }).fill(0)
    // The items live in their own component, so a re-render of the root's slot
    // (it passes `modelValue` as a slot prop) does not reach them through their parent.
    const Items = defineComponent({
      setup: () => () => Array.from({ length: count }, (_: unknown, i: number) =>
        h(RadioGroupItem, { key: i, value: `r-${i}` }, () => {
          renders[i]++
          return `Radio ${i}`
        })),
    })
    const wrapper = mount(defineComponent({
      setup: () => () => h(RadioGroupRoot, { defaultValue: 'r-2' }, () => h(Items)),
    }), { attachTo: document.body })
    await nextTick()
    renders.fill(0)

    await wrapper.findAll('[role=radio]')[11].trigger('click')
    await nextTick()
    expect(wrapper.find('[aria-checked=true]').text()).toBe('Radio 11')
    expect(renders.flatMap((n, i) => n ? [i] : [])).toEqual([2, 11])
    wrapper.unmount()
  })
})
