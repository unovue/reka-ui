import type { RenderResult } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { render } from '@testing-library/vue'
import { mount } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, onMounted, reactive, ref, useTemplateRef, watch } from 'vue'
import { getActiveElement } from '@/shared'
import { FocusScope } from '.'
import { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxPortal, ComboboxRoot, ComboboxTrigger, ComboboxViewport } from '../Combobox'
import { DialogContent, DialogRoot, DialogTitle, DialogTrigger } from '../Dialog'
import { SelectContent, SelectItem, SelectPortal, SelectRoot, SelectTrigger, SelectValue, SelectViewport } from '../Select'
import { createFocusScopesStack } from './stack'
import { hasFocusLeftScope } from './utils'

const INNER_NAME_INPUT_LABEL = 'Name'
const INNER_EMAIL_INPUT_LABEL = 'Email'
const INNER_SUBMIT_LABEL = 'Submit'

const TestField = ({
  props: {
    label: String,
  },
  template: `
    <label>
      <span>{{ label }}</span>
      <input type="text" :name="label.toLowerCase()" v-bind="$attrs" />
    </label>
  `,
})

describe('focusScope', () => {
  describe('given a default FocusScope', () => {
    let rendered: RenderResult
    let focusContainer: HTMLElement
    let tabbableFirst: HTMLInputElement
    let tabbableSecond: HTMLInputElement
    let tabbableLast: HTMLButtonElement

    beforeEach(() => {
      rendered = render(defineComponent({
        components: { TestField, FocusScope },
        template: `<div>
        <FocusScope asChild loop trapped>
          <form data-testid="focus-scope">
            <TestField label=${INNER_NAME_INPUT_LABEL} />
            <TestField label=${INNER_EMAIL_INPUT_LABEL} />
            <button>${INNER_SUBMIT_LABEL}</button>
          </form>
        </FocusScope>
        <TestField label="other" />
        <button>some outer button</button>
      </div>`,
      }))
      focusContainer = rendered.getByTestId('focus-scope') as HTMLElement
      tabbableFirst = rendered.getByLabelText(INNER_NAME_INPUT_LABEL) as HTMLInputElement
      tabbableSecond = rendered.getByLabelText(INNER_EMAIL_INPUT_LABEL) as HTMLInputElement
      tabbableLast = rendered.getByText(INNER_SUBMIT_LABEL) as HTMLButtonElement
    })

    it('should focus the next element in the scope on tab', async () => {
      tabbableFirst.focus()
      await userEvent.tab()
      expect(tabbableSecond).toBe(document.activeElement)
    })

    it('should focus the last element in the scope on shift+tab from the first element in scope', async () => {
      tabbableFirst.focus()
      await userEvent.tab({ shift: true })
      expect(tabbableLast).toHaveFocus()
    })

    it('should focus the first element in scope on tab from the last element in scope', async () => {
      tabbableLast.focus()
      await userEvent.tab()
      expect(tabbableFirst).toHaveFocus()
    })

    it('should focus container when focused element is removed from the DOM', async () => {
      tabbableFirst.focus()
      tabbableFirst.remove()
      await nextTick()
      expect(focusContainer).toHaveFocus()
    })
  })

  describe('given a FocusScope where the first focusable has a negative tabindex', () => {
    let rendered: RenderResult
    let tabbableSecond: HTMLInputElement
    let tabbableLast: HTMLButtonElement

    beforeEach(() => {
      rendered = render(defineComponent({
        components: { TestField, FocusScope },
        template: `   <div>
        <FocusScope asChild loop trapped>
          <form>
            <TestField label=${INNER_NAME_INPUT_LABEL} tabIndex="-1" />
            <TestField label=${INNER_EMAIL_INPUT_LABEL} />
            <button>${INNER_SUBMIT_LABEL}</button>
          </form>
        </FocusScope>
        <TestField label="other" />
        <button>some outer button</button>
      </div>`,
      }))
      tabbableSecond = rendered.getByLabelText(INNER_EMAIL_INPUT_LABEL) as HTMLInputElement
      tabbableLast = rendered.getByText(INNER_SUBMIT_LABEL) as HTMLButtonElement
    })

    it('should skip the element with a negative tabindex on tab', async () => {
      tabbableLast.focus()
      await userEvent.tab()
      expect(tabbableSecond).toHaveFocus()
    })

    it('should skip the element with a negative tabindex on shift+tab', async () => {
      tabbableSecond.focus()
      await userEvent.tab({ shift: true })
      expect(tabbableLast).toHaveFocus()
    })
  })

  describe('given a FocusScope with internal focus handlers', () => {
    const handleLastFocusableElementBlur = vi.fn()
    let rendered: RenderResult
    let tabbableFirst: HTMLInputElement
    beforeEach(() => {
      rendered = render(defineComponent({
        components: { TestField, FocusScope },
        setup() {
          return { handleLastFocusableElementBlur }
        },
        template: `<div>
        <FocusScope asChild loop trapped>
          <form>
            <TestField label=${INNER_NAME_INPUT_LABEL} />
            <button @blur="handleLastFocusableElementBlur" >${INNER_SUBMIT_LABEL}</button>
          </form>
        </FocusScope>
      </div>`,
      }))

      tabbableFirst = rendered.getByLabelText(INNER_NAME_INPUT_LABEL) as HTMLInputElement
    })

    it('should properly blur the last element in the scope before cycling back', async () => {
      // Tab back and then tab forward to cycle through the scope
      tabbableFirst.focus()
      await userEvent.tab({ shift: true })
      await userEvent.tab()
      expect(handleLastFocusableElementBlur).toHaveBeenCalledTimes(1)
    })
  })

  // https://github.com/unovue/reka-ui/issues/1782
  describe('given a FocusScope with content that moves focus on Tab itself', () => {
    let rendered: RenderResult

    beforeEach(() => {
      rendered = render(defineComponent({
        components: { FocusScope },
        setup() {
          // Like NavigationMenu content: focus the next element and prevent the browser's Tab.
          function handleKeydown(event: KeyboardEvent) {
            if (event.key !== 'Tab' || event.shiftKey)
              return
            const buttons = [...(event.currentTarget as HTMLElement).querySelectorAll('button')]
            const next = buttons[buttons.indexOf(event.target as HTMLButtonElement) + 1]
            if (next) {
              next.focus()
              event.preventDefault()
            }
          }
          return { handleKeydown }
        },
        template: `<div>
        <FocusScope asChild loop trapped>
          <div>
            <div @keydown="handleKeydown">
              <button>first</button>
              <button>last</button>
            </div>
          </div>
        </FocusScope>
      </div>`,
      }))
    })

    it('should not wrap focus again after the content handled the Tab', async () => {
      rendered.getByText('first').focus()
      await userEvent.tab()
      expect(rendered.getByText('last')).toHaveFocus()
    })

    it('should still wrap on Tab from the last element when the content does not handle it', async () => {
      rendered.getByText('last').focus()
      await userEvent.tab()
      expect(rendered.getByText('first')).toHaveFocus()
    })
  })

  // https://github.com/unovue/reka-ui/issues/2550
  // https://github.com/unovue/reka-ui/issues/1667
  // A trapped FocusScope teleported into a shadow root must keep focus inside
  // even when focus escapes to a light-DOM element outside the shadow tree.
  // Listening only on `document` misses intra-shadow moves (retargeted to the
  // host); listening only on the shadow root misses the light-DOM escape (which
  // never propagates into the root). We assert the behaviour, not the wiring.
  describe('given a trapped FocusScope rendered inside a shadow root (#1667)', () => {
    const ShadowScope = defineComponent({
      components: { FocusScope },
      template: `<FocusScope asChild loop trapped>
        <form>
          <input data-testid="inner-first" />
          <input data-testid="inner-second" />
        </form>
      </FocusScope>`,
    })

    // document.activeElement stops at the shadow host; drill down to the real one.
    function deepActiveElement(): Element | null {
      let active = document.activeElement
      while (active?.shadowRoot?.activeElement)
        active = active.shadowRoot.activeElement
      return active
    }

    it('recalls focus into the scope when it escapes to a light-DOM element', async () => {
      const host = document.createElement('div')
      const outsideButton = document.createElement('button')
      outsideButton.textContent = 'outside'
      document.body.append(host, outsideButton)

      try {
        const shadowRoot = host.attachShadow({ mode: 'open' })
        const container = document.createElement('div')
        shadowRoot.appendChild(container)

        render(ShadowScope, { container })
        await nextTick()

        const innerFirst = shadowRoot.querySelector<HTMLInputElement>('[data-testid="inner-first"]')!
        innerFirst.focus()
        await nextTick()
        expect(container.contains(deepActiveElement())).toBe(true)

        // Focus escapes to a light-DOM button outside the shadow tree.
        outsideButton.focus()
        await nextTick()

        // The trap must pull focus back inside the scope.
        expect(container.contains(deepActiveElement())).toBe(true)
      }
      finally {
        host.remove()
        outsideButton.remove()
      }
    })
  })

  describe('given a FocusScope with SelectTrigger inside Dialog (#2550)', () => {
    const DialogWithSelect = defineComponent({
      components: { DialogRoot, DialogTrigger, DialogContent, DialogTitle, SelectRoot, SelectTrigger, SelectValue, SelectContent, SelectItem },
      template: `
        <DialogRoot>
          <DialogTrigger>Open</DialogTrigger>
          <DialogContent>
            <DialogTitle>Test Dialog</DialogTitle>
            <input data-testid="email-input" type="text" placeholder="you@example.com" />
            <SelectRoot>
              <SelectTrigger>
                <SelectValue placeholder="Select" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="a">Option A</SelectItem>
                <SelectItem value="b">Option B</SelectItem>
              </SelectContent>
            </SelectRoot>
          </DialogContent>
        </DialogRoot>
      `,
    })

    it('should auto-focus the first tabbable element when SelectTrigger is present', async () => {
      const rendered = render(DialogWithSelect)

      const trigger = rendered.getByRole('button', { name: 'Open' })
      await userEvent.click(trigger)

      const input1 = rendered.getByTestId('email-input')
      expect(input1).toHaveFocus()

      // close and reopen, and ensure the input is focused again, not the SelectTrigger
      await userEvent.keyboard('{Escape}')
      await userEvent.click(trigger)
      const inputReopen = rendered.getByTestId('email-input')
      expect(inputReopen).toHaveFocus()
    })
  })

  describe('given a FocusScope with Combobox input inside Dialog (#2749)', () => {
    const DialogWithCombobox = defineComponent({
      components: { DialogRoot, DialogTrigger, DialogContent, DialogTitle, ComboboxRoot, ComboboxAnchor, ComboboxTrigger, ComboboxPortal, ComboboxContent, ComboboxViewport, ComboboxInput, ComboboxItem },
      template: `
        <DialogRoot>
          <DialogTrigger>Open</DialogTrigger>
          <DialogContent>
            <DialogTitle>Test Dialog</DialogTitle>
            <ComboboxRoot>
              <ComboboxAnchor as-child>
                <ComboboxTrigger>Open combobox</ComboboxTrigger>
              </ComboboxAnchor>
              <ComboboxPortal>
                <ComboboxContent position="popper">
                  <ComboboxViewport>
                    <ComboboxInput data-testid="combobox-input" />
                    <ComboboxItem value="a">Option A</ComboboxItem>
                    <ComboboxItem value="b">Option B</ComboboxItem>
                  </ComboboxViewport>
                </ComboboxContent>
              </ComboboxPortal>
            </ComboboxRoot>
          </DialogContent>
        </DialogRoot>
      `,
    })

    // The Combobox content wraps its slot in a FocusScope (added in #2393) whose
    // job is to pause the Dialog's trapped FocusScope so the Dialog stops yanking
    // focus back to itself. That scope is registered without a `present` prop, so
    // it only pauses the Dialog when `present` defaults to `true`. If it doesn't,
    // the Dialog re-grabs focus and the input can never be focused/typed (#2749).
    it('should let the Combobox input keep focus inside a Dialog', async () => {
      const rendered = render(DialogWithCombobox)

      await userEvent.click(rendered.getByRole('button', { name: 'Open' }))
      await userEvent.click(rendered.getByText('Open combobox'))
      await nextTick()

      const input = rendered.getByTestId('combobox-input') as HTMLInputElement

      // The content focuses the input on mount; it must not be trapped back to
      // the Dialog (which would leave focus on the Dialog/ComboboxTrigger).
      expect(input).toHaveFocus()

      // And focusing it explicitly must stick.
      input.focus()
      await nextTick()
      expect(input).toHaveFocus()
    })
  })

  // The Combobox case above is one instance of a general contract: every scope
  // that omits `present` (Combobox/Select/Popover/Menu/Drawer content all do)
  // must still register in the focus-scope stack and pause an active ancestor
  // trap. A Select with its content portaled out of the Dialog exercises the
  // same path through a different consumer.
  describe('given a FocusScope with portaled Select content inside Dialog (#2749)', () => {
    const DialogWithSelect = defineComponent({
      components: { DialogRoot, DialogTrigger, DialogContent, DialogTitle, SelectRoot, SelectPortal, SelectTrigger, SelectValue, SelectContent, SelectViewport, SelectItem },
      template: `
        <DialogRoot>
          <DialogTrigger>Open</DialogTrigger>
          <DialogContent>
            <DialogTitle>Test Dialog</DialogTitle>
            <SelectRoot>
              <SelectTrigger>
                <SelectValue placeholder="Select" />
              </SelectTrigger>
              <SelectPortal>
                <SelectContent data-testid="select-content" position="popper">
                  <SelectViewport>
                    <SelectItem value="a">Option A</SelectItem>
                    <SelectItem value="b">Option B</SelectItem>
                  </SelectViewport>
                </SelectContent>
              </SelectPortal>
            </SelectRoot>
          </DialogContent>
        </DialogRoot>
      `,
    })

    beforeAll(() => {
      // Select's trigger uses pointer capture and items scroll into view — both
      // unimplemented in jsdom.
      window.HTMLElement.prototype.hasPointerCapture = vi.fn()
      window.HTMLElement.prototype.releasePointerCapture = vi.fn()
      window.HTMLElement.prototype.scrollIntoView = vi.fn()
    })

    it('should move focus into the Select content, not trap it back to the Dialog', async () => {
      const rendered = render(DialogWithSelect)

      await userEvent.click(rendered.getByRole('button', { name: 'Open' }))
      await userEvent.click(rendered.getByRole('combobox'))
      await nextTick()

      const content = rendered.getByTestId('select-content')
      // The Select content traps focus; its FocusScope must pause the Dialog's
      // trap so focus lands inside the Select rather than being yanked back.
      expect(content.contains(document.activeElement)).toBe(true)
    })
  })

  describe('given a Dialog view swapped by a Combobox item select (#2886)', () => {
    // The swapped-in view focuses its own input on mount. The Combobox content's
    // FocusScope is still pausing the Dialog's trap at that moment (it only
    // resumes in a `setTimeout`), so the Dialog's `lastFocusedElementRef` keeps
    // pointing at the now-removed Combobox trigger. The mutation handler must not
    // conclude from that stale reference that focus was orphaned.
    const FormView = defineComponent({
      setup() {
        const nameInput = useTemplateRef<HTMLInputElement>('name-input')
        onMounted(() => nameInput.value?.focus())
      },
      template: `<input ref="name-input" data-testid="form-input">`,
    })

    const DialogWithComboboxSwap = defineComponent({
      components: { DialogRoot, DialogTrigger, DialogContent, DialogTitle, ComboboxRoot, ComboboxAnchor, ComboboxTrigger, ComboboxPortal, ComboboxContent, ComboboxViewport, ComboboxInput, ComboboxItem, FormView },
      setup() {
        const view = ref<'combobox' | 'form'>('combobox')
        return { view }
      },
      template: `
        <DialogRoot>
          <DialogTrigger>Open</DialogTrigger>
          <DialogContent>
            <DialogTitle>Test Dialog</DialogTitle>
            <ComboboxRoot v-if="view === 'combobox'">
              <ComboboxAnchor as-child>
                <ComboboxTrigger>Open combobox</ComboboxTrigger>
              </ComboboxAnchor>
              <ComboboxPortal>
                <ComboboxContent position="popper">
                  <ComboboxViewport>
                    <ComboboxInput data-testid="combobox-input" />
                    <ComboboxItem value="custom" @select="view = 'form'">Add custom product</ComboboxItem>
                  </ComboboxViewport>
                </ComboboxContent>
              </ComboboxPortal>
            </ComboboxRoot>
            <FormView v-else />
          </DialogContent>
        </DialogRoot>
      `,
    })

    it('should keep focus on the input the swapped-in view focused on mount', async () => {
      const rendered = render(DialogWithComboboxSwap)

      await userEvent.click(rendered.getByRole('button', { name: 'Open' }))
      await userEvent.click(rendered.getByText('Open combobox'))
      await nextTick()

      await userEvent.click(rendered.getByText('Add custom product'))
      await nextTick()

      expect(rendered.getByTestId('form-input')).toHaveFocus()
    })
  })
})

describe('given a trapped FocusScope inside a shadow root', () => {
  let host: HTMLElement
  let shadowRoot: ShadowRoot
  let inner1: HTMLInputElement
  let inner2: HTMLInputElement
  let outsideButton: HTMLButtonElement

  beforeEach(() => {
    outsideButton = document.createElement('button')
    document.body.appendChild(outsideButton)
    host = document.createElement('div')
    document.body.appendChild(host)
    shadowRoot = host.attachShadow({ mode: 'open' })
    const target = shadowRoot.appendChild(document.createElement('div'))

    render(defineComponent({
      components: { FocusScope },
      template: `
        <FocusScope as-child loop trapped>
          <form><input name="one" /><input name="two" /></form>
        </FocusScope>`,
    }), { container: target })

    inner1 = shadowRoot.querySelector('input[name="one"]')!
    inner2 = shadowRoot.querySelector('input[name="two"]')!
  })

  afterEach(() => {
    host.remove()
    outsideButton.remove()
  })

  it('keeps focus on the inner element when focus moves within the scope', async () => {
    inner1.focus()
    inner2.focus()
    await nextTick()
    expect(getActiveElement()).toBe(inner2)
  })

  it('returns focus to the scope when focus escapes to a light-DOM element', async () => {
    inner2.focus()
    outsideButton.focus()
    await nextTick()
    expect(getActiveElement()).toBe(inner2)
  })

  it('focuses the container when the focused element is removed', async () => {
    inner1.focus()
    inner1.remove()
    await nextTick()
    expect(getActiveElement()).toBe(shadowRoot.querySelector('form'))
  })
})

describe('given a trapped FocusScope rendered in an iframe', () => {
  let iframe: HTMLIFrameElement

  afterEach(() => {
    iframe.remove()
  })

  it('reads the iframe\'s focus, not the top document\'s, when a removal leaves its last focused element stale', async () => {
    iframe = document.body.appendChild(document.createElement('iframe'))
    const frameDocument = iframe.contentDocument!
    const target = frameDocument.body.appendChild(frameDocument.createElement('div'))
    render(defineComponent({
      components: { FocusScope },
      template: `
        <FocusScope as-child trapped>
          <form data-testid="frame-scope"><input name="one" /><input name="two" /></form>
        </FocusScope>`,
    }), { container: target })
    await nextTick()
    await nextTick()
    const one = frameDocument.querySelector<HTMLInputElement>('input[name="one"]')!
    const two = frameDocument.querySelector<HTMLInputElement>('input[name="two"]')!
    one.focus()

    // Another scope pauses the trap, so its last focused element goes stale.
    const outer = render(defineComponent({
      components: { FocusScope },
      template: `<FocusScope><button>outer</button></FocusScope>`,
    }))
    await nextTick()
    await nextTick()
    two.focus()
    expect(frameDocument.activeElement).toBe(two)

    one.remove()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(frameDocument.activeElement).toBe(two)
    outer.unmount()
  })
})

describe('given a FocusScope that unmounts before its mount effect settles, inside a Dialog', () => {
  it('leaves the Dialog\'s focus trap working', async () => {
    const dialog = render(defineComponent({
      components: { DialogRoot, DialogContent, DialogTitle },
      template: `
        <div>
          <button data-testid="outside">outside</button>
          <DialogRoot :open="true">
            <DialogContent>
              <DialogTitle>Title</DialogTitle>
              <input data-testid="dialog-input" />
            </DialogContent>
          </DialogRoot>
        </div>`,
    }))
    await new Promise(resolve => setTimeout(resolve, 0))
    const input = document.querySelector<HTMLInputElement>('[data-testid="dialog-input"]')!
    input.focus()

    // The scope's mount effect sees its element in the next flush and adds itself to
    // the stack after a `nextTick`. A post-flush callback queued from another one runs
    // after that effect, still within the flush, and unmounts the scope first.
    const queueUnmount = ref(false)
    const unmountInner = ref(false)
    let inner: RenderResult | undefined
    const stops = [
      watch(queueUnmount, () => {
        unmountInner.value = true
      }, { flush: 'post' }),
      watch(unmountInner, () => inner?.unmount(), { flush: 'post' }),
    ]
    inner = render(defineComponent({
      components: { FocusScope },
      template: `<FocusScope><button>inner</button></FocusScope>`,
    }))
    queueUnmount.value = true
    await nextTick()
    stops.forEach(stop => stop())
    await new Promise(resolve => setTimeout(resolve, 10))

    input.focus()
    document.querySelector<HTMLButtonElement>('[data-testid="outside"]')!.focus()
    await nextTick()
    expect(input).toHaveFocus()
    dialog.unmount()
  })
})

describe('given a FocusScope that unmounts', () => {
  const Unmounting = defineComponent({
    components: { FocusScope },
    props: { open: Boolean },
    emits: ['unmountAutoFocus'],
    template: `
      <button data-testid="before">before</button>
      <button data-testid="elsewhere">elsewhere</button>
      <FocusScope v-if="open" @unmount-auto-focus="$emit('unmountAutoFocus', $event)">
        <input data-testid="inside">
      </FocusScope>
    `,
  })

  async function setup(onUnmountAutoFocus = vi.fn((event: Event) => event.defaultPrevented)) {
    const rendered = render(Unmounting, { props: { open: false, onUnmountAutoFocus } })
    rendered.getByTestId('before').focus()
    await rendered.rerender({ open: true })
    await vi.waitFor(() => expect(rendered.getByTestId('inside')).toHaveFocus())
    return { rendered, onUnmountAutoFocus }
  }

  /** The unmount auto-focus is deferred by a timer; one queued after it runs after it. */
  const afterUnmountAutoFocus = () => new Promise(resolve => setTimeout(resolve))

  it('should return focus to the element focused before it mounted', async () => {
    const { rendered, onUnmountAutoFocus } = await setup()

    await rendered.rerender({ open: false })
    await afterUnmountAutoFocus()

    expect(rendered.getByTestId('before')).toHaveFocus()
    expect(onUnmountAutoFocus).toHaveBeenCalledTimes(1)
  })

  it('should leave focus where it has moved to outside the scope, and still emit `unmountAutoFocus`', async () => {
    const { rendered, onUnmountAutoFocus } = await setup()
    rendered.getByTestId('elsewhere').focus()

    await rendered.rerender({ open: false })
    await afterUnmountAutoFocus()

    expect(rendered.getByTestId('elsewhere')).toHaveFocus()
    expect(onUnmountAutoFocus).toHaveBeenCalledTimes(1)
    expect(onUnmountAutoFocus).toHaveReturnedWith(false)
  })

  it('should leave focus to a handler that prevents `unmountAutoFocus`', async () => {
    const { rendered } = await setup(vi.fn((event: Event) => {
      event.preventDefault()
      return true
    }))

    await rendered.rerender({ open: false })
    await afterUnmountAutoFocus()

    expect(document.body).toHaveFocus()
  })
})

describe('given a scope that unmounts before its mount effect has finished', () => {
  const ActiveScope = defineComponent({
    components: { FocusScope },
    template: `<div>
      <FocusScope trapped><input data-testid="inside" /></FocusScope>
      <button data-testid="outside">outside</button>
    </div>`,
  })
  const OtherScope = defineComponent({
    components: { FocusScope },
    template: `<FocusScope trapped><input /></FocusScope>`,
  })

  it('should leave the other scope trapping focus', async () => {
    const active = render(ActiveScope)
    await nextTick()
    await nextTick()

    // Unmount one microtask after mounting, while the effect still awaits `nextTick()`.
    const other = render(OtherScope)
    await Promise.resolve()
    other.unmount()
    await new Promise(resolve => setTimeout(resolve, 20))

    const inside = active.getByTestId('inside') as HTMLInputElement
    inside.focus()
    active.getByTestId('outside').focus()
    await nextTick()

    expect(inside).toHaveFocus()
  })
})

describe('given a scope re-added to the stack while it is paused', () => {
  // reactive like FocusScope's own scope object, so the deep stack ref keeps the same proxy
  function scope() {
    return reactive({
      paused: false,
      pause() {
        this.paused = true
      },
      resume() {
        this.paused = false
      },
    })
  }

  it('should resume it, since the scope at the top of the stack is the active one', () => {
    const stack = createFocusScopesStack()
    const parent = scope()
    const nested = scope()
    stack.add(parent)
    stack.add(nested)
    expect(parent.paused).toBe(true)

    // The parent hides (`present: false`) and shows again while the nested scope stays open.
    stack.remove(parent)
    stack.add(parent)
    expect(parent.paused).toBe(false)
    expect(nested.paused).toBe(true)

    stack.remove(nested)
    expect(parent.paused).toBe(false)
    stack.remove(parent)
  })
})

describe('given a paused scope whose focused element is removed', () => {
  const Harness = defineComponent({
    components: { FocusScope },
    emits: ['upperUnmountAutoFocus'],
    setup() {
      return { rowVisible: ref(true), upperOpen: ref(false) }
    },
    template: `<div>
      <FocusScope trapped data-testid="lower">
        <button v-if="rowVisible" data-testid="row">row</button>
        <input data-testid="lower-input" />
        <div data-testid="shadow-host" />
      </FocusScope>
      <FocusScope v-if="upperOpen" trapped data-testid="upper" @unmount-auto-focus="$emit('upperUnmountAutoFocus', $event)">
        <button data-testid="confirm">confirm</button>
      </FocusScope>
    </div>`,
  })

  async function settle() {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 0))
    await nextTick()
  }

  it('should not pull focus into its container while another scope is on top', async () => {
    const wrapper = mount(Harness, { attachTo: document.body })
    await settle()
    const lower = document.querySelector<HTMLElement>('[data-testid="lower"]')!
    document.querySelector<HTMLButtonElement>('[data-testid="row"]')!.focus()

    wrapper.vm.upperOpen = true
    await settle()
    const confirm = document.querySelector<HTMLButtonElement>('[data-testid="confirm"]')!
    expect(confirm).toHaveFocus()

    // In a browser the covered container is `aria-hidden` here (e.g. under a modal), so even a
    // focus attempt that the top scope immediately takes back triggers a warning.
    const focusMovesIntoLower: EventTarget[] = []
    confirm.addEventListener('focusout', (event) => {
      if (event.relatedTarget instanceof Node && lower.contains(event.relatedTarget))
        focusMovesIntoLower.push(event.relatedTarget)
    })
    wrapper.vm.rowVisible = false
    await settle()

    expect(focusMovesIntoLower).toEqual([])
    expect(confirm).toHaveFocus()
    wrapper.unmount()
  })

  it('should move focus to its container once it is back on top', async () => {
    const wrapper = mount(Harness, { attachTo: document.body })
    await settle()
    const lower = document.querySelector<HTMLElement>('[data-testid="lower"]')!
    document.querySelector<HTMLButtonElement>('[data-testid="row"]')!.focus()

    wrapper.vm.upperOpen = true
    await settle()
    wrapper.vm.rowVisible = false
    await settle()
    wrapper.vm.upperOpen = false
    await settle()

    expect(lower).toHaveFocus()
    wrapper.unmount()
  })

  it('should keep focus that was moved into a shadow root inside it before it resumed', async () => {
    const shadowInput = document.createElement('input')
    const wrapper = mount(Harness, {
      attachTo: document.body,
      props: {
        // The app takes over the unmount auto-focus and focuses a field of a web component in the lower scope.
        onUpperUnmountAutoFocus: (event: Event) => {
          event.preventDefault()
          shadowInput.focus()
        },
      },
    })
    await settle()
    const host = document.querySelector<HTMLElement>('[data-testid="shadow-host"]')!
    host.attachShadow({ mode: 'open' }).append(shadowInput)
    document.querySelector<HTMLButtonElement>('[data-testid="row"]')!.focus()

    wrapper.vm.upperOpen = true
    await settle()
    wrapper.vm.rowVisible = false
    await settle()
    wrapper.vm.upperOpen = false
    await settle()

    // `document.activeElement` stops at the shadow host.
    expect(document.activeElement).toBe(host)
    expect(host.shadowRoot!.activeElement).toBe(shadowInput)

    // The removed row must not stay the recovery target, or focus could leave the scope.
    const outside = document.createElement('button')
    document.body.append(outside)
    outside.focus()
    await settle()
    expect(document.activeElement).toBe(host)
    expect(host.shadowRoot!.activeElement).toBe(shadowInput)
    outside.remove()
    wrapper.unmount()
  })

  it('should keep focus that was moved inside it before it resumed trapped there', async () => {
    const wrapper = mount(Harness, {
      attachTo: document.body,
      props: {
        onUpperUnmountAutoFocus: (event: Event) => {
          event.preventDefault()
          document.querySelector<HTMLInputElement>('[data-testid="lower-input"]')!.focus()
        },
      },
    })
    await settle()
    const lowerInput = document.querySelector<HTMLInputElement>('[data-testid="lower-input"]')!
    document.querySelector<HTMLButtonElement>('[data-testid="row"]')!.focus()

    wrapper.vm.upperOpen = true
    await settle()
    wrapper.vm.rowVisible = false
    await settle()
    wrapper.vm.upperOpen = false
    await settle()
    expect(lowerInput).toHaveFocus()

    const outside = document.createElement('button')
    document.body.append(outside)
    outside.focus()
    await settle()
    expect(lowerInput).toHaveFocus()
    outside.remove()
    wrapper.unmount()
  })
})

describe('given a FocusScope nested in another one through a teleport', () => {
  const Nested = defineComponent({
    components: { FocusScope },
    template: `
      <FocusScope data-testid="outer">
        <button>outer</button>
        <Teleport to="body">
          <FocusScope data-testid="inner">
            <button data-testid="inner-button">inner</button>
          </FocusScope>
        </Teleport>
      </FocusScope>
    `,
  })

  it('should count focus in the nested scope as still inside the outer one', async () => {
    const rendered = render(Nested)
    await nextTick()
    await nextTick()
    const outer = rendered.getByTestId('outer')
    const innerButton = rendered.getByTestId('inner-button')
    // The nested scope is outside the outer one in the DOM.
    expect(outer.contains(innerButton)).toBe(false)

    innerButton.focus()
    expect(hasFocusLeftScope(outer)).toBe(false)
    expect(hasFocusLeftScope(rendered.getByTestId('inner'))).toBe(false)

    rendered.unmount()
  })
})
