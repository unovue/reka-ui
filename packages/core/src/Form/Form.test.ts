import { mount } from '@vue/test-utils'
import { beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { defineComponent, nextTick } from 'vue'
import { CheckboxRoot } from '@/Checkbox'
import { DateFieldRoot } from '@/DateField'
import { FieldControl, FieldError, FieldLabel, FieldRoot } from '@/Field'
import { SelectContent, SelectItem, SelectItemText, SelectPortal, SelectRoot, SelectTrigger, SelectViewport } from '@/Select'
import { injectTagGroupRootContext, TagGroupItem, TagGroupRoot } from '@/TagGroup'
import { FormRoot } from '.'

const components = { FormRoot, FieldRoot, FieldControl, FieldError, FieldLabel }

beforeEach(() => {
  document.body.innerHTML = ''
})

describe('given a Form with server errors', () => {
  it('passes axe accessibility tests', async () => {
    const wrapper = mount({
      components,
      template: `
        <FormRoot :errors="{ email: 'Taken' }">
          <FieldRoot name="email">
            <FieldLabel>Email</FieldLabel>
            <FieldControl type="email" />
            <FieldError>{{ 'error' }}</FieldError>
          </FieldRoot>
        </FormRoot>
      `,
    }, { attachTo: document.body })
    expect(await axe(wrapper.element)).toHaveNoViolations()
  })

  it('surfaces the error for the matching field name', async () => {
    const wrapper = mount({
      components,
      template: `
        <FormRoot :errors="{ email: 'Taken' }">
          <FieldRoot name="email">
            <FieldControl type="email" />
            <FieldError v-slot="{ errors }">{{ errors[0] }}</FieldError>
          </FieldRoot>
        </FormRoot>
      `,
    })
    expect(wrapper.text()).toContain('Taken')
  })

  it('clears the server error once the user edits that field', async () => {
    const wrapper = mount({
      components,
      template: `
        <FormRoot :errors="{ email: 'Taken' }">
          <FieldRoot name="email">
            <FieldControl type="email" />
            <FieldError v-slot="{ errors }">{{ errors[0] }}</FieldError>
          </FieldRoot>
        </FormRoot>
      `,
    })
    expect(wrapper.text()).toContain('Taken')

    const input = wrapper.find('input')
    await input.setValue('new-email@example.com')

    expect(wrapper.text()).not.toContain('Taken')
  })

  it('re-shows a repeat server error (same message, new errors object) after being cleared by an edit', async () => {
    const wrapper = mount({
      components,
      props: ['errors'],
      template: `
        <FormRoot :errors="errors">
          <FieldRoot name="email">
            <FieldControl type="email" />
            <FieldError v-slot="{ errors }">{{ errors[0] }}</FieldError>
          </FieldRoot>
        </FormRoot>
      `,
    }, { props: { errors: { email: 'Taken' } } })

    expect(wrapper.text()).toContain('Taken')

    const input = wrapper.find('input')
    await input.setValue('new-email@example.com')
    expect(wrapper.text()).not.toContain('Taken')

    // A fresh submit producing the *same* message is a brand-new `errors`
    // object with an identical value for this field — watching only the
    // extracted string (unchanged) would never re-fire.
    await wrapper.setProps({ errors: { email: 'Taken' } })
    expect(wrapper.text()).toContain('Taken')
  })
})

// Dispatches a cancelable submit event directly, so a test can tell whether
// the native submission would have gone ahead (`defaultPrevented`). Drains
// the task queue afterwards, so a "not submitted" assertion can't pass just
// because an emit hadn't happened yet.
async function submit(wrapper: ReturnType<typeof mount>) {
  const event = new Event('submit', { cancelable: true })
  wrapper.find('form').element.dispatchEvent(event)
  if (vi.isFakeTimers())
    await vi.advanceTimersByTimeAsync(0)
  else
    await new Promise(resolve => setTimeout(resolve, 0))
  await nextTick()
  return event
}

describe('given a Form submission', () => {
  it('turns off native validation UI, so its own submit handling always runs', () => {
    const wrapper = mount({ components, template: '<FormRoot />' })
    expect(wrapper.find('form').attributes('novalidate')).toBe('')
  })

  it('prevents submission and focuses the first invalid control when a required field is empty', async () => {
    const onSubmit = vi.fn()
    const wrapper = mount({
      components,
      template: `
        <FormRoot @submit="onSubmit">
          <FieldRoot name="email" required>
            <FieldControl type="email" />
          </FieldRoot>
        </FormRoot>
      `,
      methods: { onSubmit },
    }, { attachTo: document.body })

    const event = await submit(wrapper)

    expect(event.defaultPrevented).toBe(true)
    expect(onSubmit).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(wrapper.find('input').element)
  })

  it('emits submit and leaves the native submission alone once every field is valid', async () => {
    const onSubmit = vi.fn()
    const wrapper = mount({
      components,
      template: `
        <FormRoot @submit="onSubmit">
          <FieldRoot name="email" required>
            <FieldControl type="email" />
          </FieldRoot>
        </FormRoot>
      `,
      methods: { onSubmit },
    }, { attachTo: document.body })

    await wrapper.find('input').setValue('jane@example.com')
    const event = await submit(wrapper)

    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit).toHaveBeenCalledWith(event)
    expect(event.defaultPrevented).toBe(false)
  })

  it('emits formSubmit with the named field values and prevents the native submission', async () => {
    const onFormSubmit = vi.fn()
    const wrapper = mount({
      components,
      template: `
        <FormRoot @form-submit="onFormSubmit">
          <FieldRoot name="email">
            <FieldControl />
          </FieldRoot>
          <FieldRoot name="username">
            <FieldControl />
          </FieldRoot>
        </FormRoot>
      `,
      methods: { onFormSubmit },
    }, { attachTo: document.body })

    const [email, username] = wrapper.findAll('input')
    await email.setValue('jane@example.com')
    await username.setValue('jane')
    const event = await submit(wrapper)

    expect(event.defaultPrevented).toBe(true)
    expect(onFormSubmit).toHaveBeenCalledWith({ email: 'jane@example.com', username: 'jane' }, event)
  })

  it('prevents the first valid submit handled by @form-submit.once and allows the next native submit', async () => {
    const onFormSubmit = vi.fn()
    const wrapper = mount({
      components,
      methods: { onFormSubmit },
      template: `
        <FormRoot @form-submit.once="onFormSubmit">
          <FieldRoot name="email" required><FieldControl /></FieldRoot>
        </FormRoot>
      `,
    })

    expect((await submit(wrapper)).defaultPrevented).toBe(true)
    expect(onFormSubmit).not.toHaveBeenCalled()

    await wrapper.get('input').setValue('jane@example.com')
    const first = await submit(wrapper)
    expect(first.defaultPrevented).toBe(true)
    expect(onFormSubmit).toHaveBeenCalledWith({ email: 'jane@example.com' }, first)
    expect((await submit(wrapper)).defaultPrevented).toBe(false)
    expect(onFormSubmit).toHaveBeenCalledTimes(1)
  })

  it('focuses the first invalid control in document order, not registration order', async () => {
    const wrapper = mount({
      components,
      data: () => ({ showFirst: false }),
      template: `
        <FormRoot>
          <FieldRoot v-if="showFirst" name="first" required>
            <FieldControl data-testid="first" />
          </FieldRoot>
          <FieldRoot name="second" required>
            <FieldControl data-testid="second" />
          </FieldRoot>
        </FormRoot>
      `,
    }, { attachTo: document.body })

    // Mounted after "second", so it registers last despite coming first.
    await wrapper.setData({ showFirst: true })
    await submit(wrapper)

    expect(document.activeElement).toBe(wrapper.find('[data-testid="first"]').element)
  })

  it('does not wait for an async validate in onSubmit mode, but shows its error once resolved', async () => {
    // The validator resolves after a timer: drive it.
    vi.useFakeTimers()
    onTestFinished(() => {
      vi.useRealTimers()
    })
    const onSubmit = vi.fn()
    const validate = (value: unknown) =>
      new Promise<string | null>(resolve => setTimeout(resolve, 10, value === 'taken' ? 'Already taken' : null))

    const wrapper = mount({
      components,
      props: ['validate'],
      template: `
        <FormRoot @submit="onSubmit">
          <FieldRoot name="username" :validate="validate">
            <FieldControl />
            <FieldError v-slot="{ errors }">{{ errors[0] }}</FieldError>
          </FieldRoot>
        </FormRoot>
      `,
      methods: { onSubmit },
    }, { props: { validate }, attachTo: document.body })

    await wrapper.find('input').setValue('taken')
    await submit(wrapper)
    expect(onSubmit).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(20)
    await nextTick()
    expect(wrapper.text()).toContain('Already taken')
  })

  it('keeps blocking on a previous async error while revalidation is pending outside onSubmit mode', async () => {
    // The validator resolves after a timer: drive it.
    vi.useFakeTimers()
    onTestFinished(() => {
      vi.useRealTimers()
    })
    const onSubmit = vi.fn()
    const validate = (value: unknown) =>
      new Promise<string | null>(resolve => setTimeout(resolve, 10, value === 'taken' ? 'Already taken' : null))

    const wrapper = mount({
      components,
      props: ['validate'],
      template: `
        <FormRoot @submit="onSubmit">
          <FieldRoot name="username" :validate="validate" validation-mode="onBlur">
            <FieldControl />
          </FieldRoot>
        </FormRoot>
      `,
      methods: { onSubmit },
    }, { props: { validate }, attachTo: document.body })

    const input = wrapper.find('input')
    await input.setValue('taken')
    await input.trigger('blur')
    await vi.advanceTimersByTimeAsync(20)

    await submit(wrapper)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('re-validates on change after a failed submit in onSubmit mode', async () => {
    const wrapper = mount({
      components,
      template: `
        <FormRoot>
          <FieldRoot name="email" required>
            <FieldControl />
            <FieldError match="valueMissing">Required</FieldError>
          </FieldRoot>
        </FormRoot>
      `,
    }, { attachTo: document.body })

    // Before any submit, onSubmit mode doesn't validate on change.
    await wrapper.find('input').setValue('')
    expect(wrapper.text()).not.toContain('Required')

    await submit(wrapper)
    expect(wrapper.text()).toContain('Required')

    await wrapper.find('input').setValue('jane@example.com')
    expect(wrapper.text()).not.toContain('Required')
  })

  it('inherits validationMode from the form', async () => {
    const wrapper = mount({
      components,
      template: `
        <FormRoot validation-mode="onBlur">
          <FieldRoot name="email" required>
            <FieldControl />
            <FieldError match="valueMissing">Required</FieldError>
          </FieldRoot>
        </FormRoot>
      `,
    }, { attachTo: document.body })

    const input = wrapper.find('input')
    await input.setValue('j')
    await input.setValue('')
    await input.trigger('blur')
    expect(wrapper.text()).toContain('Required')
  })

  it('an invalid prop of false does not let a failing field submit', async () => {
    const onSubmit = vi.fn()
    const wrapper = mount({
      components,
      template: `
        <FormRoot @submit="onSubmit">
          <FieldRoot name="email" required :invalid="false">
            <FieldControl />
          </FieldRoot>
        </FormRoot>
      `,
      methods: { onSubmit },
    }, { attachTo: document.body })

    await submit(wrapper)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('skips validation for a disabled field', async () => {
    const onSubmit = vi.fn()
    const validate = vi.fn(() => 'Invalid')
    const wrapper = mount({
      components,
      props: ['validate'],
      template: `
        <FormRoot @submit="onSubmit">
          <FieldRoot name="email" disabled :validate="validate" data-testid="field">
            <FieldControl />
          </FieldRoot>
        </FormRoot>
      `,
      methods: { onSubmit },
    }, { props: { validate }, attachTo: document.body })

    await submit(wrapper)
    expect(validate).not.toHaveBeenCalled()
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-testid="field"]').attributes('data-invalid')).toBeUndefined()
  })

  it('focuses the first field invalidated by server errors that arrive after a submit', async () => {
    const wrapper = mount({
      components,
      props: ['errors'],
      template: `
        <FormRoot :errors="errors">
          <FieldRoot name="email">
            <FieldControl data-testid="email" />
          </FieldRoot>
          <FieldRoot name="username">
            <FieldControl data-testid="username" />
          </FieldRoot>
        </FormRoot>
      `,
    }, { props: { errors: {} }, attachTo: document.body })

    await submit(wrapper)
    await wrapper.setProps({ errors: { username: 'Taken' } })
    await nextTick()

    expect(document.activeElement).toBe(wrapper.find('[data-testid="username"]').element)
  })

  it('exposes validate(), optionally for a single field', async () => {
    const wrapper = mount({
      components,
      template: `
        <FormRoot ref="form">
          <FieldRoot name="email" required data-testid="email">
            <FieldControl />
          </FieldRoot>
          <FieldRoot name="username" required data-testid="username">
            <FieldControl />
          </FieldRoot>
        </FormRoot>
      `,
    }, { attachTo: document.body })

    const form = wrapper.vm.$refs.form as { validate: (name?: string) => boolean }

    expect(form.validate('email')).toBe(false)
    await nextTick()
    expect(wrapper.find('[data-testid="email"]').attributes('data-invalid')).toBe('')
    expect(wrapper.find('[data-testid="username"]').attributes('data-invalid')).toBeUndefined()

    expect(form.validate()).toBe(false)
    await nextTick()
    expect(wrapper.find('[data-testid="username"]').attributes('data-invalid')).toBe('')
  })

  it('a throwing validate is reported and leaves the field error-free', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const onSubmit = vi.fn()
    const validate = () => {
      throw new Error('boom')
    }

    const wrapper = mount({
      components,
      props: ['validate'],
      template: `
        <FormRoot @submit="onSubmit">
          <FieldRoot name="username" :validate="validate">
            <FieldControl />
          </FieldRoot>
        </FormRoot>
      `,
      methods: { onSubmit },
    }, { props: { validate }, attachTo: document.body })

    await submit(wrapper)

    expect(consoleErrorSpy).toHaveBeenCalled()
    expect(onSubmit).toHaveBeenCalledTimes(1)

    consoleErrorSpy.mockRestore()
  })
})

describe('given required non-native controls in a Form', () => {
  beforeAll(() => {
    // SelectTrigger's Popper machinery expects this during mount.
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  })

  it('blocks submission while a required Select has no value', async () => {
    const onSubmit = vi.fn()
    const wrapper = mount({
      components: { ...components, SelectRoot, SelectTrigger },
      template: `
        <FormRoot @submit="onSubmit">
          <FieldRoot name="fruit" required data-testid="field">
            <SelectRoot>
              <SelectTrigger>Choose a fruit</SelectTrigger>
            </SelectRoot>
          </FieldRoot>
        </FormRoot>
      `,
      methods: { onSubmit },
    }, { attachTo: document.body })

    await submit(wrapper)

    expect(onSubmit).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="field"]').attributes('data-invalid')).toBe('')
    expect(document.activeElement).toBe(wrapper.find('[role="combobox"]').element)
  })

  it('submits once a required Select has a value', async () => {
    const onSubmit = vi.fn()
    const wrapper = mount({
      components: { ...components, SelectRoot, SelectTrigger },
      template: `
        <FormRoot @submit="onSubmit">
          <FieldRoot name="fruit" required>
            <SelectRoot default-value="apple">
              <SelectTrigger>Choose a fruit</SelectTrigger>
            </SelectRoot>
          </FieldRoot>
        </FormRoot>
      `,
      methods: { onSubmit },
    }, { attachTo: document.body })

    await submit(wrapper)
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('revalidates a required TagGroup when a tag is selected or cleared', async () => {
    const wrapper = mount({
      components: { ...components, TagGroupRoot, TagGroupItem },
      template: `
        <FormRoot>
          <FieldRoot name="framework" required>
            <TagGroupRoot selection-mode="single">
              <TagGroupItem value="vue">Vue</TagGroupItem>
            </TagGroupRoot>
          </FieldRoot>
        </FormRoot>
      `,
    }, { attachTo: document.body })
    const field = wrapper.getComponent(FieldRoot)
    const tag = wrapper.get<HTMLElement>('[role="row"]')
    expect((await submit(wrapper)).defaultPrevented).toBe(true)
    expect(field.attributes('data-invalid')).toBe('')

    tag.element.focus()
    await tag.trigger('click')
    expect(field.attributes('data-valid')).toBe('')
    await tag.trigger('click')
    expect(field.attributes('data-invalid')).toBe('')
  })

  it('validates the accepted selection of a controlled TagGroup', async () => {
    const wrapper = mount({
      components: { ...components, TagGroupRoot, TagGroupItem },
      data: () => ({ selected: [] as string[] }),
      template: `
        <FormRoot>
          <FieldRoot name="frameworks" required>
            <TagGroupRoot selection-mode="multiple" :model-value="selected">
              <TagGroupItem value="vue">Vue</TagGroupItem>
            </TagGroupRoot>
          </FieldRoot>
        </FormRoot>
      `,
    }, { attachTo: document.body })
    const field = wrapper.getComponent(FieldRoot)
    const tag = wrapper.get<HTMLElement>('[role="row"]')
    await submit(wrapper)
    tag.element.focus()
    await tag.trigger('click')
    expect(field.attributes('data-invalid')).toBe('')

    ;(wrapper.vm as unknown as { selected: string[] }).selected.push('vue')
    await nextTick()
    expect(field.attributes('data-valid')).toBe('')
  })

  it('does not treat a parent-driven TagGroup selection change as user input', async () => {
    const wrapper = mount({
      components: { ...components, TagGroupRoot, TagGroupItem },
      data: () => ({ selected: ['vue'] as string[] }),
      template: `
        <FormRoot @form-submit="() => {}">
          <FieldRoot name="frameworks" required>
            <TagGroupRoot v-model="selected" selection-mode="multiple">
              <TagGroupItem value="vue">Vue</TagGroupItem>
            </TagGroupRoot>
          </FieldRoot>
        </FormRoot>
      `,
    }, { attachTo: document.body })
    const field = wrapper.getComponent(FieldRoot)
    await submit(wrapper)
    expect(field.attributes('data-filled')).toBe('')

    // E.g. the parent clearing its state after a successful submit.
    ;(wrapper.vm as unknown as { selected: string[] }).selected = []
    await nextTick()
    expect(field.attributes('data-filled')).toBeUndefined()
    expect(field.attributes('data-dirty')).toBeUndefined()
    expect(field.attributes('data-invalid')).toBeUndefined()
  })

  it('does not treat a parent reset as user input while the TagGroup has focus', async () => {
    const wrapper = mount({
      components: { ...components, TagGroupRoot, TagGroupItem },
      data: () => ({ selected: ['vue'] as string[] }),
      template: `
        <FormRoot :errors="{ frameworks: 'Server says no' }">
          <FieldRoot name="frameworks">
            <TagGroupRoot v-model="selected" selection-mode="multiple">
              <TagGroupItem value="vue">Vue</TagGroupItem>
            </TagGroupRoot>
          </FieldRoot>
        </FormRoot>
      `,
    }, { attachTo: document.body })
    const field = wrapper.getComponent(FieldRoot)
    wrapper.get<HTMLElement>('[role="row"]').element.focus()
    await nextTick()
    expect(field.attributes('data-focused')).toBe('')

    ;(wrapper.vm as unknown as { selected: string[] }).selected = []
    await nextTick()
    expect(field.attributes('data-filled')).toBeUndefined()
    expect(field.attributes('data-dirty')).toBeUndefined()
    expect(field.attributes('data-invalid')).toBe('')
  })

  it('validates a TagGroup selection the parent accepts after focus has left', async () => {
    const wrapper = mount({
      components: { ...components, TagGroupRoot, TagGroupItem },
      data: () => ({ selected: [] as string[], requested: [] as string[] }),
      template: `
        <FormRoot>
          <FieldRoot name="frameworks" required>
            <TagGroupRoot selection-mode="multiple" :model-value="selected" @update:model-value="requested = $event">
              <TagGroupItem value="vue">Vue</TagGroupItem>
              <TagGroupItem value="nuxt">Nuxt</TagGroupItem>
            </TagGroupRoot>
          </FieldRoot>
          <button type="button">After</button>
        </FormRoot>
      `,
    }, { attachTo: document.body })
    const field = wrapper.getComponent(FieldRoot)
    const tag = wrapper.get<HTMLElement>('[role="row"]')
    await submit(wrapper)
    expect(field.attributes('data-invalid')).toBe('')

    tag.element.focus()
    await tag.trigger('click')
    wrapper.get<HTMLElement>('button').element.focus()
    await nextTick()
    expect(field.attributes('data-invalid')).toBe('')

    wrapper.vm.selected = wrapper.vm.requested
    await nextTick()
    expect(field.attributes('data-valid')).toBe('')
    expect(field.attributes('data-dirty')).toBe('')
  })

  it('leaves nothing behind when the parent rejects a TagGroup selection', async () => {
    const wrapper = mount({
      components: { ...components, TagGroupRoot, TagGroupItem },
      data: () => ({ selected: ['vue'] as string[] }),
      template: `
        <FormRoot>
          <FieldRoot name="frameworks">
            <TagGroupRoot selection-mode="multiple" :model-value="selected">
              <TagGroupItem value="vue">Vue</TagGroupItem>
              <TagGroupItem value="nuxt">Nuxt</TagGroupItem>
            </TagGroupRoot>
          </FieldRoot>
        </FormRoot>
      `,
    }, { attachTo: document.body })
    const field = wrapper.getComponent(FieldRoot)
    const tags = wrapper.findAll<HTMLElement>('[role="row"]')
    tags[1].element.focus()
    await tags[1].trigger('click')
    expect(field.attributes('data-dirty')).toBeUndefined()

    // A later change that is not the one the user asked for.
    ;(wrapper.vm as unknown as { selected: string[] }).selected = ['nuxt']
    await nextTick()
    expect(field.attributes('data-dirty')).toBeUndefined()
  })

  it('does not treat a programmatic TagGroup selection as the one the user asked for before it', async () => {
    let toggle!: (value: string) => boolean
    const Programmatic = defineComponent({
      setup() {
        const context = injectTagGroupRootContext()
        toggle = value => context.toggleSelection(value)
        return () => null
      },
    })
    const wrapper = mount({
      components: { ...components, TagGroupRoot, TagGroupItem, Programmatic },
      data: () => ({ selected: [] as string[] }),
      methods: {
        // Only a programmatic change is accepted: the user's click is rejected.
        onUpdate(value: string[], details: { reason: string }) {
          if (details.reason === 'imperative-action')
            (this as unknown as { selected: string[] }).selected = value
        },
      },
      template: `
        <FormRoot>
          <FieldRoot name="frameworks">
            <TagGroupRoot selection-mode="multiple" :model-value="selected" @update:model-value="onUpdate">
              <TagGroupItem value="vue">Vue</TagGroupItem>
              <Programmatic />
            </TagGroupRoot>
          </FieldRoot>
        </FormRoot>
      `,
    }, { attachTo: document.body })
    const field = wrapper.getComponent(FieldRoot)
    const tag = wrapper.get<HTMLElement>('[role="row"]')
    await tag.trigger('click')
    expect(tag.attributes('aria-selected')).toBe('false')

    toggle('vue')
    await nextTick()
    expect(tag.attributes('aria-selected')).toBe('true')
    expect(field.attributes('data-filled')).toBe('')
    expect(field.attributes('data-dirty')).toBeUndefined()
  })

  it('does not treat a TagGroup selection the parent rejects by emptying the emitted array as user input', async () => {
    const wrapper = mount({
      components: { ...components, TagGroupRoot, TagGroupItem },
      data: () => ({ selected: [] as string[] }),
      methods: {
        onUpdate(value: string[]) {
          value.splice(0)
          ;(this as unknown as { selected: string[] }).selected = value
        },
      },
      template: `
        <FormRoot :errors="{ frameworks: 'Server says no' }">
          <FieldRoot name="frameworks">
            <TagGroupRoot selection-mode="multiple" :model-value="selected" @update:model-value="onUpdate">
              <TagGroupItem value="vue">Vue</TagGroupItem>
            </TagGroupRoot>
          </FieldRoot>
        </FormRoot>
      `,
    }, { attachTo: document.body })
    const field = wrapper.getComponent(FieldRoot)
    const tag = wrapper.get<HTMLElement>('[role="row"]')
    expect(field.attributes('data-invalid')).toBe('')

    await tag.trigger('click')
    await nextTick()
    expect(tag.attributes('aria-selected')).toBe('false')
    // The server error is still shown: nothing the user asked for was applied.
    expect(field.attributes('data-invalid')).toBe('')
  })

  it('reports an empty string TagGroup value as not filled', async () => {
    const wrapper = mount({
      components: { ...components, TagGroupRoot, TagGroupItem },
      data: () => ({ selected: 'vue' as string | number }),
      template: `
        <FormRoot>
          <FieldRoot name="framework">
            <TagGroupRoot v-model="selected" selection-mode="single">
              <TagGroupItem value="vue">Vue</TagGroupItem>
              <TagGroupItem :value="0">Zero</TagGroupItem>
            </TagGroupRoot>
          </FieldRoot>
        </FormRoot>
      `,
    })
    const field = wrapper.getComponent(FieldRoot)
    await nextTick()
    expect(field.attributes('data-filled')).toBe('')

    ;(wrapper.vm as unknown as { selected: string | number }).selected = ''
    await nextTick()
    expect(field.attributes('data-filled')).toBeUndefined()

    ;(wrapper.vm as unknown as { selected: string | number }).selected = 0
    await nextTick()
    expect(field.attributes('data-filled')).toBe('')
  })

  it('marks the field dirty when the parent accepts a TagGroup selection by editing its array in place', async () => {
    const wrapper = mount({
      components: { ...components, TagGroupRoot, TagGroupItem },
      data: () => ({ selected: [] as string[] }),
      template: `
        <FormRoot>
          <FieldRoot name="frameworks">
            <TagGroupRoot selection-mode="multiple" :model-value="selected" @update:model-value="selected.splice(0, selected.length, ...$event)">
              <TagGroupItem value="vue">Vue</TagGroupItem>
            </TagGroupRoot>
          </FieldRoot>
        </FormRoot>
      `,
    }, { attachTo: document.body })
    const field = wrapper.getComponent(FieldRoot)
    const tag = wrapper.get<HTMLElement>('[role="row"]')
    tag.element.focus()
    await tag.trigger('click')
    await nextTick()
    expect(tag.attributes('aria-selected')).toBe('true')
    expect(field.attributes('data-dirty')).toBe('')

    await tag.trigger('click')
    await nextTick()
    expect(field.attributes('data-dirty')).toBeUndefined()
  })

  it('marks the field dirty when the parent accepts a multiple Select value by editing its array in place', async () => {
    const wrapper = mount({
      components: { ...components, SelectRoot, SelectTrigger, SelectPortal, SelectContent, SelectViewport, SelectItem, SelectItemText },
      data: () => ({ selected: [] as string[] }),
      template: `
        <FormRoot>
          <FieldRoot name="fruits">
            <SelectRoot multiple default-open :model-value="selected" @update:model-value="selected.splice(0, selected.length, ...$event)">
              <SelectTrigger aria-label="Fruits" />
              <SelectPortal>
                <SelectContent>
                  <SelectViewport>
                    <SelectItem value="apple"><SelectItemText>Apple</SelectItemText></SelectItem>
                  </SelectViewport>
                </SelectContent>
              </SelectPortal>
            </SelectRoot>
          </FieldRoot>
        </FormRoot>
      `,
    }, { attachTo: document.body })
    await nextTick()
    const field = wrapper.getComponent(FieldRoot)
    const option = document.querySelector<HTMLElement>('[role="option"]')!
    option.focus()
    option.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    await new Promise(resolve => setTimeout(resolve, 0))
    await nextTick()
    expect(wrapper.vm.selected).toEqual(['apple'])
    expect(field.attributes('data-dirty')).toBe('')
  })

  it('reports TagGroup focus to the field and validates it on blur', async () => {
    const wrapper = mount({
      components: { ...components, TagGroupRoot, TagGroupItem },
      template: `
        <FormRoot validation-mode="onBlur">
          <FieldRoot name="frameworks" required>
            <TagGroupRoot selection-mode="multiple">
              <TagGroupItem value="vue">Vue</TagGroupItem>
            </TagGroupRoot>
          </FieldRoot>
          <button type="button">After</button>
        </FormRoot>
      `,
    }, { attachTo: document.body })
    const field = wrapper.getComponent(FieldRoot)
    const tag = wrapper.get<HTMLElement>('[role="row"]')

    tag.element.focus()
    await nextTick()
    expect(field.attributes('data-focused')).toBe('')

    await tag.trigger('click')
    await tag.trigger('click')
    wrapper.get<HTMLElement>('button').element.focus()
    await nextTick()
    expect(field.attributes('data-focused')).toBeUndefined()
    expect(field.attributes('data-touched')).toBe('')
    expect(field.attributes('data-invalid')).toBe('')
  })

  it('blocks submission until a required Checkbox is checked', async () => {
    const onSubmit = vi.fn()
    const wrapper = mount({
      components: { ...components, CheckboxRoot },
      template: `
        <FormRoot @submit="onSubmit">
          <FieldRoot name="terms">
            <CheckboxRoot required />
          </FieldRoot>
        </FormRoot>
      `,
      methods: { onSubmit },
    }, { attachTo: document.body })

    await submit(wrapper)
    expect(onSubmit).not.toHaveBeenCalled()

    await wrapper.find('[role="checkbox"]').trigger('click')
    await submit(wrapper)
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('blocks submission while a required DateField is empty', async () => {
    const onSubmit = vi.fn()
    const wrapper = mount({
      components: { ...components, DateFieldRoot },
      template: `
        <FormRoot @submit="onSubmit">
          <FieldRoot name="dob" required data-testid="field">
            <DateFieldRoot />
          </FieldRoot>
        </FormRoot>
      `,
      methods: { onSubmit },
    }, { attachTo: document.body })

    await submit(wrapper)
    expect(onSubmit).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="field"]').attributes('data-invalid')).toBe('')
  })
})

describe('given a native form reset', () => {
  it('clears touched/dirty state and errors', async () => {
    const wrapper = mount({
      components,
      template: `
        <FormRoot :errors="{ email: 'Taken' }">
          <FieldRoot name="email" required validation-mode="onBlur">
            <FieldControl type="email" required />
            <FieldError v-slot="{ errors }">{{ errors[0] }}</FieldError>
          </FieldRoot>
        </FormRoot>
      `,
    }, { attachTo: document.body })

    const input = wrapper.find('input')
    await input.trigger('blur')

    const fieldRootEl = wrapper.find('[data-touched]')
    expect(fieldRootEl.exists()).toBe(true)
    expect(wrapper.text()).toContain('Taken')

    await wrapper.find('form').trigger('reset')

    expect(wrapper.find('[data-touched]').exists()).toBe(false)
    expect(wrapper.find('[data-dirty]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Taken')
  })
})
