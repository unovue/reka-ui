import type { DOMWrapper, VueWrapper } from '@vue/test-utils'
import type { PropType, VNode } from 'vue'
import { findByText, fireEvent } from '@testing-library/vue'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { defineComponent, h, nextTick, ref, watchEffect } from 'vue'
import { ConfigProvider } from '@/ConfigProvider'
import { DialogContent, DialogRoot, DialogTitle } from '@/Dialog'
import { PopoverContent, PopoverRoot, PopoverTrigger } from '@/Popover'
import { ToastAction, ToastClose, ToastDescription, ToastProvider, ToastRoot, ToastTitle, ToastViewport } from '.'
import Toast from './story/_Toast.vue'
import { VIEWPORT_PAUSE, VIEWPORT_RESUME } from './utils'

const CLOSE_TEXT = 'Close'

const ToastWithAction = defineComponent({
  props: {
    closeOnClick: {
      type: Boolean,
      default: undefined,
    },
  },
  setup() {
    const open = ref(true)
    const actionClicks = ref(0)

    return {
      open,
      actionClicks,
    }
  },
  render() {
    return h(ToastProvider, null, {
      default: () => [
        h(ToastRoot, {
          'open': this.open,
          'onUpdate:open': (value: boolean) => {
            this.open = value
          },
        }, {
          default: () => [
            h(ToastDescription, null, { default: () => 'Action available' }),
            h(ToastAction, {
              altText: 'Perform action',
              closeOnClick: this.closeOnClick,
              onClick: () => {
                this.actionClicks += 1
              },
            }, { default: () => 'Undo' }),
          ],
        }),
        h(ToastViewport),
      ],
    })
  },
})

describe('given a default Toast', () => {
  let wrapper: VueWrapper<InstanceType<typeof Toast>>
  let trigger: DOMWrapper<HTMLElement>
  let closeButton: HTMLElement

  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(Toast, { attachTo: document.body })
    trigger = wrapper.find('button')
  })

  afterEach(() => {
    wrapper.unmount()
  })

  it('should have visible toast that is focusable', async () => {
    // Open toast
    await fireEvent.click(trigger.element)

    // Wait for toast to appear in DOM
    const toastText = await findByText(document.body, 'Scheduled: Catch up')

    // The visible toast element should be focusable
    const toastElement = toastText.closest('li')
    expect(toastElement).toBeTruthy()
    expect(toastElement?.getAttribute('tabindex')).toBe('0')
  })

  it('should have focus proxies that are focusable but not aria-hidden', async () => {
    await fireEvent.click(trigger.element)
    await findByText(document.body, 'Scheduled: Catch up')

    // The viewport renders head/tail focus proxies: tabbable sentinels
    // (tabindex="0") that catch focus entering or leaving the viewport and
    // redirect it onto a toast. A tabbable element must not be aria-hidden,
    // otherwise axe reports an `aria-hidden-focus` violation.
    const proxies = Array.from(
      document.querySelectorAll<HTMLElement>('[tabindex="0"]'),
    ).filter(el => el.style.position === 'fixed')

    expect(proxies).toHaveLength(2)
    for (const proxy of proxies)
      expect(proxy.getAttribute('aria-hidden')).toBeNull()
  })

  it('should proxy focus out of the viewport on shift+Tab', async () => {
    await fireEvent.click(trigger.element)
    await findByText(document.body, 'Scheduled: Catch up')

    // Shift+Tab on the focused viewport hands focus to the head proxy (through
    // its template ref) so the browser can move it on to the preceding
    // document. Focus arrives from inside the viewport, so the proxy must not
    // bounce it back onto a toast.
    const viewport = document.querySelector<HTMLElement>('ol[tabindex="-1"]')
    expect(viewport).toBeTruthy()
    const headProxy = viewport!.previousElementSibling
    viewport!.focus()
    await fireEvent.keyDown(viewport!, { key: 'Tab', shiftKey: true })

    expect(document.activeElement).toBe(headProxy)
  })

  it('should pass axe accessibility tests', async () => {
    expect(await axe(document.body)).toHaveNoViolations()

    // open toast
    wrapper.find('button').element.click()
    await nextTick()
    expect(await axe(document.body)).toHaveNoViolations()
  })

  it('should announce title and description as plain text (not JSON)', async () => {
    await fireEvent.click(trigger.element)
    await findByText(document.body, 'Scheduled: Catch up')

    // ToastAnnounce renders the live region on the next animation frame
    // (see ToastAnnounce.vue's useRafFn) — wait for two RAFs so it's
    // guaranteed to be in the DOM.
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    })

    const liveRegion = document.querySelector('[role="alert"][aria-live]')
    expect(liveRegion).toBeTruthy()
    const text = liveRegion!.textContent ?? ''

    // Vue's `{{ array }}` would JSON-stringify the announceTextContent
    // array — guard against that regression by asserting the live region
    // does not contain JSON syntax characters.
    expect(text).not.toMatch(/[[\]"]/)

    // The toast title and description must both be part of the announced
    // text so screen-reader users actually hear the toast.
    expect(text).toContain('Scheduled: Catch up')
  })

  it('should expose the live region to assistive technology (not aria-hidden)', async () => {
    await fireEvent.click(trigger.element)
    await findByText(document.body, 'Scheduled: Catch up')

    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    })

    const liveRegion = document.querySelector('[role="alert"][aria-live]')
    expect(liveRegion).toBeTruthy()

    // A live region inside an aria-hidden subtree is ignored by screen readers,
    // so the toast would never be announced.
    expect(liveRegion!.closest('[aria-hidden="true"]')).toBeNull()
  })

  it('should remove viewport event listeners when the toast is dismissed', async () => {
    await fireEvent.click(trigger.element)
    await findByText(document.body, 'Scheduled: Catch up')

    // The toast registers pause/resume listeners on the shared viewport while
    // it is mounted; dismissing it must tear them down so the detached toast
    // (and its listeners) can be garbage collected.
    const viewport = document.querySelector('ol')!
    const removeEventListener = vi.spyOn(viewport, 'removeEventListener')

    const closeButton = await findByText(document.body, CLOSE_TEXT)
    await fireEvent.click(closeButton)
    await nextTick()

    expect(removeEventListener).toHaveBeenCalledWith(VIEWPORT_PAUSE, expect.any(Function))
    expect(removeEventListener).toHaveBeenCalledWith(VIEWPORT_RESUME, expect.any(Function))
  })

  describe('after clicking the trigger', () => {
    beforeEach(async () => {
      fireEvent.click(trigger.element)
      closeButton = await findByText(document.body, CLOSE_TEXT)
    })

    it('should open the content', () => {
      expect(document.body.innerHTML).toContain(closeButton.innerHTML)
    })

    describe('when clicking close button', () => {
      beforeEach(async () => {
        await fireEvent.click(closeButton)
      })

      it('should close the content', () => {
        expect(document.body.innerHTML).not.toContain(closeButton.innerHTML)
      })
    })

    describe('when pressing escape', () => {
      beforeEach(() => {
        fireEvent.keyDown(closeButton, { key: 'Escape' })
      })

      it('should close the content', () => {
        expect(document.body.innerHTML).not.toContain(closeButton.innerHTML)
      })
    })

    describe('when pressing escape on the focused toast', () => {
      beforeEach(() => {
        closeButton.focus()
        fireEvent.keyDown(closeButton, { key: 'Escape' })
      })

      it('should move focus to the viewport', () => {
        expect(document.activeElement).toBe(document.querySelector('ol[tabindex="-1"]'))
      })
    })
  })
})

describe('toastProvider pause options', () => {
  type PauseOptions = { disableHoverPause?: boolean, disableWindowBlurPause?: boolean }
  type Interaction = 'pointermove' | 'focusin' | 'window blur'

  let wrapper: VueWrapper | undefined

  function mountToast(initial: PauseOptions = {}, duration = 1000) {
    const open = ref(true)
    const options = ref(initial)
    wrapper = mount(defineComponent({
      setup() {
        return () => h(ToastProvider, { duration, ...options.value }, () => [
          h(ToastRoot, {
            'open': open.value,
            'onUpdate:open': (value: boolean) => {
              open.value = value
            },
          }, () => [
            h(ToastDescription, null, () => 'Timeout toast'),
            h(ToastAction, { altText: 'Undo' }, () => 'Undo'),
          ]),
          h(ToastViewport),
        ])
      },
    }), { attachTo: document.body })
    return { open, options, viewport: () => wrapper!.find<HTMLElement>('ol').element }
  }

  async function interact(interaction: Interaction, viewport: HTMLElement) {
    if (interaction === 'pointermove')
      await fireEvent.pointerMove(viewport)
    else if (interaction === 'focusin')
      await fireEvent.focusIn(viewport)
    else
      await fireEvent.blur(window)
  }

  async function runDuration(ms = 1000) {
    vi.advanceTimersByTime(ms)
    await nextTick()
  }

  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
    vi.useRealTimers()
  })

  it.each<{ options: PauseOptions, interaction: Interaction, shouldPause: boolean }>([
    { options: {}, interaction: 'pointermove', shouldPause: true },
    { options: {}, interaction: 'focusin', shouldPause: true },
    { options: {}, interaction: 'window blur', shouldPause: true },
    { options: { disableHoverPause: true }, interaction: 'pointermove', shouldPause: false },
    { options: { disableHoverPause: true }, interaction: 'focusin', shouldPause: true },
    { options: { disableHoverPause: true }, interaction: 'window blur', shouldPause: true },
    { options: { disableWindowBlurPause: true }, interaction: 'pointermove', shouldPause: true },
    { options: { disableWindowBlurPause: true }, interaction: 'focusin', shouldPause: true },
    { options: { disableWindowBlurPause: true }, interaction: 'window blur', shouldPause: false },
    { options: { disableHoverPause: true, disableWindowBlurPause: true }, interaction: 'pointermove', shouldPause: false },
    { options: { disableHoverPause: true, disableWindowBlurPause: true }, interaction: 'focusin', shouldPause: true },
    { options: { disableHoverPause: true, disableWindowBlurPause: true }, interaction: 'window blur', shouldPause: false },
  ])('should pause on $interaction with $options: $shouldPause', async ({ options, interaction, shouldPause }) => {
    const { open, viewport } = mountToast(options)
    await nextTick()

    await interact(interaction, viewport())
    await runDuration()

    expect(open.value).toBe(shouldPause)
  })

  it('should resume when the pointer leaves while another toast is closing', async () => {
    const openA = ref(true)
    const openB = ref(true)
    wrapper = mount(defineComponent({
      setup() {
        return () => h(ToastProvider, { duration: 1000 }, () => [
          h(ToastRoot, {
            'open': openA.value,
            'forceMount': true,
            'duration': 100000,
            'onUpdate:open': (value: boolean) => {
              openA.value = value
            },
          }, () => h(ToastDescription, null, () => 'Closing toast')),
          h(ToastRoot, {
            'open': openB.value,
            'onUpdate:open': (value: boolean) => {
              openB.value = value
            },
          }, () => h(ToastDescription, null, () => 'Remaining toast')),
          h(ToastViewport),
        ])
      },
    }), { attachTo: document.body })
    await nextTick()

    const viewport = wrapper.find<HTMLElement>('ol').element
    await fireEvent.pointerMove(viewport)
    openA.value = false
    await nextTick()
    await fireEvent.pointerLeave(viewport)

    await runDuration(1500)

    expect(openB.value).toBe(false)
  })

  it.each<{ option: keyof PauseOptions, interaction: Interaction }>([
    { option: 'disableHoverPause', interaction: 'pointermove' },
    { option: 'disableWindowBlurPause', interaction: 'window blur' },
  ])('should pause when $option is turned off during a $interaction interaction', async ({ option, interaction }) => {
    const { open, options, viewport } = mountToast({ [option]: true })
    await nextTick()

    await interact(interaction, viewport())
    await runDuration(500)
    options.value = { [option]: false }
    await nextTick()
    await runDuration(1000)

    expect(open.value).toBe(true)
  })

  it.each<{ option: keyof PauseOptions, interaction: Interaction }>([
    { option: 'disableHoverPause', interaction: 'pointermove' },
    { option: 'disableWindowBlurPause', interaction: 'window blur' },
  ])('should resume when $option is turned on during a $interaction interaction', async ({ option, interaction }) => {
    const { open, options, viewport } = mountToast()
    await nextTick()

    await interact(interaction, viewport())
    await runDuration()
    expect(open.value).toBe(true)

    options.value = { [option]: true }
    await nextTick()
    await runDuration()

    expect(open.value).toBe(false)
  })

  it('should stay paused by focus when both options are turned on while focused and hovered', async () => {
    const { open, options, viewport } = mountToast()
    await nextTick()

    await fireEvent.focusIn(viewport())
    await fireEvent.pointerMove(viewport())
    options.value = { disableHoverPause: true, disableWindowBlurPause: true }
    await nextTick()
    await runDuration()

    expect(open.value).toBe(true)
  })

  it('should still expand on hover and focus when the hover pause is off', async () => {
    const { viewport } = mountToast({ disableHoverPause: true, disableWindowBlurPause: true }, 100000)
    await nextTick()
    expect(viewport().hasAttribute('data-expanded')).toBe(false)

    await fireEvent.pointerMove(viewport())
    expect(viewport().hasAttribute('data-expanded')).toBe(true)

    await fireEvent.pointerLeave(viewport())
    expect(viewport().hasAttribute('data-expanded')).toBe(false)

    await fireEvent.focusIn(viewport())
    expect(viewport().hasAttribute('data-expanded')).toBe(true)
  })

  it('should pause while a toast is pressed when the hover pause is off', async () => {
    const { open, viewport } = mountToast({ disableHoverPause: true })
    await nextTick()

    await fireEvent.pointerDown(viewport().querySelector('li')!)
    await fireEvent.pointerMove(viewport())
    await runDuration()
    expect(open.value).toBe(true)

    await fireEvent.pointerUp(window)
    await runDuration()
    expect(open.value).toBe(false)
  })

  it('should keep a focused toast paused when the window loses focus and the blur pause is off', async () => {
    const { open, viewport } = mountToast({ disableWindowBlurPause: true })
    await nextTick()

    // The window losing focus fires `focusout` without moving the active element.
    const action = viewport().querySelector('button')!
    action.focus()
    await fireEvent.focusOut(action)
    await fireEvent.blur(window)
    await runDuration()

    expect(open.value).toBe(true)
  })

  it.each([
    { disableWindowBlurPause: true, shouldStayOpen: false },
    { disableWindowBlurPause: false, shouldStayOpen: true },
  ])('should leave the next toast paused when the last toast closes while focused in a blurred window with $disableWindowBlurPause: $shouldStayOpen', async ({ disableWindowBlurPause, shouldStayOpen }) => {
    const hasFocus = vi.spyOn(document, 'hasFocus')
    const { open, viewport } = mountToast({ disableWindowBlurPause })
    await nextTick()

    const action = viewport().querySelector('button')!
    action.focus()
    hasFocus.mockReturnValue(false)
    await fireEvent.focusOut(action)
    await fireEvent.blur(window)

    // Closed from code, and another toast is shown while the window is still blurred.
    open.value = false
    for (let i = 0; i < 10 && document.querySelector('li'); i++)
      await nextTick()
    expect(document.querySelector('li')).toBeNull()
    open.value = true
    await nextTick()
    await runDuration()

    expect(open.value).toBe(shouldStayOpen)
    hasFocus.mockRestore()
  })
})

const PausableToasts = defineComponent({
  setup() {
    const open = ref({ first: true, second: true })
    return { open }
  },
  render() {
    const toast = (name: 'first' | 'second') => h(ToastRoot, {
      'key': name,
      'open': this.open[name],
      'onUpdate:open': (value: boolean) => {
        this.open[name] = value
      },
    }, {
      default: () => [
        h(ToastDescription, null, { default: () => name }),
        h(ToastClose, { 'data-close': name }, { default: () => CLOSE_TEXT }),
      ],
    })
    return h(ToastProvider, { duration: 1000 }, {
      default: () => [toast('first'), toast('second'), h(ToastViewport)],
    })
  },
})

describe('given toasts whose close timers are paused', () => {
  let wrapper: VueWrapper<InstanceType<typeof PausableToasts>>
  let viewport: HTMLElement

  async function flush() {
    for (let i = 0; i < 5; i++)
      await nextTick()
  }

  async function waitForUnmount(selector = 'li') {
    for (let i = 0; i < 10 && document.querySelector(selector); i++)
      await nextTick()
    expect(document.querySelector(selector)).toBeNull()
  }

  async function reopenFirst() {
    wrapper.vm.open.first = true
    await flush()
  }

  async function runDuration() {
    vi.advanceTimersByTime(1000)
    await flush()
  }

  // A keyboard-activated click is a PointerEvent with an empty pointerType.
  function keyboardClick(element: Element) {
    const event = new MouseEvent('click', { bubbles: true })
    Object.defineProperty(event, 'pointerType', { value: '' })
    element.dispatchEvent(event)
  }

  beforeEach(async () => {
    vi.useFakeTimers()
    document.body.innerHTML = ''
    wrapper = mount(PausableToasts, { attachTo: document.body })
    await flush()
    viewport = document.querySelector('ol')!
  })

  afterEach(() => {
    wrapper.unmount()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  describe('when the last toast closes while hovered', () => {
    beforeEach(async () => {
      await fireEvent.pointerMove(viewport)
    })

    it('should not leave the next toast paused after Escape', async () => {
      await fireEvent.keyDown(document.querySelector('[data-close="first"]')!, { key: 'Escape' })
      await fireEvent.keyDown(document.querySelector('[data-close="second"]')!, { key: 'Escape' })
      await waitForUnmount()
      await reopenFirst()
      await runDuration()
      expect(wrapper.vm.open.first).toBe(false)
    })

    it('should not leave the next toast paused after a mouse click on close', async () => {
      wrapper.vm.open.second = false
      await fireEvent.click(document.querySelector('[data-close="first"]')!)
      await waitForUnmount()
      await reopenFirst()
      await runDuration()
      expect(wrapper.vm.open.first).toBe(false)
    })

    it('should not leave the next toast paused after closing from code', async () => {
      wrapper.vm.open = { first: false, second: false }
      await waitForUnmount()
      await reopenFirst()
      await runDuration()
      expect(wrapper.vm.open.first).toBe(false)
    })
  })

  describe('when the last toast closes while the window is blurred', () => {
    beforeEach(async () => {
      vi.spyOn(document, 'hasFocus').mockReturnValue(false)
      window.dispatchEvent(new Event('blur'))
      wrapper.vm.open = { first: false, second: false }
      await waitForUnmount()
    })

    function focusWindow() {
      vi.mocked(document.hasFocus).mockReturnValue(true)
      window.dispatchEvent(new Event('focus'))
    }

    it('should keep a toast opened while blurred paused until the window gets focus', async () => {
      await reopenFirst()
      await runDuration()
      expect(wrapper.vm.open.first).toBe(true)

      focusWindow()
      await runDuration()
      expect(wrapper.vm.open.first).toBe(false)
    })

    it('should not leave the next toast paused when the window gets focus with no toasts open', async () => {
      focusWindow()
      await reopenFirst()
      await runDuration()
      expect(wrapper.vm.open.first).toBe(false)
    })
  })

  describe('when one of two focused toasts is closed from the keyboard', () => {
    it('should keep the other paused until focus leaves the viewport', async () => {
      const closeFirst = document.querySelector<HTMLElement>('[data-close="first"]')!
      closeFirst.focus()
      await fireEvent.focusIn(closeFirst)
      keyboardClick(closeFirst)
      await waitForUnmount('[data-close="first"]')

      await runDuration()
      expect(wrapper.vm.open.second).toBe(true)

      const outside = document.createElement('button')
      document.body.append(outside)
      await fireEvent.focusOut(viewport, { relatedTarget: outside })
      await runDuration()
      expect(wrapper.vm.open.second).toBe(false)
    })
  })

  describe('when Escape closes only one of two hovered toasts', () => {
    it('should keep the other paused until the pointer leaves', async () => {
      await fireEvent.pointerMove(viewport)
      await fireEvent.keyDown(document.querySelector('[data-close="first"]')!, { key: 'Escape' })
      await flush()
      expect(wrapper.vm.open).toEqual({ first: false, second: true })

      await runDuration()
      expect(wrapper.vm.open.second).toBe(true)

      await fireEvent.pointerLeave(viewport)
      await runDuration()
      expect(wrapper.vm.open.second).toBe(false)
    })
  })
})

const ToastsOverDialog = defineComponent({
  setup() {
    const open = ref({ dialog: true, first: true, second: true })
    return { open }
  },
  render() {
    const toast = (name: 'first' | 'second') => h(ToastRoot, {
      'key': name,
      'open': this.open[name],
      'onUpdate:open': (value: boolean) => {
        this.open[name] = value
      },
    }, { default: () => h(ToastDescription, null, { default: () => name }) })
    return h(ToastProvider, null, {
      default: () => [
        h(DialogRoot, {
          'modal': false,
          'open': this.open.dialog,
          'onUpdate:open': (value: boolean) => {
            this.open.dialog = value
          },
        }, {
          default: () => h(DialogContent, { 'aria-describedby': undefined }, {
            default: () => h(DialogTitle, null, { default: () => 'Dialog' }),
          }),
        }),
        toast('first'),
        toast('second'),
        h(ToastViewport),
      ],
    })
  },
})

describe('given two toasts over an open dialog', () => {
  let wrapper: VueWrapper<InstanceType<typeof ToastsOverDialog>>

  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(ToastsOverDialog, { attachTo: document.body })
  })

  afterEach(() => {
    wrapper.unmount()
  })

  it('should close only the toast Escape is pressed in, and keep the dialog open', async () => {
    const first = (await findByText(document.body, 'first')).closest('li')!
    first.focus()
    await fireEvent.keyDown(first, { key: 'Escape' })

    expect(wrapper.vm.open).toEqual({ dialog: true, first: false, second: true })
  })

  it('should prevent the default of the Escape a toast closes on', async () => {
    const first = (await findByText(document.body, 'first')).closest('li')!
    first.focus()
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    first.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(true)
  })

  it('should close the dialog, and no toast, on Escape in the dialog', async () => {
    await fireEvent.keyDown(await findByText(document.body, 'Dialog'), { key: 'Escape' })

    expect(wrapper.vm.open).toEqual({ dialog: false, first: true, second: true })
  })
})

const PopoverInToast = defineComponent({
  props: {
    onToastEscapeKeyDown: Function as PropType<(event: KeyboardEvent) => void>,
  },
  setup() {
    const open = ref({ toast: true, popover: true })
    return { open }
  },
  render() {
    return h(ToastProvider, null, {
      default: () => [
        h(ToastRoot, {
          'open': this.open.toast,
          'onUpdate:open': (value: boolean) => {
            this.open.toast = value
          },
          'onEscapeKeyDown': this.onToastEscapeKeyDown,
        }, {
          default: () => h(PopoverRoot, {
            'open': this.open.popover,
            'onUpdate:open': (value: boolean) => {
              this.open.popover = value
            },
          }, {
            default: () => [
              h(PopoverTrigger, null, { default: () => 'More' }),
              h(PopoverContent, null, { default: () => 'Details' }),
            ],
          }),
        }),
        h(ToastViewport),
      ],
    })
  },
})

describe('given a toast with a popover open in it, without a portal', () => {
  let wrapper: VueWrapper<InstanceType<typeof PopoverInToast>>
  const onToastEscapeKeyDown = vi.fn()

  beforeEach(() => {
    document.body.innerHTML = ''
    onToastEscapeKeyDown.mockClear()
    wrapper = mount(PopoverInToast, { props: { onToastEscapeKeyDown }, attachTo: document.body })
  })

  afterEach(() => {
    wrapper.unmount()
  })

  it('should close the popover, and not the toast, on Escape in the popover', async () => {
    await fireEvent.keyDown(await findByText(document.body, 'Details'), { key: 'Escape' })

    expect(wrapper.vm.open).toEqual({ toast: true, popover: false })
    expect(onToastEscapeKeyDown).not.toHaveBeenCalled()
  })
})

describe('given a Toast with an action', () => {
  let wrapper: VueWrapper<InstanceType<typeof ToastWithAction>>

  afterEach(() => {
    wrapper.unmount()
  })

  it('should close the toast when action is clicked by default', async () => {
    wrapper = mount(ToastWithAction, { attachTo: document.body })

    const action = await findByText(document.body, 'Undo')
    await fireEvent.click(action)

    expect(wrapper.vm.actionClicks).toBe(1)
    expect(wrapper.vm.open).toBe(false)
    expect(action.closest('li')?.getAttribute('data-state')).toBe('closed')
  })

  it('should keep the toast open when action closeOnClick is false', async () => {
    wrapper = mount(ToastWithAction, {
      attachTo: document.body,
      props: { closeOnClick: false },
    })

    const action = await findByText(document.body, 'Undo')
    await fireEvent.click(action)

    expect(wrapper.vm.actionClicks).toBe(1)
    expect(wrapper.vm.open).toBe(true)
    expect(document.body.innerHTML).toContain('Action available')
  })

  it('should move focus to the viewport when the action is activated by keyboard', async () => {
    wrapper = mount(ToastWithAction, { attachTo: document.body })

    const action = await findByText(document.body, 'Undo')
    const viewport = action.closest('ol')
    action.focus()
    // A click from Enter / Space has an empty `pointerType`. jsdom does not support PointerEvent.
    const event = new MouseEvent('click', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'pointerType', { value: '' })
    action.dispatchEvent(event)
    await nextTick()

    expect(wrapper.vm.open).toBe(false)
    expect(viewport).toHaveFocus()
  })
})

describe('given a ToastTitle and ToastDescription outside a managed toast', () => {
  // Vue only falls attrs through a fragment root in development, so a root that
  // is not a single element loses `class` / `id` in a production build.
  it.each([
    ['ToastTitle', ToastTitle],
    ['ToastDescription', ToastDescription],
  ])('%s should render a single root element', (_, component) => {
    const wrapper = mount(component, {
      attrs: { class: 'custom', id: 'custom-id' },
      slots: { default: 'Content' },
    })

    expect(wrapper.vm.$.subTree.el).toBeInstanceOf(HTMLElement)
    expect(wrapper.element.outerHTML).toBe('<div class="custom" id="custom-id">Content</div>')
    wrapper.unmount()
  })
})

describe('given a ToastViewport whose element is replaced', () => {
  const ReplaceableViewport = defineComponent({
    props: {
      mode: { type: String as PropType<'asChild' | 'as'>, default: 'asChild' },
      initial: { type: String as PropType<'a' | 'none'>, default: 'a' },
      // Render a `v-if` comment next to the element, so the slot has a fragment root.
      sibling: { type: Boolean, default: false },
      disableHoverPause: { type: Boolean, default: false },
    },
    setup(props) {
      const open = ref(true)
      const variant = ref<'a' | 'b' | 'none'>(props.initial)
      return { open, variant }
    },
    render() {
      return h(ToastProvider, { duration: 1000, disableHoverPause: this.disableHoverPause }, {
        default: () => [
          h(ToastRoot, {
            'open': this.open,
            'onUpdate:open': (value: boolean) => {
              this.open = value
            },
          }, { default: () => h(ToastDescription, null, { default: () => 'Saved' }) }),
          this.mode === 'as'
            ? h(ToastViewport, { 'as': this.variant === 'a' ? 'ol' : 'ul', 'data-viewport': this.variant })
            : h(ToastViewport, { asChild: true }, {
                default: () => {
                  const element = this.variant === 'none'
                    ? null
                    : h('ol', { 'key': this.variant, 'data-viewport': this.variant })
                  return this.sibling ? [element, null] : element
                },
              }),
        ],
      })
    },
  })

  let wrapper: VueWrapper<InstanceType<typeof ReplaceableViewport>>
  let oldViewport: HTMLElement
  let newViewport: HTMLElement

  async function flush() {
    for (let i = 0; i < 5; i++)
      await nextTick()
  }

  async function replaceViewport() {
    oldViewport = document.querySelector('[data-viewport="a"]')!
    wrapper.vm.variant = 'b'
    await flush()
    newViewport = document.querySelector('[data-viewport="b"]')!
  }

  async function runDuration() {
    vi.advanceTimersByTime(1000)
    await flush()
  }

  beforeEach(async () => {
    vi.useFakeTimers()
    // jsdom only reports focus once an element has been focused.
    vi.spyOn(document, 'hasFocus').mockReturnValue(true)
    document.body.innerHTML = ''
    wrapper = mount(ReplaceableViewport, { attachTo: document.body })
    await flush()
  })

  afterEach(() => {
    wrapper.unmount()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('should teleport open toasts into the current viewport', async () => {
    expect(document.querySelector('[data-viewport="a"] li')).toBeTruthy()
    await replaceViewport()
    expect(newViewport).toBeTruthy()
    expect(newViewport.querySelector('li')?.textContent).toContain('Saved')
  })

  it('should teleport open toasts into the first element of a viewport that mounted empty', async () => {
    wrapper.unmount()
    wrapper = mount(ReplaceableViewport, { attachTo: document.body, props: { initial: 'none' } })
    await flush()
    wrapper.vm.variant = 'a'
    await flush()
    expect(document.querySelector('[data-viewport="a"] li')?.textContent).toContain('Saved')
  })

  it('should teleport open toasts into the first element of a viewport that mounted empty next to a comment', async () => {
    wrapper.unmount()
    wrapper = mount(ReplaceableViewport, { attachTo: document.body, props: { initial: 'none', sibling: true } })
    await flush()
    wrapper.vm.variant = 'a'
    await flush()
    expect(document.querySelector('[data-viewport="a"] li')?.textContent).toContain('Saved')
  })

  it('should forget focus inside a removed viewport child', async () => {
    document.querySelector<HTMLElement>('[data-viewport="a"] li')!.focus()
    await flush()
    wrapper.vm.variant = 'none'
    await flush()
    // An option change asks again whether to pause, which must not see the old focus.
    await wrapper.setProps({ disableHoverPause: true })
    await flush()
    await runDuration()
    expect(wrapper.vm.open).toBe(false)
  })

  it('should teleport open toasts into the current viewport when `as` changes', async () => {
    wrapper.unmount()
    wrapper = mount(ReplaceableViewport, { attachTo: document.body, props: { mode: 'as' } })
    await flush()
    await replaceViewport()
    expect(newViewport.tagName).toBe('UL')
    expect(newViewport.querySelector('li')?.textContent).toContain('Saved')
  })

  it('should pause and resume from events on the current viewport only', async () => {
    await replaceViewport()

    await fireEvent.pointerMove(oldViewport)
    await runDuration()
    expect(wrapper.vm.open).toBe(false)

    wrapper.vm.open = true
    await flush()
    await fireEvent.pointerMove(newViewport)
    await runDuration()
    expect(wrapper.vm.open).toBe(true)

    await fireEvent.pointerLeave(newViewport)
    await runDuration()
    expect(wrapper.vm.open).toBe(false)
  })

  it('should not leave the toast paused when the viewport is replaced while hovered', async () => {
    await fireEvent.pointerMove(document.querySelector('[data-viewport="a"]')!)
    await replaceViewport()
    await runDuration()
    expect(wrapper.vm.open).toBe(false)
  })

  it('should keep the toasts when the viewport child is removed and then rendered again', async () => {
    const errorHandler = vi.fn()
    wrapper.unmount()
    wrapper = mount(ReplaceableViewport, { attachTo: document.body, global: { config: { errorHandler } } })
    await flush()

    wrapper.vm.variant = 'none'
    await flush()
    wrapper.vm.variant = 'b'
    await flush()

    expect(errorHandler).not.toHaveBeenCalled()
    expect(document.querySelector('[data-viewport="b"] li')?.textContent).toContain('Saved')
  })

  it('should release a hover pause when the viewport child is removed', async () => {
    await fireEvent.pointerMove(document.querySelector('[data-viewport="a"]')!)
    wrapper.vm.variant = 'none'
    await flush()
    await runDuration()
    expect(wrapper.vm.open).toBe(false)
  })

  it('should keep a window-blur pause when the viewport child is removed', async () => {
    vi.mocked(document.hasFocus).mockReturnValue(false)
    window.dispatchEvent(new Event('blur'))
    wrapper.vm.variant = 'none'
    await flush()
    await runDuration()
    expect(wrapper.vm.open).toBe(true)
  })

  it('should release a hover pause when the viewport child is removed while the window is blurred', async () => {
    await fireEvent.pointerMove(document.querySelector('[data-viewport="a"]')!)
    vi.mocked(document.hasFocus).mockReturnValue(false)
    window.dispatchEvent(new Event('blur'))
    wrapper.vm.variant = 'none'
    await flush()
    vi.mocked(document.hasFocus).mockReturnValue(true)
    window.dispatchEvent(new Event('focus'))
    await runDuration()
    expect(wrapper.vm.open).toBe(false)
  })

  it('should release a focus pause when the viewport child is removed', async () => {
    document.querySelector<HTMLElement>('[data-viewport="a"] li')!.focus()
    await flush()
    wrapper.vm.variant = 'none'
    await flush()
    await runDuration()
    expect(wrapper.vm.open).toBe(false)
  })

  it('should collapse the stack when the viewport is replaced while hovered', async () => {
    await fireEvent.pointerMove(document.querySelector('[data-viewport="a"]')!)
    expect(document.querySelector('[data-viewport="a"]')!.hasAttribute('data-expanded')).toBe(true)
    await replaceViewport()
    expect(newViewport.hasAttribute('data-expanded')).toBe(false)
  })

  it('should keep a window-blur pause across the replacement until the window gets focus', async () => {
    vi.mocked(document.hasFocus).mockReturnValue(false)
    window.dispatchEvent(new Event('blur'))
    await replaceViewport()
    await runDuration()
    expect(wrapper.vm.open).toBe(true)

    vi.mocked(document.hasFocus).mockReturnValue(true)
    window.dispatchEvent(new Event('focus'))
    await runDuration()
    expect(wrapper.vm.open).toBe(false)
  })
})

describe('given a toast that unmounts before its close timer fires', () => {
  const DURATION = 60_000
  const App = defineComponent({
    props: { show: { type: Boolean, default: true } },
    setup(props) {
      const open = ref(true)
      return () => h(ToastProvider, { duration: DURATION }, {
        default: () => [
          props.show
            ? h(ToastRoot, { 'open': open.value, 'onUpdate:open': (value: boolean) => (open.value = value) }, {
                default: () => [h(ToastTitle, null, { default: () => 'Saved' }), h(ToastClose, null, { default: () => CLOSE_TEXT })],
              })
            : null,
          h(ToastViewport),
        ],
      })
    },
  })
  let wrapper: VueWrapper<InstanceType<typeof App>>

  async function flush() {
    await nextTick()
    await nextTick()
  }

  beforeEach(async () => {
    vi.useFakeTimers()
    document.body.innerHTML = ''
    wrapper = mount(App, { attachTo: document.body })
    await flush()
  })

  afterEach(() => {
    wrapper.unmount()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('should have a pending close timer while mounted', () => {
    expect(document.querySelector('li')).toBeTruthy()
    expect(vi.getTimerCount()).toBeGreaterThan(0)
  })

  it('should clear the close timer when the app unmounts', () => {
    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('should clear the close timer when the toast is removed from the tree', async () => {
    await wrapper.setProps({ show: false })
    await flush()
    expect(document.querySelector('li')).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('should clear the close timer when the toast is closed', async () => {
    await fireEvent.click(document.querySelector('li button')!)
    await flush()
    expect(document.querySelector('li')).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('should still close the toast when the timer fires while mounted', async () => {
    vi.advanceTimersByTime(DURATION - 1)
    await flush()
    expect(document.querySelector('li')).toBeTruthy()
    vi.advanceTimersByTime(1)
    await flush()
    expect(document.querySelector('li')).toBeNull()
  })
})

describe('given a ToastViewport hotkey', () => {
  let wrapper: VueWrapper

  function mountViewport(hotkey?: string[]) {
    document.body.innerHTML = ''
    wrapper = mount(defineComponent({
      render: () => h(ToastProvider, null, {
        default: () => h(ToastViewport, { hotkey }),
      }),
    }), { attachTo: document.body })
    return document.querySelector('ol')!
  }

  afterEach(() => {
    wrapper.unmount()
  })

  it('should focus the viewport on F8 by default', async () => {
    const viewport = mountViewport()
    await fireEvent.keyDown(window, { key: 'F8', code: 'F8' })
    expect(document.activeElement).toBe(viewport)
  })

  it('should focus the viewport only when the whole modifier combination is pressed', async () => {
    const viewport = mountViewport(['altKey', 'KeyT'])

    await fireEvent.keyDown(window, { key: 'Alt', code: 'AltLeft', altKey: true })
    expect(document.activeElement).not.toBe(viewport)
    await fireEvent.keyDown(window, { key: 't', code: 'KeyT' })
    expect(document.activeElement).not.toBe(viewport)

    await fireEvent.keyDown(window, { key: '†', code: 'KeyT', altKey: true })
    expect(document.activeElement).toBe(viewport)
  })

  it('should focus the viewport on a hotkey written as a key name', async () => {
    const viewport = mountViewport(['t'])
    await fireEvent.keyDown(window, { key: 'u', code: 'KeyU' })
    expect(document.activeElement).not.toBe(viewport)
    await fireEvent.keyDown(window, { key: 't', code: 'KeyT' })
    expect(document.activeElement).toBe(viewport)
  })

  it('should match a modifier with a key name', async () => {
    const viewport = mountViewport(['ctrlKey', '/'])
    await fireEvent.keyDown(window, { key: '/', code: 'Slash' })
    expect(document.activeElement).not.toBe(viewport)
    await fireEvent.keyDown(window, { key: '/', code: 'Slash', ctrlKey: true })
    expect(document.activeElement).toBe(viewport)
  })

  it('should not treat other KeyboardEvent properties as pressed', async () => {
    const viewport = mountViewport(['key'])
    await fireEvent.keyDown(window, { key: 'a', code: 'KeyA' })
    expect(document.activeElement).not.toBe(viewport)
  })

  it('should follow a changed hotkey and label it', async () => {
    document.body.innerHTML = ''
    const hotkey = ref(['F8'])
    wrapper = mount(defineComponent({
      render: () => h(ToastProvider, null, {
        default: () => h(ToastViewport, { hotkey: hotkey.value }),
      }),
    }), { attachTo: document.body })
    hotkey.value = ['F6']
    await nextTick()
    const viewport = document.querySelector('ol')!

    await fireEvent.keyDown(window, { key: 'F8', code: 'F8' })
    expect(document.activeElement).not.toBe(viewport)
    await fireEvent.keyDown(window, { key: 'F6', code: 'F6' })
    expect(document.activeElement).toBe(viewport)
    expect(document.querySelector('[role="region"]')?.getAttribute('aria-label')).toBe('Notifications (F6)')
  })
})

// The label defaults are messages of `ConfigProvider` (#3418).
describe('given translations on ConfigProvider', () => {
  function mountTranslated(translations: Record<string, unknown> | undefined, labels: { provider?: string, viewport?: string } = {}) {
    document.body.innerHTML = ''
    return mount(defineComponent({
      render: () => h(ConfigProvider, { translations }, () => h(ToastProvider, { label: labels.provider }, () => [
        h(ToastRoot, { open: true }, () => h(ToastTitle, () => 'Saved')),
        h(ToastViewport, { label: labels.viewport }),
      ])),
    }), { attachTo: document.body })
  }

  async function read() {
    await nextTick()
    await nextTick()
    // The toast announces its label after a short delay.
    await new Promise(resolve => setTimeout(resolve, 60))
    return {
      region: document.querySelector('[role="region"]')?.getAttribute('aria-label'),
      alert: document.querySelector('[role="alert"]')?.textContent?.replace(/\s+/g, ' ').trim(),
    }
  }

  let wrapper: VueWrapper | undefined
  afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
  })

  it('should keep the English labels when nothing is configured', async () => {
    wrapper = mountTranslated(undefined)
    expect(await read()).toEqual({ region: 'Notifications (F8)', alert: 'Notification Saved' })
  })

  it('should announce the messages it is given', async () => {
    wrapper = mountTranslated({ toastLabel: 'Hinweis', toastViewportLabel: 'Hinweise ({hotkey})' })
    expect(await read()).toEqual({ region: 'Hinweise (F8)', alert: 'Hinweis Saved' })
  })

  it('should let a consumer label win over the messages', async () => {
    wrapper = mountTranslated(
      { toastLabel: 'Hinweis', toastViewportLabel: 'Hinweise ({hotkey})' },
      { provider: 'Alert', viewport: 'Alerts, press {hotkey}' },
    )
    expect(await read()).toEqual({ region: 'Alerts, press F8', alert: 'Alert Saved' })
  })
})

describe('given a toast closed by its open prop while its content stays mounted', () => {
  let wrapper: VueWrapper | undefined

  function mountToast(duration = 1000) {
    const open = ref(true)
    const onUpdateOpen = vi.fn()
    const onPause = vi.fn()
    const onResume = vi.fn()
    wrapper = mount(defineComponent({
      setup() {
        return () => h(ToastProvider, { duration }, () => [
          h(ToastRoot, {
            'open': open.value,
            'forceMount': true,
            'onUpdate:open': onUpdateOpen,
            onPause,
            onResume,
          }, () => h(ToastDescription, null, () => 'Closing toast')),
          h(ToastViewport),
        ])
      },
    }), { attachTo: document.body })
    return { open, onUpdateOpen, onPause, onResume, viewport: () => wrapper!.find<HTMLElement>('ol').element }
  }

  async function runDuration(ms: number) {
    vi.advanceTimersByTime(ms)
    await nextTick()
  }

  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
    vi.useRealTimers()
  })

  it('does not request another close once its duration elapses', async () => {
    const { open, onUpdateOpen } = mountToast(1000)
    await nextTick()
    await runDuration(400)

    open.value = false
    await nextTick()
    await runDuration(1000)

    expect(onUpdateOpen).not.toHaveBeenCalled()
  })

  it('does not request a close when the pointer leaves the viewport after it closed', async () => {
    const { open, onUpdateOpen, viewport } = mountToast(1000)
    await nextTick()

    await fireEvent.pointerMove(viewport())
    open.value = false
    await nextTick()
    await fireEvent.pointerLeave(viewport())
    await runDuration(1500)

    expect(onUpdateOpen).not.toHaveBeenCalled()
  })

  it('still balances a pause with a resume when the pointer leaves after it closed', async () => {
    const { open, onPause, onResume, viewport } = mountToast(1000)
    await nextTick()

    await fireEvent.pointerMove(viewport())
    open.value = false
    await nextTick()
    await fireEvent.pointerLeave(viewport())

    expect(onPause).toHaveBeenCalledTimes(1)
    expect(onResume).toHaveBeenCalledTimes(1)
  })

  it('keeps counting down the remaining time after it reopens', async () => {
    const open = ref(true)
    let remaining = Number.NaN
    wrapper = mount(defineComponent({
      setup() {
        return () => h(ToastProvider, { duration: 1000 }, () => [
          h(ToastRoot, { open: open.value, forceMount: true }, {
            default: (slotProps: { remaining: number }) => {
              remaining = slotProps.remaining
              return h(ToastDescription, null, () => 'Reopening toast')
            },
          }),
          h(ToastViewport),
        ])
      },
    }), { attachTo: document.body })
    const viewport = wrapper.find<HTMLElement>('ol').element
    await nextTick()

    await fireEvent.pointerMove(viewport)
    open.value = false
    await nextTick()
    await fireEvent.pointerLeave(viewport)
    open.value = true
    await nextTick()
    await runDuration(400)

    expect(remaining).toBeLessThan(1000)
  })
})

describe('given a toast whose slot gets the remaining time', () => {
  interface SlotProps { remaining: number, duration: number, open: boolean }
  let wrapper: VueWrapper | undefined

  function mountToast(slot: (slotProps: SlotProps) => VNode) {
    wrapper = mount(defineComponent({
      setup() {
        return () => h(ToastProvider, { duration: 1000 }, () => [
          h(ToastRoot, null, { default: slot }),
          h(ToastViewport),
        ])
      },
    }), { attachTo: document.body })
    return { viewport: wrapper.find<HTMLElement>('ol').element }
  }

  async function runFrames(ms: number) {
    for (let elapsed = 0; elapsed < ms; elapsed += 20) {
      vi.advanceTimersByTime(20)
      await nextTick()
    }
  }

  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
    vi.useRealTimers()
  })

  it('does not render the slot on every frame when it does not read `remaining`', async () => {
    const slot = vi.fn(({ open, duration }: SlotProps) => h(ToastDescription, null, () => `${open} ${duration}`))
    mountToast(slot)
    await runFrames(100)
    slot.mockClear()

    await runFrames(600)

    expect(wrapper!.text()).toContain('true 1000')
    expect(slot).not.toHaveBeenCalled()
  })

  it('counts down in a slot that destructures `remaining`', async () => {
    const values: number[] = []
    mountToast(({ remaining }) => {
      values.push(remaining)
      return h(ToastDescription, null, () => `${remaining} ms`)
    })
    await runFrames(600)

    expect(values.length).toBeGreaterThan(10)
    expect(values).toEqual([...values].sort((a, b) => b - a))
    expect(values.at(-1)).toBeLessThanOrEqual(450)
    expect(wrapper!.find('[data-state="open"]').text()).toBe(`${values.at(-1)} ms`)
  })

  it('gives the current value to an event handler that reads `remaining` first', async () => {
    const values: number[] = []
    mountToast(slotProps => h('button', { onClick: () => values.push(slotProps.remaining) }, 'Read'))
    await runFrames(600)

    const button = wrapper!.find('[data-state="open"] button')
    await button.trigger('click')
    await runFrames(200)
    await button.trigger('click')

    expect(values[0]).toBeGreaterThan(350)
    expect(values[0]).toBeLessThanOrEqual(450)
    expect(values[1]).toBeLessThanOrEqual(values[0] - 150)
  })

  it.each([
    ['v-bind="slotProps"', '<Countdown v-bind="slotProps" />'],
    ['h(Countdown, slotProps)', '<component :is="h(Countdown, slotProps)" />'],
    ['a component in between', '<Content :toast="slotProps" />'],
    ['a sibling that watches them synchronously', '<Watcher :toast="slotProps" /><Countdown v-bind="slotProps" />'],
  ])('updates a child component that gets all slot props with %s', async (_, content) => {
    const Countdown = defineComponent({
      props: { remaining: Number, duration: Number, open: Boolean },
      template: '<span data-testid="countdown">{{ open }} {{ duration }} {{ remaining }}</span>',
    })
    const Content = defineComponent({
      components: { Countdown },
      props: { toast: Object as PropType<SlotProps> },
      template: '<Countdown v-bind="toast" />',
    })
    const Watcher = defineComponent({
      props: { toast: Object as PropType<SlotProps> },
      setup(props) {
        watchEffect(() => void props.toast?.remaining, { flush: 'sync' })
        return () => null
      },
    })
    wrapper = mount(defineComponent({
      components: { Content, Countdown, ToastProvider, ToastRoot, ToastViewport, Watcher },
      setup: () => ({ Countdown, h }),
      template: `<ToastProvider :duration="1000"><ToastRoot v-slot="slotProps">${content}</ToastRoot><ToastViewport /></ToastProvider>`,
    }), { attachTo: document.body })
    await runFrames(600)

    const [open, duration, remaining] = wrapper.find('[data-testid="countdown"]').text().split(' ')
    expect([open, duration]).toEqual(['true', '1000'])
    expect(Number(remaining)).toBeLessThanOrEqual(450)
  })

  it('stops `remaining` while the pointer is over the viewport', async () => {
    let current = Number.NaN
    const { viewport } = mountToast(({ remaining }) => {
      current = remaining
      return h(ToastDescription, null, () => 'Toast')
    })
    await runFrames(300)

    await fireEvent.pointerMove(viewport)
    const paused = current
    await runFrames(2000)
    expect(current).toBe(paused)

    await fireEvent.pointerLeave(viewport)
    await runFrames(300)
    expect(current).toBeLessThan(paused)
    expect(current).toBeGreaterThan(0)
  })
})
