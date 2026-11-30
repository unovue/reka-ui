import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { ListboxContent, ListboxItem, ListboxRoot } from '.'
import { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxPortal, ComboboxRoot, ComboboxViewport } from '../Combobox'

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

describe('comboboxItem attributes', () => {
  // Filtering by typing is also covered by 'should filter with the searchTerm (Dur)'
  // in Combobox.test.ts.
  function mountCombobox(attrs: Record<string, unknown>) {
    return mount(defineComponent({
      components: { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxPortal, ComboboxRoot, ComboboxViewport },
      setup: () => ({ attrs }),
      template: `<ComboboxRoot open>
        <ComboboxAnchor><ComboboxInput /></ComboboxAnchor>
        <ComboboxPortal><ComboboxContent><ComboboxViewport>
          <ComboboxItem value="apple">Apple</ComboboxItem>
          <ComboboxItem value="banana" v-bind="attrs">Banana</ComboboxItem>
        </ComboboxViewport></ComboboxContent></ComboboxPortal>
      </ComboboxRoot>`,
    }), { attachTo: document.body })
  }
  const options = () => Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))

  it('give each option its generated combobox id', async () => {
    const wrapper = mountCombobox({})
    await nextTick()
    expect(options()).toHaveLength(2)
    for (const option of options())
      expect(option.id).toMatch(/^reka-combobox-item/)
    expect(options()[0].id).not.toBe(options()[1].id)
    wrapper.unmount()
  })

  it('let a consumer id and class override the generated id', async () => {
    const wrapper = mountCombobox({ id: 'mine', class: 'c' })
    await nextTick()
    expect(options()[0].id).toMatch(/^reka-combobox-item/)
    expect(options()[1].id).toBe('mine')
    expect(options()[1].classList.contains('c')).toBe(true)
    wrapper.unmount()
  })

  it('remove the id for a null consumer id', async () => {
    const wrapper = mountCombobox({ id: null })
    await nextTick()
    expect(options()[0].id).toMatch(/^reka-combobox-item/)
    expect(options()[1].hasAttribute('id')).toBe(false)
    wrapper.unmount()
  })

  it('filter the options while typing', async () => {
    const wrapper = mountCombobox({})
    await nextTick()
    await wrapper.find('input').setValue('ban')
    await nextTick()
    expect(options().map(option => option.textContent)).toEqual(['Banana'])
    wrapper.unmount()
  })
})
