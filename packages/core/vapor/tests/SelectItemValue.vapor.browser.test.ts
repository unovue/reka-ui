import { describe, expect, it } from 'vitest'
import Fixture from './fixtures/SelectItemValue.vue'
import { exposed, mount, until } from './utils'

const nativeOption = (value: string) => document.querySelector<HTMLOptionElement>(`#form select option[value="${value}"]`)

describe('select item value and disabled changes (Vapor)', () => {
  it('registers an open item\'s text under its new value and disabled state', async () => {
    await mount(Fixture)
    await until(() => expect(document.querySelectorAll('[role="option"]')).toHaveLength(2))
    await until(() => expect(nativeOption('y')?.textContent?.trim()).toBe('Zed'))
    expect(document.getElementById('value')?.textContent).not.toBe('Zed')

    const { setValue, setDisabled } = exposed<{ setValue: (value: string) => void, setDisabled: (disabled: boolean) => void }>()
    setValue('z')
    await until(() => expect(document.getElementById('value')?.textContent).toBe('Zed'))
    expect(nativeOption('z')?.textContent?.trim()).toBe('Zed')

    setDisabled(true)
    await until(() => expect(nativeOption('z')?.disabled).toBe(true))
  })
})
