import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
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
  /** Leave `focusOutside` alone, where the other cases cancel it for the input that opens on focus. */
  plainFocusOutside?: boolean
  /** Cancel `focusOutside` when the focus lands on the button outside. */
  keepOpenOnOutsideButton?: boolean
}

let unmount: (() => void) | undefined

function mountAnchoredPopover(options: FixtureOptions = {}) {
  const open = ref(false)
  const onFocusOutside = vi.fn()
  const onInteractOutside = vi.fn()
  const onOpenChange = vi.fn()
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
        h(PopoverRoot, {
          'open': open.value,
          'onUpdate:open': (value: boolean) => {
            onOpenChange(value)
            open.value = value
          },
        }, () => [
          options.triggerInAnchor
            ? h(PopoverAnchor, null, () => [input(), h(PopoverTrigger, { 'data-testid': 'trigger' }, () => 'Open')])
            : h(PopoverAnchor, { asChild: true }, input),
          h(PopoverPortal, null, () => h(PopoverContent, {
            'data-testid': 'content',
            // The anchor is outside the content: the input's own `focusin` would dismiss the
            // popover it has just opened, so an input that opens on focus has to keep it open.
            'onFocusOutside': (event: Event) => {
              onFocusOutside((event.target as HTMLElement).dataset.testid)
              if (options.plainFocusOutside ? options.keepOpenOnOutsideButton && (event.target as HTMLElement).dataset.testid === 'outside' : !options.triggerInAnchor)
                event.preventDefault()
            },
            'onInteractOutside': (event: Event) => onInteractOutside((event.target as HTMLElement).dataset.testid),
            'onOpenAutoFocus': (event: Event) => {
              if (options.preventOpenAutoFocus)
                event.preventDefault()
            },
          }, () => options.tabbableContent
            ? [h('button', { 'data-testid': 'item' }, 'Item 1'), h('button', 'Item 2')]
            : 'No results')),
        ]),
        h('button', { 'data-testid': 'outside' }, 'Outside'),
      ])
    },
  })
  const wrapper = mount(Fixture, { attachTo: document.body })
  unmount = () => wrapper.unmount()
  const get = <T extends HTMLElement = HTMLElement>(id: string) => document.querySelector<T>(`[data-testid="${id}"]`)
  return { get, open, onFocusOutside, onInteractOutside, onOpenChange }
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

  it('keeps focus in the input when the only tabbable element of the content is hidden', async () => {
    const { get } = mountAnchoredPopover({ tabbableContent: true })
    const style = document.createElement('style')
    style.textContent = '[data-testid="content"] button { display: none; }'
    document.head.append(style)
    onTestFinished(() => style.remove())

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

describe('given a Popover opened by an input used as its anchor, with nothing cancelled, in a real browser', () => {
  afterEach(() => {
    unmount?.()
    unmount = undefined
  })

  it('stays open each time the input opens it, not only the first', async () => {
    const { get, open, onOpenChange } = mountAnchoredPopover({ plainFocusOutside: true })

    for (let time = 1; time <= 3; time++) {
      await userEvent.click(get('input')!)
      await expect.poll(() => get('content')).not.toBeNull()
      await settle()
      expect(open.value, `open ${time}`).toBe(true)
      expect(get('content')).not.toBeNull()
      expect(document.activeElement).toBe(get('input'))
      // The popover never asked to close.
      expect(onOpenChange).not.toHaveBeenCalled()

      // Closed by the consumer, and the focus taken elsewhere, so the next click focuses the input again.
      open.value = false
      get('input')!.blur()
      await expect.poll(() => get('content')).toBeNull()
    }
  })

  it('stays open when the input is focused from the keyboard', async () => {
    const { get, open, onOpenChange } = mountAnchoredPopover({ plainFocusOutside: true })
    // Forwards into the input, then on to the button outside and back into the input.
    for (const keys of ['{Tab}', '{Tab}{Shift>}{Tab}{/Shift}']) {
      await userEvent.keyboard(keys)
      expect(document.activeElement).toBe(get('input'))
      await expect.poll(() => get('content')).not.toBeNull()
      await settle()
      expect(open.value, keys).toBe(true)
      expect(onOpenChange).not.toHaveBeenCalled()
      open.value = false
      await expect.poll(() => get('content')).toBeNull()
    }
  })

  it('still closes when the focus moves to an element outside', async () => {
    const { get, open, onFocusOutside, onInteractOutside } = mountAnchoredPopover({ plainFocusOutside: true })
    await userEvent.click(get('input')!)
    await expect.poll(() => get('content')).not.toBeNull()
    await settle()

    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('outside'))
    await expect.poll(() => open.value).toBe(false)
    expect(onFocusOutside).toHaveBeenLastCalledWith('outside')
    expect(onInteractOutside).toHaveBeenLastCalledWith('outside')
  })

  it('lets the consumer keep it open when the focus moves to an element outside', async () => {
    const { get, open, onFocusOutside } = mountAnchoredPopover({ plainFocusOutside: true, keepOpenOnOutsideButton: true })
    await userEvent.click(get('input')!)
    await expect.poll(() => get('content')).not.toBeNull()
    await settle()

    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('outside'))
    await settle()
    expect(onFocusOutside).toHaveBeenLastCalledWith('outside')
    expect(open.value).toBe(true)
  })

  it('still closes on a press on the input while it is open', async () => {
    const { get, open } = mountAnchoredPopover({ plainFocusOutside: true })
    await userEvent.click(get('input')!)
    await expect.poll(() => get('content')).not.toBeNull()
    await settle()

    await userEvent.click(get('input')!)
    await expect.poll(() => open.value).toBe(false)
  })
})

describe('given a Popover closed with Escape after the focus has been on its anchor, in a real browser', () => {
  afterEach(() => {
    unmount?.()
    unmount = undefined
  })

  it('returns the focus to the trigger when the focus is back in the content', async () => {
    const { get } = mountAnchoredPopover({ tabbableContent: true, triggerInAnchor: true })
    await userEvent.click(get('trigger')!)
    await expect.poll(() => document.activeElement).toBe(get('item'))

    // To the input in the anchor, which keeps the popover open, and back into the content.
    get('input')!.focus()
    await settle()
    expect(get('content')).not.toBeNull()
    get('item')!.focus()

    await userEvent.keyboard('{Escape}')
    await expect.poll(() => get('content')).toBeNull()
    expect(document.activeElement).toBe(get('trigger'))
  })

  it('leaves the focus on the anchor input when it is there', async () => {
    const { get } = mountAnchoredPopover({ tabbableContent: true, triggerInAnchor: true })
    await userEvent.click(get('trigger')!)
    await expect.poll(() => document.activeElement).toBe(get('item'))
    get('input')!.focus()
    await settle()

    await userEvent.keyboard('{Escape}')
    await expect.poll(() => get('content')).toBeNull()
    expect(document.activeElement).toBe(get('input'))
  })
})
