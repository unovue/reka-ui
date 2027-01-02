import type { NumberFieldRootProps } from './NumberFieldRoot.vue'
import userEvent from '@testing-library/user-event'
import { fireEvent, render } from '@testing-library/vue'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { defineComponent, h, nextTick, ref } from 'vue'
import { FieldControl, FieldDescription, FieldError, FieldLabel, FieldRoot } from '@/Field'
import { FormRoot } from '@/Form'
import { useKbd } from '@/shared'
import { handleSubmit } from '@/test'
import { NumberFieldDecrement, NumberFieldIncrement, NumberFieldInput, NumberFieldRoot } from '.'
import NumberField from './story/_NumberField.vue'

function setup(props?: NumberFieldRootProps) {
  const user = userEvent.setup()
  const returned = render(NumberField, { props })
  const root = returned.getByTestId('root')
  const input = returned.getByTestId('input') as HTMLInputElement
  const label = returned.getByTestId('label')
  const increment = returned.getByTestId('increment')
  const decrement = returned.getByTestId('decrement')
  expect(root).toBeVisible()
  return { ...returned, user, root, input, label, increment, decrement }
}

const kbd = useKbd()

async function dispatchPointerEvent(
  target: EventTarget,
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel' | 'click',
  init: MouseEventInit & { pointerId?: number, pointerType?: string } = {},
) {
  await nextTick()
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    ...init,
  })
  Object.defineProperties(event, {
    pointerId: { value: init.pointerId ?? 1 },
    pointerType: { value: init.pointerType ?? 'touch' },
  })
  target.dispatchEvent(event)
  await nextTick()
  return event
}

describe('numberField', () => {
  beforeEach(() => {
    // @ts-expect-error aXe throwing error complaining getComputedStyle
    window.getComputedStyle = () => ({
      display: '',
    })
    document.body.innerHTML = ''
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should pass axe accessibility tests', async () => {
    const { root } = setup()
    expect(await axe(root)).toHaveNoViolations()
  })

  it('should show a default value if provided', async () => {
    const { input } = setup({ defaultValue: 5 })
    expect(input.value).toBe('5')
  })

  it('should show modelValue if provided', async () => {
    const { input } = setup({ modelValue: 10 })
    expect(input.value).toBe('10')
  })

  it('should show negative sign if less than 0', async () => {
    const { input } = setup({ modelValue: -10 })
    expect(input.value).toBe('-10')
  })

  it('should restart from 0 when clearing the value', async () => {
    const { input, increment } = setup({ defaultValue: 5 })

    await userEvent.clear(input)

    expect(input.value).toBe('')
    await userEvent.click(document.body)
    await userEvent.click(increment)
    expect(input.value).toBe('0')
  })

  it('should increase and decrease based on default step', async () => {
    const { input, increment, decrement } = setup({ defaultValue: 10 })
    expect(input.value).toBe('10')

    await userEvent.click(increment)
    expect(input.value).toBe('11')
    await userEvent.click(increment)
    expect(input.value).toBe('12')

    await userEvent.click(decrement)
    expect(input.value).toBe('11')
    await userEvent.click(decrement)
    expect(input.value).toBe('10')
  })

  it.each([
    [1e-7, '0.0000001'],
    [1.5e-7, '0.00000015'],
  ] as const)('should increment and decrement with a step of %s', async (step, expected) => {
    const { input, increment, user } = setup({
      defaultValue: 0,
      step,
      stepSnapping: true,
      formatOptions: { maximumFractionDigits: 8 },
    })

    expect(increment).toBeEnabled()
    await user.click(increment)
    expect(input.value).toBe(expected)

    await fireEvent.keyDown(input, { key: kbd.ARROW_DOWN })
    expect(input.value).toBe('0')
  })

  it('should increase and decrease based on given step', async () => {
    const { input, increment, decrement } = setup({ defaultValue: 0, step: 3 })
    expect(input.value).toBe('0')

    await userEvent.click(increment)
    expect(input.value).toBe('3')
    await userEvent.click(increment)
    expect(input.value).toBe('6')

    await userEvent.click(decrement)
    expect(input.value).toBe('3')
    await userEvent.click(decrement)
    expect(input.value).toBe('0')
  })

  describe('with startingValue', () => {
    it('should start at starting value on increment/decrement, when no value present', async () => {
      const { input, increment, decrement } = setup({ startingValue: 40, stepSnapping: true })
      expect(input.value).toBe('')

      await userEvent.click(increment)
      expect(input.value).toBe('40')
      await userEvent.click(increment)
      expect(input.value).toBe('41')

      await userEvent.clear(input)
      await userEvent.click(decrement)
      expect(input.value).toBe('40')
      await userEvent.click(decrement)
      expect(input.value).toBe('39')
    })

    it('should not snap the starting value to the step grid', async () => {
      const { input, increment, decrement } = setup({ step: 3, startingValue: 40, stepSnapping: true })

      await userEvent.click(increment)
      expect(input.value).toBe('40')
      // the next tick aligns to the grid in the requested direction
      await userEvent.click(increment)
      expect(input.value).toBe('42')

      await userEvent.clear(input)
      await userEvent.click(decrement)
      expect(input.value).toBe('40')
      await userEvent.click(decrement)
      expect(input.value).toBe('39')
    })

    it('should clamp the starting value to max', async () => {
      const { input, increment } = setup({ min: 0, max: 20, startingValue: 40, stepSnapping: true })

      await userEvent.click(increment)
      expect(input.value).toBe('20')
    })

    it('should clamp the starting value to min', async () => {
      const { input, decrement } = setup({ min: 10, max: 20, startingValue: 4, stepSnapping: true })

      await userEvent.click(decrement)
      expect(input.value).toBe('10')
    })

    it('should fall back to min when no starting value is given', async () => {
      const { input, increment } = setup({ min: 5, stepSnapping: true })

      await userEvent.click(increment)
      expect(input.value).toBe('5')
    })
  })

  describe('with pointer hold controls', () => {
    it('should preserve immediate mouse activation', async () => {
      const { input, increment } = setup({ defaultValue: 0 })

      const pointerDown = await dispatchPointerEvent(increment, 'pointerdown', { pointerType: 'mouse' })
      expect(pointerDown.defaultPrevented).toBe(true)
      expect(input.value).toBe('1')

      await dispatchPointerEvent(window, 'pointerup', { pointerType: 'mouse' })
      expect(input.value).toBe('1')
    })

    it('should activate a touch tap on release', async () => {
      const { input, increment } = setup({ defaultValue: 0 })

      const pointerDown = await dispatchPointerEvent(increment, 'pointerdown')
      expect(pointerDown.defaultPrevented).toBe(true)
      expect(input.value).toBe('0')

      await dispatchPointerEvent(window, 'pointerup')
      expect(input.value).toBe('1')
    })

    it('should ignore a touch press while disabled', async () => {
      vi.useFakeTimers()
      const { input, increment } = setup({ defaultValue: 0, disabled: true })

      await dispatchPointerEvent(increment, 'pointerdown')
      expect(increment).not.toHaveAttribute('data-pressed')

      await vi.advanceTimersByTimeAsync(500)
      await dispatchPointerEvent(window, 'pointerup')
      expect(input.value).toBe('0')
    })

    it('should cancel a touch press when movement exceeds the tolerance', async () => {
      vi.useFakeTimers()
      const { input, increment } = setup({ defaultValue: 0 })

      await dispatchPointerEvent(increment, 'pointerdown', { clientX: 10, clientY: 10 })
      await dispatchPointerEvent(window, 'pointermove', { clientX: 21, clientY: 10 })
      await vi.advanceTimersByTimeAsync(500)
      await dispatchPointerEvent(window, 'pointerup', { clientX: 21, clientY: 10 })

      expect(input.value).toBe('0')
    })

    it('should repeat a stationary touch press after the hold delay', async () => {
      vi.useFakeTimers()
      const { input, increment } = setup({ defaultValue: 0 })

      await dispatchPointerEvent(increment, 'pointerdown')
      await vi.advanceTimersByTimeAsync(399)
      expect(input.value).toBe('0')

      await vi.advanceTimersByTimeAsync(1)
      await nextTick()
      expect(input.value).toBe('1')

      await vi.advanceTimersByTimeAsync(60)
      await nextTick()
      expect(input.value).toBe('2')

      await dispatchPointerEvent(window, 'pointerup')
      await vi.advanceTimersByTimeAsync(60)
      expect(input.value).toBe('2')
    })

    it('should stop an active touch hold when movement exceeds the tolerance', async () => {
      vi.useFakeTimers()
      const { input, increment } = setup({ defaultValue: 0 })

      await dispatchPointerEvent(increment, 'pointerdown', { clientX: 10, clientY: 10 })
      await vi.advanceTimersByTimeAsync(400)
      await nextTick()
      expect(input.value).toBe('1')

      await dispatchPointerEvent(window, 'pointermove', { clientX: 21, clientY: 10 })
      await vi.advanceTimersByTimeAsync(120)
      expect(input.value).toBe('1')
    })

    it('should tolerate minor movement after a touch hold starts', async () => {
      vi.useFakeTimers()
      const { input, increment } = setup({ defaultValue: 0 })

      await dispatchPointerEvent(increment, 'pointerdown', { clientX: 10, clientY: 10 })
      await vi.advanceTimersByTimeAsync(400)
      await nextTick()
      expect(input.value).toBe('1')

      await dispatchPointerEvent(window, 'pointermove', { clientX: 15, clientY: 10 })
      await vi.advanceTimersByTimeAsync(60)
      await nextTick()
      expect(input.value).toBe('2')

      await dispatchPointerEvent(window, 'pointerup', { clientX: 15, clientY: 10 })
      await vi.advanceTimersByTimeAsync(60)
      expect(input.value).toBe('2')
    })

    it('should cancel a touch press on pointercancel', async () => {
      vi.useFakeTimers()
      const { input, increment } = setup({ defaultValue: 0 })

      await dispatchPointerEvent(increment, 'pointerdown')
      await dispatchPointerEvent(window, 'pointercancel')
      await vi.advanceTimersByTimeAsync(500)

      expect(input.value).toBe('0')
    })

    it('should step once when a tap reaches the button only as a click', async () => {
      const { input, increment, decrement } = setup({ defaultValue: 0 })

      await dispatchPointerEvent(document.body, 'pointerdown')
      await dispatchPointerEvent(document.body, 'pointerup')
      await fireEvent.click(increment)
      expect(input.value).toBe('1')

      await dispatchPointerEvent(document.body, 'pointerdown')
      await dispatchPointerEvent(document.body, 'pointerup')
      await fireEvent.click(decrement)
      expect(input.value).toBe('0')
    })

    it('should step once on each click without a press on the button', async () => {
      const { input, increment } = setup({ defaultValue: 0 })

      // Starts a new press, as an earlier test can leave one without its click.
      await dispatchPointerEvent(document.body, 'pointerdown')
      await fireEvent.click(increment)
      expect(input.value).toBe('1')

      await fireEvent.click(increment)
      expect(input.value).toBe('2')
    })

    it.each(['mouse', 'touch'])('should not step again on the click after a %s press', async (pointerType) => {
      const { input, increment } = setup({ defaultValue: 0 })

      await dispatchPointerEvent(increment, 'pointerdown', { pointerType })
      await dispatchPointerEvent(window, 'pointerup', { pointerType })
      await fireEvent.click(increment)

      expect(input.value).toBe('1')
    })

    it('should not step on the click after a cancelled drag', async () => {
      const { input, increment } = setup({ defaultValue: 0 })

      await dispatchPointerEvent(increment, 'pointerdown', { clientX: 10, clientY: 10 })
      await dispatchPointerEvent(window, 'pointermove', { clientX: 21, clientY: 10 })
      await dispatchPointerEvent(window, 'pointerup', { clientX: 21, clientY: 10 })
      await fireEvent.click(increment)

      expect(input.value).toBe('0')
    })

    it('should not step again on the click after a touch hold', async () => {
      vi.useFakeTimers()
      const { input, increment } = setup({ defaultValue: 0 })

      await dispatchPointerEvent(increment, 'pointerdown')
      await vi.advanceTimersByTimeAsync(400)
      await dispatchPointerEvent(window, 'pointerup')
      await fireEvent.click(increment)

      expect(input.value).toBe('1')
    })

    it('should not step back when the click of the press that reaches max lands on the other button', async () => {
      const { input, increment, decrement } = setup({ defaultValue: 9, max: 10 })

      await dispatchPointerEvent(increment, 'pointerdown')
      await dispatchPointerEvent(window, 'pointerup')
      expect(input.value).toBe('10')

      await fireEvent.click(decrement)
      expect(input.value).toBe('10')
    })

    it('should not step on a click forwarded by a label around the field', async () => {
      const returned = render(defineComponent({
        render: () => h('label', [
          h('span', 'Amount'),
          h(NumberFieldRoot, { defaultValue: 5 }, () => [
            h(NumberFieldDecrement, () => '-'),
            h(NumberFieldInput),
            h(NumberFieldIncrement, () => '+'),
          ]),
        ]),
      }))
      const input = returned.getByRole('spinbutton') as HTMLInputElement
      const label = returned.getByText('Amount')

      await dispatchPointerEvent(label, 'pointerdown')
      await dispatchPointerEvent(label, 'pointerup')
      await fireEvent.click(label)
      expect(input.value).toBe('5')

      const increment = returned.getByText('+')
      await dispatchPointerEvent(document.body, 'pointerdown')
      await dispatchPointerEvent(document.body, 'pointerup')
      await fireEvent.click(increment)
      expect(input.value).toBe('6')
    })

    it('should step on the click after a press with another mouse button', async () => {
      const { input, increment } = setup({ defaultValue: 0 })

      await dispatchPointerEvent(increment, 'pointerdown', { button: 2, pointerType: 'mouse' })
      await dispatchPointerEvent(window, 'pointerup', { button: 2, pointerType: 'mouse' })
      await fireEvent.click(increment)

      expect(input.value).toBe('1')
    })

    it('should step on a click after a cancelled press', async () => {
      const { input, increment } = setup({ defaultValue: 0 })

      await dispatchPointerEvent(increment, 'pointerdown')
      await dispatchPointerEvent(window, 'pointercancel')
      await fireEvent.click(increment)

      expect(input.value).toBe('1')
    })

    it('should step on a click after a press that moved and was then cancelled', async () => {
      const { input, increment } = setup({ defaultValue: 0 })

      await dispatchPointerEvent(increment, 'pointerdown', { clientX: 10, clientY: 10 })
      await dispatchPointerEvent(window, 'pointermove', { clientX: 21, clientY: 10 })
      await dispatchPointerEvent(window, 'pointercancel', { clientX: 21, clientY: 10 })
      await fireEvent.click(increment)

      expect(input.value).toBe('1')
    })

    it('should not step again on the click when another pointer is cancelled', async () => {
      const { input, increment } = setup({ defaultValue: 0 })

      await dispatchPointerEvent(increment, 'pointerdown', { pointerId: 1 })
      await dispatchPointerEvent(window, 'pointercancel', { pointerId: 2 })
      await dispatchPointerEvent(window, 'pointerup', { pointerId: 1 })
      await fireEvent.click(increment)

      expect(input.value).toBe('1')
    })

    it.each([
      ['elsewhere', '1'],
      ['the other button', '0'],
      ['the same button', '1'],
    ])('should not step twice when a second pointer presses %s during a press', async (where, expected) => {
      const { input, increment, decrement } = setup({ defaultValue: 0 })
      const other = where === 'elsewhere' ? document.body : where === 'the other button' ? decrement : increment

      await dispatchPointerEvent(increment, 'pointerdown', { pointerId: 1, pointerType: 'mouse' })
      await dispatchPointerEvent(other, 'pointerdown', { pointerId: 2, pointerType: 'touch' })
      await dispatchPointerEvent(window, 'pointerup', { pointerId: 1, pointerType: 'mouse' })
      await fireEvent.click(increment)
      expect(input.value).toBe('1')

      await dispatchPointerEvent(window, 'pointerup', { pointerId: 2, pointerType: 'touch' })
      await fireEvent.click(other)
      expect(input.value).toBe(expected)
    })

    it('should not step again when the click comes before the release', async () => {
      const { input, increment } = setup({ defaultValue: 0 })

      // With a second mouse button down, browsers send the click before the pointerup.
      await dispatchPointerEvent(increment, 'pointerdown', { pointerId: 1, pointerType: 'mouse' })
      await dispatchPointerEvent(increment, 'click', { pointerId: 1, pointerType: 'mouse' })
      expect(input.value).toBe('1')

      await dispatchPointerEvent(window, 'pointerup', { pointerId: 1, pointerType: 'mouse', button: 2 })
      await fireEvent.click(increment)
      expect(input.value).toBe('2')
    })

    it('should not step again when an ancestor stops the release', async () => {
      const { input, increment } = setup({ defaultValue: 0 })
      increment.parentElement!.addEventListener('pointerup', event => event.stopPropagation())

      await dispatchPointerEvent(increment, 'pointerdown', { pointerType: 'mouse' })
      await dispatchPointerEvent(increment, 'pointerup', { pointerType: 'mouse' })
      await fireEvent.click(increment)

      expect(input.value).toBe('1')
    })

    function renderLabelled(incrementProps: { as?: string } = {}) {
      const returned = render(defineComponent({
        render: () => h('label', [
          h('span', 'Amount'),
          h(NumberFieldRoot, { defaultValue: 5 }, () => [
            h(NumberFieldDecrement, () => '-'),
            h(NumberFieldInput),
            h(NumberFieldIncrement, incrementProps, () => '+'),
          ]),
        ]),
      }))
      const input = returned.getByRole('spinbutton') as HTMLInputElement
      const label = returned.getByText('Amount')
      return { input, label, increment: returned.getByText('+'), decrement: returned.getByText('-') }
    }

    it('should step on a click on the button that a label around the field points to', async () => {
      const { input, label, decrement } = renderLabelled()

      await dispatchPointerEvent(document.body, 'pointerdown')
      await fireEvent.click(decrement)
      expect(input.value).toBe('4')

      // A prevented label click is not forwarded, so it must not swallow a later click.
      label.addEventListener('click', event => event.preventDefault(), { once: true })
      await fireEvent.click(label)
      expect(input.value).toBe('4')

      await new Promise(resolve => setTimeout(resolve))
      await fireEvent.click(decrement)
      expect(input.value).toBe('3')
    })

    it('should not step back when a label forwards the click of a stepper that is not a button', async () => {
      const { input, increment } = renderLabelled({ as: 'div' })

      await dispatchPointerEvent(increment, 'pointerdown')
      await dispatchPointerEvent(window, 'pointerup')
      await fireEvent.click(increment)

      expect(input.value).toBe('6')
    })
  })

  it('should increase and decrease based on keyboard navigation on input', async () => {
    const { input } = setup({ defaultValue: 0, min: 0, max: 10 })

    await fireEvent.keyDown(input, { key: kbd.ARROW_UP })
    expect(input.value).toBe('1')
    await fireEvent.keyDown(input, { key: kbd.ARROW_DOWN })
    expect(input.value).toBe('0')
    await fireEvent.keyDown(input, { key: kbd.END })
    expect(input.value).toBe('10')
    await fireEvent.keyDown(input, { key: kbd.HOME })
    expect(input.value).toBe('0')
  })

  it('should not be changed when disabled', async () => {
    const { root, input, increment, decrement } = setup({ defaultValue: 0, disabled: true })

    expect(root.getAttribute('data-disabled')).toBe('')
    expect(input.getAttribute('data-disabled')).toBe('')
    await fireEvent.keyDown(input, { key: kbd.ARROW_UP })
    expect(input.value).toBe('0')
    await fireEvent.keyDown(input, { key: kbd.ARROW_DOWN })
    expect(input.value).toBe('0')
    await userEvent.click(increment)
    expect(input.value).toBe('0')
    await userEvent.click(decrement)
    expect(input.value).toBe('0')
  })

  it('should not be changed when readonly', async () => {
    const { root, input, increment, decrement } = setup({ defaultValue: 0, readonly: true })

    expect(root.getAttribute('data-readonly')).toBe('')
    expect(input.getAttribute('data-readonly')).toBe('')
    await fireEvent.keyDown(input, { key: kbd.ARROW_UP })
    expect(input.value).toBe('0')
    await fireEvent.keyDown(input, { key: kbd.ARROW_DOWN })
    expect(input.value).toBe('0')
    await userEvent.click(increment)
    expect(input.value).toBe('0')
    await userEvent.click(decrement)
    expect(input.value).toBe('0')
  })

  it.each([
    ['Home', kbd.HOME],
    ['End', kbd.END],
    ['PageUp', kbd.PAGE_UP],
    ['PageDown', kbd.PAGE_DOWN],
    ['ArrowUp', kbd.ARROW_UP],
    ['ArrowDown', kbd.ARROW_DOWN],
  ])('should not be changed by %s when readonly', async (_name, key) => {
    const { input } = setup({ defaultValue: 5, min: 0, max: 10, readonly: true })

    input.focus()
    await fireEvent.keyDown(input, { key })
    await nextTick()

    expect(input.value).toBe('5')
  })

  it.each([
    ['blur', '{Tab}'],
    ['Enter', '{Enter}'],
  ])('should not commit on %s when readonly', async (_name, key) => {
    const onUpdate = vi.fn()
    const { getByRole } = render({
      components: { NumberFieldRoot, NumberFieldInput },
      setup: () => ({ onUpdate }),
      // Off the step grid and above `max`, so a commit would snap and clamp it.
      template: `
        <NumberFieldRoot :default-value="150.5" :max="100" readonly @update:model-value="onUpdate">
          <NumberFieldInput />
        </NumberFieldRoot>
      `,
    })
    const input = getByRole('spinbutton') as HTMLInputElement

    await userEvent.tab()
    expect(input).toBe(document.activeElement)
    await userEvent.keyboard(key)

    expect(onUpdate).not.toHaveBeenCalled()
    expect(input.value).toBe('150.5')
  })

  it('should not be changed by Home or End when disabled', async () => {
    const { input } = setup({ defaultValue: 5, min: 0, max: 10, disabled: true })

    await fireEvent.keyDown(input, { key: kbd.HOME })
    await fireEvent.keyDown(input, { key: kbd.END })
    await nextTick()

    expect(input.value).toBe('5')
  })

  it('should be be focusable when readonly', async () => {
    const { input } = setup({ defaultValue: 0, readonly: true })

    await userEvent.tab()
    expect(input).toBe(document.activeElement)
  })

  describe('with disable wheel change option', () => {
    it('should update value when scroll by default', async () => {
      const { input } = setup({
        defaultValue: 10,
      })
      input.focus()
      expect(input.value).toBe('10')
      await fireEvent.wheel(input, {
        deltaY: 100, // Positive value for scrolling down
      })
      expect(input.value).toBe('11')
      await fireEvent.wheel(input, {
        deltaY: -100, // Negative value for scrolling up
      })
      expect(input.value).toBe('10')
    })

    it('should invert update value when `invertWheelChange` is `true`', async () => {
      const { input } = setup({
        defaultValue: 10,
        invertWheelChange: true,
      })
      input.focus()
      expect(input.value).toBe('10')
      await fireEvent.wheel(input, {
        deltaY: 100, // Positive value for scrolling down
      })
      expect(input.value).toBe('9')
      await fireEvent.wheel(input, {
        deltaY: -100, // Negative value for scrolling up
      })
      expect(input.value).toBe('10')
    })

    it('should not update value when `disableWheelChange` is `true`', async () => {
      const { input } = setup({
        defaultValue: 10,
        disableWheelChange: true,
      })
      input.focus()
      expect(input.value).toBe('10')
      await fireEvent.wheel(input, {
        deltaY: 100, // Positive value for scrolling down
      })
      expect(input.value).toBe('10')
    })
  })

  describe('with different formatOptions', () => {
    it('should show decimal point', async () => {
      const { input } = setup({
        defaultValue: 10,
        formatOptions: {
          signDisplay: 'exceptZero',
          minimumFractionDigits: 1,
        },
      })
      expect(input.value).toBe('+10.0')
    })

    it('should show percentage', async () => {
      const { input } = setup({
        defaultValue: 0.05,
        step: 0.01,
        formatOptions: {
          style: 'percent',
        },
      })
      expect(input.value).toBe('5%')
    })

    it('should show currency', async () => {
      const { input } = setup({
        defaultValue: 5,
        formatOptions: {
          style: 'currency',
          currency: 'EUR',
          currencyDisplay: 'code',
          currencySign: 'accounting',
        },
      })
      expect(input.value).toBe('EUR 5.00')
    })

    it('should show units', async () => {
      const { input } = setup({
        defaultValue: 5,
        formatOptions: {
          style: 'unit',
          unit: 'inch',
          unitDisplay: 'long',
        },
      })
      expect(input.value).toBe('5 inches')
    })

    it('should allow backspacing through the unit suffix', async () => {
      const { input, user } = setup({
        defaultValue: 13,
        formatOptions: {
          style: 'unit',
          unit: 'minute',
          unitDisplay: 'short',
        },
      })
      expect(input.value).toBe('13 min')

      input.focus()
      await user.keyboard('{Backspace}')
      expect(input.value).toBe('13 mi')

      await user.keyboard('{Backspace}')
      await user.keyboard('{Backspace}')
      expect(input.value).toBe('13 ')
    })

    it('should change format based on reactive options', async () => {
      const { input, rerender } = setup({
        defaultValue: 5,
        formatOptions: {
          style: 'currency',
          currency: 'EUR',
          currencyDisplay: 'code',
          currencySign: 'accounting',
        },
      })
      expect(input.value).toBe('EUR 5.00')
      await rerender({
        defaultValue: 5,
        formatOptions: {
          style: 'currency',
          currency: 'USD',
          currencyDisplay: 'code',
          currencySign: 'accounting',
        },
      })
      expect(input.value).toBe('USD 5.00')
    })
  })

  describe('given min/max with step condition', () => {
    it.each([
      { min: -0.025, step: 0.1, values: ['-0.025', '0.075', '0.175'] },
      { min: 0.5, step: 1, values: ['0.5', '1.5', '2.5'] },
    ])('should keep steps relative to min=$min with step=$step', async ({ min, step, values }) => {
      const { input } = setup({ min, step, stepSnapping: true })

      for (const value of values) {
        await fireEvent.keyDown(input, { key: kbd.ARROW_UP })
        expect(input.value).toBe(value)
      }
    })

    it('should compute min with step correctly', async () => {
      const { input } = setup({ min: 2, step: 3 })

      expect(input.value).toBe('')
      await fireEvent.keyDown(input, { key: kbd.ARROW_UP })
      expect(input.value).toBe('2')
      await fireEvent.keyDown(input, { key: kbd.ARROW_UP })
      expect(input.value).toBe('5')
      await fireEvent.keyDown(input, { key: kbd.ARROW_UP })
      expect(input.value).toBe('8')
    })

    it('should compute min-max with step correctly', async () => {
      const { input } = setup({ min: 2, max: 21, step: 3, stepSnapping: true })

      expect(input.value).toBe('')
      await fireEvent.keyDown(input, { key: kbd.ARROW_UP }) // 2
      await fireEvent.keyDown(input, { key: kbd.ARROW_UP }) // 5
      await fireEvent.keyDown(input, { key: kbd.ARROW_UP }) // 8
      await fireEvent.keyDown(input, { key: kbd.ARROW_UP }) // 11
      await fireEvent.keyDown(input, { key: kbd.ARROW_UP }) // 14
      await fireEvent.keyDown(input, { key: kbd.ARROW_UP }) // 17
      await fireEvent.keyDown(input, { key: kbd.ARROW_UP }) // 20
      expect(input.value).toBe('20')
      await fireEvent.keyDown(input, { key: kbd.ARROW_UP }) // 20 (max snapped to step)
      expect(input.value).toBe('20')
    })

    it('should compute min-max with step correctly when stepSnapping false', async () => {
      const { input } = setup({ min: 17, max: 21, step: 3, stepSnapping: false })

      expect(input.value).toBe('')
      await fireEvent.keyDown(input, { key: kbd.ARROW_UP }) // 17
      await fireEvent.keyDown(input, { key: kbd.ARROW_UP }) // 20
      expect(input.value).toBe('20')
      await fireEvent.keyDown(input, { key: kbd.ARROW_UP }) // 21 (max not snapped to step)
      expect(input.value).toBe('21')
    })

    it('should snap an off-grid value to the next grid line when incrementing', async () => {
      // Seed the off-grid value via defaultValue: typing it would snap on commit.
      const { input, increment } = setup({ step: 1, stepSnapping: true, defaultValue: 18.98 })

      await userEvent.click(increment) // snap up to the nearest grid line, not 18.98 + 1 -> 20
      expect(input.value).toBe('19')
    })

    it('should snap an off-grid value to the previous grid line when decrementing', async () => {
      const { input, decrement } = setup({ step: 1, stepSnapping: true, defaultValue: 18.11 })

      await userEvent.click(decrement) // snap down to the nearest grid line, not 18.11 - 1 -> 17
      expect(input.value).toBe('18')
    })

    it('should add a full step when the value is already on the grid', async () => {
      const { input, increment, decrement } = setup({ step: 1, stepSnapping: true, defaultValue: 5 })

      await userEvent.click(increment)
      expect(input.value).toBe('6')
      await userEvent.click(decrement)
      expect(input.value).toBe('5')
    })
  })

  describe('given step alignment near min/max boundaries', () => {
    it('should keep increment enabled when an off-grid value can still align below max', async () => {
      const { input, increment } = setup({ max: 10, step: 3, stepSnapping: true, defaultValue: 8 })

      expect(increment).not.toHaveAttribute('disabled')
      await userEvent.click(increment) // aligns to 9, not 8 + 3
      expect(input.value).toBe('9')
    })

    it('should keep decrement enabled when an off-grid value can still align above min', async () => {
      const { input, decrement } = setup({ min: 2, step: 3, stepSnapping: true, defaultValue: 4 })

      expect(decrement).not.toHaveAttribute('disabled')
      await userEvent.click(decrement) // aligns to 2, not 4 - 3
      expect(input.value).toBe('2')
    })

    it('should disable increment once the next aligned value cannot exceed max', async () => {
      const { increment } = setup({ max: 10, step: 3, stepSnapping: true, defaultValue: 9 })

      expect(increment).toHaveAttribute('disabled')
    })

    it('should disable decrement once the next aligned value cannot go below min', async () => {
      const { decrement } = setup({ min: 2, step: 3, stepSnapping: true, defaultValue: 2 })

      expect(decrement).toHaveAttribute('disabled')
    })

    it('should clamp the empty/NaN fallback to the range', async () => {
      const { input, increment } = setup({ max: -5 })

      // Empty input: the bare fallback would be 0, which is above max; it must be clamped.
      await userEvent.click(increment)
      expect(input.value).toBe('-5')
    })
  })

  describe('given allowInvalid prop', async () => {
    it('should keep a typed value above max without clamping', async () => {
      const { input } = setup({ max: 10, allowInvalid: true })

      input.value = '50'
      await fireEvent.keyDown(input, { key: kbd.ENTER })
      expect(input.value).toBe('50')
    })

    it('should keep a typed value below min without clamping', async () => {
      const { input } = setup({ min: 5, allowInvalid: true })

      input.value = '1'
      await fireEvent.keyDown(input, { key: kbd.ENTER })
      expect(input.value).toBe('1')
    })

    it('should keep an off-grid typed value without snapping', async () => {
      const { input } = setup({ step: 1, stepSnapping: true, allowInvalid: true })

      input.value = '2.5'
      await fireEvent.keyDown(input, { key: kbd.ENTER })
      expect(input.value).toBe('2.5')
    })

    it('should still clamp and snap a typed value when allowInvalid is false', async () => {
      const { input } = setup({ max: 10 })

      input.value = '50'
      await fireEvent.keyDown(input, { key: kbd.ENTER })
      expect(input.value).toBe('10')
    })

    it('should still clamp step interactions even when allowInvalid is true', async () => {
      const { input, decrement } = setup({ max: 10, allowInvalid: true })

      input.value = '50'
      await fireEvent.keyDown(input, { key: kbd.ENTER })
      expect(input.value).toBe('50')
      await userEvent.click(decrement) // stepping clamps back into range
      expect(input.value).toBe('10')
    })

    it('should not step against the requested direction when the value is out of range', async () => {
      const { input } = setup({ min: 0, max: 10, allowInvalid: true })

      input.value = '50'
      await fireEvent.keyDown(input, { key: kbd.ENTER })
      await fireEvent.keyDown(input, { key: kbd.ARROW_UP })
      expect(input.value).toBe('50')
      input.focus()
      await fireEvent.wheel(input, { deltaY: 10 })
      expect(input.value).toBe('50')
      await fireEvent.keyDown(input, { key: kbd.ARROW_DOWN })
      expect(input.value).toBe('10')

      input.value = '-5'
      await fireEvent.keyDown(input, { key: kbd.ENTER })
      await fireEvent.keyDown(input, { key: kbd.ARROW_DOWN })
      expect(input.value).toBe('-5')
      await fireEvent.keyDown(input, { key: kbd.ARROW_UP })
      expect(input.value).toBe('0')
    })

    // The tests above assign `input.value` directly, which bypasses the `beforeinput` guard.
    // These type key by key so the guard is actually exercised.
    describe('when typing key by key', () => {
      it('should allow typing a negative value below a non-negative min', async () => {
        const { user, input } = setup({ min: 0, allowInvalid: true })

        await user.type(input, '-5')
        expect(input.value).toBe('-5')

        await user.tab()
        expect(input.value).toBe('-5')
      })

      it('should allow typing a value above max', async () => {
        const { user, input } = setup({ max: 10, allowInvalid: true })

        await user.type(input, '50')
        expect(input.value).toBe('50')

        await user.tab()
        expect(input.value).toBe('50')
      })

      it('should still reject non-numeric characters', async () => {
        const { user, input } = setup({ allowInvalid: true })

        await user.type(input, '1a2')
        expect(input.value).toBe('12')
      })

      it('should block the minus sign when allowInvalid is false and min is non-negative', async () => {
        const { user, input } = setup({ min: 0 })

        await user.type(input, '-5')
        expect(input.value).toBe('5')
      })
    })
  })

  describe('given setting the input value manually', async () => {
    it('should it increase/decrease the value appropriately', async () => {
      const { input, increment, decrement } = setup({ defaultValue: 6 })

      input.value = '100'
      await userEvent.click(increment)
      expect(input.value).toBe('101')

      input.value = '100'
      await userEvent.click(decrement)
      expect(input.value).toBe('99')

      input.value = ''
      await userEvent.click(decrement)
      expect(input.value).toBe('0')

      input.value = '0'
      await userEvent.click(decrement)
      expect(input.value).toBe('-1')
    })
  })

  describe('given setting the input value manually and keydown enter', async () => {
    it('should it update the value appropriately', async () => {
      const { input } = setup({
        defaultValue: 6,
        formatOptions: {
          style: 'currency',
          currency: 'EUR',
          currencyDisplay: 'code',
          currencySign: 'accounting',
        },
      })

      input.value = '7'
      expect(input.value).toBe('7')
      await fireEvent.keyDown(input, { key: kbd.ENTER })
      expect(input.value).toBe('EUR 7.00')
    })
  })

  describe('given committed input that cannot be parsed', () => {
    // Mounts the parts under a real `v-model`, and records every `update:modelValue`.
    function setupModel(props: NumberFieldRootProps = {}, initial: number | null = 5) {
      const model = ref<number | undefined>(initial ?? undefined)
      const emitted: (number | undefined)[] = []
      const view = render(defineComponent({
        setup: () => () => h(NumberFieldRoot, {
          ...props,
          'modelValue': model.value,
          'onUpdate:modelValue': (value: number | undefined) => {
            emitted.push(value)
            model.value = value
          },
        }, () => [h(NumberFieldInput), h(NumberFieldIncrement, () => '+')]),
      }))
      const input = view.getByRole('spinbutton') as HTMLInputElement
      const commit = async (text: string, how: 'enter' | 'blur') => {
        input.focus()
        await fireEvent.update(input, text)
        if (how === 'enter')
          await fireEvent.keyDown(input, { key: kbd.ENTER })
        else
          await fireEvent.blur(input)
        await nextTick()
      }
      return { ...view, input, model, emitted, commit }
    }

    const ways = ['enter', 'blur'] as const
    const cases = ways.flatMap(how => ['.', '-', 'abc', '1.2.3'].map(text => [text, how] as const))

    describe('by default', () => {
      it.each(cases)('should clear the value when committing "%s" with %s', async (text, how) => {
        const { input, model, emitted, commit } = setupModel()
        await commit(text, how)
        expect(model.value).toBeUndefined()
        expect(emitted).toEqual([undefined])
        expect(input.value).toBe('')
      })

      it.each(ways)('should clear the value when committing leftover currency text with %s', async (how) => {
        const { input, emitted, commit } = setupModel({ formatOptions: { style: 'currency', currency: 'USD' } })
        expect(input.value).toBe('$5.00')
        await commit('$', how)
        expect(emitted).toEqual([undefined])
        expect(input.value).toBe('')
      })

      it.each(ways)('should clear the value when committing whitespace with %s', async (how) => {
        const { input, emitted, commit } = setupModel()
        await commit(' ', how)
        expect(emitted).toEqual([undefined])
        expect(input.value).toBe('')
      })
    })

    describe('with keepValueOnUnparsableInput', () => {
      const keep = { keepValueOnUnparsableInput: true }

      it.each(cases)('should keep the value and not emit when committing "%s" with %s', async (text, how) => {
        const { input, model, emitted, commit } = setupModel(keep)
        await commit(text, how)
        expect(model.value).toBe(5)
        expect(emitted).toEqual([])
        expect(input.value).toBe('5')
      })

      it('should restore the formatted text of an uncontrolled value and keep stepping from it', async () => {
        const { user, input, increment } = setup({ defaultValue: 5, ...keep })
        await user.clear(input)
        await user.type(input, '.{Enter}')
        expect(input.value).toBe('5')
        await user.click(increment)
        expect(input.value).toBe('6')
      })

      it.each([
        ['de-DE', ',', '5'],
        ['ar-EG', '٫', '٥'],
      ])('should keep the value for a lone decimal separator in %s', async (locale, text, formatted) => {
        const { input, model, emitted, commit } = setupModel({ ...keep, locale })
        await commit(text, 'enter')
        expect(model.value).toBe(5)
        expect(emitted).toEqual([])
        expect(input.value).toBe(formatted)
      })

      it.each([
        ['de-DE', '1.234', 1234, '1.234'],
        ['ar-EG', '١٢٣', 123, '١٢٣'],
        ['zh-CN-u-nu-hanidec', '一二三', 123, '一二三'],
      ])('should still parse localized input in %s', async (locale, text, value, formatted) => {
        const { input, model, emitted, commit } = setupModel({ ...keep, locale })
        await commit(text, 'enter')
        expect(model.value).toBe(value)
        expect(emitted).toEqual([value])
        expect(input.value).toBe(formatted)
      })

      it.each(ways)('should keep the value for leftover currency or unit text with %s', async (how) => {
        const currency = setupModel({ ...keep, formatOptions: { style: 'currency', currency: 'USD' } })
        await currency.commit('$', how)
        expect(currency.emitted).toEqual([])
        expect(currency.input.value).toBe('$5.00')
        currency.unmount()

        const unit = setupModel({ ...keep, formatOptions: { style: 'unit', unit: 'kilometer' } })
        await unit.commit(' km', how)
        expect(unit.emitted).toEqual([])
        expect(unit.input.value).toBe('5 km')
      })

      it.each(ways.flatMap(how => ['', ' ', '   '].map(text => [JSON.stringify(text), text, how] as const)))('should still clear the value when committing %s with %s', async (_label, text, how) => {
        const { input, model, emitted, commit } = setupModel({ ...keep, formatOptions: { style: 'currency', currency: 'USD' } })
        await commit(text, how)
        expect(model.value).toBeUndefined()
        expect(emitted).toEqual([undefined])
        expect(input.value).toBe('')
      })

      it('should still clamp parsable input to min and max', async () => {
        const { input, model, commit } = setupModel({ ...keep, min: 0, max: 10 })
        await commit('999', 'enter')
        expect(model.value).toBe(10)
        expect(input.value).toBe('10')
      })

      it('should leave an empty field empty', async () => {
        const { input, model, emitted, commit } = setupModel(keep, null)
        await commit('.', 'enter')
        expect(model.value).toBeUndefined()
        expect(emitted).toEqual([])
        expect(input.value).toBe('')
      })
    })

    // The number parser reads empty and numeral-free percent text as zero rather than as unparsable.
    describe('with percent formatting', () => {
      const percent = { step: 0.01, formatOptions: { style: 'percent' } } as const
      const keep = { ...percent, keepValueOnUnparsableInput: true }
      const blank = ways.flatMap(how => ['', ' '].map(text => [JSON.stringify(text), text, how] as const))

      it.each(blank)('should clear the value by default when committing %s with %s', async (_label, text, how) => {
        const { input, model, emitted, commit } = setupModel(percent, 0.5)
        expect(input.value).toBe('50%')
        await commit(text, how)
        expect(model.value).toBeUndefined()
        expect(emitted).toEqual([undefined])
        expect(input.value).toBe('')
      })

      it.each(blank)('should clear the value with keepValueOnUnparsableInput when committing %s with %s', async (_label, text, how) => {
        const { input, model, emitted, commit } = setupModel(keep, 0.5)
        await commit(text, how)
        expect(model.value).toBeUndefined()
        expect(emitted).toEqual([undefined])
        expect(input.value).toBe('')
      })

      it.each(ways.flatMap(how => ['%', ' %', '.', '-', '-%'].map(text => [text, how] as const)))('should keep the value with keepValueOnUnparsableInput when committing "%s" with %s', async (text, how) => {
        const { input, model, emitted, commit } = setupModel(keep, 0.5)
        await commit(text, how)
        expect(model.value).toBe(0.5)
        expect(emitted).toEqual([])
        expect(input.value).toBe('50%')
      })

      it.each([
        ['en-US', '0%', 0],
        ['en-US', '٢٥', 0.25],
        ['ar-EG', '٢٥', 0.25],
        ['zh-CN-u-nu-hanidec', '二五', 0.25],
        ['hi-IN-u-nu-deva', '२५', 0.25],
      ])('should still parse numerals with keepValueOnUnparsableInput in %s ("%s")', async (locale, text, value) => {
        const { model, emitted, commit } = setupModel({ ...keep, locale }, 0.5)
        await commit(text, 'enter')
        expect(model.value).toBe(value)
        expect(emitted).toEqual([value])
      })

      it.each(ways.flatMap(how => ['%', ' %', '.', '-', '-%'].map(text => [text, how] as const)))('should clear the value by default when committing "%s" with %s', async (text, how) => {
        const { input, model, emitted, commit } = setupModel(percent, 0.5)
        await commit(text, how)
        expect(model.value).toBeUndefined()
        expect(emitted).toEqual([undefined])
        expect(input.value).toBe('')
      })

      it.each([
        ['en-US', '0%', 0],
        ['en-US', '٢٥', 0.25],
        ['ar-EG', '٢٥', 0.25],
        ['zh-CN-u-nu-hanidec', '二五', 0.25],
        ['hi-IN-u-nu-deva', '२५', 0.25],
      ])('should still parse numerals by default in %s ("%s")', async (locale, text, value) => {
        const { model, emitted, commit } = setupModel({ ...percent, locale }, 0.5)
        await commit(text, 'enter')
        expect(model.value).toBe(value)
        expect(emitted).toEqual([value])
      })
    })
  })

  describe('given focusOnChange prop', () => {
    it('should focus input when clicking increment by default', async () => {
      const { input, increment } = setup({ defaultValue: 0, focusOnChange: true })
      await userEvent.click(increment)
      expect(input).toHaveFocus()
    })

    it('should not focus input when clicking increment if focusOnChange is false', async () => {
      const { input, increment } = setup({ defaultValue: 0, focusOnChange: false })
      await userEvent.click(increment)
      expect(input).not.toHaveFocus()
    })
  })
})

it('runs a consumer listener on the input after the NumberField has handled the event', async () => {
  const model = ref<number | undefined>(1)
  const seen: unknown[] = []
  const wrapper = mount({
    components: { NumberFieldInput, NumberFieldRoot },
    setup: () => ({
      model,
      onBlur: () => seen.push(['blur', model.value]),
      onKeydown: (event: KeyboardEvent) => seen.push(['keydown', model.value, event.defaultPrevented]),
    }),
    template: `
      <NumberFieldRoot v-model="model">
        <NumberFieldInput @blur="onBlur" @keydown="onKeydown" />
      </NumberFieldRoot>
    `,
  }, { attachTo: document.body })

  const input = wrapper.get<HTMLInputElement>('[role="spinbutton"]')
  await input.setValue('42')
  await input.trigger('blur')
  await input.trigger('keydown', { key: 'ArrowUp' })
  expect(seen).toEqual([['blur', 42], ['keydown', 43, true]])
  wrapper.unmount()
})

it('submits the NumberField value under its FieldRoot name and focuses the empty required control', async () => {
  const onFormSubmit = vi.fn()
  const wrapper = mount({
    components: { FieldRoot, FieldDescription, FieldLabel, FormRoot, NumberFieldInput, NumberFieldRoot },
    setup: () => ({ onFormSubmit }),
    template: `
      <FormRoot @form-submit="onFormSubmit">
        <FieldRoot name="qty" required>
          <FieldLabel>Quantity</FieldLabel>
          <FieldDescription id="qty-help">Number of items</FieldDescription>
          <NumberFieldRoot name="quantity" :default-value="3">
            <NumberFieldInput aria-describedby="units" />
          </NumberFieldRoot>
        </FieldRoot>
      </FormRoot>
    `,
  }, { attachTo: document.body })

  const form = wrapper.get('form')
  const input = wrapper.get<HTMLInputElement>('[role="spinbutton"]')
  expect(input.element.value).toBe('3')
  await form.trigger('submit')
  expect(onFormSubmit.mock.calls[0]?.[0]).toEqual({ qty: 3 })
  // The hidden input keeps the NumberField's own name, as for Checkbox, Select and DateField.
  expect([...new FormData(form.element).entries()]).toEqual([['quantity', '3']])
  expect(wrapper.get('label').element.control).toBe(input.element)
  expect(input.attributes('aria-describedby')).toBe('units qty-help')

  await input.setValue('0')
  await input.trigger('blur')
  await form.trigger('submit')
  expect(onFormSubmit.mock.calls[1]?.[0]).toEqual({ qty: 0 })
  expect(wrapper.getComponent(FieldRoot).attributes('data-dirty')).toBeDefined()

  await input.setValue('')
  await input.trigger('blur')
  await form.trigger('submit')
  expect(onFormSubmit).toHaveBeenCalledTimes(2)
  expect(input.element).toHaveFocus()
  expect(input.attributes('aria-invalid')).toBe('true')
  wrapper.unmount()
})

it('submits under the FieldRoot name when the NumberField has none', async () => {
  const wrapper = mount({
    components: { FieldRoot, FormRoot, NumberFieldInput, NumberFieldRoot },
    template: `
      <FormRoot>
        <FieldRoot name="qty">
          <NumberFieldRoot :default-value="3"><NumberFieldInput /></NumberFieldRoot>
        </FieldRoot>
      </FormRoot>
    `,
  }, { attachTo: document.body })
  await nextTick()
  expect([...new FormData(wrapper.get('form').element).entries()]).toEqual([['qty', '3']])
  wrapper.unmount()
})

describe('given a NumberFieldInput rendered through FieldControl', () => {
  function mountWrapped(fieldAttrs = '') {
    const onFormSubmit = vi.fn()
    const wrapper = mount({
      components: { FieldControl, FieldDescription, FieldError, FieldLabel, FieldRoot, FormRoot, NumberFieldInput, NumberFieldRoot },
      setup: () => ({ onFormSubmit }),
      template: `
        <FormRoot @form-submit="onFormSubmit">
          <FieldRoot name="qty" ${fieldAttrs}>
            <FieldLabel id="label">Quantity</FieldLabel>
            <NumberFieldRoot :default-value="1234">
              <FieldControl as-child><NumberFieldInput /></FieldControl>
            </NumberFieldRoot>
            <FieldDescription id="help">Number of items</FieldDescription>
            <FieldError id="error" />
          </FieldRoot>
        </FormRoot>
      `,
    }, { attachTo: document.body })
    return { wrapper, onFormSubmit, form: wrapper.get('form'), input: wrapper.get<HTMLInputElement>('[role="spinbutton"]') }
  }

  it('leaves the Field wiring to the FieldControl', async () => {
    const { wrapper, onFormSubmit, form, input } = mountWrapped()
    await nextTick()

    // One entry, from the visible input the FieldControl names: no hidden input from the field's name.
    expect([...new FormData(form.element).entries()]).toEqual([['qty', '1,234']])
    expect(form.element.querySelectorAll('input')).toHaveLength(1)
    expect(input.attributes('aria-labelledby')).toBe('label')
    expect(input.attributes('aria-describedby')).toBe('help')
    expect(input.attributes('aria-required')).toBeUndefined()
    expect(wrapper.get('label').element.control).toBe(input.element)

    await form.trigger('submit')
    expect(onFormSubmit.mock.calls[0]?.[0]).toEqual({ qty: '1,234' })
    wrapper.unmount()
  })

  it('lists each id once after a failed required submit', async () => {
    const { wrapper, onFormSubmit, form, input } = mountWrapped('required')
    await input.setValue('')
    await input.trigger('blur')
    await form.trigger('submit')
    await nextTick()

    expect(onFormSubmit).not.toHaveBeenCalled()
    expect(input.attributes('aria-describedby')).toBe('help error')
    expect(input.attributes('aria-labelledby')).toBe('label')
    expect([...new FormData(form.element).entries()]).toEqual([['qty', '']])
    wrapper.unmount()
  })

  it('still wires a NumberField next to a FieldControl that renders something else', async () => {
    const wrapper = mount({
      components: { FieldControl, FieldLabel, FieldRoot, NumberFieldInput, NumberFieldRoot },
      template: `
        <FieldRoot name="qty">
          <FieldLabel id="label">Quantity</FieldLabel>
          <FieldControl data-testid="note" />
          <NumberFieldRoot :default-value="3"><NumberFieldInput /></NumberFieldRoot>
        </FieldRoot>
      `,
    }, { attachTo: document.body })
    await nextTick()

    expect(wrapper.get('[role="spinbutton"]').attributes('aria-labelledby')).toBe('label')
    expect(wrapper.get('[data-testid="note"]').attributes('aria-labelledby')).toBe('label')
    wrapper.unmount()
  })
})

it('skips validation while the required NumberField itself is disabled', async () => {
  const disabled = ref(true)
  const onFormSubmit = vi.fn()
  const wrapper = mount({
    components: { FieldRoot, FormRoot, NumberFieldInput, NumberFieldRoot },
    setup: () => ({ disabled, onFormSubmit }),
    template: `
      <FormRoot @form-submit="onFormSubmit">
        <FieldRoot name="qty" required>
          <NumberFieldRoot :disabled="disabled"><NumberFieldInput /></NumberFieldRoot>
        </FieldRoot>
      </FormRoot>
    `,
  })
  const form = wrapper.get('form')
  const input = wrapper.get('[role="spinbutton"]')
  await form.trigger('submit')
  expect(onFormSubmit).toHaveBeenCalledTimes(1)
  expect(input.attributes('aria-invalid')).toBeUndefined()

  disabled.value = false
  await nextTick()
  await form.trigger('submit')
  expect(onFormSubmit).toHaveBeenCalledTimes(1)
  expect(input.attributes('aria-invalid')).toBe('true')

  disabled.value = true
  await nextTick()
  await form.trigger('submit')
  expect(onFormSubmit).toHaveBeenCalledTimes(2)
  expect(input.attributes('aria-invalid')).toBeUndefined()
  wrapper.unmount()
})

it('only skips the required constraint on a readonly NumberField', async () => {
  const readonly = ref(true)
  const invalid = ref(false)
  const validate = vi.fn<() => string | undefined>(() => undefined)
  const onFormSubmit = vi.fn()
  const wrapper = mount({
    components: { FieldRoot, FormRoot, NumberFieldInput, NumberFieldRoot },
    setup: () => ({ invalid, readonly, validate, onFormSubmit }),
    template: `
      <FormRoot @form-submit="onFormSubmit">
        <FieldRoot name="qty" required :validate="validate" :invalid="invalid">
          <NumberFieldRoot :readonly="readonly"><NumberFieldInput /></NumberFieldRoot>
        </FieldRoot>
      </FormRoot>
    `,
  })
  const form = wrapper.get('form')
  const input = wrapper.get('[role="spinbutton"]')
  await form.trigger('submit')
  expect(onFormSubmit).toHaveBeenCalledTimes(1)
  expect(input.attributes('aria-invalid')).toBeUndefined()

  validate.mockReturnValueOnce('Unavailable')
  await form.trigger('submit')
  expect(onFormSubmit).toHaveBeenCalledTimes(1)
  expect(input.attributes('aria-invalid')).toBe('true')

  invalid.value = true
  await nextTick()
  await form.trigger('submit')
  expect(onFormSubmit).toHaveBeenCalledTimes(1)
  expect(input.attributes('aria-invalid')).toBe('true')

  invalid.value = false
  readonly.value = false
  await nextTick()
  await form.trigger('submit')
  expect(onFormSubmit).toHaveBeenCalledTimes(1)
  expect(input.attributes('aria-invalid')).toBe('true')
  wrapper.unmount()
})

it('only reports blur after focus actually leaves the NumberField', async () => {
  const validate = vi.fn()
  const wrapper = mount(() => h(FieldRoot, { validationMode: 'onBlur', validate }, () =>
    h(NumberFieldRoot, { defaultValue: 3 }, () => h(NumberFieldInput))), { attachTo: document.body })
  const field = wrapper.getComponent(FieldRoot)
  const input = wrapper.get<HTMLInputElement>('[role="spinbutton"]').element
  input.focus()
  input.addEventListener('blur', () => input.focus(), { once: true })
  input.blur()
  await flushPromises()
  expect(input).toHaveFocus()
  expect(field.attributes('data-focused')).toBe('')
  expect(field.attributes('data-touched')).toBeUndefined()
  expect(validate).not.toHaveBeenCalled()

  input.blur()
  await flushPromises()
  expect(field.attributes('data-focused')).toBeUndefined()
  expect(field.attributes('data-touched')).toBe('')
  expect(validate).toHaveBeenCalledTimes(1)
  wrapper.unmount()
})

it.each(['remove', 'replace', 'replace input'])('ignores pending input and blur on %s', async (action) => {
  const visible = ref(true)
  const validate = vi.fn()
  const wrapper = mount({
    components: { FieldControl, FieldRoot, NumberFieldRoot, NumberFieldInput },
    setup: () => ({ visible, action, validate }),
    template: `
      <FieldRoot validation-mode="onChange" :validate="validate">
        <NumberFieldRoot v-if="visible || action === 'replace input'" @update:model-value="visible = false">
          <NumberFieldInput v-if="visible" />
          <FieldControl v-else />
        </NumberFieldRoot>
        <FieldControl v-else-if="action === 'replace'" />
      </FieldRoot>
    `,
  })
  const input = wrapper.get('[role="spinbutton"]')
  await input.setValue('5')
  await input.trigger('blur')
  await flushPromises()
  expect(wrapper.find('[role="spinbutton"]').exists()).toBe(false)
  expect(wrapper.findComponent(FieldControl).exists()).toBe(action !== 'remove')
  const field = wrapper.getComponent(FieldRoot)
  expect(field.attributes('data-touched')).toBeUndefined()
  expect(field.attributes('data-filled')).toBeUndefined()
  expect(field.attributes('data-dirty')).toBeUndefined()
  expect(validate).not.toHaveBeenCalled()
  wrapper.unmount()
})

it('discards pending validation when another control replaces the NumberField', async () => {
  const numberMounted = ref(true)
  const replacementMounted = ref(false)
  let finish!: (message: string) => void
  const validate = vi.fn(() => new Promise<string>((resolve) => { finish = resolve }))
  const wrapper = mount({
    components: { FieldControl, FieldRoot, NumberFieldRoot, NumberFieldInput },
    setup: () => ({ numberMounted, replacementMounted, validate }),
    template: `
      <FieldRoot validation-mode="onChange" :validate="validate">
        <NumberFieldRoot v-if="numberMounted" :default-value="3"><NumberFieldInput /></NumberFieldRoot>
        <FieldControl v-if="replacementMounted" />
      </FieldRoot>
    `,
  })

  await wrapper.get('[role="spinbutton"]').trigger('keydown', { key: 'ArrowUp' })
  await nextTick()
  expect(validate).toHaveBeenCalledExactlyOnceWith(4, {})

  replacementMounted.value = true
  await nextTick()
  finish('Error for the old number')
  await flushPromises()
  const replacement = wrapper.getComponent(FieldControl)
  expect(replacement.attributes('aria-invalid')).toBeUndefined()

  await replacement.get('input').setValue('new value')
  expect(validate).toHaveBeenLastCalledWith('new value', {})
  numberMounted.value = false
  await nextTick()
  finish('Error for the replacement')
  await flushPromises()
  expect(replacement.attributes('aria-invalid')).toBe('true')
  expect(replacement.get('input').element.validationMessage).toBe('Error for the replacement')
  wrapper.unmount()
})

it.each(['unregisters', 'becomes disabled'])('cancels a debounced validation when the NumberField %s', async (action) => {
  vi.useFakeTimers()
  onTestFinished(() => vi.useRealTimers())
  const active = ref(true)
  const validate = vi.fn()
  const wrapper = mount({
    components: { FieldRoot, NumberFieldRoot, NumberFieldInput },
    setup: () => ({ active, action, validate }),
    template: `
      <FieldRoot validation-mode="onChange" :validation-debounce-time="100" :validate="validate">
        <NumberFieldRoot v-if="active || action === 'becomes disabled'" :disabled="!active" :min="1" :default-value="3">
          <NumberFieldInput />
        </NumberFieldRoot>
      </FieldRoot>
    `,
  })
  await wrapper.get('[role="spinbutton"]').trigger('keydown', { key: 'ArrowUp' })
  await nextTick()
  expect(wrapper.getComponent(FieldRoot).attributes('data-dirty')).toBe('')
  active.value = false
  await nextTick()
  await vi.advanceTimersByTimeAsync(100)
  expect(validate).not.toHaveBeenCalled()

  active.value = true
  await nextTick()
  await wrapper.get('[role="spinbutton"]').trigger('keydown', { key: 'Home' })
  await vi.advanceTimersByTimeAsync(100)
  expect(validate).toHaveBeenCalledExactlyOnceWith(1, {})
  wrapper.unmount()
})

it.each(['while disabled', 'after re-enabling'])('discards async validation that finishes %s', async (timing) => {
  const disabled = ref(false)
  let finish!: (message: string) => void
  const pending = new Promise<string>((resolve) => { finish = resolve })
  const validate = vi.fn((): string | Promise<string> => 'Current error').mockReturnValueOnce(pending)
  const wrapper = mount(() => h(FieldRoot, { disabled: disabled.value, validationMode: 'onChange', validate }, () =>
    h(NumberFieldRoot, { defaultValue: 3 }, () => h(NumberFieldInput))))
  const input = wrapper.get('[role="spinbutton"]')
  await input.trigger('keydown', { key: 'ArrowUp' })
  await nextTick()
  expect(validate).toHaveBeenCalledExactlyOnceWith(4, {})

  disabled.value = true
  await nextTick()
  if (timing === 'after re-enabling') {
    disabled.value = false
    await nextTick()
  }
  finish('Stale error')
  await flushPromises()
  disabled.value = false
  await nextTick()
  expect(input.attributes('aria-invalid')).toBeUndefined()

  const field = wrapper.getComponent(FieldRoot)
  expect(field.vm.validate()).toBe(false)
  expect(validate).toHaveBeenCalledTimes(2)
  expect(validate).toHaveBeenLastCalledWith(4, {})
  await nextTick()
  expect(input.attributes('aria-invalid')).toBe('true')
  wrapper.unmount()
})

it('clears dirty when the controlled NumberField returns to its initial value', async () => {
  const value = ref(3)
  const wrapper = mount({
    components: { FieldRoot, NumberFieldInput, NumberFieldRoot },
    setup: () => ({ value }),
    template: `
      <FieldRoot>
        <NumberFieldRoot v-model="value"><NumberFieldInput /></NumberFieldRoot>
      </FieldRoot>
    `,
  })
  const field = wrapper.getComponent(FieldRoot)
  await wrapper.get('[role="spinbutton"]').trigger('keydown', { key: 'ArrowUp' })
  await nextTick()
  expect(value.value).toBe(4)
  expect(field.attributes('data-dirty')).toBe('')

  value.value = 3
  await nextTick()
  expect(field.attributes('data-dirty')).toBeUndefined()

  value.value = 5
  await nextTick()
  expect(field.attributes('data-dirty')).toBeUndefined()
  wrapper.unmount()
})

it('reports accepted numbers and inherits a disabled FieldRoot', async () => {
  const value = ref(3)
  const disabled = ref(false)
  const wrapper = mount(() => h(FieldRoot, { disabled: disabled.value }, () =>
    h(NumberFieldRoot, { modelValue: value.value }, () => [
      h(NumberFieldInput),
      h(NumberFieldIncrement),
    ])))
  const field = wrapper.getComponent(FieldRoot)
  const input = wrapper.get<HTMLInputElement>('[role="spinbutton"]')
  await input.trigger('keydown', { key: 'ArrowUp' })
  expect(input.element.value).toBe('3')
  expect(field.attributes('data-dirty')).toBeUndefined()

  value.value = 0
  disabled.value = true
  await nextTick()
  expect(field.attributes('data-filled')).toBe('')
  expect(input.element.disabled).toBe(true)
  expect(wrapper.get('button').element.disabled).toBe(true)
  wrapper.unmount()
})

describe('given checkbox in a form', async () => {
  const wrapper = mount({
    props: ['handleSubmit'],
    components: { NumberField },
    template: '<form @submit="handleSubmit"><NumberField name="test" :defaultValue="5" /></form>',
  }, {
    props: { handleSubmit },
  })

  it('should have hidden input field', async () => {
    expect(wrapper.find('[type="text"]').exists()).toBe(true)
  })

  describe('after clicking submit button', () => {
    beforeEach(async () => {
      await wrapper.find('form').trigger('submit')
    })

    it('should trigger submit once', () => {
      expect(handleSubmit).toHaveBeenCalledTimes(1)
      expect(handleSubmit.mock.results[0].value).toStrictEqual({ test: '5' })
    })
  })

  describe('after changing value and click submit button again', () => {
    beforeEach(async () => {
      const increment = wrapper.find('[data-testid="increment"]').element
      await userEvent.click(increment)
      await wrapper.find('form').trigger('submit')
    })

    it('should trigger submit once', () => {
      expect(handleSubmit).toHaveBeenCalledTimes(1)
      expect(handleSubmit.mock.results[0].value).toStrictEqual({ test: '6' })
    })
  })
})

describe('handle IME composition', () => {
  it('should not block beforeinput during IME composition', () => {
    const { input } = setup()
    input.focus()

    const event = new InputEvent('beforeinput', {
      data: 'あ',
      cancelable: true,
    })
    Object.defineProperty(event, 'isComposing', { value: true })
    input.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
  })

  it('should block invalid beforeinput when NOT composing', () => {
    const { input } = setup()
    input.focus()

    const event = new InputEvent('beforeinput', {
      data: 'abc',
      cancelable: true,
    })
    Object.defineProperty(event, 'isComposing', { value: false })
    input.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })

  it('should not step the value during composition (arrow keys are IME candidate navigation)', async () => {
    const { input } = setup({ defaultValue: 0, min: 0, max: 10 })

    // Arrow keys mid-composition navigate IME candidates, they must not step the value
    await fireEvent.keyDown(input, { key: kbd.ARROW_UP, isComposing: true })
    expect(input.value).toBe('0')
    await fireEvent.keyDown(input, { key: kbd.END, isComposing: true })
    expect(input.value).toBe('0')

    // Once composition ends, stepping works again
    await fireEvent.keyDown(input, { key: kbd.ARROW_UP })
    expect(input.value).toBe('1')
  })
})
