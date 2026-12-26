import type { EditableRootProps } from './EditableRoot.vue'
import userEvent from '@testing-library/user-event'
import { fireEvent, render } from '@testing-library/vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { defineComponent, h, nextTick } from 'vue'
import { useTestKbd } from '@/shared'
import { EditableArea, EditableEditTrigger, EditableInput, EditablePreview, EditableRoot } from '.'
import Editable from './story/_Editable.vue'

const kbd = useTestKbd()

function setup(props: {
  editableProps?: EditableRootProps
  onSubmit?: (data: string) => void
  emits?: { 'onUpdate:modelValue'?: (data: string) => void }
} = {}) {
  const user = userEvent.setup()
  const returned = render(Editable, { props })
  const editable = returned.getByTestId('root')
  const input = returned.getByTestId('input') as HTMLInputElement
  const preview = returned.getByTestId('preview')
  const area = returned.getByTestId('area')
  const edit = returned.getByTestId('edit')
  const submit = returned.getByTestId('submit')
  const cancel = returned.getByTestId('cancel')
  expect(editable).toBeVisible()
  return { ...returned, user, root: editable, input, area, edit, submit, cancel, preview }
}

it('should pass axe accessibility tests', async () => {
  const { root } = setup()
  expect(await axe(root)).toHaveNoViolations()
})

describe('editable', () => {
  it('respects a default value if provided', async () => {
    const { preview } = setup({ editableProps: { defaultValue: 'Default Value' } })
    expect(preview).toHaveTextContent('Default Value')
  })

  it('respects a default value if provided - `modelValue`', async () => {
    const { preview } = setup({ editableProps: { modelValue: 'Default Value' } })

    expect(preview).toHaveTextContent('Default Value')
  })

  it('sets the placeholder value if any value isn\'t set', async () => {
    const { preview } = setup({ editableProps: { placeholder: 'Enter text...' } })

    expect(preview).toHaveTextContent('Enter text...')
  })

  it('changes to editable mode when clicking on the preview', async () => {
    const { preview, edit } = setup()

    userEvent.click(preview)
    expect(edit).toBeVisible()
  })

  it('changes to editable mode when clicking on the edit button', async () => {
    const { edit, input } = setup()

    await userEvent.click(edit)
    expect(input).toBeVisible()
  })

  it('changes to editable mode when double clicking on the preview', async () => {
    const { preview, input } = setup({ editableProps: { activationMode: 'dblclick' } })

    await userEvent.dblClick(preview)
    expect(input).toBeVisible()
  })

  it('selects the input value when entering edit mode and selectOnFocus is true', async () => {
    const { input, edit } = setup({ editableProps: { defaultValue: 'Default Value', selectOnFocus: true } })

    await userEvent.click(edit)
    await vi.waitFor(() => expect(input).toHaveFocus())
    expect(input).toHaveValue('Default Value')
    expect(input.selectionStart).toBe(0)
    expect(input.selectionEnd).toBe(input.value.length)
  })

  it('starts in edit mode if the property is set', async () => {
    const { input } = setup({ editableProps: { startWithEditMode: true } })

    expect(input).toBeVisible()
  })

  it('submits the value when pressing enter', async () => {
    let submittedValue = ''
    const { input, preview, edit, rerender } = setup({
      editableProps: { modelValue: '', submitMode: 'enter' },
      onSubmit: data => submittedValue = data,
      emits: { 'onUpdate:modelValue': (data: string) => rerender({ modelValue: data }) },
    })

    await userEvent.click(edit)
    await userEvent.type(input, 'New Value')
    await userEvent.keyboard(kbd.ENTER)
    expect(preview).toBeVisible()
    expect(preview).toHaveTextContent('New Value')
    expect(submittedValue).toBe('New Value')
  })

  it('returns focus to the edit trigger after pressing escape', async () => {
    const { input, edit } = setup({
      editableProps: { defaultValue: 'Hello', activationMode: 'none' },
    })

    await userEvent.click(edit)
    await vi.waitFor(() => expect(input).toHaveFocus())
    await userEvent.keyboard(kbd.ESCAPE)

    await vi.waitFor(() => expect(edit).toHaveFocus())
  })

  it('returns focus to the edit trigger after pressing enter', async () => {
    const { input, edit, preview } = setup({
      editableProps: { defaultValue: 'Hello', activationMode: 'none', submitMode: 'both' },
    })

    await userEvent.click(edit)
    await vi.waitFor(() => expect(input).toHaveFocus())
    await userEvent.type(input, '!')
    await userEvent.keyboard(kbd.ENTER)

    await vi.waitFor(() => expect(edit).toHaveFocus())
    expect(preview).toHaveTextContent('Hello!')
  })

  it('returns focus to the edit trigger after activating cancel or submit', async () => {
    const { input, edit, cancel, submit } = setup({
      editableProps: { defaultValue: 'Hello', activationMode: 'none' },
    })

    await userEvent.click(edit)
    await vi.waitFor(() => expect(input).toHaveFocus())
    await userEvent.click(cancel)
    await vi.waitFor(() => expect(edit).toHaveFocus())

    await userEvent.click(edit)
    await vi.waitFor(() => expect(input).toHaveFocus())
    await userEvent.click(submit)
    await vi.waitFor(() => expect(edit).toHaveFocus())
  })

  it('restores focus when cancel or submit runs with body active', async () => {
    const { input, edit, cancel, submit } = setup({
      editableProps: { defaultValue: 'Hello', activationMode: 'none' },
    })

    await userEvent.click(edit)
    await vi.waitFor(() => expect(input).toHaveFocus())
    input.blur()
    await fireEvent.click(cancel)
    await vi.waitFor(() => expect(edit).toHaveFocus())

    await userEvent.click(edit)
    await vi.waitFor(() => expect(input).toHaveFocus())
    input.blur()
    await fireEvent.click(submit)
    await vi.waitFor(() => expect(edit).toHaveFocus())
  })

  it('does not move focus after a blur-triggered submit', async () => {
    const { getByTestId, getByText } = render(defineComponent({
      components: { EditableRoot, EditableArea, EditablePreview, EditableInput, EditableEditTrigger },
      template: `
        <button data-testid="outside">Outside</button>
        <EditableRoot submit-mode="blur" activation-mode="none" default-value="Hello">
          <EditableArea>
            <EditablePreview />
            <EditableInput data-testid="input" />
          </EditableArea>
          <EditableEditTrigger data-testid="edit">Edit</EditableEditTrigger>
        </EditableRoot>
      `,
    }))

    await userEvent.click(getByTestId('edit'))
    await vi.waitFor(() => expect(getByTestId('input')).toHaveFocus())
    await userEvent.click(getByText('Outside'))

    expect(getByTestId('outside')).toHaveFocus()
  })

  it('does not move focus after a submit on a pointer down outside', async () => {
    const { getByTestId } = render(defineComponent({
      components: { EditableRoot, EditableArea, EditablePreview, EditableInput, EditableEditTrigger },
      template: `
        <p data-testid="outside">Outside</p>
        <EditableRoot submit-mode="blur" activation-mode="none" default-value="Hello">
          <EditableArea>
            <EditablePreview />
            <EditableInput data-testid="input" />
          </EditableArea>
          <EditableEditTrigger data-testid="edit">Edit</EditableEditTrigger>
        </EditableRoot>
      `,
    }))

    await userEvent.click(getByTestId('edit'))
    await vi.waitFor(() => expect(getByTestId('input')).toHaveFocus())
    // The paragraph cannot take the focus, so it falls back to the body.
    await userEvent.click(getByTestId('outside'))
    await nextTick()
    await nextTick()

    expect(getByTestId('input')).not.toBeVisible()
    expect(getByTestId('edit')).not.toHaveFocus()
  })

  it('keeps the focus where a submit listener moved it', async () => {
    const { getByTestId } = render(defineComponent({
      components: { EditableRoot, EditableArea, EditablePreview, EditableInput, EditableEditTrigger },
      setup() {
        const focusNext = () => (document.querySelector('[data-testid="next"]') as HTMLElement).focus()
        return { focusNext }
      },
      template: `
        <EditableRoot submit-mode="enter" activation-mode="none" default-value="Hello" @submit="focusNext">
          <EditableArea>
            <EditablePreview />
            <EditableInput data-testid="input" />
          </EditableArea>
          <EditableEditTrigger data-testid="edit">Edit</EditableEditTrigger>
        </EditableRoot>
        <button data-testid="next">Next</button>
      `,
    }))

    await userEvent.click(getByTestId('edit'))
    await vi.waitFor(() => expect(getByTestId('input')).toHaveFocus())
    await userEvent.keyboard(kbd.ENTER)
    await nextTick()
    await nextTick()

    expect(getByTestId('next')).toHaveFocus()
  })

  it('keeps the focus where a listener moved it inside the root', async () => {
    const { getByTestId } = render(defineComponent({
      components: { EditableRoot, EditableArea, EditablePreview, EditableInput, EditableEditTrigger },
      setup() {
        const focusInside = () => (document.querySelector('[data-testid="inside"]') as HTMLElement).focus()
        return { focusInside }
      },
      template: `
        <EditableRoot submit-mode="enter" activation-mode="none" default-value="Hello" @update:state="state => state === 'submit' && focusInside()">
          <EditableArea>
            <EditablePreview />
            <EditableInput data-testid="input" />
          </EditableArea>
          <EditableEditTrigger data-testid="edit">Edit</EditableEditTrigger>
          <button data-testid="inside">Inside</button>
        </EditableRoot>
      `,
    }))

    await userEvent.click(getByTestId('edit'))
    await vi.waitFor(() => expect(getByTestId('input')).toHaveFocus())
    await userEvent.keyboard(kbd.ENTER)
    await nextTick()
    await nextTick()

    expect(getByTestId('inside')).toHaveFocus()
  })

  it('does not move focus when submit is called while not editing', async () => {
    const { getByTestId } = render(defineComponent({
      components: { EditableRoot, EditablePreview, EditableEditTrigger },
      template: `
        <EditableRoot v-slot="{ submit }" activation-mode="dblclick" default-value="Hello">
          <EditablePreview data-testid="preview" @keydown.enter="submit" />
          <EditableEditTrigger data-testid="edit">Edit</EditableEditTrigger>
        </EditableRoot>
      `,
    }))
    const preview = getByTestId('preview')

    preview.focus()
    await fireEvent.keyDown(preview, { key: 'Enter' })
    await nextTick()
    await nextTick()

    expect(preview).toHaveFocus()
  })

  it('returns focus to the preview when the edit trigger is disabled during an edit', async () => {
    const { input, edit, preview, rerender } = setup({
      editableProps: { defaultValue: 'Hello', activationMode: 'none' },
    })

    await userEvent.click(edit)
    await vi.waitFor(() => expect(input).toHaveFocus())
    await rerender({ editableProps: { defaultValue: 'Hello', activationMode: 'none', disabled: true } })
    await fireEvent.keyDown(input, { key: 'Escape' })

    await vi.waitFor(() => expect(preview).toHaveFocus())
    expect(edit).toBeDisabled()
  })

  describe('inside a shadow root', () => {
    function mountInShadowRoot(onSubmit?: () => void) {
      const host = document.createElement('div')
      const outside = document.createElement('button')
      document.body.append(host, outside)
      const container = document.createElement('div')
      host.attachShadow({ mode: 'open' }).append(container)
      const wrapper = mount(defineComponent({
        setup() {
          return () => h(EditableRoot, { defaultValue: 'Hello', activationMode: 'none', submitMode: 'enter', onSubmit }, () => [
            h(EditableArea, () => [h(EditablePreview), h(EditableInput)]),
            h(EditableEditTrigger, () => 'Edit'),
          ])
        },
      }), { attachTo: container })
      const input = wrapper.find('input').element as HTMLInputElement
      const edit = wrapper.find('button').element as HTMLButtonElement
      const cleanup = () => {
        wrapper.unmount()
        host.remove()
        outside.remove()
      }
      return { input, edit, outside, shadowRoot: host.shadowRoot!, cleanup }
    }

    it('returns focus to the edit trigger after pressing escape', async () => {
      const { input, edit, shadowRoot, cleanup } = mountInShadowRoot()

      edit.click()
      await vi.waitFor(() => expect(shadowRoot.activeElement).toBe(input))
      await fireEvent.keyDown(input, { key: 'Escape' })

      await vi.waitFor(() => expect(shadowRoot.activeElement).toBe(edit))
      cleanup()
    })

    it('keeps the focus where a submit listener moved it, outside the shadow root', async () => {
      let outside: HTMLButtonElement | undefined
      const { input, edit, shadowRoot, cleanup, outside: button } = mountInShadowRoot(() => outside?.focus())
      outside = button

      edit.click()
      await vi.waitFor(() => expect(shadowRoot.activeElement).toBe(input))
      await fireEvent.keyDown(input, { key: 'Enter' })
      await nextTick()
      await nextTick()

      expect(document.activeElement).toBe(button)
      expect(shadowRoot.activeElement).toBeNull()
      cleanup()
    })
  })

  it('returns focus to the preview when there is no edit trigger', async () => {
    const { getByTestId } = render(defineComponent({
      components: { EditableRoot, EditableArea, EditablePreview, EditableInput },
      template: `
        <EditableRoot default-value="Hello">
          <EditableArea>
            <EditablePreview data-testid="preview" />
            <EditableInput data-testid="input" />
          </EditableArea>
        </EditableRoot>
      `,
    }))

    await userEvent.click(getByTestId('preview'))
    await vi.waitFor(() => expect(getByTestId('input')).toHaveFocus())
    await userEvent.keyboard(kbd.ESCAPE)

    await vi.waitFor(() => expect(getByTestId('preview')).toHaveFocus())
    expect(getByTestId('input')).not.toBeVisible()

    await userEvent.click(getByTestId('preview'))
    await vi.waitFor(() => expect(getByTestId('input')).toHaveFocus())
  })

  it('submits the value on blur', async () => {
    const { input, preview, rerender } = setup({ editableProps: { modelValue: '', submitMode: 'blur' }, emits: { 'onUpdate:modelValue': (data: string) => rerender({ modelValue: data, submitMode: 'blur' }) } })

    await userEvent.dblClick(preview)
    await userEvent.type(input, 'New Value')
    await userEvent.click(document.children[0])

    expect(preview).toBeVisible()
    expect(preview).toHaveTextContent('New Value')
  })

  it('submits the value when another editable is focused', async () => {
    const { getAllByTestId } = render({
      components: { Editable },
      template: '<Editable /><Editable />',
    })

    const [firstInput] = getAllByTestId('input')
    const [firstPreview, secondPreview] = getAllByTestId('preview')

    await userEvent.click(firstPreview)
    await userEvent.type(firstInput, 'New Value')
    await userEvent.click(secondPreview)

    expect(firstPreview).toHaveTextContent('New Value')
  })

  it('submits the value when pressing enter if submitMode is both', async () => {
    const { input, preview, edit, rerender } = setup({ editableProps: { modelValue: '', submitMode: 'both' }, emits: { 'onUpdate:modelValue': (data: string) => rerender({ modelValue: data }) } })

    await userEvent.click(edit)
    await userEvent.type(input, 'New Value')
    await userEvent.keyboard(kbd.ENTER)
    expect(preview).toBeVisible()
    expect(preview).toHaveTextContent('New Value')
  })

  it('submits the value on blur if submitMode is both', async () => {
    const { input, preview, rerender } = setup({ editableProps: { modelValue: '', submitMode: 'both' }, emits: { 'onUpdate:modelValue': (data: string) => rerender({ modelValue: data, submitMode: 'blur' }) } })

    await userEvent.dblClick(preview)
    await userEvent.type(input, 'New Value')
    await userEvent.click(document.children[0])

    expect(preview).toBeVisible()
    expect(preview).toHaveTextContent('New Value')
  })

  it('prevents entering edit mode when disabled', async () => {
    const { preview, edit, input } = setup({ editableProps: { disabled: true } })

    await userEvent.click(preview)

    // The edit trigger hides while editing, so it staying visible means edit mode was not entered.
    expect(edit).toBeVisible()
    expect(input).not.toBeVisible()
  })

  it('prevents editing the input value when readonly', async () => {
    const { input, edit } = setup({ editableProps: { defaultValue: 'Default Value', readonly: true } })

    await userEvent.click(edit)

    expect(input).toBeVisible()

    await userEvent.type(input, 'New Value')

    expect(input).toHaveValue('Default Value')
  })

  it('uses the proper styles when autoResize is true', async () => {
    const { input, preview, edit } = setup({ editableProps: { defaultValue: 'Default Value', autoResize: true } })

    expect(input).toHaveStyle({ visibility: 'hidden' })

    await userEvent.click(edit)

    expect(preview).toHaveStyle({ visibility: 'hidden' })
  })

  it('should prevent user input text more than given `maxLength`', async () => {
    const { input, edit } = setup({ editableProps: { maxLength: 10 } })

    await userEvent.click(edit)

    await userEvent.type(input, 'lorem ipsum dolor sit amet')

    expect(input).toHaveValue('lorem ipsu')
  })
})

describe('given a disabled Editable', () => {
  it('should not enter edit mode when the preview receives focus', async () => {
    const { preview, input } = setup({ editableProps: { disabled: true, defaultValue: 'Value' } })

    await fireEvent.focusIn(preview)
    await nextTick()

    expect(preview).toBeVisible()
    expect(input).not.toBeVisible()
  })

  it('should not enter edit mode on double click', async () => {
    const { preview, input } = setup({ editableProps: { disabled: true, activationMode: 'dblclick' } })

    await fireEvent.dblClick(preview)
    await nextTick()

    expect(input).not.toBeVisible()
  })

  it('should take the preview out of the tab order', async () => {
    const { preview, rerender } = setup({ editableProps: { disabled: true } })
    expect(preview).toHaveAttribute('tabindex', '-1')

    await rerender({ editableProps: { disabled: false } })
    expect(preview).toHaveAttribute('tabindex', '0')
  })
})

describe('given a disabled Editable with a natively focusable preview', () => {
  it('should take a button preview out of the tab order', () => {
    const { getByTestId } = render(defineComponent({
      components: { EditableRoot, EditableArea, EditablePreview, EditableInput },
      template: `<EditableRoot disabled><EditableArea><EditablePreview as="button" data-testid="preview" /><EditableInput /></EditableArea></EditableRoot>`,
    }))
    expect(getByTestId('preview').tabIndex).toBe(-1)
  })
})

describe('given the Editable input name', () => {
  function renderLabelled(template: string) {
    return render(defineComponent({
      components: { EditableRoot, EditableArea, EditablePreview, EditableInput },
      template,
    }))
  }
  const parts = (inputAttrs = '') => `<EditableArea><EditablePreview /><EditableInput data-testid="input" ${inputAttrs} /></EditableArea>`

  it('should bind the root `id` to the input', () => {
    const { getByTestId } = renderLabelled(`<EditableRoot id="title">${parts()}</EditableRoot>`)
    expect(getByTestId('input')).toHaveAttribute('id', 'title')
  })

  it('should fall back to the default name', () => {
    const { getByTestId } = renderLabelled(`<EditableRoot>${parts()}</EditableRoot>`)
    expect(getByTestId('input')).toHaveAttribute('aria-label', 'editable input')
    expect(getByTestId('input')).not.toHaveAttribute('id')
  })

  it('should let a consumer `aria-label` win', () => {
    const { getByTestId } = renderLabelled(`<EditableRoot>${parts('aria-label="Project title"')}</EditableRoot>`)
    expect(getByTestId('input')).toHaveAttribute('aria-label', 'Project title')
  })

  it('should drop the default name for `aria-labelledby`', () => {
    const { getByTestId } = renderLabelled(`<span id="heading">Project title</span><EditableRoot start-with-edit-mode>${parts('aria-labelledby="heading"')}</EditableRoot>`)
    expect(getByTestId('input')).not.toHaveAttribute('aria-label')
    expect(getByTestId('input')).toHaveAccessibleName('Project title')
  })

  it('should be named by a label pointing at the root `id`', async () => {
    const { getByTestId } = renderLabelled(`<label for="title">Project title</label><EditableRoot id="title" start-with-edit-mode>${parts()}</EditableRoot>`)
    await nextTick()
    expect(getByTestId('input')).not.toHaveAttribute('aria-label')
    expect(getByTestId('input')).toHaveAccessibleName('Project title')
  })
})

describe('given a label added after the Editable input mounts', () => {
  it('should drop the default name once editing starts', async () => {
    const { getByTestId, container } = render(defineComponent({
      components: { EditableRoot, EditableArea, EditablePreview, EditableInput, EditableEditTrigger },
      template: `<div><EditableRoot id="late"><EditableArea><EditablePreview /><EditableInput data-testid="input" /></EditableArea><EditableEditTrigger data-testid="edit" /></EditableRoot></div>`,
    }))
    const input = getByTestId('input')
    expect(input).toHaveAttribute('aria-label', 'editable input')

    const label = document.createElement('label')
    label.htmlFor = 'late'
    label.textContent = 'Late label'
    container.prepend(label)

    await userEvent.click(getByTestId('edit'))
    await nextTick()

    expect(input).not.toHaveAttribute('aria-label')
    expect(input).toHaveAccessibleName('Late label')
  })
})
