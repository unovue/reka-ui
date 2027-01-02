import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import { RatingItem, RatingItemIndicator, RatingRoot } from '.'

// What a reset does in a browser is covered by `Form/FormReset.browser.test.ts`.

let wrapper: ReturnType<typeof mount> | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

function setup(props: Record<string, unknown> = {}) {
  const mounted = wrapper = mount({
    render: () => h('form', h(RatingRoot, { name: 'rating', ...props }, () =>
      [1, 2, 3].map(step => h(RatingItem, { item: step }, () => h(RatingItemIndicator, { step, 'data-testid': `star-${step}` }))))),
  }, { attachTo: document.body })
  const form = mounted.get('form').element as HTMLFormElement
  return {
    press: (testId: string) => mounted.get(`[data-testid="${testId}"]`).trigger('click'),
    isChecked: (testId: string) => mounted.get(`[data-testid="${testId}"]`).attributes('aria-checked') === 'true',
    submitted: () => new FormData(form).get('rating'),
    reset: async () => {
      form.reset()
      await nextTick()
    },
  }
}

describe('given a Rating in a form that is reset', () => {
  it('goes back to `defaultValue`, and reports it once', async () => {
    const onUpdate = vi.fn()
    const { press, isChecked, submitted, reset } = setup({ 'defaultValue': 1, 'onUpdate:modelValue': onUpdate })
    await press('star-3')
    expect(submitted()).toBe('3')
    onUpdate.mockClear()

    await reset()

    expect(isChecked('star-1')).toBe(true)
    expect(isChecked('star-3')).toBe(false)
    expect(submitted()).toBe('1')
    expect(onUpdate).toHaveBeenCalledExactlyOnceWith(1, expect.objectContaining({ reason: 'none', event: expect.objectContaining({ type: 'reset' }) }))
  })

  it('is unset without a `defaultValue`, and reports `undefined`', async () => {
    const onUpdate = vi.fn<(value: number | undefined) => void>()
    const onBeforeUpdate = vi.fn<(value: number | undefined) => void>()
    const { press, isChecked, submitted, reset } = setup({ 'onBeforeUpdate:modelValue': onBeforeUpdate, 'onUpdate:modelValue': onUpdate })
    const unset = submitted()
    await press('star-3')
    expect(submitted()).toBe('3')
    onBeforeUpdate.mockClear()
    onUpdate.mockClear()

    await reset()

    expect(isChecked('star-3')).toBe(false)
    expect(submitted()).toBe(unset)
    const details = expect.objectContaining({ reason: 'none', event: expect.objectContaining({ type: 'reset' }) })
    expect(onBeforeUpdate).toHaveBeenCalledExactlyOnceWith(undefined, details)
    expect(onUpdate).toHaveBeenCalledExactlyOnceWith(undefined, details)
  })

  it('keeps its value when `beforeUpdate:modelValue` cancels the reset', async () => {
    const { press, submitted, reset } = setup({
      'defaultValue': 1,
      'onBeforeUpdate:modelValue': (_: number, details: { event?: Event, cancel: () => void }) => {
        if (details.event?.type === 'reset')
          details.cancel()
      },
    })
    await press('star-3')

    await reset()

    expect(submitted()).toBe('3')
  })
})
