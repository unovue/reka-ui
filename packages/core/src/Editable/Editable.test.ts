import type { EditableRootProps } from './EditableRoot.vue'
import userEvent from '@testing-library/user-event'
import { fireEvent, render } from '@testing-library/vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { defineComponent, h, nextTick, ref } from 'vue'
import { DialogContent, DialogPortal, DialogRoot, DialogTitle } from '@/Dialog'
import { isTriggerPressInFlight, trackTriggerPress } from '@/DismissableLayer/utils'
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

  function setupInAncestor(container: keyof typeof containers, initialSubmitMode: EditableRootProps['submitMode']) {
    const states: string[] = []
    const submitMode = ref(initialSubmitMode)
    const value = ref('Hello')
    const root = ref<{ edit: () => void, cancel: () => void }>()
    const Ancestor = defineComponent({
      components: { DialogRoot, DialogPortal, DialogContent, DialogTitle },
      template: containers[container],
    })
    const returned = render(defineComponent({
      components: { Ancestor, EditableRoot, EditableArea, EditablePreview, EditableInput, EditableEditTrigger, EditableCancelTrigger, EditableSubmitTrigger },
      setup: () => ({ states, value, submitMode, root }),
      template: `
        <Ancestor>
          <EditableRoot ref="root" v-model="value" :submit-mode="submitMode" activation-mode="none" @update:state="state => states.push(state)">
            <EditableArea>
              <EditablePreview />
              <EditableInput data-testid="input" />
            </EditableArea>
            <EditableEditTrigger data-testid="edit" />
            <EditableSubmitTrigger data-testid="submit" />
            <EditableCancelTrigger data-testid="cancel" />
          </EditableRoot>
        </Ancestor>
      `,
    }))
    return { ...returned, states, value, root, submitMode }
  }

  async function startEditing(getByTestId: (id: string) => HTMLElement) {
    await nextTick()
    getByTestId('edit').click()
    await vi.waitFor(() => expect(getByTestId('input')).toHaveFocus())
    await fireEvent.update(getByTestId('input'), 'Typed')
  }

  async function webkitPress(button: HTMLElement, ancestor: HTMLElement) {
    await fireEvent.pointerDown(button, { button: 0 })
    ancestor.focus()
    // Past the two ticks `useFocusOutside` waits before it reports the focus move.
    await new Promise(resolve => setTimeout(resolve, 0))
    await fireEvent.pointerUp(button, { button: 0 })
    button.click()
    await nextTick()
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
    const states: string[] = []
    const { getByTestId } = render(defineComponent({
      components: { EditableRoot, EditableArea, EditablePreview, EditableInput, EditableEditTrigger },
      setup: () => ({ states }),
      template: `
        <div data-testid="ancestor" tabindex="-1">
          <EditableRoot default-value="Hello" activation-mode="none" @update:state="state => states.push(state)">
            <EditableArea>
              <EditablePreview />
              <EditableInput data-testid="input" />
            </EditableArea>
            <EditableEditTrigger data-testid="edit" />
            <button data-testid="help">Help</button>
          </EditableRoot>
        </div>
      `,
    }))
    await startEditing(getByTestId)

    await webkitPress(getByTestId('help'), getByTestId('ancestor'))

    expect(states).toEqual(['edit', 'submit'])
  })

  it('still submits on blur when focus moves to a sibling in the same shadow root during a press', async () => {
    const states: string[] = []
    const host = document.createElement('div')
    document.body.append(host)
    const shadowRoot = host.attachShadow({ mode: 'open' })
    const mountPoint = document.createElement('div')
    const sibling = document.createElement('button')
    shadowRoot.append(mountPoint, sibling)
    const wrapper = mount(defineComponent({
      setup: () => () => h(EditableRoot, {
        'defaultValue': 'Hello',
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
      await vi.waitFor(() => expect(shadowRoot.activeElement).toBe(get('input')))

      // Safari focuses nothing when the pressed trigger has no focusable ancestor, then app code moves
      // the focus to a sibling. The document sees that focus on the shadow host. (A move straight from
      // the input to the sibling, inside one shadow tree, does not reach the document at all.)
      await fireEvent.pointerDown(get('cancel'), { button: 0 })
      get('input').blur()
      sibling.focus()

      await vi.waitFor(() => expect(states).toEqual(['edit', 'submit']))
    }
    finally {
      await fireEvent.pointerCancel(get('cancel'))
      wrapper.unmount()
      host.remove()
    }
  })

  it('still submits on blur when focus moves to a sibling in an outer shadow root during a press', async () => {
    const states: string[] = []
    // The editable is in an inner shadow root, the sibling in the outer one around it.
    const outerHost = document.createElement('div')
    document.body.append(outerHost)
    const outerRoot = outerHost.attachShadow({ mode: 'open' })
    const innerHost = document.createElement('div')
    const sibling = document.createElement('button')
    outerRoot.append(innerHost, sibling)
    const mountPoint = document.createElement('div')
    innerHost.attachShadow({ mode: 'open' }).append(mountPoint)
    const wrapper = mount(defineComponent({
      setup: () => () => h(EditableRoot, {
        'defaultValue': 'Hello',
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
      await vi.waitFor(() => expect(innerHost.shadowRoot!.activeElement).toBe(get('input')))

      // The document sees that focus on the outer shadow host, an ancestor of the editable.
      await fireEvent.pointerDown(get('cancel'), { button: 0 })
      get('input').blur()
      sibling.focus()

      await vi.waitFor(() => expect(states).toEqual(['edit', 'submit']))
    }
    finally {
      await fireEvent.pointerCancel(get('cancel'))
      wrapper.unmount()
      outerHost.remove()
    }
  })

  it('still submits on blur when the ancestor gets focus without a press', async () => {
    const { getByTestId, states, value } = setupInAncestor('container', 'blur')
    await startEditing(getByTestId)

    getByTestId('ancestor').focus()
    await vi.waitFor(() => expect(states).toEqual(['edit', 'submit']))
    expect(value.value).toBe('Typed')
  })

  it('still submits on blur when a press inside the editable is followed by focus elsewhere', async () => {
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
      // End the press, which never got its `click`.
      await fireEvent.pointerCancel(getByTestId('cancel'))
      outside.remove()
    }
  })

  it('still submits on blur when focus moves elsewhere and then to the ancestor during a press', async () => {
    const { getByTestId, states, value } = setupInAncestor('container', 'blur')
    const outside = document.createElement('button')
    document.body.append(outside)
    await startEditing(getByTestId)

    try {
      // Both focus moves are reported after the second one: the first must still count as leaving.
      await fireEvent.pointerDown(getByTestId('cancel'), { button: 0 })
      outside.focus()
      getByTestId('ancestor').focus()

      await vi.waitFor(() => expect(states).toEqual(['edit', 'submit']))
      expect(value.value).toBe('Typed')
    }
    finally {
      await fireEvent.pointerCancel(getByTestId('cancel'))
      outside.remove()
    }
  })

  // A press that moves the focus to the ancestor and then ends without its trigger's `click`. `check`
  // runs once the press is released, before the `pointercancel` that cleans up: that one would release
  // a press the tested `end` failed to.
  async function heldPress(getByTestId: (id: string) => HTMLElement, { beforeEnd, end, check }: {
    beforeEnd?: () => unknown
    end: () => unknown
    check: () => unknown
  }) {
    try {
      await fireEvent.pointerDown(getByTestId('cancel'), { button: 0 })
      getByTestId('ancestor').focus()
      await new Promise(resolve => setTimeout(resolve, 0))
      await beforeEnd?.()
      await end()
      // Past the release, in the task after the press ends, and the settling, in the task after that.
      await new Promise(resolve => setTimeout(resolve, 0))
      await new Promise(resolve => setTimeout(resolve, 0))
      await check()
    }
    finally {
      await fireEvent.pointerCancel(getByTestId('cancel'))
    }
  }

  it.each([
    ['is cancelled', (getByTestId: (id: string) => HTMLElement) => fireEvent.pointerCancel(getByTestId('cancel'))],
    // The pointer left the trigger: the `click` goes to an element around it.
    ['is released off the trigger', (getByTestId: (id: string) => HTMLElement) => getByTestId('ancestor').click()],
  ])('submits on blur when a trigger press held back the focus move and %s', async (_, end) => {
    const { getByTestId, states, value } = setupInAncestor('container', 'blur')
    await startEditing(getByTestId)

    await heldPress(getByTestId, {
      beforeEnd: () => expect(states).toEqual(['edit']),
      end: () => end(getByTestId),
      check: () => {
        expect(states).toEqual(['edit', 'submit'])
        expect(value.value).toBe('Typed')
      },
    })
  })

  it('keeps editing when a trigger press ends without a click and focus is back in the editable', async () => {
    const { getByTestId, states } = setupInAncestor('container', 'blur')
    await startEditing(getByTestId)

    await heldPress(getByTestId, {
      beforeEnd: () => getByTestId('input').focus(),
      end: () => fireEvent.pointerCancel(getByTestId('cancel')),
      check: () => expect(states).toEqual(['edit']),
    })
  })

  it('keeps editing when a trigger press ends without a click and focus is in a later layer', async () => {
    const { getByTestId, states } = setupInAncestor('container', 'blur')
    await startEditing(getByTestId)
    const layer = document.createElement('div')
    layer.setAttribute('data-dismissable-layer', '')
    const layerButton = document.createElement('button')
    layer.append(layerButton)
    document.body.append(layer)

    try {
      await heldPress(getByTestId, {
        beforeEnd: () => layerButton.focus(),
        end: () => fireEvent.pointerCancel(getByTestId('cancel')),
        check: () => expect(states).toEqual(['edit']),
      })
    }
    finally {
      layer.remove()
    }
  })

  it('does not settle an earlier edit\'s held focus move on an edit started during the press', async () => {
    const { getByTestId, states, root } = setupInAncestor('container', 'blur')
    await startEditing(getByTestId)

    await heldPress(getByTestId, {
      beforeEnd: () => {
        root.value!.cancel()
        root.value!.edit()
      },
      end: () => fireEvent.pointerCancel(getByTestId('cancel')),
      check: () => expect(states).toEqual(['edit', 'cancel', 'edit']),
    })
  })

  it('keeps editing when a held trigger press is ended by a press back into the input', async () => {
    const { getByTestId, states } = setupInAncestor('container', 'blur')
    await startEditing(getByTestId)

    await heldPress(getByTestId, {
      end: async () => {
        await fireEvent.pointerDown(getByTestId('input'), { button: 0 })
        getByTestId('input').focus()
      },
      check: () => expect(states).toEqual(['edit']),
    })
  })

  it.each([
    ['cancels the edit when a press on Cancel ends a held press and then clicks', (cancel: HTMLElement) => cancel.click(), ['edit', 'cancel'], 'Hello'],
    ['still submits on blur when a press on Cancel ends a held press and also ends without a click', (cancel: HTMLElement) => fireEvent.pointerCancel(cancel), ['edit', 'submit'], 'Typed'],
  ] as const)('%s', async (_, end, expectedStates, expectedValue) => {
    const { getByTestId, states, value } = setupInAncestor('container', 'blur')
    await startEditing(getByTestId)
    const cancel = getByTestId('cancel')

    await heldPress(getByTestId, {
      // In WebKit the focus stays on the ancestor: the press takes over the held focus move.
      end: () => fireEvent.pointerDown(cancel, { button: 0 }),
      check: async () => {
        expect(states).toEqual(['edit'])

        await end(cancel)
        await new Promise(resolve => setTimeout(resolve, 0))
        await new Promise(resolve => setTimeout(resolve, 0))
        expect(states).toEqual(expectedStates)
        expect(value.value).toBe(expectedValue)
      },
    })
  })

  it('does not submit a new value that replaced the draft during a held trigger press', async () => {
    const { getByTestId, states, value } = setupInAncestor('container', 'blur')
    await startEditing(getByTestId)

    await heldPress(getByTestId, {
      beforeEnd: async () => {
        value.value = 'Replaced'
        await nextTick()
      },
      end: () => fireEvent.pointerCancel(getByTestId('cancel')),
      check: () => {
        expect(states).toEqual(['edit'])
        expect(value.value).toBe('Replaced')
      },
    })
  })

  it.each([
    ['submits', 'blur', 'enter', ['edit', 'submit'], 'Typed'],
    ['cancels', 'enter', 'blur', ['edit', 'cancel'], 'Hello'],
  ] as const)('%s a held focus move as the submit mode set when it was held (%s, then %s)', async (_, heldMode, laterMode, expectedStates, expectedValue) => {
    const { getByTestId, states, value, submitMode } = setupInAncestor('container', heldMode)
    await startEditing(getByTestId)

    await heldPress(getByTestId, {
      beforeEnd: async () => {
        submitMode.value = laterMode
        await nextTick()
      },
      end: () => fireEvent.pointerCancel(getByTestId('cancel')),
      check: () => {
        expect(states).toEqual(expectedStates)
        expect(value.value).toBe(expectedValue)
      },
    })
  })

  it('cancels the edit when a click elsewhere comes before the held Cancel press\'s own click', async () => {
    const { getByTestId, states, value } = setupInAncestor('container', 'blur')
    await startEditing(getByTestId)
    const elsewhere = document.createElement('button')
    document.body.append(elsewhere)

    try {
      await heldPress(getByTestId, {
        end: () => elsewhere.click(),
        check: async () => {
          expect(states).toEqual(['edit'])

          getByTestId('cancel').click()
          await new Promise(resolve => setTimeout(resolve, 0))
          expect(states).toEqual(['edit', 'cancel'])
          expect(value.value).toBe('Hello')
        },
      })
    }
    finally {
      elsewhere.remove()
    }
  })

  it('judges a focus move after the focus came back during a held press anew', async () => {
    const { getByTestId, states, value, submitMode } = setupInAncestor('container', 'blur')
    await startEditing(getByTestId)

    await heldPress(getByTestId, {
      beforeEnd: async () => {
        // Back in the input, then out to the ancestor again with another submit mode.
        getByTestId('input').focus()
        await fireEvent.update(getByTestId('input'), 'Later')
        submitMode.value = 'enter'
        await nextTick()
        getByTestId('ancestor').focus()
        await new Promise(resolve => setTimeout(resolve, 0))
      },
      end: () => fireEvent.pointerCancel(getByTestId('cancel')),
      check: () => {
        expect(states).toEqual(['edit', 'cancel'])
        expect(value.value).toBe('Hello')
      },
    })
  })

  it('ends the edit on a press outside as the submit mode set when the focus move was held', async () => {
    const { getByTestId, states, value, submitMode } = setupInAncestor('container', 'enter')
    await startEditing(getByTestId)
    const outside = document.createElement('div')
    document.body.append(outside)

    try {
      await heldPress(getByTestId, {
        beforeEnd: async () => {
          submitMode.value = 'blur'
          await nextTick()
        },
        end: () => fireEvent.pointerDown(outside, { button: 0, pointerType: 'mouse' }),
        check: () => {
          expect(states).toEqual(['edit', 'cancel'])
          expect(value.value).toBe('Hello')
        },
      })
    }
    finally {
      outside.remove()
    }
  })

  it('cancels the edit when a second finger also presses Cancel and is cancelled', async () => {
    const { getByTestId, states, value } = setupInAncestor('container', 'blur')
    await startEditing(getByTestId)
    const cancel = getByTestId('cancel')

    await heldPress(getByTestId, {
      end: async () => {
        await fireEvent.pointerDown(cancel, { button: 0, pointerId: 2, isPrimary: false })
        await fireEvent.pointerCancel(cancel, { pointerId: 2 })
      },
      check: async () => {
        expect(states).toEqual(['edit'])

        cancel.click()
        await new Promise(resolve => setTimeout(resolve, 0))
        expect(states).toEqual(['edit', 'cancel'])
        expect(value.value).toBe('Hello')
      },
    })
  })

  // Only its `click`: its press is outside the editable, and ends the edit as any press outside does.
  it.each(['dialog', 'container'] as const)('cancels the edit when another pointer\'s click reaches the ancestor while Cancel is held (%s)', async (container) => {
    const { getByTestId, states, value } = setupInAncestor(container, 'blur')
    await startEditing(getByTestId)
    const cancel = getByTestId('cancel')
    const ancestor = getByTestId('ancestor')

    try {
      await fireEvent.pointerDown(cancel, { button: 0, pointerId: 1, isPrimary: true })
      ancestor.focus()
      await fireEvent(ancestor, new PointerEvent('click', { bubbles: true, pointerId: 2 }))
      await new Promise(resolve => setTimeout(resolve, 0))
      await new Promise(resolve => setTimeout(resolve, 0))
      expect(states).toEqual(['edit'])

      await fireEvent(cancel, new PointerEvent('click', { bubbles: true, pointerId: 1 }))
      await new Promise(resolve => setTimeout(resolve, 0))
      expect(states).toEqual(['edit', 'cancel'])
      expect(value.value).toBe('Hello')
    }
    finally {
      await fireEvent.pointerCancel(cancel, { pointerId: 1 })
    }
  })

  // E.g. a menu trigger the editable's trigger renders `asChild`: both track the same press.
  it.each([
    ['cancels the edit when Cancel', 'cancel', 'blur', ['edit', 'cancel'], 'Hello'],
    ['submits the edit once when Submit', 'submit', 'enter', ['edit', 'submit'], 'Typed'],
  ] as const)('%s is pressed and another component tracks the same press', async (_, trigger, submitMode, expectedStates, expectedValue) => {
    const { getByTestId, states, value } = setupInAncestor('container', submitMode)
    await startEditing(getByTestId)
    getByTestId(trigger).addEventListener('pointerdown', event => trackTriggerPress(event))

    await webkitPress(getByTestId(trigger), getByTestId('ancestor'))

    expect(states).toEqual(expectedStates)
    expect(value.value).toBe(expectedValue)
  })

  it('leaves the shared press record to a menu trigger inside its trigger', async () => {
    const { getByTestId } = setupInAncestor('container', 'blur')
    await startEditing(getByTestId)
    const menuTrigger = document.createElement('span')
    menuTrigger.addEventListener('pointerdown', event => trackTriggerPress(event))
    getByTestId('cancel').append(menuTrigger)

    try {
      await fireEvent.pointerDown(menuTrigger, { button: 0 })

      expect(isTriggerPressInFlight(menuTrigger)).toBe(true)
    }
    finally {
      await fireEvent.pointerCancel(menuTrigger)
    }
  })
})
