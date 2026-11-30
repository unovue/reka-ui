import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { ListboxContent, ListboxItem, ListboxRoot } from '.'

describe('listboxItem attributes', () => {
  it('render consumer attributes added, changed and removed after mount', async () => {
    const attrs = ref<Record<string, string>>({})
    const wrapper = mount(defineComponent({
      components: { ListboxContent, ListboxItem, ListboxRoot },
      setup: () => ({ attrs }),
      template: `<ListboxRoot><ListboxContent>
        <ListboxItem value="a" v-bind="attrs">A</ListboxItem>
      </ListboxContent></ListboxRoot>`,
    }), { attachTo: document.body })
    await nextTick()
    const item = () => document.querySelector('[role="option"]')!
    const generated = item().id
    expect(generated).toMatch(/^reka-listbox-item/)
    expect(item().getAttribute('data-reka-collection-item')).toBe('')

    attrs.value = { 'id': 'consumer', 'title': 'first', 'role': 'button', 'data-reka-collection-item': 'x' }
    await nextTick()
    // A consumer `id` wins over the generated one, the item's own bindings over the consumer's,
    // and the collection attribute over everything.
    expect(item().id).toBe('consumer')
    expect(item().getAttribute('title')).toBe('first')
    expect(item().getAttribute('role')).toBe('option')
    expect(item().getAttribute('data-reka-collection-item')).toBe('')

    attrs.value = {}
    await nextTick()
    expect(item().id).toBe(generated)
    expect(item().hasAttribute('title')).toBe(false)
    wrapper.unmount()
  })
})
