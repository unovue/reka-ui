import type { EditableRootProps } from './EditableRoot.vue'
import userEvent from '@testing-library/user-event'
import { fireEvent, render } from '@testing-library/vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { defineComponent, h, nextTick, ref } from 'vue'
import { DialogContent, DialogPortal, DialogRoot, DialogTitle } from '@/Dialog'
import { useTestKbd } from '@/shared'
import { EditableArea, EditableCancelTrigger, EditableEditTrigger, EditableInput, EditablePreview, EditableRoot, EditableSubmitTrigger } from '.'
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

// WebKit does not focus a pressed button but its nearest focusable ancestor. jsdom focuses nothing on a
// press, so these tests move the focus as WebKit would: `pointerdown` on the trigger, focus on its
// ancestor, then the `click`.
describe('given an editable inside a focusable ancestor, pressing a trigger in WebKit', () => {
  const containers = {
    dialog: `
      <DialogRoot :default-open="true">
        <DialogPortal>
          <DialogContent data-testid="ancestor" aria-describedby="">
            <DialogTitle>Rename</DialogTitle>
            <slot />
          </DialogContent>
        </DialogPortal>
      </DialogRoot>`,
    container: '<div data-testid="ancestor" tabindex="-1"><slot /></div>',
  }

  function setupInAncestor(container: keyof typeof containers, submitMode: EditableRootProps['submitMode'], extra = '', onSubmit?: (edit: () => void) => void) {
    const states: string[] = []
    const value = ref('Hello')
    const root = ref<{ edit: () => void }>()
    const Ancestor = defineComponent({
      components: { DialogRoot, DialogPortal, DialogContent, DialogTitle },
      template: containers[container],
    })
    const returned = render(defineComponent({
      components: { Ancestor, EditableRoot, EditableArea, EditablePreview, EditableInput, EditableEditTrigger, EditableCancelTrigger, EditableSubmitTrigger },
      setup: () => ({ states, value, submitMode, root, handleSubmit: () => onSubmit?.(root.value!.edit) }),
      template: `
        <Ancestor>
          <EditableRoot ref="root" v-model="value" :submit-mode="submitMode" activation-mode="none" @update:state="state => states.push(state)" @submit="handleSubmit">
            <EditableArea>
              <EditablePreview />
              <EditableInput data-testid="input" />
            </EditableArea>
            <EditableEditTrigger data-testid="edit" />
            <EditableSubmitTrigger data-testid="submit" />
            <EditableCancelTrigger data-testid="cancel" />
            ${extra}
          </EditableRoot>
        </Ancestor>
      `,
    }))
    return { ...returned, states, value }
  }

  async function startEditing(getByTestId: (id: string) => HTMLElement) {
    await nextTick()
    getByTestId('edit').click()
    await vi.waitFor(() => expect(getByTestId('input')).toHaveFocus())
    await fireEvent.update(getByTestId('input'), 'Typed')
  }

  // Past the two ticks `useFocusOutside` waits before it reports a focus move.
  const nextTask = () => new Promise(resolve => setTimeout(resolve, 0))

  async function webkitPress(button: HTMLElement, ancestor: HTMLElement) {
    await fireEvent.pointerDown(button, { button: 0 })
    ancestor.focus()
    await nextTask()
    await fireEvent.pointerUp(button, { button: 0 })
    button.click()
    await nextTask()
  }

  it.each(['dialog', 'container'] as const)('cancels the edit when Cancel is pressed (%s)', async (container) => {
    const { getByTestId, states, value } = setupInAncestor(container, 'blur')
    await startEditing(getByTestId)

    await webkitPress(getByTestId('cancel'), getByTestId('ancestor'))

    expect(states).toEqual(['edit', 'cancel'])
    expect(value.value).toBe('Hello')
  })

  it.each(['dialog', 'container'] as const)('submits the edit once when Submit is pressed (%s)', async (container) => {
    const { getByTestId, states, value } = setupInAncestor(container, 'enter')
    await startEditing(getByTestId)

    await webkitPress(getByTestId('submit'), getByTestId('ancestor'))

    expect(states).toEqual(['edit', 'submit'])
    expect(value.value).toBe('Typed')
  })

  it('cancels the edit when Cancel is pressed inside a shadow root under the ancestor', async () => {
    const states: string[] = []
    const value = ref('Hello')
    // The focusable ancestor is in the light DOM, the editable in a shadow root below it.
    const ancestor = document.createElement('div')
    ancestor.tabIndex = -1
    const host = document.createElement('div')
    ancestor.append(host)
    document.body.append(ancestor)
    const mountPoint = document.createElement('div')
    host.attachShadow({ mode: 'open' }).append(mountPoint)
    const wrapper = mount(defineComponent({
      setup: () => () => h(EditableRoot, {
        'modelValue': value.value,
        'onUpdate:modelValue': (v: string) => value.value = v,
        'activationMode': 'none',
        'onUpdate:state': (state: string) => states.push(state),
      }, () => [
        h(EditableArea, () => [h(EditablePreview), h(EditableInput, { 'data-testid': 'input' })]),
        h(EditableEditTrigger, { 'data-testid': 'edit' }),
        h(EditableCancelTrigger, { 'data-testid': 'cancel' }),
      ]),
    }), { attachTo: mountPoint })
    const get = (id: string) => wrapper.find(`[data-testid="${id}"]`).element as HTMLElement

    try {
      get('edit').click()
      await vi.waitFor(() => expect(host.shadowRoot!.activeElement).toBe(get('input')))
      await fireEvent.update(get('input'), 'Typed')
      await webkitPress(get('cancel'), ancestor)

      expect(states).toEqual(['edit', 'cancel'])
      expect(value.value).toBe('Hello')
    }
    finally {
      wrapper.unmount()
      ancestor.remove()
    }
  })

  it('still submits on blur when a button of the app inside the editable is pressed', async () => {
    const { getByTestId, states } = setupInAncestor('container', 'blur', '<button data-testid="help">Help</button>')
    await startEditing(getByTestId)

    await webkitPress(getByTestId('help'), getByTestId('ancestor'))

    expect(states).toEqual(['edit', 'submit'])
  })

  it('still submits on blur when the ancestor gets focus without a press', async () => {
    const { getByTestId, states, value } = setupInAncestor('container', 'blur')
    await startEditing(getByTestId)

    getByTestId('ancestor').focus()

    await vi.waitFor(() => expect(states).toEqual(['edit', 'submit']))
    expect(value.value).toBe('Typed')
  })

  it('still submits on blur when focus moves elsewhere during a press', async () => {
    const { getByTestId, states } = setupInAncestor('container', 'blur')
    const outside = document.createElement('button')
    document.body.append(outside)
    await startEditing(getByTestId)

    try {
      await fireEvent.pointerDown(getByTestId('cancel'), { button: 0 })
      outside.focus()

      await vi.waitFor(() => expect(states).toEqual(['edit', 'submit']))
    }
    finally {
      await fireEvent.pointerCancel(getByTestId('cancel'))
      outside.remove()
    }
  })

  it.each([
    ['is cancelled', (cancel: HTMLElement) => fireEvent.pointerCancel(cancel)],
    // The pointer left the trigger: the `click` goes to an element around it.
    ['is released off the trigger', (_: HTMLElement, ancestor: HTMLElement) => ancestor.click()],
  ])('submits on blur when a press that held the focus move %s', async (_, end) => {
    const { getByTestId, states, value } = setupInAncestor('container', 'blur')
    await startEditing(getByTestId)
    const cancel = getByTestId('cancel')

    try {
      await fireEvent.pointerDown(cancel, { button: 0 })
      getByTestId('ancestor').focus()
      await nextTask()
      expect(states).toEqual(['edit'])

      await end(cancel, getByTestId('ancestor'))
      // Past the release, in the task after the press ends.
      await nextTask()

      expect(states).toEqual(['edit', 'submit'])
      expect(value.value).toBe('Typed')
    }
    finally {
      await fireEvent.pointerCancel(cancel)
    }
  })

  it('keeps editing when a press that held the focus move ends after the focus came back', async () => {
    const { getByTestId, states } = setupInAncestor('container', 'blur')
    await startEditing(getByTestId)
    const cancel = getByTestId('cancel')

    await fireEvent.pointerDown(cancel, { button: 0 })
    getByTestId('ancestor').focus()
    await nextTask()
    getByTestId('input').focus()
    await fireEvent.pointerCancel(cancel)
    await nextTask()

    expect(states).toEqual(['edit'])
  })

  it.each(['enter', 'blur'] as const)('keeps an edit open that a submit handler starts again (%s)', async (submitMode) => {
    let reopened = false
    const { getByTestId, states } = setupInAncestor('container', submitMode, '', (edit) => {
      // Once, e.g. for a value the app rejects.
      if (!reopened)
        edit()
      reopened = true
    })
    await startEditing(getByTestId)

    await webkitPress(getByTestId('submit'), getByTestId('ancestor'))

    expect(states).toEqual(['edit', 'submit', 'edit'])
  })
})

describe('focus restoration when ending an edit', () => {
  it('restores focus to EditableEditTrigger on Escape', async () => {
    const { edit, input } = setup({ editableProps: { defaultValue: 'Hello', submitMode: 'both', activationMode: 'none' } })

    edit.focus()
    await userEvent.keyboard(kbd.ENTER)
    await vi.waitFor(() => expect(input).toHaveFocus())

    await userEvent.keyboard(kbd.ESCAPE)
    await vi.waitFor(() => expect(edit).toHaveFocus())
  })

  it('restores focus to EditableEditTrigger on Enter submit', async () => {
    const { edit, input } = setup({ editableProps: { defaultValue: 'Hello', submitMode: 'both', activationMode: 'none' } })

    edit.focus()
    await userEvent.keyboard(kbd.ENTER)
    await vi.waitFor(() => expect(input).toHaveFocus())

    await userEvent.type(input, '!')
    await userEvent.keyboard(kbd.ENTER)
    await vi.waitFor(() => expect(edit).toHaveFocus())
  })

  it('restores focus to EditableEditTrigger when Cancel or Submit trigger is activated', async () => {
    const { edit, input, cancel, submit } = setup({ editableProps: { defaultValue: 'Hello', submitMode: 'both', activationMode: 'none' } })

    await userEvent.click(edit)
    await vi.waitFor(() => expect(input).toHaveFocus())
    await userEvent.click(cancel)
    await vi.waitFor(() => expect(edit).toHaveFocus())

    await userEvent.click(edit)
    await vi.waitFor(() => expect(input).toHaveFocus())
    await userEvent.click(submit)
    await vi.waitFor(() => expect(edit).toHaveFocus())
  })

  it('restores focus to EditablePreview when no EditableEditTrigger is mounted and activationMode is not focus', async () => {
    const { getByTestId } = render(defineComponent({
      components: { EditableRoot, EditableArea, EditablePreview, EditableInput },
      template: `
        <EditableRoot default-value="Hello" submit-mode="both" activation-mode="dblclick">
          <EditableArea>
            <EditablePreview data-testid="preview" />
            <EditableInput data-testid="input" />
          </EditableArea>
        </EditableRoot>
      `,
    }))
    const preview = getByTestId('preview')
    const input = getByTestId('input')

    await userEvent.dblClick(preview)
    await vi.waitFor(() => expect(input).toHaveFocus())

    await userEvent.keyboard(kbd.ESCAPE)
    await vi.waitFor(() => expect(preview).toHaveFocus())
  })

  it('does not re-enter edit mode on Escape when activationMode is focus and no EditableEditTrigger is mounted', async () => {
    const { getByTestId } = render(defineComponent({
      components: { EditableRoot, EditableArea, EditablePreview, EditableInput },
      template: `
        <EditableRoot default-value="Hello" submit-mode="both" activation-mode="focus">
          <EditableArea>
            <EditablePreview data-testid="preview" />
            <EditableInput data-testid="input" />
          </EditableArea>
        </EditableRoot>
      `,
    }))
    const preview = getByTestId('preview')
    const input = getByTestId('input')

    await userEvent.click(preview)
    await vi.waitFor(() => expect(input).toHaveFocus())

    await userEvent.keyboard(kbd.ESCAPE)
    await nextTick()
    await nextTick()

    expect(preview).toBeVisible()
    expect(input).not.toBeVisible()
  })

  it('does not steal focus when dismissed by focusing an outside element', async () => {
    const { getByTestId } = render(defineComponent({
      components: { EditableRoot, EditableArea, EditablePreview, EditableInput, EditableEditTrigger },
      template: `
        <div>
          <EditableRoot default-value="Hello" submit-mode="blur" activation-mode="none">
            <EditableArea>
              <EditablePreview />
              <EditableInput data-testid="input" />
            </EditableArea>
            <EditableEditTrigger data-testid="edit" />
          </EditableRoot>
          <button data-testid="outside">Outside</button>
        </div>
      `,
    }))

    await userEvent.click(getByTestId('edit'))
    await vi.waitFor(() => expect(getByTestId('input')).toHaveFocus())

    await userEvent.click(getByTestId('outside'))
    await nextTick()
    await nextTick()

    expect(getByTestId('outside')).toHaveFocus()
  })

  it('does not steal focus from the input when a submit handler immediately reopens edit mode', async () => {
    let reopened = false
    const rootRef = ref<{ edit: () => void }>()
    const { getByTestId } = render(defineComponent({
      components: { EditableRoot, EditableArea, EditablePreview, EditableInput, EditableEditTrigger },
      setup() {
        return {
          rootRef,
          onSubmit() {
            if (!reopened) {
              reopened = true
              rootRef.value?.edit()
            }
          },
        }
      },
      template: `
        <EditableRoot ref="rootRef" default-value="Hello" submit-mode="enter" activation-mode="none" @submit="onSubmit">
          <EditableArea>
            <EditablePreview />
            <EditableInput data-testid="input" />
          </EditableArea>
          <EditableEditTrigger data-testid="edit" />
        </EditableRoot>
      `,
    }))

    await userEvent.click(getByTestId('edit'))
    await vi.waitFor(() => expect(getByTestId('input')).toHaveFocus())

    await userEvent.keyboard(kbd.ENTER)
    await nextTick()
    await nextTick()

    expect(getByTestId('input')).toHaveFocus()
  })

  it('does not steal focus when a submit handler moves focus to another element', async () => {
    const nextRef = ref<HTMLButtonElement>()
    const { getByTestId } = render(defineComponent({
      components: { EditableRoot, EditableArea, EditablePreview, EditableInput, EditableEditTrigger },
      setup() {
        return {
          nextRef,
          onSubmit() {
            nextRef.value?.focus()
          },
        }
      },
      template: `
        <div>
          <EditableRoot default-value="Hello" submit-mode="enter" activation-mode="none" @submit="onSubmit">
            <EditableArea>
              <EditablePreview />
              <EditableInput data-testid="input" />
            </EditableArea>
            <EditableEditTrigger data-testid="edit" />
          </EditableRoot>
          <button ref="nextRef" data-testid="next">Next</button>
        </div>
      `,
    }))

    await userEvent.click(getByTestId('edit'))
    await vi.waitFor(() => expect(getByTestId('input')).toHaveFocus())

    await userEvent.keyboard(kbd.ENTER)
    await nextTick()
    await nextTick()

    expect(getByTestId('next')).toHaveFocus()
  })

  it('does not steal focus when an update:state handler moves focus to another element', async () => {
    const nextRef = ref<HTMLButtonElement>()
    const { getByTestId } = render(defineComponent({
      components: { EditableRoot, EditableArea, EditablePreview, EditableInput, EditableEditTrigger },
      setup() {
        return {
          nextRef,
          onUpdateState(state: 'edit' | 'submit' | 'cancel') {
            if (state === 'cancel')
              nextRef.value?.focus()
          },
        }
      },
      template: `
        <div>
          <EditableRoot default-value="Hello" submit-mode="enter" activation-mode="none" @update:state="onUpdateState">
            <EditableArea>
              <EditablePreview />
              <EditableInput data-testid="input" />
            </EditableArea>
            <EditableEditTrigger data-testid="edit" />
          </EditableRoot>
          <button ref="nextRef" data-testid="next">Next</button>
        </div>
      `,
    }))

    await userEvent.click(getByTestId('edit'))
    await vi.waitFor(() => expect(getByTestId('input')).toHaveFocus())

    await userEvent.keyboard(kbd.ESCAPE)
    await nextTick()
    await nextTick()

    expect(getByTestId('next')).toHaveFocus()
  })

  it.each(['cancel', 'submit'] as const)('restores focus to EditableEditTrigger when %s trigger is pressed in WebKit inside a focusable ancestor', async (triggerId) => {
    const nextTask = () => new Promise(resolve => setTimeout(resolve, 0))
    const { getByTestId } = render(defineComponent({
      components: { EditableRoot, EditableArea, EditablePreview, EditableInput, EditableEditTrigger, EditableCancelTrigger, EditableSubmitTrigger },
      template: `
        <div data-testid="ancestor" tabindex="-1">
          <EditableRoot default-value="Hello" submit-mode="blur" activation-mode="none">
            <EditableArea>
              <EditablePreview />
              <EditableInput data-testid="input" />
            </EditableArea>
            <EditableEditTrigger data-testid="edit" />
            <EditableSubmitTrigger data-testid="submit" />
            <EditableCancelTrigger data-testid="cancel" />
          </EditableRoot>
        </div>
      `,
    }))

    await userEvent.click(getByTestId('edit'))
    await vi.waitFor(() => expect(getByTestId('input')).toHaveFocus())

    const trigger = getByTestId(triggerId)
    await fireEvent.pointerDown(trigger, { button: 0 })
    getByTestId('ancestor').focus()
    await nextTask()
    await fireEvent.pointerUp(trigger, { button: 0 })
    trigger.click()
    await nextTask()

    await vi.waitFor(() => expect(getByTestId('edit')).toHaveFocus())
  })

  it.each(['cancel', 'submit'] as const)('restores focus to EditablePreview when %s trigger is pressed in WebKit and focus falls to body', async (triggerId) => {
    const nextTask = () => new Promise(resolve => setTimeout(resolve, 0))
    const { getByTestId } = render(defineComponent({
      components: { EditableRoot, EditableArea, EditablePreview, EditableInput, EditableCancelTrigger, EditableSubmitTrigger },
      template: `
        <EditableRoot default-value="Hello" submit-mode="enter" activation-mode="dblclick">
          <EditableArea>
            <EditablePreview data-testid="preview" />
            <EditableInput data-testid="input" />
          </EditableArea>
          <EditableSubmitTrigger data-testid="submit" />
          <EditableCancelTrigger data-testid="cancel" />
        </EditableRoot>
      `,
    }))

    await userEvent.dblClick(getByTestId('preview'))
    await vi.waitFor(() => expect(getByTestId('input')).toHaveFocus())

    const trigger = getByTestId(triggerId)
    await fireEvent.pointerDown(trigger, { button: 0 })
    ;(getByTestId('input') as HTMLInputElement).blur()
    await nextTask()
    await fireEvent.pointerUp(trigger, { button: 0 })
    trigger.click()
    await nextTask()

    await vi.waitFor(() => expect(getByTestId('preview')).toHaveFocus())
  })
})
