import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { TagsInputInput, TagsInputItem, TagsInputRoot } from '.'

// Optimisation-pinning: moving the tag selection with the keyboard re-renders
// the tag that was left and the tag that was entered, not every tag.
describe('tags input render counts', () => {
  it('re-renders only the old and the new tag on a selection move', async () => {
    const count = 20
    const values = Array.from({ length: count }, (_: unknown, i: number) => `tag-${i}`)
    const renders: number[] = Array.from<number>({ length: count }).fill(0)
    // The tags live in their own component, so a re-render of the root's slot
    // (it passes `modelValue` as a slot prop) does not reach them through their parent.
    const Items = defineComponent({
      setup: () => () => values.map((value, i) =>
        h(TagsInputItem, { key: value, value }, () => {
          renders[i]++
          return value
        })),
    })
    const wrapper = mount(defineComponent({
      setup: () => () => h(TagsInputRoot, { defaultValue: values }, () => [h(Items), h(TagsInputInput)]),
    }), { attachTo: document.body })
    await nextTick()

    const input = wrapper.find('input')
    ;(input.element as HTMLInputElement).focus()
    // The first ArrowLeft from an empty input selects the last tag.
    await input.trigger('keydown', { key: 'ArrowLeft' })
    await nextTick()
    expect(wrapper.find('[aria-current=true]').text()).toBe('tag-19')
    renders.fill(0)

    await input.trigger('keydown', { key: 'ArrowLeft' })
    await nextTick()
    expect(wrapper.find('[aria-current=true]').text()).toBe('tag-18')
    expect(renders.flatMap((n, i) => n ? [i] : [])).toEqual([18, 19])
    wrapper.unmount()
  })
})
