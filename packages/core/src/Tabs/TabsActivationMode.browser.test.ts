import { mount } from '@vue/test-utils'
import { afterEach, expect, it } from 'vitest'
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
        'onUpdate:modelValue': (v: string | number) => {
          updates.push(String(v))
          if (accept)
            value.value = String(v)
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
