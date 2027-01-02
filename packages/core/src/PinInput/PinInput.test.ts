import type { DOMWrapper, VueWrapper } from '@vue/test-utils'
import userEvent from '@testing-library/user-event'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { defineComponent, h, nextTick, ref } from 'vue'
import { PinInputInput, PinInputRoot } from '.'
import PinInput from './story/_PinInput.vue'

const originalGetComputedStyle = window.getComputedStyle

describe('given default PinInput', () => {
  // @ts-expect-error aXe throwing error complaining getComputedStyle
  window.getComputedStyle = () => {}
  let wrapper: VueWrapper<InstanceType<typeof PinInput>>
  let inputs: DOMWrapper<HTMLInputElement>[] = []

  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(PinInput, { attachTo: document.body })
    inputs = wrapper.find('div').findAll('input:not([aria-hidden])')
    inputs[0].element.focus()
  })

  it('should pass axe accessibility tests', async () => {
    expect(await axe(wrapper.element)).toHaveNoViolations()
  })

  it('should turn autocomplete off with a valid token', () => {
    for (const input of inputs)
      expect(input.attributes('autocomplete')).toBe('off')
  })

  it('should ask for a one-time code in otp mode', () => {
    const otp = mount(PinInput, { attachTo: document.body, props: { otp: true } })
    for (const input of otp.findAll('input:not([aria-hidden])'))
      expect(input.attributes('autocomplete')).toBe('one-time-code')
    otp.unmount()
  })

  it('should display input placeholders', () => {
    expect(inputs[0].element.placeholder).toBe('') // first input was focused thus not showing placeholder
    expect(inputs[1].element.placeholder).toBe('*')
    expect(inputs[2].element.placeholder).toBe('*')
    expect(inputs[3].element.placeholder).toBe('*')
    expect(inputs[4].element.placeholder).toBe('*')
  })

  describe('caret handling', () => {
    it('should handle caret at the start of the input', async () => {
      await userEvent.keyboard('a')
      inputs[0].element.focus()
      inputs[0].element.setSelectionRange(0, 0)
      await userEvent.keyboard('b')
      expect(inputs.map(i => i.element.value)).toStrictEqual(['b', '', '', '', ''])
      expect(inputs[1].element).toBe(document.activeElement)
    })

    it('should handle caret at the end of the input (default focus)', async () => {
      await userEvent.keyboard('a')
      inputs[0].element.focus()
      await userEvent.keyboard('b')
      expect(inputs.map(i => i.element.value)).toStrictEqual(['b', '', '', '', ''])
      expect(inputs[1].element).toBe(document.activeElement)
    })
  })

  describe('after user input', () => {
    beforeEach(async () => {
      await userEvent.keyboard('test')
    })

    it('should populate the word in each box', () => {
      expect(inputs.map(i => i.element.value)).toStrictEqual(['t', 'e', 's', 't', ''])
    })

    describe('after user continue to input', () => {
      beforeEach(async () => {
        await userEvent.keyboard('next')
      })

      it('should complete and stop at the last input and populate remaining change', () => {
        expect(inputs.map(i => i.element.value)).toStrictEqual(['t', 'e', 's', 't', 't'])
        expect(inputs.at(-1)?.element).toBe(document.activeElement)
        expect(wrapper.find('div').attributes('data-complete')).toBe('')
      })
    })
  })

  describe('after user paste \'test\'', () => {
    beforeEach(async () => {
      await userEvent.paste('test')
    })

    it('should populate the word in each box', () => {
      expect(inputs.map(i => i.element.value)).toStrictEqual(['t', 'e', 's', 't', ''])
    })
  })

  describe('after user paste \'test\' at 2nd input', () => {
    beforeEach(async () => {
      inputs[1].element.focus()
      await userEvent.paste('test')
    })

    it('should populate the word in correct box', () => {
      expect(inputs.map(i => i.element.value)).toStrictEqual(['', 't', 'e', 's', 't'])
    })
  })

  describe('after pressing ArrowRight key', () => {
    beforeEach(async () => {
      await inputs[0].trigger('keydown', { key: 'ArrowRight' })
    })

    it('should navigate to 2nd box', () => {
      expect(inputs[1].element).toBe(document.activeElement)
    })

    describe('after pressing ArrowRight key', () => {
      beforeEach(async () => {
        await inputs[1].trigger('keydown', { key: 'ArrowRight' })
      })

      it('should navigate to 3rd box', () => {
        expect(inputs[2].element).toBe(document.activeElement)
      })

      describe('after pressing ArrowLeft key twice', () => {
        beforeEach(async () => {
          await inputs[2].trigger('keydown', { key: 'ArrowLeft' })
          await inputs[1].trigger('keydown', { key: 'ArrowLeft' })
        })

        it('should navigate back to 1st box', () => {
          expect(inputs[0].element).toBe(document.activeElement)
        })
      })
    })
  })

  describe('after inserting \'test\' and pressing Backspace key', () => {
    beforeEach(async () => {
      await userEvent.keyboard('test')
      await inputs[4].trigger('keydown', { key: 'Backspace' })
    })

    it('should navigate back to previous box and clear the value', () => {
      expect(inputs[3].element).toBe(document.activeElement)
      expect(inputs[3].element.value).toBe('')
      expect(inputs.map(i => i.element.value)).toStrictEqual(['t', 'e', 's', '', ''])
    })

    describe('after pressing Backspace again', () => {
      beforeEach(async () => {
        await inputs[3].trigger('keydown', { key: 'Backspace' })
      })

      it('should navigate back to previous box and clear the value', () => {
        expect(inputs[2].element).toBe(document.activeElement)
        expect(inputs[2].element.value).toBe('')
        expect(inputs.map(i => i.element.value)).toStrictEqual(['t', 'e', '', '', ''])
      })
    })
  })

  describe('after inserting \'test\' and pressing Delete key', () => {
    beforeEach(async () => {
      await userEvent.keyboard('test')
      inputs[1].element.focus()
      await inputs[1].trigger('keydown', { key: 'Delete' })
    })

    it('should clear the value', () => {
      expect(inputs[1].element).toBe(document.activeElement)
      expect(inputs[1].element.value).toBe('')
      expect(inputs.map(i => i.element.value)).toStrictEqual(['t', '', 's', 't', ''])
    })
  })

  describe('after completing input', async () => {
    beforeEach(async () => {
      await userEvent.keyboard('apple')
    })

    it('should emit \'complete\' with the result', () => {
      expect(wrapper.emitted('complete')?.[0]?.[0]).toStrictEqual(['a', 'p', 'p', 'l', 'e'])
    })

    describe('after resetting value', async () => {
      beforeEach(async () => {
        await userEvent.keyboard('apple')
        const button = wrapper.find('button')
        await button.trigger('click')
      })

      it('should display input placeholders', () => {
        expect(inputs[0].element.placeholder).toBe('*')
        expect(inputs[1].element.placeholder).toBe('*')
        expect(inputs[2].element.placeholder).toBe('*')
        expect(inputs[3].element.placeholder).toBe('*')

        // It should be "*", but the "document.activeElement"
        // is not updated to correctly in the test environment
        // thus the placeholder is not correctly updated in tests.
        // expect(inputs[4].element.placeholder).toBe('*')
      })
    })
  })

  describe('render placeholder', () => {
    it('should render correct placeholder', async () => {
      expect(inputs[0].element.placeholder).toBe('')
      expect(inputs[1].element.placeholder).toBe('*')
      expect(inputs[2].element.placeholder).toBe('*')
      expect(inputs[3].element.placeholder).toBe('*')
      expect(inputs[4].element.placeholder).toBe('*')

      await userEvent.keyboard('a')
      expect(inputs[0].element.placeholder).toBe('*')
      // now focus moved to 2nd input
      expect(inputs[1].element.placeholder).toBe('')

      // focus to hide placeholder
      inputs[2].element.focus()
      await nextTick()
      expect(inputs[1].element.placeholder).toBe('*')
      expect(inputs[2].element.placeholder).toBe('')

      inputs[0].element.focus()
      await inputs[0].trigger('keydown', { key: 'Backspace' })
      expect(inputs[0].element.placeholder).toBe('')
      inputs[1].element.focus()
      await nextTick()
      // input is empty and not focused thus showing placeholder
      expect(inputs[0].element.placeholder).toBe('*')

      // backspace to previous input and delete value
      inputs[0].element.focus()
      await userEvent.keyboard('a')
      await inputs[1].trigger('keydown', { key: 'Backspace' })
      expect(inputs[0].element.placeholder).toBe('')
      expect(inputs[1].element.placeholder).toBe('*')
    })
  })
})

describe('give PinInput type=number', async () => {
  let wrapper: VueWrapper<InstanceType<typeof PinInput>>
  let inputs: DOMWrapper<HTMLInputElement>[] = []

  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(PinInput, { props: { type: 'number' }, attachTo: document.body })
    inputs = wrapper.find('div').findAll('input:not([aria-hidden])')
    inputs[0].element.focus()
  })

  it('should pass axe accessibility tests', async () => {
    expect(await axe(wrapper.element)).toHaveNoViolations()
  })

  describe('after user input non-numeric word', () => {
    beforeEach(async () => {
      await userEvent.keyboard('test')
    })

    it('should not populate the word', () => {
      expect(inputs.map(i => i.element.value)).toStrictEqual(['', '', '', '', ''])
    })
  })

  describe('after user paste non-numeric word', () => {
    beforeEach(async () => {
      await userEvent.paste('test')
    })

    it('should not populate the word', () => {
      expect(inputs.map(i => i.element.value)).toStrictEqual(['', '', '', '', ''])
    })
  })

  describe('after user paste mixed alphanumeric text', () => {
    beforeEach(async () => {
      await userEvent.paste('a1b2c3')
    })

    it('should only populate numeric characters', () => {
      expect(inputs.map(i => i.element.value)).toStrictEqual(['1', '2', '3', '', ''])
    })
  })

  describe('after user paste mixed text with enough numeric characters', () => {
    beforeEach(async () => {
      await userEvent.paste('a1b2c3d4e5')
    })

    it('should populate all boxes with numeric characters only', () => {
      expect(inputs.map(i => i.element.value)).toStrictEqual(['1', '2', '3', '4', '5'])
    })

    it('should emit \'complete\' with the result', () => {
      expect(wrapper.emitted('complete')?.[0]?.[0]).toStrictEqual([1, 2, 3, 4, 5])
    })
  })

  describe('after user paste mixed text at 2nd input', () => {
    beforeEach(async () => {
      inputs[1].element.focus()
      await userEvent.paste('a1b2c3')
    })

    it('should populate numeric characters in correct boxes', () => {
      expect(inputs.map(i => i.element.value)).toStrictEqual(['', '1', '2', '3', ''])
    })
  })

  describe('after user input numeric word', () => {
    beforeEach(async () => {
      await userEvent.keyboard('12345')
    })

    it('should populate the word in each box', () => {
      expect(inputs.map(i => i.element.value)).toStrictEqual(['1', '2', '3', '4', '5'])
    })

    it('should emit \'complete\' with the result', () => {
      expect(wrapper.emitted('complete')?.[0]?.[0]).toStrictEqual([1, 2, 3, 4, 5])
    })

    it('should delete the last input when pressing Backspace', async () => {
      await inputs[4].trigger('keydown', { key: 'Backspace' })
      expect(inputs[4].element).toBe(document.activeElement)
      expect(inputs.map(i => i.element.value)).toStrictEqual(['1', '2', '3', '4', ''])
    })

    it('should delete all values input when pressing Backspace for each input', async () => {
      // Delete the last value
      await inputs[4].trigger('keydown', { key: 'Backspace' })
      // Press again to move focus to the previous input
      await inputs[4].trigger('keydown', { key: 'Backspace' })
      await inputs[3].trigger('keydown', { key: 'Backspace' })
      await inputs[2].trigger('keydown', { key: 'Backspace' })
      await inputs[1].trigger('keydown', { key: 'Backspace' })
      await inputs[0].trigger('keydown', { key: 'Backspace' })

      expect(inputs[0].element).toBe(document.activeElement)
      expect(inputs.map(i => i.element.value)).toStrictEqual(['', '', '', '', ''])
    })
  })

  describe.each([
    ['Arabic-Indic', '٠١٢٣٤'],
    ['Extended Arabic-Indic', '۰۱۲۳۴'],
    ['Devanagari', '०१२३४'],
    ['fullwidth', '０１２３４'],
  ])('after user input %s digits', (_, digits) => {
    it('should populate each box when typed', async () => {
      await userEvent.keyboard(digits)

      expect(inputs.map(i => i.element.value)).toStrictEqual(['0', '1', '2', '3', '4'])
      expect(wrapper.emitted('complete')?.[0]?.[0]).toStrictEqual([0, 1, 2, 3, 4])
    })

    it('should populate each box when pasted with other text', async () => {
      await userEvent.paste(`code: ${digits}`)

      expect(inputs.map(i => i.element.value)).toStrictEqual(['0', '1', '2', '3', '4'])
      expect(wrapper.emitted('complete')?.[0]?.[0]).toStrictEqual([0, 1, 2, 3, 4])
    })

    it('should populate the box when committed by a composition', async () => {
      await inputs[0].trigger('compositionstart')
      inputs[0].element.value = digits[3]
      await inputs[0].trigger('compositionend', { data: digits[3] })
      await nextTick()

      expect(inputs[0].element.value).toBe('3')
      expect(document.activeElement).toBe(inputs[1].element)
    })

    it('should populate each box when autofilled', async () => {
      inputs[0].element.value = digits
      await inputs[0].trigger('input', { data: digits })

      expect(inputs.map(i => i.element.value)).toStrictEqual(['0', '1', '2', '3', '4'])
    })
  })

  describe('after clearing a middle input', () => {
    beforeEach(async () => {
      await userEvent.keyboard('12345')
      inputs[2].element.focus()
      await inputs[2].trigger('keydown', { key: 'Backspace' })
    })

    it('should clear only the targeted box', () => {
      expect(inputs.map(i => i.element.value)).toStrictEqual(['1', '2', '', '4', '5'])
    })

    it('should emit \'update:modelValue\' with an explicit undefined at the gap', () => {
      expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toStrictEqual([1, 2, undefined, 4, 5])
    })
  })

  describe('after user input numeric word consisting only of zeros', () => {
    beforeEach(async () => {
      await userEvent.keyboard('00000')
    })

    it('should populate the word in each box', () => {
      expect(inputs.map(i => i.element.value)).toStrictEqual(['0', '0', '0', '0', '0'])
    })

    it('should emit \'complete\' with the result', () => {
      expect(wrapper.emitted('complete')?.[0]?.[0]).toStrictEqual([0, 0, 0, 0, 0])
    })
  })

  describe('autofill', () => {
    it('should populate the opt code in each box', async () => {
      /**
       * https://github.com/unovue/reka-ui/issues/2210
       * Password managers (like 1Password, Bitwarden, etc.) fill PIN inputs with `input` events
       */
      for (const input of inputs) {
        input.setValue('0')
        input.trigger('input', { data: undefined })
      }
      await nextTick()

      expect(inputs.map(i => i.element.value)).toStrictEqual(['0', '0', '0', '0', '0'])
      expect(wrapper.emitted('complete')?.[0]?.[0]).toStrictEqual([0, 0, 0, 0, 0])
    })
  })
})

it('should keep the typed digit as is in a text PinInput', async () => {
  const wrapper = mount(PinInput, { attachTo: document.body })
  const input = wrapper.find<HTMLInputElement>('input:not([aria-hidden])')
  input.element.focus()
  await userEvent.keyboard('٣')

  expect(input.element.value).toBe('٣')
  wrapper.unmount()
})

describe('handle IME composition', () => {
  // @ts-expect-error aXe throwing error complaining getComputedStyle
  window.getComputedStyle = () => {}
  let wrapper: VueWrapper<InstanceType<typeof PinInput>>
  let inputs: DOMWrapper<HTMLInputElement>[] = []

  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(PinInput, { attachTo: document.body })
    inputs = wrapper.find('div').findAll('input:not([aria-hidden])')
    inputs[0].element.focus()
  })

  it('should not shift focus during composition', async () => {
    await inputs[0].trigger('compositionstart')
    await inputs[0].trigger('input', { data: '1', isComposing: true })
    await nextTick()

    expect(document.activeElement).toBe(inputs[0].element)
    expect(inputs[0].element.value).toBe('')
  })

  it('should process the committed value after compositionend', async () => {
    await inputs[0].trigger('compositionstart')
    await inputs[0].trigger('input', { data: '5', isComposing: true })
    await nextTick()

    expect(document.activeElement).toBe(inputs[0].element)

    inputs[0].element.value = '5'
    await inputs[0].trigger('compositionend', { data: '5' })
    await nextTick()

    expect(inputs[0].element.value).toBe('5')
    expect(document.activeElement).toBe(inputs[1].element)
  })

  it('should not move between inputs with arrow keys during composition', async () => {
    await inputs[0].trigger('compositionstart')
    await inputs[0].trigger('keydown', { key: 'ArrowRight', isComposing: true })
    await nextTick()

    expect(document.activeElement).toBe(inputs[0].element)
  })

  it('should reject non-numeric IME input in numeric mode', async () => {
    document.body.innerHTML = ''
    wrapper = mount(PinInput, { attachTo: document.body, props: { type: 'number' } })
    inputs = wrapper.find('div').findAll('input:not([aria-hidden])')
    inputs[0].element.focus()

    await inputs[0].trigger('compositionstart')
    inputs[0].element.value = 'あ'
    await inputs[0].trigger('compositionend', { data: 'あ' })
    await nextTick()

    expect(inputs[0].element.value).toBe('')
    expect(document.activeElement).toBe(inputs[0].element)
  })

  it('should distribute multi-character composition commit across slots', async () => {
    await inputs[0].trigger('compositionstart')
    inputs[0].element.value = 'ab'
    await inputs[0].trigger('compositionend', { data: 'ab' })
    await nextTick()

    expect(inputs[0].element.value).toBe('a')
    expect(inputs[1].element.value).toBe('b')
    expect(document.activeElement).toBe(inputs[2].element)
  })

  it('should distribute multi-digit numeric composition commit across slots', async () => {
    document.body.innerHTML = ''
    wrapper = mount(PinInput, { attachTo: document.body, props: { type: 'number' } })
    inputs = wrapper.find('div').findAll('input:not([aria-hidden])')
    inputs[0].element.focus()

    await inputs[0].trigger('compositionstart')
    inputs[0].element.value = '123'
    await inputs[0].trigger('compositionend', { data: '123' })
    await nextTick()

    expect(inputs[0].element.value).toBe('1')
    expect(inputs[1].element.value).toBe('2')
    expect(inputs[2].element.value).toBe('3')
    expect(document.activeElement).toBe(inputs[3].element)
  })
})

describe('give OTP PinInput', () => {
  let wrapper: VueWrapper<InstanceType<typeof PinInput>>
  let inputs: DOMWrapper<HTMLInputElement>[] = []

  beforeEach(() => {
    // `userEvent.tab()` / `userEvent.click()` need the real `getComputedStyle`
    window.getComputedStyle = originalGetComputedStyle
    document.body.innerHTML = ''
    wrapper = mount(PinInput, { attachTo: document.body, props: { otp: true } })
    inputs = wrapper.find('div').findAll('input:not([aria-hidden])')
    inputs[0].element.focus()
  })

  afterEach(() => {
    // @ts-expect-error aXe throwing error complaining getComputedStyle
    window.getComputedStyle = () => {}
  })

  it('should redirect focus to the first empty input when focused from outside', async () => {
    inputs[0].element.blur()
    inputs[2].element.focus()
    expect(document.activeElement).toBe(inputs[0].element)
  })

  it('should redirect a click on a later input to the first empty input', async () => {
    await userEvent.click(inputs[2].element)
    expect(document.activeElement).toBe(inputs[0].element)

    await userEvent.keyboard('1')
    expect(document.activeElement).toBe(inputs[1].element)
    await userEvent.click(inputs[3].element)
    expect(document.activeElement).toBe(inputs[1].element)
  })

  it('should allow focusing a later input when all inputs before it are filled', async () => {
    await userEvent.keyboard('12')
    expect(document.activeElement).toBe(inputs[2].element)

    await userEvent.click(inputs[1].element)
    expect(document.activeElement).toBe(inputs[1].element)
    await userEvent.click(inputs[2].element)
    expect(document.activeElement).toBe(inputs[2].element)
  })

  it('should not move past the first empty input with arrow keys', async () => {
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(inputs[0].element)
    await userEvent.keyboard('{End}')
    expect(document.activeElement).toBe(inputs[0].element)

    await userEvent.keyboard('12')
    expect(document.activeElement).toBe(inputs[2].element)
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(inputs[2].element)
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}')
    expect(document.activeElement).toBe(inputs[0].element)
    await userEvent.keyboard('{End}')
    expect(document.activeElement).toBe(inputs[2].element)
  })

  it('should not trap `Tab` navigation inside the inputs', async () => {
    await userEvent.tab()
    expect(document.activeElement).toBe(inputs[1].element)
    await userEvent.tab()
    expect(document.activeElement).toBe(inputs[2].element)
    await userEvent.tab()
    await userEvent.tab()
    expect(document.activeElement).toBe(inputs[4].element)
    await userEvent.tab()
    expect(inputs.some(i => i.element === document.activeElement)).toBe(false)
  })

  it('should allow `Shift+Tab` navigation through the inputs', async () => {
    await userEvent.tab()
    await userEvent.tab()
    expect(document.activeElement).toBe(inputs[2].element)
    await userEvent.tab({ shift: true })
    expect(document.activeElement).toBe(inputs[1].element)
    await userEvent.tab({ shift: true })
    expect(document.activeElement).toBe(inputs[0].element)
  })
})

describe('given a PinInput whose empty last input is removed', () => {
  it('counts only the mounted inputs toward completion', async () => {
    const count = ref(4)
    const wrapper = mount(defineComponent(() => () =>
      h(PinInputRoot, { 'defaultValue': ['1', '2', '3'], 'data-testid': 'root' }, () =>
        Array.from({ length: count.value }, (_, index) => h(PinInputInput, { key: index, index })))), { attachTo: document.body })
    await nextTick()
    const root = () => wrapper.find('[data-testid="root"]')
    expect(root().attributes('data-complete')).toBeUndefined()

    count.value = 3
    await nextTick()
    expect(root().attributes('data-complete')).toBe('')
    wrapper.unmount()
  })
})

describe('given PinInput inputs mounted out of index order', () => {
  // The first input is re-rendered with `v-if`, so it mounts after its siblings.
  async function mountRemounted() {
    document.body.innerHTML = ''
    const showFirst = ref(true)
    const model = ref<string[]>([])
    const wrapper = mount(defineComponent(() => () =>
      h(PinInputRoot, { 'modelValue': model.value, 'onUpdate:modelValue': (value: string[]) => model.value = value }, () => [
        showFirst.value ? h(PinInputInput, { key: 0, index: 0 }) : null,
        h(PinInputInput, { key: 1, index: 1 }),
        h(PinInputInput, { key: 2, index: 2 }),
      ])), { attachTo: document.body })
    showFirst.value = false
    await nextTick()
    showFirst.value = true
    await nextTick()
    const inputs = wrapper.findAll('input:not([aria-hidden])').map(i => i.element as HTMLInputElement)
    return { wrapper, inputs, model }
  }

  it('moves focus to the input with the next index after typing', async () => {
    const { wrapper, inputs } = await mountRemounted()
    inputs[0].focus()
    await userEvent.keyboard('a')
    expect(document.activeElement).toBe(inputs[1])
    wrapper.unmount()
  })

  it('fills a paste into the inputs by their index', async () => {
    const { wrapper, inputs, model } = await mountRemounted()
    inputs[0].focus()
    await userEvent.paste('ab')
    await nextTick()
    expect(model.value).toStrictEqual(['a', 'b'])
    expect(inputs.map(i => i.value)).toStrictEqual(['a', 'b', ''])
    expect(document.activeElement).toBe(inputs[2])
    expect(inputs[0].getAttribute('aria-label')).toBe('pin input 1 of 3')
    wrapper.unmount()
  })

  it('follows a live index change on mounted inputs', async () => {
    document.body.innerHTML = ''
    const swapped = ref(false)
    const wrapper = mount(defineComponent(() => () =>
      h(PinInputRoot, null, () => [
        h(PinInputInput, { 'key': 'a', 'index': swapped.value ? 1 : 0, 'data-testid': 'a' }),
        h(PinInputInput, { 'key': 'b', 'index': swapped.value ? 0 : 1, 'data-testid': 'b' }),
        h(PinInputInput, { 'key': 'c', 'index': 2, 'data-testid': 'c' }),
      ])), { attachTo: document.body })
    const input = (id: string) => wrapper.find(`[data-testid="${id}"]`).element as HTMLInputElement
    input('a').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(input('b'))

    swapped.value = true
    await nextTick()
    input('b').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(input('a'))
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(input('c'))
    wrapper.unmount()
  })
})
it('updates the slot count and navigation when inputs unmount and remount', async () => {
  const keys = ref(['first', 'middle', 'last'])
  const wrapper = mount(PinInputRoot, {
    attachTo: document.body,
    slots: { default: () => keys.value.map((key, index) => h(PinInputInput, { key, index })) },
  })
  try {
    keys.value = ['first', 'last']
    await nextTick()

    const first = wrapper.get<HTMLInputElement>('input[aria-label="pin input 1 of 2"]')
    first.element.focus()
    await userEvent.keyboard('12')
    expect(wrapper.emitted('complete')).toEqual([[['1', '2']]])

    keys.value = ['first', 'middle', 'last']
    await nextTick()
    first.element.focus()
    await userEvent.keyboard('3')
    expect(document.activeElement).toBe(wrapper.get('input[aria-label="pin input 2 of 3"]').element)
  }
  finally {
    wrapper.unmount()
  }
})

it.each([2, 3])('checks only mounted values after removing populated slot %i', async (removedIndex) => {
  const emptyIndex = removedIndex === 3 ? 2 : 3
  const indices = ref([0, 1, 2, 3])
  const initialValue = [0, 2, 3, 4]
  const wrapper = mount(PinInputRoot, {
    attachTo: document.body,
    // `mount` resolves the generic root as its default `'text'` type, so the numeric model needs a cast.
    props: { type: 'number', defaultValue: initialValue as never },
    slots: { default: () => indices.value.map(index => h(PinInputInput, { key: index, index })) },
  })
  try {
    const inputs = wrapper.findAll<HTMLInputElement>('input:not([aria-hidden])')
    await inputs[emptyIndex].trigger('keydown', { key: 'Delete' })
    indices.value = indices.value.filter(index => index !== removedIndex)
    await nextTick()

    await inputs[1].setValue('5')
    expect(wrapper.attributes('data-complete')).toBeUndefined()
    expect(wrapper.emitted('complete')).toBeUndefined()

    await inputs[emptyIndex].setValue('6')
    expect(wrapper.attributes('data-complete')).toBe('')
    expect(wrapper.emitted('complete')).toEqual([[[0, 5, 6]]])
  }
  finally {
    wrapper.unmount()
  }
})

it('keeps the focus on an input whose value is cut', async () => {
  const wrapper = mount(PinInput, { attachTo: document.body })
  const inputs = wrapper.findAll<HTMLInputElement>('input').map(i => i.element).filter(i => i.getAttribute('aria-hidden') !== 'true' && i.type !== 'hidden')
  inputs[0].focus()
  await userEvent.keyboard('test')
  inputs[1].focus()
  inputs[1].select()
  await userEvent.cut()
  expect(inputs.slice(0, 4).map(i => i.value)).toEqual(['t', '', 's', 't'])
  expect(document.activeElement).toBe(inputs[1])
  wrapper.unmount()
})
