import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { cdp, server, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref } from 'vue'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '.'

type ActivationMode = 'automatic' | 'manual'

/** Controlled Tabs: every request to change the tab is an `update:modelValue`, so `updates` counts them. */
function mountTabs(initialMode: ActivationMode, trigger: Record<string, unknown> = {}, accept = true) {
  document.body.innerHTML = ''
  const value = ref('one')
  const activationMode = ref(initialMode)
  const updates: string[] = []
  mount(defineComponent({
    setup: () => () => [
      h('label', { 'for': 'tab-two', 'data-testid': 'label' }, 'Label of two'),
      h(TabsRoot, {
        'activationMode': activationMode.value,
        'modelValue': value.value,
        'onUpdate:modelValue': (v: string) => {
          updates.push(v)
          if (accept)
            value.value = v
        },
      }, () => [
        h(TabsList, () => [
          h(TabsTrigger, { ...trigger, 'value': 'one', 'data-testid': 'one' }, () => 'One'),
          h(TabsTrigger, { ...trigger, 'value': 'two', 'id': 'tab-two', 'data-testid': 'two' }, () => 'Two'),
          h(TabsTrigger, { ...trigger, 'value': 'three', 'disabled': true, 'data-testid': 'three' }, () => 'Three'),
        ]),
        ...['one', 'two', 'three'].map(tab => h(TabsContent, { key: tab, value: tab }, () => `${tab} content`)),
      ]),
    ],
  }), { attachTo: document.body })
  const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!
  return { get, updates, value, activationMode }
}

/** A real touch tap, through CDP: Chromium follows it with the compatibility mouse events and a click. */
async function tap(element: HTMLElement) {
  // CDP input uses top-level viewport coordinates; the test runs inside an iframe.
  const rect = element.getBoundingClientRect()
  const frame = window.frameElement as HTMLElement
  const frameRect = frame.getBoundingClientRect()
  const scale = frameRect.width / frame.offsetWidth
  const point = {
    x: Math.round(frameRect.left + (rect.left + rect.width / 2) * scale),
    y: Math.round(frameRect.top + (rect.top + rect.height / 2) * scale),
  }
  const send = (method: string, params: Record<string, unknown>) => (cdp() as any).send(method, params)
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

afterEach(() => {
  document.body.innerHTML = ''
})

it('uses the current activation mode when focus moves after mount', async () => {
  const { get, updates, activationMode } = mountTabs('automatic')
  activationMode.value = 'manual'
  await nextTick()
  get('two').focus()
  expect(updates).toEqual([])
  expect(get('one').getAttribute('aria-selected')).toBe('true')

  get('one').focus()
  activationMode.value = 'automatic'
  await nextTick()
  get('two').focus()
  expect(updates).toEqual(['two'])
  await expect.poll(() => get('two').getAttribute('aria-selected')).toBe('true')
})

describe.each(['automatic', 'manual'] as const)('given a TabsTrigger in a real browser (activationMode: %s)', (activationMode) => {
  describe('given a click with no press before it', () => {
    it('activates the tab on a scripted click', async () => {
      const { get, updates } = mountTabs(activationMode)
      get('two').click()
      expect(updates).toEqual(['two'])
      await expect.poll(() => get('two').getAttribute('data-state')).toBe('active')
    })

    it('activates the tab on a click event dispatched by hand', async () => {
      const { get, updates } = mountTabs(activationMode)
      get('two').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
      expect(updates).toEqual(['two'])
    })

    it('activates the tab from its label, once', async () => {
      const { get, updates } = mountTabs(activationMode)
      await userEvent.click(get('label'))
      expect(updates).toEqual(['two'])
      await expect.poll(() => get('two').getAttribute('data-state')).toBe('active')
    })

    it('activates a tab that is not a button', async () => {
      const { get, updates } = mountTabs(activationMode, { as: 'div' })
      get('two').click()
      expect(updates).toEqual(['two'])
    })

    it.each(['button', 'div'])('leaves a disabled tab alone (as: %s)', async (as) => {
      const { get, updates } = mountTabs(activationMode, { as })
      get('three').click()
      get('three').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
      expect(updates).toEqual([])
      expect(get('one').getAttribute('data-state')).toBe('active')
    })

    it('leaves a click the consumer prevented alone', async () => {
      const { get, updates } = mountTabs(activationMode, { onClickCapture: (event: Event) => event.preventDefault() })
      get('two').click()
      expect(updates).toEqual([])
    })

    it('activates on each scripted click, also after presses and keys', async () => {
      const { get, updates } = mountTabs(activationMode)
      await userEvent.click(get('two'))
      await userEvent.keyboard('{Enter}')
      await userEvent.keyboard(' ')
      updates.length = 0
      get('one').click()
      expect(updates).toEqual(['one'])
      get('two').click()
      expect(updates).toEqual(['one', 'two'])
    })
  })

  describe('given a mouse', () => {
    it('activates once on a click', async () => {
      const { get, updates } = mountTabs(activationMode)
      await userEvent.click(get('two'))
      expect(updates).toEqual(['two'])
      expect(get('two').getAttribute('data-state')).toBe('active')
    })

    it('activates on the press, before the release', async () => {
      const { get, updates } = mountTabs(activationMode)
      const seen: string[] = []
      get('two').addEventListener('mousedown', () => queueMicrotask(() => seen.push(`mousedown:${updates.length}`)))
      get('two').addEventListener('click', () => seen.push(`click:${updates.length}`))
      await userEvent.click(get('two'))
      expect(seen).toEqual(['mousedown:1', 'click:1'])
      expect(updates).toEqual(['two'])
    })

    it('activates once per click on a double click', async () => {
      const { get, updates } = mountTabs(activationMode)
      await userEvent.dblClick(get('two'))
      expect(updates).toEqual(['two', 'two'])
    })

    it('does not activate on a Control click', async () => {
      const { get, updates } = mountTabs(activationMode)
      await userEvent.click(get('two'), { modifiers: ['Control'] })
      expect(updates).toEqual([])
    })

    it.each(['right', 'middle'] as const)('does not activate on a %s click', async (button) => {
      const { get, updates } = mountTabs(activationMode)
      await userEvent.click(get('two'), { button })
      expect(updates).toEqual([])
    })

    it('does not activate when the consumer prevents the press', async () => {
      const { get, updates } = mountTabs(activationMode, { onMousedownCapture: (event: Event) => event.preventDefault() })
      await userEvent.click(get('two'))
      expect(updates).toEqual([])
    })

    it('activates once on a click on a tab that is not a button', async () => {
      const { get, updates } = mountTabs(activationMode, { as: 'div' })
      await userEvent.click(get('two'))
      expect(updates).toEqual(['two'])
    })
  })

  describe('given a touch', () => {
    // The tap goes through CDP, which only Chromium has.
    it.skipIf(server.browser !== 'chromium')('activates once on a tap', async () => {
      const { get, updates } = mountTabs(activationMode)
      await tap(get('two'))
      await expect.poll(() => updates).toEqual(['two'])
      await new Promise(resolve => setTimeout(resolve, 400))
      expect(updates).toEqual(['two'])
    })
  })

  describe('given the keyboard', () => {
    it('activates as before with the arrows, Enter and Space', async () => {
      const { get, updates } = mountTabs(activationMode)
      get('one').focus()
      await userEvent.keyboard('{ArrowRight}')
      expect(document.activeElement).toBe(get('two'))
      if (activationMode === 'automatic') {
        expect(updates).toEqual(['two'])
      }
      else {
        expect(updates).toEqual([])
        await userEvent.keyboard('{Enter}')
        expect(updates).toEqual(['two'])
      }
      updates.length = 0
      await userEvent.keyboard('{Enter}')
      expect(updates).toEqual(['two'])
      await userEvent.keyboard(' ')
      expect(updates).toEqual(['two', 'two'])
    })

    it('activates once per key on a tab that is not a button', async () => {
      const { get, updates } = mountTabs(activationMode, { as: 'div' })
      get('one').focus()
      await userEvent.keyboard('{ArrowRight}')
      updates.length = 0
      await userEvent.keyboard('{Enter}')
      await userEvent.keyboard(' ')
      expect(updates).toEqual(['two', 'two'])
      // No click follows a key on an element that is not a button: the next scripted click still activates.
      get('one').click()
      expect(updates).toEqual(['two', 'two', 'one'])
    })
  })
})

describe.each(['automatic', 'manual'] as const)('given a parent that refuses every tab change, in a real browser (activationMode: %s)', (activationMode) => {
  it('is not asked again by the click of a mouse click', async () => {
    const { get, updates } = mountTabs(activationMode, {}, false)
    await userEvent.click(get('two'))
    // The press asks. In automatic mode the focus it gives the tab asks too, as it always did; the click never does.
    expect(updates).toEqual(activationMode === 'automatic' ? ['two', 'two'] : ['two'])
    expect(get('one').getAttribute('data-state')).toBe('active')
  })

  it('is asked once per key', async () => {
    const { get, updates } = mountTabs(activationMode, {}, false)
    get('two').focus()
    updates.length = 0
    await userEvent.keyboard('{Enter}')
    expect(updates).toEqual(['two'])
    await userEvent.keyboard(' ')
    expect(updates).toEqual(['two', 'two'])
  })

  it('is asked once by a click on the label', async () => {
    const { get, updates } = mountTabs(activationMode, {}, false)
    await userEvent.click(get('label'))
    expect(updates).toEqual(['two'])
  })
})

describe('given keys and presses that never end on the trigger, in a real browser', () => {
  const pause = () => new Promise(resolve => setTimeout(resolve, 30))

  it('activates once when another key is released while Space is held', async () => {
    const { get, updates } = mountTabs('manual')
    get('two').focus()
    await userEvent.keyboard('[Space>]')
    expect(updates).toEqual(['two'])
    await userEvent.keyboard('a')
    await pause()
    await userEvent.keyboard('[/Space]')
    await pause()
    expect(updates).toEqual(['two'])
  })

  it('activates on a later click when the focus left while Space was held', async () => {
    const { get, updates } = mountTabs('manual')
    get('two').focus()
    // The key goes down and never comes up here: the window lost the focus meanwhile.
    get('two').dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }))
    get('two').blur()
    expect(updates).toEqual(['two'])
    get('one').click()
    get('two').click()
    expect(updates).toEqual(['two', 'one', 'two'])
  })

  it('activates on a later click after a press that was never released', async () => {
    const { get, updates } = mountTabs('manual')
    get('two').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }))
    expect(updates).toEqual(['two'])
    get('one').click()
    get('two').click()
    expect(updates).toEqual(['two', 'one', 'two'])
  })
})
