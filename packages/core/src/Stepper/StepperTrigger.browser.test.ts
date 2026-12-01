import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h } from 'vue'
import { StepperItem, StepperRoot, StepperTrigger } from '.'

it.each([false, true])('activates once per click or key press (asChild: %s)', async (asChild) => {
  const updates: (number | undefined)[] = []
  const fixture = mount({
    render: () => h(StepperRoot, {
      'modelValue': 1,
      'onUpdate:modelValue': step => updates.push(step),
    }, () => [1, 2, 3].map(step => h(StepperItem, { step }, () =>
      h(StepperTrigger, { asChild, 'data-step': step }, () =>
        asChild ? h('span', { role: 'button' }, String(step)) : String(step))))),
  }, { attachTo: document.body })
  const trigger = fixture.get<HTMLElement>('[data-step="2"]').element

  trigger.click()
  expect(updates).toEqual([2])

  await userEvent.click(trigger)
  await userEvent.keyboard('{Enter} ')
  expect(updates).toEqual([2, 2, 2, 2])

  await userEvent.click(trigger, { modifiers: ['Control'] })
  fixture.get<HTMLElement>('[data-step="3"]').element.click()
  expect(updates).toEqual([2, 2, 2, 2])
})
