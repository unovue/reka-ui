import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { PopoverAnchor, PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from '.'

interface FixtureOptions {
  /** Render two buttons in the content instead of plain text. */
  tabbableContent?: boolean
  /** Cancel the content's `openAutoFocus`. */
  preventOpenAutoFocus?: boolean
  /** Render the input next to a `PopoverTrigger` inside the anchor instead of opening on focus. */
  triggerInAnchor?: boolean
}

let unmount: (() => void) | undefined

function mountAnchoredPopover(options: FixtureOptions = {}) {
  const open = ref(false)
  const Fixture = defineComponent({
    setup() {
      const input = () => h('input', {
        'data-testid': 'input',
        'onFocus': () => {
          if (!options.triggerInAnchor)
            open.value = true
        },
      })
      return () => h('div', { style: 'padding: 100px;' }, [
        h(PopoverRoot, { 'open': open.value, 'onUpdate:open': (value: boolean) => (open.value = value) }, () => [
          options.triggerInAnchor
            ? h(PopoverAnchor, null, () => [input(), h(PopoverTrigger, { 'data-testid': 'trigger' }, () => 'Open')])
            : h(PopoverAnchor, { asChild: true }, input),
          h(PopoverPortal, null, () => h(PopoverContent, {
            'data-testid': 'content',
            // The anchor is outside the content: the input's own `focusin` would dismiss the
            // popover it has just opened, so an input that opens on focus has to keep it open.
            'onFocusOutside': (event: Event) => {
              if (!options.triggerInAnchor)
                event.preventDefault()
            },
            'onOpenAutoFocus': (event: Event) => {
              if (options.preventOpenAutoFocus)
                event.preventDefault()
            },
          }, () => options.tabbableContent
            ? [h('button', { 'data-testid': 'item' }, 'Item 1'), h('button', 'Item 2')]
            : 'No results')),
        ]),
      ])
    },
  })
  const wrapper = mount(Fixture, { attachTo: document.body })
  unmount = () => wrapper.unmount()
  const get = <T extends HTMLElement = HTMLElement>(id: string) => document.querySelector<T>(`[data-testid="${id}"]`)
  return { get }
}

// The mount auto-focus runs a tick after the content mounts; give it time to (not) move focus.
const settle = () => new Promise(resolve => setTimeout(resolve, 100))

describe('given a Popover opened by an input used as its anchor, in a real browser', () => {
  afterEach(() => {
    unmount?.()
    unmount = undefined
  })

  it('keeps focus in the input so typing continues when the content has nothing tabbable', async () => {
    const { get } = mountAnchoredPopover()

    await userEvent.click(get('input')!)
    await expect.poll(() => get('content')).not.toBeNull()
    await settle()
    await userEvent.keyboard('abc')

    expect(document.activeElement).toBe(get('input'))
    expect(get<HTMLInputElement>('input')!.value).toBe('abc')
  })

  it('moves focus to the first tabbable element of the content by default', async () => {
    const { get } = mountAnchoredPopover({ tabbableContent: true })

    await userEvent.click(get('input')!)
    await expect.poll(() => document.activeElement).toBe(get('item'))
  })

  it('keeps focus in the input when openAutoFocus is prevented, even with tabbable content', async () => {
    const { get } = mountAnchoredPopover({ tabbableContent: true, preventOpenAutoFocus: true })

    await userEvent.click(get('input')!)
    await expect.poll(() => get('content')).not.toBeNull()
    await settle()
    await userEvent.keyboard('abc')

    expect(document.activeElement).toBe(get('input'))
    expect(get<HTMLInputElement>('input')!.value).toBe('abc')
  })

  it('moves focus into the content when a trigger inside the anchor opens it', async () => {
    const { get } = mountAnchoredPopover({ tabbableContent: true, triggerInAnchor: true })

    await userEvent.click(get('trigger')!)
    await expect.poll(() => document.activeElement).toBe(get('item'))
  })
})
