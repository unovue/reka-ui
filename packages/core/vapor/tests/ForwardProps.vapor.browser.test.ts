import { describe, expect, it } from 'vitest'
import Fixture from './fixtures/ForwardProps.vue'
import { label } from './fixtures/forwardPropsLabel'
import { mount, until } from './utils'

const tooltipLabel = () => document.querySelector('[role="tooltip"]')?.textContent?.trim()

describe('forwarded props (Vapor)', () => {
  it('forwards a prop again after a chained forward dropped it', async () => {
    label.value = 'a'
    await mount(Fixture)
    await until(() => expect(tooltipLabel()).toBe('a'))
    label.value = undefined
    await until(() => expect(tooltipLabel()).not.toBe('a'))
    label.value = 'b'
    await until(() => expect(tooltipLabel()).toBe('b'))
  })
})
