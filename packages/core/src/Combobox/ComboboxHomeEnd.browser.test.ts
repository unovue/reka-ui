import type { VueWrapper } from '@vue/test-utils'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h } from 'vue'
import { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxRoot, ComboboxViewport } from '.'

let wrapper: VueWrapper | undefined

interface Options {
  homeEndMovesCaret: boolean
  insideContent: boolean
  /** Keep the list closed no matter what the user types. */
  forceClosed?: boolean
}
let selected: unknown
let openRequests: boolean[] = []

function mountCombobox({ homeEndMovesCaret, insideContent, forceClosed }: Options) {
  document.body.innerHTML = ''
  selected = undefined
  openRequests = []
  const input = () => h(ComboboxInput, { 'data-testid': 'input', homeEndMovesCaret })
  const items = () => h(ComboboxViewport, null, () => ['Apple', 'Banana', 'Cherry'].map(value => h(ComboboxItem, { key: value, value }, () => value)))
  const Fixture = defineComponent({
    setup: () => () => h(ComboboxRoot, {
      'ignoreFilter': true,
      ...(forceClosed ? { open: false } : { defaultOpen: insideContent }),
      'onUpdate:modelValue': (value: unknown) => selected = value,
      'onUpdate:open': (value: boolean) => openRequests.push(value),
    }, () => insideContent
      ? h(ComboboxContent, null, () => [input(), items()])
      : [h(ComboboxAnchor, null, () => input()), h(ComboboxContent, null, () => items())]),
  })
  wrapper = mount(Fixture, { attachTo: document.body })
}

const input = () => document.querySelector<HTMLInputElement>('[data-testid="input"]')!
const highlighted = () => document.querySelector('[data-highlighted]')?.textContent?.trim()
const caret = () => [input().selectionStart, input().selectionEnd]

async function typeText() {
  await userEvent.click(input())
  await userEvent.keyboard('hello')
  await expect.poll(highlighted).toBe('Apple')
}

describe('given a Combobox where Home and End keep the default behaviour', () => {
  afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
  })

  it.each([false, true])('highlights the first and last item and leaves the caret alone (input inside content: %s)', async (insideContent) => {
    mountCombobox({ homeEndMovesCaret: false, insideContent })
    await typeText()

    await userEvent.keyboard('{End}')
    await expect.poll(highlighted).toBe('Cherry')
    expect(caret()).toEqual([5, 5])

    await userEvent.keyboard('{Home}')
    await expect.poll(highlighted).toBe('Apple')
    expect(caret()).toEqual([5, 5])
  })
})

describe('given a Combobox with homeEndMovesCaret', () => {
  afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
  })

  it.each([false, true])('moves the caret and keeps the highlight (input inside content: %s)', async (insideContent) => {
    mountCombobox({ homeEndMovesCaret: true, insideContent })
    await typeText()

    await userEvent.keyboard('{Home}')
    expect(caret()).toEqual([0, 0])
    await userEvent.keyboard('{End}')
    expect(caret()).toEqual([5, 5])
    expect(highlighted()).toBe('Apple')

    await userEvent.keyboard('{Shift>}{Home}{/Shift}')
    expect(caret()).toEqual([0, 5])
    expect(highlighted()).toBe('Apple')
  })

  it.each([false, true])('keeps ArrowDown, ArrowUp and Enter working (input inside content: %s)', async (insideContent) => {
    mountCombobox({ homeEndMovesCaret: true, insideContent })
    await typeText()

    await userEvent.keyboard('{ArrowDown}')
    await expect.poll(highlighted).toBe('Banana')
    await userEvent.keyboard('{ArrowDown}')
    await expect.poll(highlighted).toBe('Cherry')
    await userEvent.keyboard('{ArrowUp}')
    await expect.poll(highlighted).toBe('Banana')

    await userEvent.keyboard('{Enter}')
    await expect.poll(() => selected).toBe('Banana')
  })

  it('moves the caret while the list is closed, without opening it', async () => {
    mountCombobox({ homeEndMovesCaret: true, insideContent: false, forceClosed: true })
    await userEvent.click(input())
    await userEvent.keyboard('hello')
    expect(input().value).toBe('hello')
    expect(document.querySelector('[role="listbox"]')).toBeNull()
    input().setSelectionRange(3, 3)
    // Typing asks to open the list, only Home and End matter from here
    openRequests = []

    await userEvent.keyboard('{Home}')
    expect(caret()).toEqual([0, 0])
    await userEvent.keyboard('{End}')
    expect(caret()).toEqual([5, 5])
    expect(openRequests).toEqual([])
  })
})
