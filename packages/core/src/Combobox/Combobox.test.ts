import type { DOMWrapper, VueWrapper } from '@vue/test-utils'
import { flushPromises, mount } from '@vue/test-utils'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { defineComponent, h, nextTick, ref } from 'vue'
import { handleSubmit, sleep } from '@/test'
import { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxPortal, ComboboxRoot, ComboboxTrigger, ComboboxViewport, ComboboxVirtualizer } from '.'
import Combobox from './story/_Combobox.vue'
import ComboboxObject from './story/_ComboboxObject.vue'
import ComboboxTagsInput from './story/_ComboboxTagsInput.vue'

const PersistentCombobox = defineComponent({
  components: { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxPortal, ComboboxRoot, ComboboxTrigger, ComboboxViewport },
  props: {
    bodyLock: Boolean,
    onEscapeKeyDown: Function,
    onInteractOutside: Function,
  },
  template: `<ComboboxRoot :unmount-on-hide="false">
  <ComboboxAnchor>
    <ComboboxInput data-testid="persistent-input" />
    <ComboboxTrigger data-testid="persistent-trigger">Open</ComboboxTrigger>
  </ComboboxAnchor>
  <ComboboxPortal>
    <ComboboxContent
      data-testid="persistent-content"
      :body-lock="bodyLock"
      @escape-key-down="onEscapeKeyDown"
      @interact-outside="onInteractOutside"
    >
      <ComboboxViewport>
        <ComboboxItem value="Apple">Apple</ComboboxItem>
      </ComboboxViewport>
      <input data-testid="option-state" aria-label="Option state">
    </ComboboxContent>
  </ComboboxPortal>
</ComboboxRoot>`,
})

const PersistentComboboxWithInputInside = defineComponent({
  components: { ComboboxContent, ComboboxInput, ComboboxItem, ComboboxPortal, ComboboxRoot, ComboboxTrigger, ComboboxViewport },
  template: `<ComboboxRoot :unmount-on-hide="false">
  <ComboboxTrigger data-testid="inside-trigger">Open</ComboboxTrigger>
  <ComboboxPortal>
    <ComboboxContent data-testid="inside-content">
      <ComboboxInput data-testid="inside-input" />
      <ComboboxViewport>
        <ComboboxItem value="Apple">Apple</ComboboxItem>
      </ComboboxViewport>
    </ComboboxContent>
  </ComboboxPortal>
</ComboboxRoot>`,
})

describe('given a Combobox with unmountOnHide=false', () => {
  let wrapper: VueWrapper<InstanceType<typeof PersistentCombobox>>

  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(PersistentCombobox, { attachTo: document.body })
  })

  afterEach(async () => {
    wrapper?.unmount()
    await nextTick()
  })

  it('keeps the same hidden content node and subtree state across close and reopen', async () => {
    const trigger = wrapper.find('[data-testid="persistent-trigger"]')
    const content = document.querySelector('[data-testid="persistent-content"]') as HTMLElement
    const statefulInput = document.querySelector('[data-testid="option-state"]') as HTMLInputElement

    expect(content.style.display).toBe('none')
    expect(content.dataset.state).toBe('closed')
    expect(document.querySelector('[role="combobox"]')?.getAttribute('aria-expanded')).toBe('false')
    statefulInput.value = 'preserved'

    await trigger.trigger('click')
    await nextTick()
    expect(content.style.display).not.toBe('none')

    statefulInput.focus()
    statefulInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await vi.waitFor(() => expect(content.style.display).toBe('none'))
    // With the input outside the content, closing returns no focus (`finalFocus`).
    expect(document.activeElement).not.toBe(trigger.element)

    await trigger.trigger('click')
    await nextTick()
    expect(document.querySelector('[data-testid="persistent-content"]')).toBe(content)
    expect((document.querySelector('[data-testid="option-state"]') as HTMLInputElement).value).toBe('preserved')
  })

  it('does not select the last highlighted item on Enter while closed', async () => {
    const input = wrapper.find('[data-testid="persistent-input"]')
    const root = wrapper.findComponent(ComboboxRoot)

    await input.trigger('keydown', { key: 'ArrowDown' })
    await vi.waitFor(() => expect(document.querySelector('[data-highlighted]')).not.toBeNull())

    await input.trigger('keydown', { key: 'Escape' })
    await vi.waitFor(() => expect(input.attributes('aria-expanded')).toBe('false'))
    await input.trigger('keydown', { key: 'Enter' })

    expect(root.emitted('update:modelValue')).toBeUndefined()
  })

  it('does not activate focus or dismissal behavior while closed', async () => {
    const onEscapeKeyDown = vi.fn()
    const onInteractOutside = vi.fn()
    await wrapper.setProps({ onEscapeKeyDown, onInteractOutside })

    expect(document.activeElement).toBe(document.body)
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await sleep(1)

    expect(onEscapeKeyDown).not.toHaveBeenCalled()
    expect(onInteractOutside).not.toHaveBeenCalled()
  })

  it('releases body scroll lock when hidden', async () => {
    await wrapper.setProps({ bodyLock: true })
    const trigger = wrapper.find('[data-testid="persistent-trigger"]')

    expect(document.body.style.overflowY).not.toBe('hidden')
    await trigger.trigger('click')
    await vi.waitFor(() => expect(document.body.style.overflowY).toBe('hidden'))

    await wrapper.setProps({ bodyLock: false })
    await vi.waitFor(() => expect(document.body.style.overflowY).not.toBe('hidden'))

    await wrapper.setProps({ bodyLock: true })
    await vi.waitFor(() => expect(document.body.style.overflowY).toBe('hidden'))

    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await vi.waitFor(() => expect(document.body.style.overflowY).not.toBe('hidden'))
  })

  it('removes persistent portal content when the root unmounts', () => {
    const content = document.querySelector('[data-testid="persistent-content"]') as HTMLElement
    wrapper.unmount()
    expect(document.body.contains(content)).toBe(false)
  })
})

describe('given a closed Combobox whose items stay mounted', () => {
  const ControlledCombobox = defineComponent({
    components: { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxPortal, ComboboxRoot, ComboboxViewport },
    props: {
      open: { type: Boolean, default: undefined },
      modelValue: { type: String, default: undefined },
      unmountOnHide: { type: Boolean, default: false },
    },
    emits: ['update:open', 'update:modelValue'],
    template: `<ComboboxRoot
  :open="open"
  :model-value="modelValue"
  :unmount-on-hide="unmountOnHide"
  @update:open="$emit('update:open', $event)"
  @update:model-value="$emit('update:modelValue', $event)"
>
  <ComboboxAnchor>
    <ComboboxInput data-testid="closed-input" />
  </ComboboxAnchor>
  <ComboboxPortal>
    <ComboboxContent>
      <ComboboxViewport>
        <ComboboxItem value="Apple">Apple</ComboboxItem>
        <ComboboxItem value="Banana">Banana</ComboboxItem>
        <ComboboxItem value="Cherry">Cherry</ComboboxItem>
      </ComboboxViewport>
    </ComboboxContent>
  </ComboboxPortal>
</ComboboxRoot>`,
  })

  let wrapper: VueWrapper<InstanceType<typeof ControlledCombobox>>
  const getInput = () => wrapper.find('[data-testid="closed-input"]')
  const getHighlighted = () => document.querySelector('[data-highlighted]')?.textContent?.trim()
  const mountCombobox = async (props: Record<string, unknown> = {}) => {
    wrapper = mount(ControlledCombobox, {
      attachTo: document.body,
      props: {
        'onUpdate:open': (open: boolean) => wrapper.setProps({ open }),
        ...props,
      },
    })
    // let the mount highlight settle
    await sleep(1)
    await flushPromises()
  }
  const settle = async () => {
    await flushPromises()
    await sleep(5)
    await flushPromises()
  }

  beforeEach(() => {
    document.body.innerHTML = ''
  })

  afterEach(async () => {
    wrapper?.unmount()
    await nextTick()
  })

  it('does not select an item on Enter before it was ever opened', async () => {
    await mountCombobox()

    await getInput().trigger('keydown', { key: 'Enter' })
    await settle()

    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('does not select the first item on Enter after closing with a term that matched nothing', async () => {
    await mountCombobox()
    const input = getInput()

    await input.setValue('zzz')
    await settle()
    expect(input.attributes('aria-expanded')).toBe('true')

    await input.trigger('keydown', { key: 'Escape' })
    await settle()
    expect(input.attributes('aria-expanded')).toBe('false')
    await input.trigger('keydown', { key: 'Enter' })
    await settle()

    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('does not select the highlighted item on Enter after the parent closed it', async () => {
    await mountCombobox({ open: false })
    const input = getInput()

    await input.trigger('keydown', { key: 'ArrowDown' })
    await vi.waitFor(() => expect(getHighlighted()).toBe('Apple'))

    await wrapper.setProps({ open: false })
    await settle()
    expect(input.attributes('aria-expanded')).toBe('false')
    await input.trigger('keydown', { key: 'Enter' })
    await settle()

    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('does not select on Enter after the parent changed the value while closed', async () => {
    await mountCombobox({ modelValue: 'Apple' })

    await wrapper.setProps({ modelValue: 'Cherry' })
    await settle()

    await getInput().trigger('keydown', { key: 'Enter' })
    await settle()

    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('highlights the first item when the parent opens it', async () => {
    await mountCombobox({ open: false })
    expect(getHighlighted()).toBeUndefined()

    await wrapper.setProps({ open: true })
    await vi.waitFor(() => expect(getHighlighted()).toBe('Apple'))
  })

  it('highlights the selected item when the parent opens it', async () => {
    await mountCombobox({ open: false, modelValue: 'Banana' })
    expect(getHighlighted()).toBeUndefined()

    await wrapper.setProps({ open: true })
    await vi.waitFor(() => expect(getHighlighted()).toBe('Banana'))
  })

  it('keeps the highlight on Escape while the parent keeps it open', async () => {
    await mountCombobox({ 'open': true, 'unmountOnHide': true, 'onUpdate:open': () => {} })
    const input = getInput()

    await input.trigger('keydown', { key: 'ArrowDown' })
    await vi.waitFor(() => expect(getHighlighted()).toBe('Banana'))

    await input.trigger('keydown', { key: 'Escape' })
    await settle()

    expect(input.attributes('aria-expanded')).toBe('true')
    expect(getHighlighted()).toBe('Banana')
  })
})

describe('given a persistent Combobox with its input inside content', () => {
  let wrapper: VueWrapper<InstanceType<typeof PersistentComboboxWithInputInside>>

  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(PersistentComboboxWithInputInside, { attachTo: document.body })
  })

  afterEach(() => wrapper?.unmount())

  it('does not focus hidden content on mount and restores the trigger on close', async () => {
    const trigger = wrapper.find('[data-testid="inside-trigger"]')
    expect(document.activeElement).toBe(document.body)

    await trigger.trigger('click')
    await vi.waitFor(() => expect(document.activeElement?.getAttribute('data-testid')).toBe('inside-input'))

    await document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await vi.waitFor(() => expect(document.activeElement).toBe(trigger.element))
  })
})

describe('given a Combobox with its input inside content and focusOnOpen', () => {
  let wrapper: VueWrapper | undefined

  function mountCombobox(props: { unmountOnHide: boolean, focusOnOpen?: boolean }) {
    document.body.innerHTML = ''
    wrapper = mount(defineComponent({
      components: { ComboboxContent, ComboboxInput, ComboboxItem, ComboboxPortal, ComboboxRoot, ComboboxTrigger, ComboboxViewport },
      setup: () => ({ props }),
      template: `<ComboboxRoot :unmount-on-hide="props.unmountOnHide">
  <ComboboxTrigger data-testid="trigger">Open</ComboboxTrigger>
  <ComboboxPortal>
    <ComboboxContent>
      <ComboboxInput v-if="props.focusOnOpen === undefined" data-testid="input" aria-label="Fruit" />
      <ComboboxInput v-else data-testid="input" aria-label="Fruit" :focus-on-open="props.focusOnOpen" />
      <ComboboxViewport>
        <ComboboxItem value="Apple">Apple</ComboboxItem>
        <ComboboxItem value="Banana">Banana</ComboboxItem>
      </ComboboxViewport>
    </ComboboxContent>
  </ComboboxPortal>
</ComboboxRoot>`,
    }), { attachTo: document.body })
    return wrapper
  }

  const trigger = () => document.querySelector<HTMLElement>('[data-testid="trigger"]')!
  const input = () => document.querySelector<HTMLElement>('[data-testid="input"]')

  async function openFromTrigger() {
    trigger().focus()
    trigger().click()
    await flushPromises()
    await sleep(10)
  }

  afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
  })

  it.each([true, false])('focuses the input on open by default (unmountOnHide: %s)', async (unmountOnHide) => {
    mountCombobox({ unmountOnHide })
    await openFromTrigger()
    expect(document.activeElement).toBe(input())
  })

  it.each([true, false])('keeps focus on the trigger when focusOnOpen is false (unmountOnHide: %s)', async (unmountOnHide) => {
    mountCombobox({ unmountOnHide, focusOnOpen: false })
    await openFromTrigger()
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(trigger())

    // The arrow keys move focus from the trigger to the input.
    trigger().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    await flushPromises()
    expect(document.activeElement).toBe(input())
  })

  it('leaves the trigger arrow keys alone by default', async () => {
    mountCombobox({ unmountOnHide: true })
    await openFromTrigger()
    trigger().focus()
    const event = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })
    trigger().dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(trigger())
  })

  it('renders the docs example with a tabbable trigger that opens without focusing the input', async () => {
    document.body.innerHTML = ''
    // Same template as the "Keep focus on open" example in docs/content/docs/components/combobox.md.
    wrapper = mount(defineComponent({
      components: { ComboboxContent, ComboboxInput, ComboboxItem, ComboboxPortal, ComboboxRoot, ComboboxTrigger, ComboboxViewport },
      template: `<ComboboxRoot>
    <ComboboxTrigger tabindex="0">
      Select a fruit
    </ComboboxTrigger>
    <ComboboxPortal>
      <ComboboxContent>
        <ComboboxInput :focus-on-open="false" placeholder="Search..." />
        <ComboboxViewport>
          <ComboboxItem value="Apple">
            Apple
          </ComboboxItem>
          <ComboboxItem value="Banana">
            Banana
          </ComboboxItem>
        </ComboboxViewport>
      </ComboboxContent>
    </ComboboxPortal>
  </ComboboxRoot>`,
    }), { attachTo: document.body })

    const exampleTrigger = document.querySelector<HTMLElement>('button[aria-haspopup="listbox"]')!
    expect(exampleTrigger.getAttribute('tabindex')).toBe('0')
    expect(exampleTrigger.tabIndex).toBe(0)

    exampleTrigger.focus()
    exampleTrigger.click()
    await flushPromises()
    await sleep(10)
    expect(exampleTrigger.getAttribute('aria-expanded')).toBe('true')
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(2)
    expect(document.activeElement).toBe(exampleTrigger)

    exampleTrigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    await flushPromises()
    expect(document.activeElement).toBe(document.querySelector('input[placeholder="Search..."]'))
  })

  it('has no accessibility violations when open with focusOnOpen false', async () => {
    mountCombobox({ unmountOnHide: true, focusOnOpen: false })
    await openFromTrigger()
    expect(await axe(document.body, {
      // An input inside the listbox is flagged whether or not focusOnOpen is set.
      rules: { 'aria-required-children': { enabled: false } },
    })).toHaveNoViolations()
  })
})

describe('given two persistent Comboboxes', () => {
  const TwoPersistentComboboxes = defineComponent({
    components: { PersistentCombobox },
    props: { onSecondEscapeKeyDown: Function },
    template: `<div>
  <PersistentCombobox data-testid="first" />
  <PersistentCombobox data-testid="second" :on-escape-key-down="onSecondEscapeKeyDown" />
</div>`,
  })

  let wrapper: VueWrapper<InstanceType<typeof TwoPersistentComboboxes>>

  afterEach(async () => {
    wrapper?.unmount()
    await nextTick()
  })

  it('lets the open Combobox handle Escape when a hidden one mounted after it', async () => {
    document.body.innerHTML = ''
    const onSecondEscapeKeyDown = vi.fn()
    wrapper = mount(TwoPersistentComboboxes, { attachTo: document.body, props: { onSecondEscapeKeyDown } })
    await nextTick()
    const triggers = wrapper.findAll('[data-testid="persistent-trigger"]')
    const contents = document.querySelectorAll<HTMLElement>('[data-testid="persistent-content"]')

    await triggers[0].trigger('click')
    await nextTick()
    expect(contents[0].style.display).not.toBe('none')
    expect(contents[1].style.display).toBe('none')

    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await vi.waitFor(() => expect(contents[0].style.display).toBe('none'))

    expect(onSecondEscapeKeyDown).not.toHaveBeenCalled()
  })
})

describe('given a default Combobox mount policy', () => {
  it('continues to unmount content when closed', async () => {
    document.body.innerHTML = ''
    const wrapper = mount(Combobox, { attachTo: document.body })
    expect(document.querySelector('[role="listbox"]')).toBeNull()

    await wrapper.find('button').trigger('click')
    await nextTick()
    expect(document.querySelector('[role="listbox"]')).not.toBeNull()

    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await vi.waitFor(() => expect(document.querySelector('[role="listbox"]')).toBeNull())
    wrapper.unmount()
  })
})

describe('given default Combobox', () => {
  let wrapper: VueWrapper<InstanceType<typeof Combobox>>
  let valueBox: DOMWrapper<HTMLInputElement>
  let items: DOMWrapper<Element>[]
  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  beforeEach(() => {
    // @ts-expect-error aXe throwing error complaining getComputedStyle
    window.getComputedStyle = () => ({
      animationName: '',
    })
    document.body.innerHTML = ''
    wrapper = mount(Combobox, { attachTo: document.body, props: { resetSearchTermOnBlur: true } })
    valueBox = wrapper.find('input')
  })

  it('should pass axe accessibility tests', async () => {
    expect(await axe(wrapper.element)).toHaveNoViolations()
  })

  it('should show placeholder', () => {
    expect(wrapper.html()).toContain('Placeholder...')
  })

  describe('opening the popup', () => {
    beforeEach(async () => {
      await wrapper.find('button').trigger('click')
      await nextTick()
      items = wrapper.findAll('[role=option]')
    })

    it('should pass axe accessibility tests', async () => {
      expect(await axe(wrapper.element)).toHaveNoViolations()
    })

    it('should show the popup content', () => {
      expect(wrapper.html()).toContain('Apple')
    })

    it('should reset searchTerm when close', async () => {
      const input = wrapper.find('input')
      input.element.value = 'Testing'
      await input.trigger('keydown', { key: 'Escape' })
      expect(input.element.value).toBe('')
    })

    it('should not reset searchTerm when close', async () => {
      await wrapper.setProps({ resetSearchTermOnBlur: false, key: 'key' })
      const input = wrapper.find('input')
      input.element.value = 'Testing'
      await input.trigger('keydown', { key: 'Escape' })
      expect(input.element.value).toBe('Testing')
    })

    // #2789: the reset runs a tick after the close; a reopen inside that tick cancels it.
    it('should keep text typed into a popup reopened before the reset runs', async () => {
      // The blur reset runs on a timer after the close: drive it.
      vi.useFakeTimers()
      onTestFinished(() => {
        vi.useRealTimers()
      })
      const input = wrapper.find('input')
      await input.trigger('keydown', { key: 'Escape' })
      input.element.value = 'Ban'
      await input.trigger('input')
      await vi.advanceTimersByTimeAsync(10)
      expect(wrapper.find('[role=listbox]').exists()).toBe(true)
      expect(input.element.value).toBe('Ban')
    })

    it('should remove aria-activedescendant when close', async () => {
      await valueBox.trigger('keydown', { key: 'ArrowDown' })
      expect(valueBox.attributes('aria-activedescendant')).toBeTruthy()
      await valueBox.trigger('keydown', { key: 'Escape' })
      expect(valueBox.attributes('aria-activedescendant')).toBeUndefined()
    })

    it('should remove aria-activedescendant when close after selecting with Enter', async () => {
      await valueBox.trigger('keydown', { key: 'ArrowDown' })
      await valueBox.trigger('keydown', { key: 'Enter' })
      await vi.waitFor(() => expect(document.querySelector('[role="option"]')).toBeNull())
      expect(valueBox.attributes('aria-activedescendant')).toBeUndefined()
    })

    describe('after selecting a value', () => {
      beforeEach(async () => {
        const selection = items[1]
        await selection.trigger('click')
        await sleep(1)
      })

      it('should show value correctly', () => {
        expect((valueBox.element).value).toBe('Banana')
      })

      it('should close the popup', () => {
        const group = wrapper.find('[role=group]')
        expect(group.exists()).toBeFalsy()
      })

      it('should emit `update:modelValue` event', () => {
        expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toBe(items[1].text())
      })

      describe('after opening the modal again', () => {
        beforeEach(async () => {
          await wrapper.find('button').trigger('click')
          await nextTick()
        })

        it('should focus on the selected value', () => {
          const selection = items[1]
          expect(selection.attributes('data-state')).toBe('checked')
        })

        it('should render the icon', () => {
          const selection = items[1]
          expect(selection.html()).toContain('svg')
        })
      })
    })

    // describe('after keypress input', () => {
    //   beforeEach(async () => {
    //     await valueBox.setValue('B')
    //   })

    //   describe('if filter-function provided', () => {
    //     beforeEach(async () => {
    //       await wrapper.setProps({
    //         filterFunction: (list: any[], term: string) => {
    //           return list.filter(i => i.toLowerCase().includes(term.toLowerCase()))
    //         },
    //       })
    //     })
    //     it('should filter with the searchTerm (Bl', async () => {
    //       await valueBox.setValue('Bl')

    //       const selection = wrapper.findAll('[data-highlighted]').filter(i => i.attributes('style') !== 'display: none;')
    //       expect(selection.length).toBe(1)
    //       expect(selection[0].element.innerHTML).contains('Blueberry')
    //     })

    //     it('should filter with the searchTerm (B', async () => {
    //       await valueBox.setValue('Bl')
    //       await valueBox.setValue('B')

    //       const selection = wrapper.findAll('[data-highlighted]').filter(i => i.attributes('style') !== 'display: none;')
    //       expect(selection.length).toBe(1)
    //       expect(selection[0].element.innerHTML).contains('Banana')
    //     })
    //   })
    // })
  })
})

describe('given a Combobox with multiple prop', async () => {
  let wrapper: VueWrapper<InstanceType<typeof Combobox>>
  let valueBox: DOMWrapper<HTMLInputElement>
  let items: DOMWrapper<Element>[]

  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(Combobox, { props: { multiple: true, resetSearchTermOnBlur: true }, attachTo: document.body })
    valueBox = wrapper.find('input')
  })

  describe('opening the popup', () => {
    beforeEach(async () => {
      await wrapper.find('button').trigger('click')
      await nextTick()
      items = wrapper.findAll('[role=option]')
    })

    it('should show the popup content', () => {
      expect(wrapper.html()).toContain('Apple')
    })

    describe('after selecting a value', () => {
      beforeEach(async () => {
        const selection = items[1]
        await selection.trigger('click')
      })

      it('should not show searchTerm value', () => {
        expect((valueBox.element).value).toBe('')
      })

      it('should keep popup open', () => {
        const group = wrapper.find('[role=group]')
        expect(group.exists()).toBeTruthy()
      })

      it('should emit `update:modelValue` event', () => {
        expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toEqual([items[1].text()])
      })
    })
  })
})

describe('given a virtualized Combobox', () => {
  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  // jsdom reports zero-sized rects, so `@tanstack/virtual-core` would render no
  // items. Give the virtualizer a non-zero viewport so items actually mount.
  const originalGetBoundingClientRect = window.HTMLElement.prototype.getBoundingClientRect
  beforeAll(() => {
    window.HTMLElement.prototype.getBoundingClientRect = function () {
      return { width: 200, height: 200, top: 0, left: 0, right: 200, bottom: 200, x: 0, y: 0, toJSON() {} }
    }
  })
  afterAll(() => {
    window.HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect
  })

  const options = Array.from({ length: 100 }, (_, i) => ({ label: `Item ${i}`, value: i }))

  const VirtualCombobox = defineComponent({
    setup() {
      const modelValue = ref<{ label: string, value: number } | undefined>(undefined)
      return () => h(ComboboxRoot, {
        'modelValue': modelValue.value,
        'onUpdate:modelValue': (v: any) => { modelValue.value = v },
        'open': true,
      }, {
        default: () => [
          h(ComboboxAnchor, null, {
            default: () => [
              h(ComboboxInput),
              h(ComboboxTrigger, null, { default: () => 'Open' }),
            ],
          }),
          h(ComboboxContent, null, {
            default: () => h(ComboboxViewport, { style: 'height: 200px; overflow: auto' }, {
              default: () => h(ComboboxVirtualizer, {
                options,
                estimateSize: 25,
                textContent: (o: any) => o.label,
              }, {
                default: ({ option }: any) => h(ComboboxItem, { value: option }, { default: () => option.label }),
              }),
            }),
          }),
        ],
      })
    },
  })

  async function flush() {
    await nextTick()
    await nextTick()
    await new Promise(resolve => requestAnimationFrame(() => resolve(null)))
    await nextTick()
  }

  beforeEach(() => {
    // @ts-expect-error aXe throwing error complaining getComputedStyle
    window.getComputedStyle = () => ({ animationName: '' })
    document.body.innerHTML = ''
  })

  it('should mount only a subset of the 100 options (virtualization working)', async () => {
    const wrapper = mount(VirtualCombobox, { attachTo: document.body })
    await flush()

    const items = wrapper.findAll('[role=option]')
    expect(items.length).toBeGreaterThan(0)
    expect(items.length).toBeLessThan(100)

    wrapper.unmount()
  })

  it('should handle model update internally when a visible item is clicked', async () => {
    const wrapper = mount(VirtualCombobox, { attachTo: document.body })
    await flush()

    const items = wrapper.findAll('[role=option]')
    expect(items.length).toBeGreaterThan(0)

    await items[0].trigger('click')
    await nextTick()

    expect(wrapper.emitted('update:modelValue')).toBeFalsy() // event handled internally
    // verify item state changed: the clicked item should be checked
    expect(items[0].attributes('data-state')).toBe('checked')

    wrapper.unmount()
  })
})

it('updates the displayed label when it loads after the selection', async () => {
  const items = ref<{ value: number, label: string }[]>([])
  const displayValue = (value: number) => items.value.find(item => item.value === value)?.label ?? String(value)
  const wrapper = mount(() => h(ComboboxRoot, { modelValue: 5073 }, () => h(ComboboxInput, { displayValue })))
  const input = wrapper.get('input')
  expect(input.element.value).toBe('5073')

  items.value = [{ value: 5073, label: 'Saint Petersburg' }]
  await nextTick()
  expect(input.element.value).toBe('Saint Petersburg')

  await input.setValue('Lon')
  items.value = [{ value: 5073, label: 'Updated label' }]
  await nextTick()
  expect(input.element.value).toBe('Lon')
  wrapper.unmount()
})

it('updates the label of the root displayValue when it loads after the selection', async () => {
  const label = ref('5073')
  const wrapper = mount(() => h(ComboboxRoot, { modelValue: 5073, displayValue: () => label.value }, () => h(ComboboxInput)))
  const input = wrapper.get('input')
  expect(input.element.value).toBe('5073')

  label.value = 'Saint Petersburg'
  await nextTick()
  expect(input.element.value).toBe('Saint Petersburg')
  wrapper.unmount()
})

it('shows the label of a displayValue that is set after the input mounted, and follows it', async () => {
  const label = ref('Saint Petersburg')
  const displayValue = ref<(() => string) | undefined>()
  const wrapper = mount(() => h(ComboboxRoot, { modelValue: 5073 }, () => h(ComboboxInput, { displayValue: displayValue.value })))
  const input = wrapper.get('input')
  expect(input.element.value).toBe('5073')

  displayValue.value = () => label.value
  await nextTick()
  await nextTick()
  expect(input.element.value).toBe('Saint Petersburg')

  label.value = 'Leningrad'
  await nextTick()
  expect(input.element.value).toBe('Leningrad')
  wrapper.unmount()
})

it('follows a later label after the refresh for an earlier one was cancelled', async () => {
  const label = ref('Paris')
  let isCancelled = false
  const wrapper = mount(() => h(ComboboxRoot, { modelValue: 1 }, () => h(ComboboxInput, {
    'displayValue': () => label.value,
    'onBeforeUpdate:modelValue': (_: string, details: any) => {
      if (isCancelled)
        details.cancel()
    },
  })))
  const input = wrapper.get('input')
  expect(input.element.value).toBe('Paris')

  isCancelled = true
  label.value = 'Paris, France'
  await nextTick()
  expect(input.element.value).toBe('Paris')

  isCancelled = false
  label.value = 'Paris, France!'
  await nextTick()
  expect(input.element.value).toBe('Paris, France!')
  wrapper.unmount()
})

it('follows a later label of a selection whose text was cancelled', async () => {
  const selected = ref(1)
  const labels = ref<Record<number, string>>({ 1: 'Paris', 2: 'London' })
  let isCancelled = false
  const wrapper = mount(() => h(ComboboxRoot, { modelValue: selected.value }, () => h(ComboboxInput, {
    'displayValue': (value: number) => labels.value[value],
    'onBeforeUpdate:modelValue': (_: string, details: any) => {
      if (isCancelled)
        details.cancel()
    },
  })))
  const input = wrapper.get('input')
  isCancelled = true
  selected.value = 2
  await nextTick()
  expect(input.element.value).toBe('Paris')

  isCancelled = false
  labels.value[2] = 'London, UK'
  await nextTick()
  expect(input.element.value).toBe('London, UK')
  wrapper.unmount()
})

it('follows a selection with the same label that changed during a cancelled composition', async () => {
  const selected = ref(1)
  const labels = ref<Record<number, string>>({ 1: 'Paris', 2: 'Paris' })
  const wrapper = mount(() => h(ComboboxRoot, { modelValue: selected.value }, () => h(ComboboxInput, { displayValue: (value: number) => labels.value[value] })))
  const input = wrapper.get('input')
  expect(input.element.value).toBe('Paris')
  await input.trigger('compositionstart')
  selected.value = 2
  await nextTick()
  input.element.dispatchEvent(new CompositionEvent('compositionend', { data: '', bubbles: true }))
  await flushPromises()
  expect(input.element.value).toBe('Paris')

  labels.value[2] = 'Paris, France'
  await nextTick()
  expect(input.element.value).toBe('Paris, France')
  wrapper.unmount()
})

it('preserves a search matching the old label when the label changes after blur', async () => {
  const label = ref('Paris')
  const wrapper = mount(() => h(ComboboxRoot, { modelValue: 1, resetSearchTermOnBlur: false }, () => h(ComboboxInput, { displayValue: () => label.value })))
  const input = wrapper.get('input')
  await input.setValue('Par')
  await input.setValue('Paris')
  expect(input.attributes('aria-expanded')).toBe('true')
  await input.trigger('blur', { relatedTarget: document.body })
  await vi.waitFor(() => expect(input.attributes('aria-expanded')).toBe('false'))

  label.value = 'Paris, France'
  await nextTick()
  expect(input.element.value).toBe('Paris')
  wrapper.unmount()
})

it('does not replace uncommitted IME text with a late label', async () => {
  const label = ref('1')
  const wrapper = mount(() => h(ComboboxRoot, { modelValue: 1 }, () => h(ComboboxInput, { displayValue: () => label.value })))
  const input = wrapper.get('input')
  await input.trigger('compositionstart')
  input.element.value = '中'
  await input.trigger('input')
  label.value = 'Beijing'
  await nextTick()
  expect(input.element.value).toBe('中')
  wrapper.unmount()
})

it.each(['', '国'])('keeps IME text when the selection changes during composition (data: "%s")', async (data) => {
  const selected = ref(5073)
  const wrapper = mount(() => h(ComboboxRoot, { modelValue: selected.value }, () => h(ComboboxInput)))
  const input = wrapper.get('input')
  await input.trigger('compositionstart')
  input.element.value = '5073中'
  await input.trigger('input')

  selected.value = 6100
  await nextTick()
  expect(input.element.value).toBe('5073中')

  input.element.value = `5073${data}`
  input.element.dispatchEvent(new CompositionEvent('compositionend', { data, bubbles: true }))
  await flushPromises()
  expect(input.element.value).toBe(data ? '5073国' : '6100')
  wrapper.unmount()
})

it('refreshes a label loaded while open if no search was entered', async () => {
  const label = ref('5073')
  const wrapper = mount(() => h(ComboboxRoot, { modelValue: 5073, resetSearchTermOnBlur: false }, () => h(ComboboxInput, { displayValue: () => label.value })))
  const input = wrapper.get('input')
  await input.trigger('keydown', { key: 'ArrowDown' })
  await nextTick()
  expect(input.attributes('aria-expanded')).toBe('true')

  label.value = 'Saint Petersburg'
  await input.trigger('blur', { relatedTarget: document.body })
  await vi.waitFor(() => expect(input.attributes('aria-expanded')).toBe('false'))
  expect(input.element.value).toBe('Saint Petersburg')
  wrapper.unmount()
})

it.each(['', '5073'])('distinguishes cancelled composition from a search matching the label (data: "%s")', async (data) => {
  const label = ref('5073')
  const wrapper = mount(() => h(ComboboxRoot, { modelValue: 5073, resetSearchTermOnBlur: false }, () => h(ComboboxInput, { displayValue: () => label.value })))
  const input = wrapper.get('input')
  await input.trigger('compositionstart')
  input.element.value = '中'
  await input.trigger('input')
  label.value = 'Saint Petersburg'
  await nextTick()
  expect(input.element.value).toBe('中')

  input.element.value = '5073'
  input.element.dispatchEvent(new CompositionEvent('compositionend', { data, bubbles: true }))
  await nextTick()
  await nextTick()
  await input.trigger('blur', { relatedTarget: document.body })
  await vi.waitFor(() => expect(input.attributes('aria-expanded')).toBe('false'))
  expect(input.element.value).toBe(data || 'Saint Petersburg')
  wrapper.unmount()
})

it('does not evaluate displayValue when reset on select is disabled', () => {
  const displayValue = vi.fn(() => 'Paris')
  const wrapper = mount(() => h(ComboboxRoot, { modelValue: 1, resetSearchTermOnSelect: false }, () => h(ComboboxInput, { displayValue })))
  expect(displayValue).not.toHaveBeenCalled()
  wrapper.unmount()
})

describe('given a Combobox with object', async () => {
  let wrapper: VueWrapper<InstanceType<typeof ComboboxObject>>
  let valueBox: DOMWrapper<HTMLInputElement>

  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(ComboboxObject, {
      props: { resetSearchTermOnBlur: true },
      attachTo: document.body,
    })
    valueBox = wrapper.find('input')
  })

  describe('opening the popup', () => {
    beforeEach(async () => {
      await wrapper.find('button').trigger('click')
      await nextTick()
    })

    it('should show the popup content', () => {
      expect(wrapper.html()).toContain('Durward Reynolds')
    })

    describe('after keypress input', () => {
      beforeEach(async () => {
        await valueBox.setValue('Du')
      })

      it('should filter with the searchTerm (Dur)', () => {
        const selection = wrapper.findAll('[role=option]')
        expect(selection.length).toBe(1)
        expect(selection[0].element.innerHTML).contains('Dur')
      })
      // })
    })

    describe('if no display-value provided', () => {
      describe('after selecting a value', () => {
        beforeEach(async () => {
          const selection = wrapper.findAll('[role=option]')[1]
          await selection.trigger('click')
        })

        it('should not show searchTerm value', () => {
          expect((valueBox.element).value).toBe('')
        })

        it('should not keep popup open', () => {
          const group = wrapper.find('[role=group]')
          expect(group.exists()).toBeFalsy()
        })
      })
    })

    describe('if display-value provided', () => {
      describe('after selecting a value', () => {
        beforeEach(async () => {
          await wrapper.setProps({
            input: {
              displayValue: (item: any) => {
                return item.name
              },
            },
          })
          const selection = wrapper.findAll('[role=option]')[1]
          await selection.trigger('click')
          await sleep(1)
        })

        it('should show searchTerm value', () => {
          expect((valueBox.element).value).toBe('Kenton Towne')
        })

        it('should not keep popup open', () => {
          const group = wrapper.find('[role=group]')
          expect(group.exists()).toBeFalsy()
        })
      })
    })
  })
})

describe('given a Combobox with openOnFocus', () => {
  let wrapper: VueWrapper<InstanceType<typeof Combobox>>

  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(Combobox, {
      props: { openOnFocus: true },
      attachTo: document.body,
    })
  })

  it('should open when input is focused', async () => {
    const input = wrapper.find('input')
    await input.trigger('focus')
    await nextTick()
    expect(wrapper.find('[role=group]').exists()).toBe(true)
  })

  it('should not restore focus to input when closing', async () => {
    const input = wrapper.find('input')
    const button = wrapper.find('button')

    input.element.focus()
    await nextTick()

    button.element.focus()
    button.element.click()
    await nextTick()

    expect(document.activeElement).toBe(button.element)
  })

  it('should close content when focus moves to an element outside', async () => {
    const externalButton = document.createElement('button')
    externalButton.textContent = 'External'
    document.body.appendChild(externalButton)

    const input = wrapper.find('input')

    input.element.focus()
    await nextTick()
    expect(wrapper.find('[role=group]').exists()).toBe(true)

    externalButton.focus()
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    await nextTick()

    expect(wrapper.find('[role=group]').exists()).toBe(false)

    externalButton.remove()
  })

  it('should not close when focus is restored inside before deferred close fires', async () => {
    const externalButton = document.createElement('button')
    externalButton.textContent = 'External'
    document.body.appendChild(externalButton)

    const input = wrapper.find('input')

    input.element.focus()
    await nextTick()
    expect(wrapper.find('[role=group]').exists()).toBe(true)

    // Synthetic blur: fires handleBlur with relatedTarget outside,
    // but doesn't change document.activeElement — simulates FocusScope
    // restoring focus back inside before the deferred close callback runs
    await input.trigger('blur', { relatedTarget: externalButton })
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    await nextTick()

    expect(wrapper.find('[role=group]').exists()).toBe(true)

    externalButton.remove()
  })
})

describe('given combobox with an associated label', () => {
  let wrapper: VueWrapper<InstanceType<typeof Combobox>>

  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()

  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(Combobox, { attachTo: document.body })
  })

  it('should not dismiss when interacting with a label tied to a control inside', async () => {
    // A `<label for="...">` pointing to the combobox input forwards its click/focus
    // to that input. Clicking it should keep the content open instead of dismissing
    // on `pointerdown` and immediately re-opening from the forwarded click.
    const input = wrapper.find('input')
    input.element.id = 'combobox-input'

    const label = document.createElement('label')
    label.setAttribute('for', 'combobox-input')
    label.textContent = 'Fruit'
    document.body.appendChild(label)

    await wrapper.find('button').trigger('click')
    await nextTick()
    // The document `pointerdown` listener is registered via `setTimeout(0)`.
    await sleep(1)
    expect(wrapper.find('[role=group]').exists()).toBe(true)

    label.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    // Wait as long as a real dismiss would take (emitted after an internal
    // `await nextTick()`) so a regression that fails to prevent it is caught.
    await sleep(1)
    await nextTick()

    expect(wrapper.find('[role=group]').exists()).toBe(true)

    label.remove()
  })

  it('should dismiss when interacting with an unrelated label', async () => {
    const externalLabel = document.createElement('label')
    externalLabel.textContent = 'Unrelated'
    document.body.appendChild(externalLabel)

    await wrapper.find('button').trigger('click')
    await nextTick()
    await sleep(1)
    expect(wrapper.find('[role=group]').exists()).toBe(true)

    externalLabel.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    // dismiss is emitted after an internal `await nextTick()`.
    await sleep(1)
    await nextTick()

    expect(wrapper.find('[role=group]').exists()).toBe(false)

    externalLabel.remove()
  })
})

describe('given combobox in a form', async () => {
  let wrapper: VueWrapper<InstanceType<any>>
  let valueBox: DOMWrapper<HTMLInputElement>

  let enterEventBubbledToForm = false

  beforeEach(() => {
    wrapper = mount({
      props: ['handleSubmit'],
      components: { Combobox },
      template: '<form @submit="handleSubmit"><Combobox /></form>',
    }, {
      props: { handleSubmit },
      attachTo: document.body,
    })

    valueBox = wrapper.find('input')

    enterEventBubbledToForm = false
    wrapper.find('form').element.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        enterEventBubbledToForm = true
      }
    })
  })

  it('should have hidden input field', async () => {
    expect(wrapper.find('input[data-hidden]').exists()).toBe(true)
  })

  describe('after selecting option and clicking submit button', () => {
    beforeEach(async () => {
      await wrapper.find('button').trigger('click')
      await nextTick()
      const selection = wrapper.findAll('[role=option]')[1]
      await selection.trigger('click')
      await wrapper.find('form').trigger('submit')
    })

    it('should trigger submit once', () => {
      expect(handleSubmit).toHaveBeenCalledTimes(1)
      expect(handleSubmit.mock.results[0].value).toStrictEqual({ test: 'Banana' })
    })
  })

  describe('after selecting other option and click submit button again', () => {
    beforeEach(async () => {
      await wrapper.find('button').trigger('click')
      await nextTick()
      const selection = wrapper.findAll('[role=option]')[4]
      await selection.trigger('click')
      await wrapper.find('form').trigger('submit')
    })

    it('should trigger submit once', () => {
      expect(handleSubmit).toHaveBeenCalledTimes(1)
      expect(handleSubmit.mock.results[0].value).toStrictEqual({ test: 'Pineapple' })
    })
  })

  describe('after selecting an option via keyboard', () => {
    beforeEach(async () => {
      await wrapper.find('button').trigger('click')
      await valueBox.setValue('B')
      await valueBox.trigger('keydown', { key: 'Enter' })
    })

    it('should show value correctly', () => {
      expect((valueBox.element).value).toBe('Banana')
    })

    it('should not bubble up the Enter keydown event to the form', () => {
      expect(enterEventBubbledToForm).toBe(false)
    })
  })
})

describe('given Combobox with TagsInput and addOnBlur', () => {
  let wrapper: VueWrapper<InstanceType<typeof ComboboxTagsInput>>
  let input: DOMWrapper<HTMLInputElement>

  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(ComboboxTagsInput, {
      props: { addOnBlur: true },
      attachTo: document.body,
    })
    input = wrapper.find('input')
  })

  it('should select the combobox item instead of adding raw input text as tag', async () => {
    // Focus input and type "a" to filter
    input.element.focus()
    await input.setValue('a')
    await nextTick()

    // Simulate the blur that happens when clicking an option (jsdom doesn't do this automatically)
    const option = wrapper.find('[role=option]')
    expect(option.text()).toContain('Apple')

    // In a real browser: mousedown on option → input blurs → click fires
    await input.trigger('blur', { relatedTarget: option.element })
    await option.trigger('click')
    await nextTick()

    // "Apple" should be added as tag, NOT the raw text "a"
    const tags = wrapper.findAll('[data-reka-collection-item]')
    const tagTexts = tags.map(t => t.text())
    expect(tagTexts).toContain('Apple')
    expect(tagTexts).not.toContain('a')
  })

  it('should refocus input after selecting in multiple mode', async () => {
    // Focus input and open dropdown
    input.element.focus()
    await input.setValue('a')
    await nextTick()

    const option = wrapper.find('[role=option]')

    // In a real browser, mousedown on option blurs the input.
    // Simulate this: blur the input, then click the option.
    input.element.blur()
    await option.trigger('click')
    await nextTick()

    // Input should be refocused so subsequent blur can trigger addOnBlur
    expect(document.activeElement).toBe(input.element)
  })
})

describe('handle IME composition', () => {
  let wrapper: VueWrapper<InstanceType<typeof Combobox>>
  let input: DOMWrapper<HTMLInputElement>
  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  beforeEach(() => {
    // @ts-expect-error aXe throwing error complaining getComputedStyle
    window.getComputedStyle = () => ({
      animationName: '',
    })
    document.body.innerHTML = ''
    wrapper = mount(Combobox, { attachTo: document.body })
    input = wrapper.find('input')
  })

  it('should not update filter during IME composition', async () => {
    await input.trigger('compositionstart')
    input.element.value = 'xiang'
    await input.trigger('input')
    await nextTick()

    const content = wrapper.find('[role=listbox]')
    expect(content.exists()).toBe(false)
  })

  it('should update filter after composition ends', async () => {
    await input.trigger('compositionstart')
    input.element.value = 'zzzzz'
    await input.trigger('input')
    await nextTick()

    input.element.value = 'zzzzz'
    await input.trigger('compositionend')
    await nextTick()

    const content = wrapper.find('[role=listbox]')
    expect(content.exists()).toBe(true)
    expect(content.attributes('data-empty')).toBeDefined()
  })

  it('should not update filter during plain-text composition off Android (desktop Pinyin preedit)', async () => {
    await input.trigger('compositionstart')
    input.element.dispatchEvent(new CompositionEvent('compositionupdate', { data: 'xiang', bubbles: true }))
    input.element.value = 'xiang'
    await input.trigger('input')
    await nextTick()

    expect(wrapper.find('[role=listbox]').exists()).toBe(false)
  })

  describe('on Android soft keyboard', () => {
    beforeEach(() => {
      Object.defineProperty(window.navigator, 'userAgent', {
        value: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
        configurable: true,
      })
    })

    afterEach(() => {
      delete (window.navigator as { userAgent?: string }).userAgent
    })

    it('should update filter live during plain-text (autocorrect) composition', async () => {
      await input.trigger('compositionstart')
      input.element.dispatchEvent(new CompositionEvent('compositionupdate', { data: 'zzzzz', bubbles: true }))
      input.element.value = 'zzzzz'
      await input.trigger('input')
      await nextTick()
      await nextTick()

      const content = wrapper.find('[role=listbox]')
      expect(content.exists()).toBe(true)
      expect(content.attributes('data-empty')).toBeDefined()
    })

    it('should not update filter during CJK IME composition until compositionend', async () => {
      await input.trigger('compositionstart')
      input.element.dispatchEvent(new CompositionEvent('compositionupdate', { data: 'かんじ', bubbles: true }))
      input.element.value = 'かんじ'
      await input.trigger('input')
      await nextTick()

      expect(wrapper.find('[role=listbox]').exists()).toBe(false)

      await input.trigger('compositionend')
      await nextTick()
      await nextTick()

      const content = wrapper.find('[role=listbox]')
      expect(content.exists()).toBe(true)
      expect(content.attributes('data-empty')).toBeDefined()
    })
  })
})

describe('given combobox handleBlur with deferred close', () => {
  let wrapper: VueWrapper<InstanceType<typeof Combobox>>

  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()

  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(Combobox, { attachTo: document.body, props: { resetSearchTermOnBlur: true } })
  })

  it('should not close when focus is restored inside before deferred close fires', async () => {
    const externalButton = document.createElement('button')
    externalButton.textContent = 'External'
    document.body.appendChild(externalButton)

    // Open combobox
    await wrapper.find('button').trigger('click')
    await nextTick()
    expect(wrapper.find('[role=group]').exists()).toBe(true)

    const input = wrapper.find('input')
    input.element.focus()

    // Synthetic blur: fires handleBlur with relatedTarget outside,
    // but doesn't change document.activeElement — simulates FocusScope
    // restoring focus back inside before the deferred close callback runs
    await input.trigger('blur', { relatedTarget: externalButton })

    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    await nextTick()

    expect(wrapper.find('[role=group]').exists()).toBe(true)

    externalButton.remove()
  })

  it('should close when focus stays outside after rAF', async () => {
    const externalButton = document.createElement('button')
    externalButton.textContent = 'External'
    document.body.appendChild(externalButton)

    // Open combobox
    await wrapper.find('button').trigger('click')
    await nextTick()
    expect(wrapper.find('[role=group]').exists()).toBe(true)

    const input = wrapper.find('input')
    input.element.focus()

    // Focus moves outside and stays there
    externalButton.focus()

    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    await nextTick()

    expect(wrapper.find('[role=group]').exists()).toBe(false)

    externalButton.remove()
  })
})

describe('given a Combobox with popper content', () => {
  it('forwards popper prop changes after mount', async () => {
    const side = ref<'bottom' | 'top'>('bottom')
    const wrapper = mount(defineComponent({
      setup() {
        return () => h(ComboboxRoot, { open: true }, {
          default: () => [
            h(ComboboxAnchor, null, { default: () => h(ComboboxInput) }),
            h(ComboboxContent, { position: 'popper', side: side.value }, {
              default: () => h(ComboboxViewport, null, {
                default: () => h(ComboboxItem, { value: 'Apple' }, { default: () => 'Apple' }),
              }),
            }),
          ],
        })
      },
    }), { attachTo: document.body })

    const content = () => document.querySelector<HTMLElement>('[role="listbox"]')?.closest<HTMLElement>('[data-side]')
    await vi.waitFor(() => expect(content()?.dataset.side).toBe('bottom'))

    side.value = 'top'
    await vi.waitFor(() => expect(content()?.dataset.side).toBe('top'))
    wrapper.unmount()
  })
})

describe('given a single Combobox with a null model and an object comparator', () => {
  it('renders items without passing null to `by`', async () => {
    const items = [{ id: 1, name: 'Apple' }, { id: 2, name: 'Banana' }]
    const by = vi.fn((a: { id: number }, b: { id: number }) => a.id === b.id)
    const wrapper = mount(defineComponent({
      setup() {
        return () => h(ComboboxRoot<{ id: number, name: string }>, { modelValue: null, by, open: true }, {
          default: () => [
            h(ComboboxAnchor, null, { default: () => h(ComboboxInput) }),
            h(ComboboxContent, null, {
              default: () => h(ComboboxViewport, null, {
                default: () => items.map(item => h(ComboboxItem, { key: item.id, value: item }, { default: () => item.name })),
              }),
            }),
          ],
        })
      },
    }), { attachTo: document.body })

    await vi.waitFor(() => expect(document.querySelectorAll('[role="option"]').length).toBe(2))
    expect(document.querySelector('[role="option"][data-state="checked"]')).toBeNull()
    expect(by.mock.calls.every(args => args.every(arg => arg !== null))).toBe(true)
    wrapper.unmount()
  })
})

describe('comboboxContent with popper positioning', () => {
  const getSlotRenderCount = vi.fn(() => ({ value: 0 }))

  const PopperCombobox = defineComponent({
    setup() {
      const modelValue = ref<string | null>('')
      const slotRenderCount = getSlotRenderCount()
      const options = Array.from({ length: 60 }, (_, index) => `Option ${index}`)

      return () => h(ComboboxRoot<string>, {
        'modelValue': modelValue.value,
        'onUpdate:modelValue': (value: string | null) => modelValue.value = value,
      }, {
        default: () => [
          h(ComboboxAnchor, null, {
            default: () => [
              h(ComboboxInput),
              h(ComboboxTrigger, null, { default: () => 'Open' }),
            ],
          }),
          h(ComboboxContent, { position: 'popper' }, {
            default: () => {
              slotRenderCount.value += 1
              return h(ComboboxViewport, null, {
                default: () => options.map(option => h(ComboboxItem, { key: option, value: option }, { default: () => option })),
              })
            },
          }),
        ],
      })
    },
  })

  beforeEach(() => {
    document.body.innerHTML = ''
    getSlotRenderCount.mockClear()
    globalThis.ResizeObserver = class ResizeObserver {
      private callback: ResizeObserverCallback

      constructor(callback: ResizeObserverCallback) {
        this.callback = callback
      }

      observe(target: Element) {
        this.callback([{ target } as ResizeObserverEntry], this)
        this.callback([{ target } as ResizeObserverEntry], this)
      }

      unobserve() {}
      disconnect() {}
    }
  })

  it('does not rerender option slot content after popper position updates', async () => {
    const slotRenderCount = { value: 0 }
    getSlotRenderCount.mockReturnValue(slotRenderCount)

    const wrapper = mount(PopperCombobox, { attachTo: document.body })

    await wrapper.find('button').trigger('click')
    await nextTick()

    expect(slotRenderCount.value).toBe(2)

    await sleep(0)
    await nextTick()

    expect(slotRenderCount.value).toBe(3)
  })

  it('updates visible options when filtering while popper content is open', async () => {
    const slotRenderCount = { value: 0 }
    getSlotRenderCount.mockReturnValue(slotRenderCount)

    const wrapper = mount(PopperCombobox, { attachTo: document.body })

    await wrapper.find('button').trigger('click')
    await nextTick()

    expect(wrapper.text()).toContain('Option 1')
    expect(wrapper.text()).toContain('Option 59')

    await wrapper.find('input').setValue('Option 59')
    await nextTick()

    expect(wrapper.text()).toContain('Option 59')
    expect(wrapper.text()).not.toContain('Option 1')
  })
})

describe.each(['popper', 'inline'] as const)('filtering a Combobox with %s content', (position) => {
  // How often each option's slot content rendered.
  const renders = new Map<string, number>()
  const options = Array.from({ length: 30 }, (_, index) => `Option ${index}`)

  const FilterCombobox = defineComponent({
    setup() {
      return () => h(ComboboxRoot<string>, null, {
        default: () => [
          h(ComboboxAnchor, null, {
            default: () => [
              h(ComboboxInput),
              h(ComboboxTrigger, null, { default: () => 'Open' }),
            ],
          }),
          h(ComboboxContent, { position }, {
            default: () => h(ComboboxViewport, null, {
              default: () => options.map(option => h(ComboboxItem, { key: option, value: option }, {
                default: () => {
                  renders.set(option, (renders.get(option) ?? 0) + 1)
                  return option
                },
              })),
            }),
          }),
        ],
      })
    },
  })

  beforeEach(() => {
    document.body.innerHTML = ''
    renders.clear()
  })

  it('re-renders only the items whose visibility changed', async () => {
    const wrapper = mount(FilterCombobox, { attachTo: document.body })
    await wrapper.find('button').trigger('click')
    await sleep(0)
    await nextTick()
    expect(wrapper.findAll('[role="option"]')).toHaveLength(30)

    const input = wrapper.find('input')
    // Every item keeps matching: none of them re-renders.
    renders.clear()
    for (const search of ['O', 'Op', 'Option', 'Option '])
      await input.setValue(search)
    await sleep(0)
    await nextTick()
    expect(wrapper.findAll('[role="option"]')).toHaveLength(30)
    // The highlighted first item may update its highlight; nothing else renders.
    expect([...renders.keys()].filter(option => option !== 'Option 0')).toEqual([])

    // Narrowing hides most items; the ones that stay visible do not re-render.
    renders.clear()
    await input.setValue('Option 2')
    await sleep(0)
    await nextTick()
    const visible = wrapper.findAll('[role="option"]').map(option => option.text())
    expect(visible).toEqual(['Option 2', ...options.slice(20, 30)])
    expect(visible.filter(option => option !== 'Option 2' && renders.has(option))).toEqual([])
  })
})

describe('combobox highlight scrolling with popper positioning', () => {
  const PopperContentStub = defineComponent({
    name: 'PopperContent',
    emits: ['placed'],
    setup(_, { emit, slots }) {
      return () => h('div', {
        'data-test': 'popper-content',
        'onClick': () => emit('placed'),
      }, slots.default?.())
    },
  })

  const TestCombobox = defineComponent({
    props: {
      forceMount: Boolean,
      showItems: {
        type: Boolean,
        default: true,
      },
      withInput: {
        type: Boolean,
        default: true,
      },
    },
    setup(props) {
      const modelValue = ref<string | null>()
      const open = ref(false)

      return () => h(ComboboxRoot<string>, {
        'modelValue': modelValue.value,
        'open': open.value,
        'onUpdate:modelValue': (value: string | null) => modelValue.value = value,
        'onUpdate:open': (value: boolean) => open.value = value,
      }, {
        default: () => [
          h(ComboboxAnchor, null, {
            default: () => [
              props.withInput ? h(ComboboxInput) : null,
              h(ComboboxTrigger, null, { default: () => 'Open' }),
            ],
          }),
          h(ComboboxPortal, null, {
            default: () => h(ComboboxContent, {
              forceMount: props.forceMount,
              position: 'popper',
            }, {
              default: () => h(ComboboxViewport, null, {
                default: () => props.showItems
                  ? [
                      h(ComboboxItem, { value: 'alpha' }, { default: () => 'Alpha' }),
                      h(ComboboxItem, { value: 'beta' }, { default: () => 'Beta' }),
                    ]
                  : [],
              }),
            }),
          }),
        ],
      })
    },
  })

  const InlineCombobox = defineComponent({
    setup() {
      const modelValue = ref<string | null>()

      return () => h(ComboboxRoot<string>, {
        'modelValue': modelValue.value,
        'onUpdate:modelValue': (value: string | null) => modelValue.value = value,
      }, {
        default: () => [
          h(ComboboxAnchor, null, { default: () => h(ComboboxInput) }),
          h(ComboboxContent, { position: 'inline' }, {
            default: () => h(ComboboxViewport, null, {
              default: () => [
                h(ComboboxItem, { value: 'alpha' }, { default: () => 'Alpha' }),
                h(ComboboxItem, { value: 'beta' }, { default: () => 'Beta' }),
              ],
            }),
          }),
        ],
      })
    },
  })

  const virtualOptions = Array.from({ length: 100 }, (_, index) => ({ label: `Item ${index}`, value: index }))
  const VirtualPopperCombobox = defineComponent({
    setup() {
      const modelValue = ref(virtualOptions[3])

      return () => h(ComboboxRoot, {
        'modelValue': modelValue.value,
        'open': true,
        'onUpdate:modelValue': value => modelValue.value = value as typeof modelValue.value,
      }, {
        default: () => [
          h(ComboboxAnchor, null, { default: () => h(ComboboxInput) }),
          h(ComboboxPortal, null, {
            default: () => h(ComboboxContent, { position: 'popper' }, {
              default: () => h(ComboboxViewport, { style: 'height: 200px; overflow: auto' }, {
                default: () => h(ComboboxVirtualizer<(typeof virtualOptions)[number]>, {
                  options: virtualOptions,
                  estimateSize: 25,
                  textContent: option => option.label,
                }, {
                  default: ({ option }: { option: (typeof virtualOptions)[number] }) => h(ComboboxItem, { value: option }, { default: () => option.label }),
                }),
              }),
            }),
          }),
        ],
      })
    },
  })

  const OverlappingPopperContentCombobox = defineComponent({
    props: {
      first: {
        type: Boolean,
        default: true,
      },
      second: Boolean,
    },
    setup(props) {
      const modelValue = ref<string>()

      function renderContent(key: string) {
        return h(ComboboxPortal, { key }, {
          default: () => h(ComboboxContent, { position: 'popper' }, {
            default: () => h(ComboboxViewport, null, {
              default: () => [
                h(ComboboxItem, { value: 'alpha' }, { default: () => 'Alpha' }),
                h(ComboboxItem, { value: 'beta' }, { default: () => 'Beta' }),
              ],
            }),
          }),
        })
      }

      return () => h(ComboboxRoot, {
        'modelValue': modelValue.value,
        'open': true,
        'onUpdate:modelValue': value => modelValue.value = value as string,
      }, {
        default: () => [
          h(ComboboxAnchor, null, { default: () => h(ComboboxInput) }),
          props.first ? renderContent('first') : null,
          props.second ? renderContent('second') : null,
        ],
      })
    },
  })

  const wrappers: VueWrapper[] = []

  function mountTestCombobox(props: { forceMount?: boolean, showItems?: boolean, withInput?: boolean } = {}) {
    const wrapper = mount(TestCombobox, {
      attachTo: document.body,
      props,
      global: {
        stubs: { PopperContent: PopperContentStub },
      },
    })
    wrappers.push(wrapper)
    return wrapper
  }

  async function mountVirtualPopperCombobox() {
    const getBoundingClientRect = vi.spyOn(window.HTMLElement.prototype, 'getBoundingClientRect')
    getBoundingClientRect.mockReturnValue({
      width: 200,
      height: 200,
      top: 0,
      left: 0,
      right: 200,
      bottom: 200,
      x: 0,
      y: 0,
      toJSON() {},
    })

    const wrapper = mount(VirtualPopperCombobox, {
      attachTo: document.body,
      global: {
        stubs: { PopperContent: PopperContentStub },
      },
    })
    wrappers.push(wrapper)
    await nextTick()
    await nextTick()
    await new Promise(resolve => requestAnimationFrame(() => resolve(null)))
    await nextTick()
    return wrapper
  }

  function getHighlightedElement(input: DOMWrapper<HTMLInputElement>) {
    const id = input.attributes('aria-activedescendant')
    const element = id ? document.getElementById(id) : null
    expect(element).toBeInstanceOf(HTMLElement)
    return element as HTMLElement
  }

  function emitPlaced() {
    const content = document.querySelector<HTMLElement>('[data-test="popper-content"]')
    expect(content).toBeInstanceOf(HTMLElement)
    content?.click()
  }

  beforeEach(() => {
    document.body.innerHTML = ''
    window.HTMLElement.prototype.scrollIntoView = vi.fn()
  })

  afterEach(() => {
    for (const wrapper of wrappers.splice(0))
      wrapper.unmount()
    vi.restoreAllMocks()
  })

  it('prevents trigger-only option focus from scrolling before placement', async () => {
    const focusSpy = vi.spyOn(window.HTMLElement.prototype, 'focus')
    const scrollSpy = vi.mocked(window.HTMLElement.prototype.scrollIntoView)
    const wrapper = mountTestCombobox({ withInput: false })

    await wrapper.get('button').trigger('click')
    await flushPromises()

    const highlightedElement = document.querySelector<HTMLElement>('[role="option"][data-highlighted]')
    expect(highlightedElement).toBeInstanceOf(HTMLElement)
    const optionFocusCalls = focusSpy.mock.calls.filter((_, index) => focusSpy.mock.instances[index] === highlightedElement)
    expect(optionFocusCalls).toContainEqual([{ preventScroll: true }])
    expect(optionFocusCalls).not.toContainEqual([])
    expect(scrollSpy).not.toHaveBeenCalled()

    emitPlaced()
    await flushPromises()
    expect(scrollSpy).toHaveBeenCalledTimes(1)
  })

  it('defers the opening highlight scroll until placement and handles repeated placement idempotently', async () => {
    const scrollSpy = vi.mocked(window.HTMLElement.prototype.scrollIntoView)
    const wrapper = mountTestCombobox()
    const input = wrapper.get('input[role="combobox"]') as DOMWrapper<HTMLInputElement>

    await input.setValue('a')
    await flushPromises()

    const highlightedElement = getHighlightedElement(input)
    expect(scrollSpy).not.toHaveBeenCalled()

    emitPlaced()
    await flushPromises()
    emitPlaced()
    await flushPromises()

    expect(scrollSpy).toHaveBeenCalledTimes(1)
    expect(scrollSpy.mock.instances[0]).toBe(highlightedElement)

    scrollSpy.mockClear()
    await input.trigger('keydown', { key: 'ArrowDown' })
    expect(scrollSpy).toHaveBeenCalledWith({ block: 'nearest' })
  })

  it('scrolls the live highlight when keyboard navigation occurs before placement', async () => {
    const scrollSpy = vi.mocked(window.HTMLElement.prototype.scrollIntoView)
    const wrapper = mountTestCombobox()
    const input = wrapper.get('input[role="combobox"]') as DOMWrapper<HTMLInputElement>

    await input.setValue('a')
    await flushPromises()
    await input.trigger('keydown', { key: 'ArrowDown' })

    const highlightedElement = getHighlightedElement(input)
    expect(highlightedElement.textContent).toContain('Beta')
    expect(scrollSpy).not.toHaveBeenCalled()

    emitPlaced()
    await flushPromises()

    expect(scrollSpy).toHaveBeenCalledTimes(1)
    expect(scrollSpy.mock.instances[0]).toBe(highlightedElement)
  })

  it('does not flush a highlight that explicitly opted out of scrolling', async () => {
    const scrollSpy = vi.mocked(window.HTMLElement.prototype.scrollIntoView)
    const wrapper = mountTestCombobox()
    const input = wrapper.get('input[role="combobox"]') as DOMWrapper<HTMLInputElement>

    await input.setValue('a')
    await flushPromises()

    const beta = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))
      .find(item => item.textContent?.includes('Beta'))
    expect(beta).toBeDefined()
    beta!.dispatchEvent(new Event('pointermove', { bubbles: true }))
    await flushPromises()
    expect(getHighlightedElement(input).textContent).toContain('Beta')

    emitPlaced()
    await flushPromises()
    expect(scrollSpy).not.toHaveBeenCalled()
  })

  it('does not flush the virtualizer mount highlight after placement', async () => {
    const scrollSpy = vi.mocked(window.HTMLElement.prototype.scrollIntoView)
    const wrapper = await mountVirtualPopperCombobox()

    expect(document.querySelector('[role="option"][data-highlighted]')).toBeInstanceOf(HTMLElement)
    expect(scrollSpy).not.toHaveBeenCalled()

    emitPlaced()
    await flushPromises()
    expect(scrollSpy).not.toHaveBeenCalled()
  })

  it('prevents virtualized option focus from scrolling before placement', async () => {
    const focusSpy = vi.spyOn(window.HTMLElement.prototype, 'focus')
    const scrollSpy = vi.mocked(window.HTMLElement.prototype.scrollIntoView)
    const wrapper = await mountVirtualPopperCombobox()
    const root = wrapper.getComponent(ComboboxRoot)
    const highlightSelected = root.vm.$.exposed?.highlightSelected as ((event?: Event, scroll?: boolean) => Promise<void>) | undefined

    expect(highlightSelected).toBeTypeOf('function')
    await highlightSelected!(new Event('keydown'))
    await new Promise(resolve => requestAnimationFrame(() => resolve(null)))
    await nextTick()

    const highlightedElement = document.querySelector('[role="option"][data-highlighted]')
    expect(highlightedElement).toBeInstanceOf(HTMLElement)
    const optionFocusCalls = focusSpy.mock.calls.filter((_, index) => focusSpy.mock.instances[index] === highlightedElement)
    expect(optionFocusCalls).toContainEqual([{ preventScroll: true }])
    expect(optionFocusCalls).not.toContainEqual([])
    expect(scrollSpy).not.toHaveBeenCalled()

    emitPlaced()
    await flushPromises()
    expect(scrollSpy).toHaveBeenCalledTimes(1)
  })

  it('ignores an outgoing content unmount after replacement content mounts', async () => {
    const scrollSpy = vi.mocked(window.HTMLElement.prototype.scrollIntoView)
    const wrapper = mount(OverlappingPopperContentCombobox, {
      attachTo: document.body,
      global: {
        stubs: { PopperContent: PopperContentStub },
      },
    })
    wrappers.push(wrapper)
    await flushPromises()

    await wrapper.setProps({ second: true })
    await flushPromises()
    await wrapper.setProps({ first: false })
    await flushPromises()
    scrollSpy.mockClear()

    const input = wrapper.get('input[role="combobox"]') as DOMWrapper<HTMLInputElement>
    await input.setValue('b')
    await flushPromises()

    expect(getHighlightedElement(input).textContent).toContain('Beta')
    expect(scrollSpy).not.toHaveBeenCalled()

    emitPlaced()
    await flushPromises()
    expect(scrollSpy).toHaveBeenCalledTimes(1)
  })

  it('resumes normal highlight scrolling when options mount after placement', async () => {
    const scrollSpy = vi.mocked(window.HTMLElement.prototype.scrollIntoView)
    const wrapper = mountTestCombobox({ showItems: false })
    const input = wrapper.get('input[role="combobox"]') as DOMWrapper<HTMLInputElement>

    await input.setValue('b')
    await flushPromises()
    expect(input.attributes('aria-activedescendant')).toBeUndefined()

    emitPlaced()
    await flushPromises()
    expect(scrollSpy).not.toHaveBeenCalled()

    await wrapper.setProps({ showItems: true })
    await flushPromises()

    expect(getHighlightedElement(input).textContent).toContain('Beta')
    expect(scrollSpy).toHaveBeenCalledTimes(1)
  })

  it('tracks force-mounted content that is placed while closed', async () => {
    const scrollSpy = vi.mocked(window.HTMLElement.prototype.scrollIntoView)
    const wrapper = mountTestCombobox({ forceMount: true })

    await flushPromises()
    emitPlaced()
    await flushPromises()
    expect(scrollSpy).not.toHaveBeenCalled()

    await wrapper.get('button').trigger('click')
    await flushPromises()

    expect(scrollSpy).toHaveBeenCalledTimes(1)
  })

  it('suppresses highlight scrolling again when content remounts', async () => {
    const scrollSpy = vi.mocked(window.HTMLElement.prototype.scrollIntoView)
    const wrapper = mountTestCombobox()
    const input = wrapper.get('input[role="combobox"]') as DOMWrapper<HTMLInputElement>

    await input.setValue('a')
    await flushPromises()
    document.querySelector<HTMLElement>('[role="option"]')?.click()
    await flushPromises()
    scrollSpy.mockClear()

    await input.setValue('b')
    await flushPromises()

    const highlightedElement = getHighlightedElement(input)
    expect(highlightedElement.textContent).toContain('Beta')
    expect(scrollSpy).not.toHaveBeenCalled()

    emitPlaced()
    await flushPromises()

    expect(scrollSpy).toHaveBeenCalledTimes(1)
    expect(scrollSpy.mock.instances[0]).toBe(highlightedElement)
  })

  it('leaves inline Combobox highlight scrolling immediate', async () => {
    const scrollSpy = vi.mocked(window.HTMLElement.prototype.scrollIntoView)
    const wrapper = mount(InlineCombobox, { attachTo: document.body })
    wrappers.push(wrapper)
    const input = wrapper.get('input[role="combobox"]') as DOMWrapper<HTMLInputElement>

    await input.setValue('a')
    await flushPromises()

    expect(getHighlightedElement(input).textContent).toContain('Alpha')
    expect(scrollSpy).toHaveBeenCalledWith({ block: 'nearest' })
  })
})

describe('given a Combobox with `loop`', () => {
  window.HTMLElement.prototype.scrollIntoView = vi.fn()

  const LoopCombobox = defineComponent({
    components: { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxRoot, ComboboxViewport },
    props: { loop: Boolean },
    template: `<ComboboxRoot :loop="loop" default-open>
  <ComboboxAnchor>
    <ComboboxInput />
  </ComboboxAnchor>
  <ComboboxContent>
    <ComboboxViewport>
      <ComboboxItem v-for="value in ['Apple', 'Banana', 'Cherry']" :key="value" :value="value">{{ value }}</ComboboxItem>
    </ComboboxViewport>
  </ComboboxContent>
</ComboboxRoot>`,
  })

  function highlighted() {
    return document.querySelector('[role=option][data-highlighted]')?.textContent
  }

  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('should wrap the highlight around the boundary items', async () => {
    const wrapper = mount(LoopCombobox, { props: { loop: true }, attachTo: document.body })
    await flushPromises()
    const input = wrapper.find('input')

    await input.trigger('keydown', { key: 'End' })
    expect(highlighted()).toBe('Cherry')
    await input.trigger('keydown', { key: 'ArrowDown' })
    expect(highlighted()).toBe('Apple')
    await input.trigger('keydown', { key: 'ArrowUp' })
    expect(highlighted()).toBe('Cherry')
  })

  it('should stay on the boundary items without `loop`', async () => {
    const wrapper = mount(LoopCombobox, { attachTo: document.body })
    await flushPromises()
    const input = wrapper.find('input')

    await input.trigger('keydown', { key: 'End' })
    await input.trigger('keydown', { key: 'ArrowDown' })
    expect(highlighted()).toBe('Cherry')
  })
})

describe('given a Combobox with a `beforeUpdate:modelValue` listener', () => {
  // #2824: ComboboxRoot declares the event itself (v3 #2924 kept it off the
  // inner ListboxRoot, which no longer exists), so the listener sees every
  // change with the combobox's own reasons.
  it('calls the listener with the change details before the value changes', async () => {
    document.body.innerHTML = ''
    const onBeforeUpdate = vi.fn()
    const wrapper = mount(defineComponent({
      components: { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxPortal, ComboboxRoot, ComboboxTrigger, ComboboxViewport },
      setup: () => ({ onBeforeUpdate }),
      template: `<ComboboxRoot multiple :unmount-on-hide="false" data-testid="root" @before-update:model-value="onBeforeUpdate">
  <ComboboxAnchor>
    <ComboboxInput />
    <ComboboxTrigger data-testid="trigger">Open</ComboboxTrigger>
  </ComboboxAnchor>
  <ComboboxPortal>
    <ComboboxContent>
      <ComboboxViewport>
        <ComboboxItem value="Apple">Apple</ComboboxItem>
      </ComboboxViewport>
    </ComboboxContent>
  </ComboboxPortal>
</ComboboxRoot>`,
    }), { attachTo: document.body })
    await wrapper.find('[data-testid=trigger]').trigger('click')
    await nextTick()
    const item = document.querySelector('[role=option]') as HTMLElement
    item.click()
    await nextTick()
    expect(wrapper.findComponent(ComboboxRoot).emitted('update:modelValue')?.[0]?.[0]).toEqual(['Apple'])
    expect(onBeforeUpdate).toHaveBeenCalledTimes(1)
    expect(onBeforeUpdate.mock.calls[0][0]).toEqual(['Apple'])
    expect(onBeforeUpdate.mock.calls[0][1].reason).toBe('item-press')
    // Other attrs still reach the listbox root element.
    expect(document.querySelector('[data-testid=root]')).not.toBeNull()
    wrapper.unmount()
  })
})

// #2789: the deferred `resetSearchTermOnBlur` reset must not wipe text typed
// right after a close, even when `beforeUpdate:open` cancels the reopen.
describe('combobox blur reset with a cancelled reopen', () => {
  const Host = defineComponent({
    components: { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxPortal, ComboboxRoot, ComboboxTrigger, ComboboxViewport },
    setup() {
      const value = ref('Apple')
      const allowOpen = ref(true)
      function onBeforeOpen(open: boolean, details: { cancel: () => void }) {
        if (open && !allowOpen.value)
          details.cancel()
      }
      return { value, allowOpen, onBeforeOpen }
    },
    template: `<ComboboxRoot v-model="value" @before-update:open="onBeforeOpen">
  <ComboboxAnchor>
    <ComboboxInput />
    <ComboboxTrigger data-testid="trigger">Open</ComboboxTrigger>
  </ComboboxAnchor>
  <ComboboxPortal>
    <ComboboxContent>
      <ComboboxViewport>
        <ComboboxItem value="Apple">Apple</ComboboxItem>
        <ComboboxItem value="Banana">Banana</ComboboxItem>
      </ComboboxViewport>
    </ComboboxContent>
  </ComboboxPortal>
</ComboboxRoot>`,
  })

  it('keeps text typed right after Escape when the reopen is cancelled', async () => {
    // The blur reset runs on a timer after the close: drive it.
    vi.useFakeTimers()
    onTestFinished(() => {
      vi.useRealTimers()
    })
    const wrapper = mount(Host, { attachTo: document.body })
    const input = wrapper.find('input')
    await wrapper.find('[data-testid=trigger]').trigger('click')
    await nextTick()
    ;(wrapper.vm as unknown as { allowOpen: boolean }).allowOpen = false
    await input.trigger('keydown', { key: 'Escape' })
    input.element.value = 'Ban'
    await input.trigger('input')
    await vi.advanceTimersByTimeAsync(10)
    await nextTick()
    expect(input.element.value).toBe('Ban')
    wrapper.unmount()
  })

  it('still restores the selected value when a trigger reopen is cancelled', async () => {
    // The blur reset runs on a timer after the close: drive it.
    vi.useFakeTimers()
    onTestFinished(() => {
      vi.useRealTimers()
    })
    const wrapper = mount(Host, { attachTo: document.body })
    const input = wrapper.find('input')
    await wrapper.find('[data-testid=trigger]').trigger('click')
    await nextTick()
    input.element.value = 'Ban'
    await input.trigger('input')
    await nextTick()
    ;(wrapper.vm as unknown as { allowOpen: boolean }).allowOpen = false
    await input.trigger('keydown', { key: 'Escape' })
    await wrapper.find('[data-testid=trigger]').trigger('click')
    await vi.advanceTimersByTimeAsync(10)
    await nextTick()
    expect(wrapper.find('[role=listbox]').exists()).toBe(false)
    expect(input.element.value).toBe('Apple')
    wrapper.unmount()
  })
})

// #2789: a controlled parent can reopen through `open` alone, without an
// `onOpenChange` call; the pending blur reset must not wipe the open input.
describe('combobox blur reset with a controlled reopen', () => {
  const Host = defineComponent({
    components: { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxPortal, ComboboxRoot, ComboboxTrigger, ComboboxViewport },
    setup() {
      const value = ref('Apple')
      const open = ref(false)
      return { value, open }
    },
    template: `<ComboboxRoot v-model="value" v-model:open="open">
  <ComboboxAnchor>
    <ComboboxInput />
    <ComboboxTrigger data-testid="trigger">Open</ComboboxTrigger>
  </ComboboxAnchor>
  <ComboboxPortal>
    <ComboboxContent>
      <ComboboxViewport>
        <ComboboxItem value="Apple">Apple</ComboboxItem>
        <ComboboxItem value="Banana">Banana</ComboboxItem>
      </ComboboxViewport>
    </ComboboxContent>
  </ComboboxPortal>
</ComboboxRoot>`,
  })

  it('keeps the input text when the parent reopens before the reset runs', async () => {
    // The blur reset runs on a timer after the close: drive it.
    vi.useFakeTimers()
    onTestFinished(() => {
      vi.useRealTimers()
    })
    const wrapper = mount(Host, { attachTo: document.body })
    const vm = wrapper.vm as unknown as { open: boolean }
    const input = wrapper.find('input')
    await wrapper.find('[data-testid=trigger]').trigger('click')
    await nextTick()
    input.element.value = 'Ban'
    await input.trigger('input')
    await nextTick()
    await input.trigger('keydown', { key: 'Escape' })
    expect(vm.open).toBe(false)
    vm.open = true
    await vi.advanceTimersByTimeAsync(10)
    await nextTick()
    expect(vm.open).toBe(true)
    expect(input.element.value).toBe('Ban')
    wrapper.unmount()
  })
})

describe('given a multiple Combobox with `max`', () => {
  it('should block selecting over `max` and emit `invalid`', async () => {
    document.body.innerHTML = ''
    const wrapper = mount(Combobox, { props: { multiple: true, max: 1 }, attachTo: document.body })
    await wrapper.find('button').trigger('click')
    await nextTick()
    const items = wrapper.findAll('[role=option]')
    await items[0].trigger('click')
    await items[1].trigger('click')
    // v3 emits `(value, details)`.
    expect(wrapper.emitted('update:modelValue')?.map(([value]) => value)).toEqual([[items[0].text()]])
    expect(wrapper.emitted('invalid')).toEqual([[items[1].text()]])
    expect(items[1].attributes('aria-selected')).toBe('false')
    wrapper.unmount()
  })
})

describe('given an open Combobox whose options leave the document', () => {
  const Fixture = defineComponent({
    components: { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxRoot, ComboboxViewport },
    props: {
      options: { type: Array as () => string[], default: () => ['Apple', 'Banana', 'Cherry'] },
    },
    template: `<ComboboxRoot>
  <ComboboxAnchor><ComboboxInput data-testid="input" /></ComboboxAnchor>
  <ComboboxContent>
    <ComboboxViewport>
      <ComboboxItem v-for="option in options" :key="option" :value="option">{{ option }}</ComboboxItem>
    </ComboboxViewport>
  </ComboboxContent>
</ComboboxRoot>`,
  })

  let wrapper: VueWrapper<InstanceType<typeof Fixture>>
  let input: DOMWrapper<HTMLInputElement>
  const highlightedOption = () => {
    const id = input.attributes('aria-activedescendant')
    return id ? document.getElementById(id) : null
  }

  beforeEach(async () => {
    document.body.innerHTML = ''
    window.HTMLElement.prototype.scrollIntoView = vi.fn()
    wrapper = mount(Fixture, { attachTo: document.body })
    input = wrapper.find('[data-testid="input"]')
    await input.trigger('keydown', { key: 'ArrowDown' })
    await vi.waitFor(() => expect(highlightedOption()?.textContent).toBe('Apple'))
  })

  afterEach(() => {
    wrapper.unmount()
  })

  it('should remove aria-activedescendant when the term matches no option, and highlight a match after it', async () => {
    await input.setValue('zzz')
    await vi.waitFor(() => expect(document.querySelector('[role="option"]')).toBeNull())
    expect(input.attributes('aria-activedescendant')).toBeUndefined()

    await input.setValue('ban')
    await vi.waitFor(() => expect(highlightedOption()?.textContent).toBe('Banana'))
  })

  it('should remove aria-activedescendant when the parent removes the highlighted option', async () => {
    await wrapper.setProps({ options: ['Banana', 'Cherry'] })

    expect(document.querySelectorAll('[role="option"]')).toHaveLength(2)
    expect(input.attributes('aria-activedescendant')).toBeUndefined()
  })

  it('should remove aria-activedescendant when the parent replaces the options with as many others', async () => {
    await wrapper.setProps({ options: ['Date', 'Elderberry', 'Fig'] })

    expect(document.querySelectorAll('[role="option"]')).toHaveLength(3)
    expect(input.attributes('aria-activedescendant')).toBeUndefined()
  })
})

// Documented in combobox.md, "Custom filtering": which closes clear a controlled search term.
it.each([
  { closedBy: 'Escape', resetSearchTermOnBlur: true, expected: '' },
  { closedBy: 'the parent', resetSearchTermOnBlur: true, expected: 'abc' },
  { closedBy: 'Escape', resetSearchTermOnBlur: false, expected: 'abc' },
])('has the search term "$expected" after $closedBy closes it, with resetSearchTermOnBlur $resetSearchTermOnBlur', async ({ closedBy, resetSearchTermOnBlur, expected }) => {
  const open = ref(true)
  const searchTerm = ref('')
  const wrapper = mount(() => h(ComboboxRoot, {
    'open': open.value,
    'onUpdate:open': (value: boolean) => { open.value = value },
    'filter': null,
    resetSearchTermOnBlur,
  }, () => [h(ComboboxInput, {
    'modelValue': searchTerm.value,
    'onUpdate:modelValue': (value: string) => { searchTerm.value = value },
    'displayValue': () => '',
  }), h(ComboboxContent, () => h(ComboboxItem, { value: 'a' }, () => 'a'))]), { attachTo: document.body })
  await wrapper.get('input').setValue('abc')

  if (closedBy === 'Escape')
    await wrapper.get('input').trigger('keydown', { key: 'Escape' })
  else
    open.value = false
  await new Promise(resolve => setTimeout(resolve, 20))

  expect(open.value).toBe(false)
  expect(searchTerm.value).toBe(expected)
  wrapper.unmount()
})
