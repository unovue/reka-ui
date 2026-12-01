import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, reactive, ref } from 'vue'
import { setGeneratedIds, usePartId } from './usePartId'

function setup() {
  const context = reactive({ contentId: 'generated' })
  setGeneratedIds(context, { contentId: 'generated' })
  const Part = defineComponent({
    props: { id: String },
    setup(props) {
      const id = usePartId(() => props.id, context, 'contentId')
      return () => h('div', { id: id.value })
    },
  })
  return { context, Part }
}

describe('usePartId', () => {
  it('releases a claimed slot when the part unmounts', async () => {
    const { context, Part } = setup()
    const shown = ref(true)
    const wrapper = mount(defineComponent(() => () => shown.value ? h(Part, { id: 'x' }) : null))
    expect(context.contentId).toBe('x')
    shown.value = false
    await nextTick()
    expect(context.contentId).toBe('generated')
    wrapper.unmount()
  })

  it('releases a slot claimed after mount, when the part unmounts', async () => {
    const { context, Part } = setup()
    const shown = ref(true)
    const id = ref<string>()
    const wrapper = mount(defineComponent(() => () => shown.value ? h(Part, { id: id.value }) : null))
    expect(context.contentId).toBe('generated')
    id.value = 'late'
    await nextTick()
    expect(context.contentId).toBe('late')
    shown.value = false
    await nextTick()
    expect(context.contentId).toBe('generated')
    wrapper.unmount()
  })

  it('hands the slot to the next claim still mounted', async () => {
    const { context, Part } = setup()
    const first = ref(true)
    const wrapper = mount(defineComponent(() => () => [first.value ? h(Part, { id: 'a' }) : null, h(Part, { id: 'b' })]))
    expect(context.contentId).toBe('a')
    first.value = false
    await nextTick()
    expect(context.contentId).toBe('b')
    wrapper.unmount()
    expect(context.contentId).toBe('generated')
  })

  it('unmounts a part without an id without errors', async () => {
    const { context, Part } = setup()
    const wrapper = mount(Part)
    expect(wrapper.attributes('id')).toBe('generated')
    expect(() => wrapper.unmount()).not.toThrow()
    expect(context.contentId).toBe('generated')
  })
})
