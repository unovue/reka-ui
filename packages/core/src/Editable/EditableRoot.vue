<script lang="ts">
import type { Ref, ShallowRef } from 'vue'
import type { EditableChangeReason } from './useEditable'
import type { FieldControlBinding } from '@/Field/useFieldBinding'
import type { PrimitiveProps } from '@/Primitive'
import type { BaseChangeReason, ChangeEventDetails, Translate } from '@/shared'
import type { Direction, FormFieldProps } from '@/shared/types'
import { createRekaContext, mergeExpose, useDirection, useFormControl, useForwardElement } from '@/shared'

export type ActivationMode = 'focus' | 'dblclick' | 'none'
export type SubmitMode = 'blur' | 'enter' | 'none' | 'both'
export type EditableState = 'edit' | 'submit' | 'cancel'

export type EditableRootContext = {
  id: Ref<string | undefined>
  /** The root's `form` prop: the `id` of the form its visible input belongs to as well. */
  form?: Readonly<Ref<string | undefined>>
  name: Ref<string | undefined>
  maxLength: Ref<number | undefined>
  disabled: Ref<boolean>
  /** Read-only: commit a value through `submit()`. */
  modelValue: Readonly<Ref<string | null | undefined>>
  inputValue: Ref<string | null | undefined>
  placeholder: Ref<{ edit: string, preview: string }>
  isEditing: Ref<boolean>
  submitMode: Ref<SubmitMode>
  activationMode: Ref<ActivationMode>
  selectOnFocus: Ref<boolean>
  edit: () => void
  cancel: () => void
  /** Commits the draft. Returns `false` when `beforeUpdate:modelValue` cancelled it (edit mode stays on). */
  submit: (reason?: EditableChangeReason | BaseChangeReason, event?: Event) => boolean
  inputRef: Ref<HTMLInputElement | undefined>
  startWithEditMode: Ref<boolean>
  isEmpty: Ref<boolean>
  readonly: Ref<boolean>
  autoResize: Ref<boolean>
  /**
   * What takes the focus once an edit ends, set by the parts. Not reactive: it is only read at that
   * moment.
   *
   * @internal
   */
  focusTargets: {
    editTrigger?: Readonly<Ref<HTMLElement | undefined>>
    preview?: Readonly<Ref<HTMLElement | undefined>>
    /** Set while the preview gets the focus back, which must not start a new edit. */
    isRestoring?: boolean
    /** Drops a return of the focus that has not happened yet, and the listeners of one that has. */
    cancel?: () => void
  }
  /** The nearest `ConfigProvider`'s translate function, for the built-in labels. */
  t: Translate
}

export interface EditableRootProps extends PrimitiveProps, FormFieldProps {
  /** The default value of the editable field */
  defaultValue?: string
  /** The value of the editable field */
  modelValue?: string | null
  /** The placeholder for the editable field */
  placeholder?: string | { edit: string, preview: string }
  /** The reading direction of the calendar when applicable. <br> If omitted, inherits globally from `ConfigProvider` or assumes LTR (left-to-right) reading mode. */
  dir?: Direction
  /** Whether the editable field is disabled */
  disabled?: boolean
  /** Whether the editable field is read-only */
  readonly?: boolean
  /** The activation event of the editable field */
  activationMode?: ActivationMode
  /** Whether to select the text in the input when it is focused. */
  selectOnFocus?: boolean
  /** The submit event of the editable field */
  submitMode?: SubmitMode
  /** Whether to start with the edit mode active */
  startWithEditMode?: boolean
  /** The maximum number of characters allowed */
  maxLength?: number
  /** Whether the editable field should auto resize */
  autoResize?: boolean
  /** The id of the field */
  id?: string
}

export type EditableRootEmits = {
  /** Event handler called before a submitted value is committed; `details.cancel()` vetoes it and keeps edit mode on. */
  'beforeUpdate:modelValue': [value: string, details: ChangeEventDetails<EditableChangeReason>]
  /** Event handler called whenever the model value changes */
  'update:modelValue': [value: string, details: ChangeEventDetails<EditableChangeReason>]
  /** Event handler called when a value is submitted */
  'submit': [value: string | null | undefined]
  /** Event handler called when the editable field changes state */
  'update:state': [state: EditableState]
}

export const [injectEditableRootContext, provideEditableRootContext]
  = createRekaContext<EditableRootContext>('EditableRoot')

/** @internal The root's Field binding, for the parts. Only provided inside a `FieldRoot`. */
export interface EditableFieldControl {
  binding: FieldControlBinding
  /** Set by `EditablePreview`: focused (rather than the hidden input) while previewing. */
  preview: ShallowRef<HTMLElement | undefined>
}

/** @internal */
export const [injectEditableFieldControl, provideEditableFieldControl]
  = createRekaContext<EditableFieldControl | null>('EditableRoot', 'EditableFieldControl')
</script>

<script setup lang="ts">
import { mergeProps, ref, shallowRef, toRef, watch } from 'vue'
import { useFocusOutside, usePointerDownOutside } from '@/DismissableLayer'
import { isTriggerPressInFlight, startTriggerPress } from '@/DismissableLayer/utils'
import { createPendingFieldInput } from '@/Field/pendingFieldInput'
import { useFieldBinding } from '@/Field/useFieldBinding'
import { useFieldFocusWithin } from '@/Field/useFieldFocusWithin'
import { Primitive } from '@/Primitive'
import { formResetBinder } from '@/shared/formReset'
import { resetControllableState } from '@/shared/useControllableState'
import { VisuallyHidden, VisuallyHiddenInput } from '@/VisuallyHidden'
import { returnFocus } from './returnFocus'
import { useEditable } from './useEditable'

defineOptions({
  inheritAttrs: false,
})

const props = withDefaults(defineProps<EditableRootProps>(), {
  as: 'div',
  disabled: false,
  submitMode: 'blur',
  activationMode: 'focus',
  selectOnFocus: false,
  placeholder: 'Enter text...',
  autoResize: false,
  required: false,
})

const emits = defineEmits<EditableRootEmits>()
defineSlots<{
  default?: (props: {
    /** Whether the editable field is in edit mode */
    isEditing: boolean
    /** The value of the editable field */
    modelValue: typeof modelValue.value
    /** Whether the editable field is empty */
    isEmpty: boolean
    /** Function to submit the value of the editable. Bound as a listener (`@click="submit"`), the change reports `'submit-press'`. */
    submit: (event?: Event) => void
    /** Function to cancel the value of the editable */
    cancel: () => void
    /** Function to set the editable in edit mode */
    edit: () => void
  }) => any
}>()

// `dir` resolution (ConfigProvider-aware) stays in the shell.
const dir = useDirection(() => props.dir)
const { forwardRef, currentElement, expose } = useForwardElement()
const isFormControl = useFormControl(currentElement, props)

// Optional Field participation: `null` outside a `FieldRoot`, so every binding
// below is inert without a Field. The editable input is hidden while
// previewing, so a label can't point at it: as with the date fields, a hidden
// native input takes the field's id and forwards focus (to the preview, or to
// the input while editing). The input carries the label, description and
// invalid state; the field is touched when focus leaves the whole editable.
// The value collected is the submitted string, not the draft.
const nativeInput = ref<InstanceType<typeof VisuallyHidden>>()
// Created only inside a Field, so a standalone editable doesn't allocate it.
let previewElement: EditableFieldControl['preview'] | undefined
const field = useFieldBinding({
  id: () => props.id,
  element: () => (isEditing.value ? context.inputRef.value : previewElement?.value) ?? context.inputRef.value,
  getValue: () => modelValue.value,
  validityElement: () => nativeInput.value?.$el as HTMLInputElement | undefined,
})
if (field)
  previewElement = shallowRef()
const resolvedName = field ? () => field.name(props.name) : () => props.name
const resolvedDisabled = field ? () => field.disabled(props.disabled) : () => props.disabled

const { modelValue, isEditing, isEmpty, edit, cancel, submit, dismiss, root, context, isControlled } = useEditable({
  modelValue: () => props.modelValue,
  defaultValue: () => props.defaultValue,
  placeholder: () => props.placeholder,
  dir,
  disabled: resolvedDisabled,
  readonly: () => props.readonly,
  activationMode: () => props.activationMode,
  selectOnFocus: () => props.selectOnFocus,
  submitMode: () => props.submitMode,
  startWithEditMode: () => props.startWithEditMode,
  maxLength: () => props.maxLength,
  autoResize: () => props.autoResize,
  id: () => field ? field.id() : props.id,
  name: resolvedName,
  emit: emits,
  onEditEnd: event => currentElement.value && returnFocus(context, currentElement.value as HTMLElement, event),
  // A submit by the user (a part, Enter, a dismiss, a slot `submit` bound to
  // a click) is input; a programmatic one (`submit()` from a ref) and a
  // parent-driven change are reported through the watcher below as `filled`.
  onUpdate: field
    ? (value, details) => pendingInput!.record(value, details)
    : undefined,
})

// The value of a user's submit, reported once the hidden input has rendered it.
const pendingInput = field ? createPendingFieldInput<string | null | undefined>() : undefined
// Touched once focus leaves the whole editable, not when it moves from the
// preview to the input. A blur can submit the draft (`submitMode`), through a
// focus-outside check that settles a couple of ticks later, so the blur is
// reported after that: on-blur validation then reads the submitted value.
let blurTimer: ReturnType<typeof setTimeout> | undefined
const focusWithin = useFieldFocusWithin(field && {
  ...field,
  onBlur: () => {
    blurTimer = setTimeout(() => {
      if (!focusWithin!.isFocusWithin())
        field.onBlur()
    })
  },
}, currentElement as Ref<HTMLElement | undefined>)

if (field) {
  provideEditableFieldControl({ binding: field, preview: previewElement! })
  watch(modelValue, (value) => {
    const pending = pendingInput!.take()
    if (pending && Object.is(pending.value, value))
      field.input(value)
    else
      field.sync(value)
  }, { flush: 'post' })
}

function focusControl() {
  (isEditing.value ? context.inputRef.value : previewElement?.value)?.focus()
}

// The Field's state attributes go first, so the root's own and the consumer's win.
function getRootAttrs(attrs: Record<string, unknown>) {
  if (!field)
    return mergeProps(root.attrs.value, attrs)
  return mergeProps(
    field.dataAttributes(),
    root.attrs.value,
    attrs,
    { onFocusin: focusWithin!.onFocusin, onFocusout: focusWithin!.onFocusout },
  )
}

// Outside detection is DOM-bound (DismissableLayer utilities), so it stays in the shell.
const pointerDownOutside = usePointerDownOutside(event => dismiss('outside-press', event), currentElement, isEditing)

// WebKit does not focus a pressed button but its focusable ancestor (#3360): pressing the cancel or
// submit trigger inside e.g. a dialog focuses the dialog. That focus move is held back while the
// trigger is pressed, so the trigger's own `click` ends the edit, not the focus leaving it.
let isTriggerPressed = false
let heldDismiss: Parameters<typeof dismiss>[1]

// `sync`: a `submit` handler can start the next edit in the same tick. A focus move held back
// by a trigger press belongs to the edit before that one.
watch(isEditing, (editing) => {
  if (editing)
    heldDismiss = undefined
}, { flush: 'sync' })

// A submit the user asks for answers the press: a focus move held back for it is dropped, so that
// a vetoed submit leaves the editor open.
const submitContext = context.submit
context.submit = (reason, event) => {
  heldDismiss = undefined
  return submitContext(reason, event)
}

// Handled on the root, so that the triggers carry no listener of their own.
function onTriggerPointerDown(event: PointerEvent) {
  const path = event.composedPath().filter((target): target is Element => target instanceof Element)
  const trigger = path.find(element => element.hasAttribute('data-editable-press-trigger'))
  // A trigger of a nested editable is that editable's to handle.
  if (!trigger || path.find(element => element.hasAttribute('data-editable-root')) !== currentElement.value)
    return
  startTriggerPress(trigger, event, () => {
    isTriggerPressed = false
    // The press ended without its `click` ending the edit (e.g. the pointer left the trigger):
    // settle the focus move it held back, unless the focus came back.
    const rootElement = currentElement.value
    if (heldDismiss && rootElement && !rootElement.contains((rootElement.getRootNode() as Document | ShadowRoot).activeElement))
      dismiss('focus-outside', heldDismiss)
    heldDismiss = undefined
  })
  // Not tracked for a press other than the primary one.
  isTriggerPressed = isTriggerPressInFlight(trigger)
}

function onPointerDownCapture(event: PointerEvent) {
  pointerDownOutside.onPointerDownCapture()
  onTriggerPointerDown(event)
}

// Whether `ancestor` contains `node`, across shadow roots.
function isComposedAncestor(ancestor: Node, node: Node) {
  for (let current: Node | null = node; current; current = current.parentNode ?? (current as ShadowRoot).host ?? null) {
    if (current === ancestor)
      return true
  }
  return false
}

useFocusOutside((event) => {
  const focused = event.detail.originalEvent.target as Node
  if (isTriggerPressed && currentElement.value && isComposedAncestor(focused, currentElement.value))
    heldDismiss = event
  else
    dismiss('focus-outside', event)
}, currentElement, isEditing)

// Takes only an event, never a reason: called bare (a template ref) it reports
// `'imperative-action'`; bound as a listener (`@click="submit"` in the slot) it
// receives the user's event and reports `'submit-press'`.
function submitImperative(event?: Event) {
  if (event instanceof Event)
    submit('submit-press', event)
  else
    submit()
}

defineExpose(mergeExpose(expose, {
  /** Function to submit the value of the editable */
  submit: submitImperative,
  /** Function to cancel the value of the editable */
  cancel,
  /** Function to set the editable in edit mode */
  edit,
}))

// The visible input belongs to the same form: Enter in it submits that one.
context.form = toRef(() => props.form)
provideEditableRootContext(context)

// A native reset of the owning form puts the value back to `defaultValue`,
// and a draft being edited back to the value.
function onFormReset(event: Event) {
  // The press on a reset button takes the focus: its blur must not mark the reset field as touched.
  clearTimeout(blurTimer)
  // A focus move held back by a trigger press belongs to the draft that the reset replaces.
  if (!event.defaultPrevented)
    heldDismiss = undefined
  resetControllableState(isControlled, event)
  context.inputValue.value = modelValue.value
}

const bindFormReset = formResetBinder(onFormReset, false, props)
</script>

<template>
  <Primitive
    v-bind="getRootAttrs($attrs)"
    :ref="forwardRef"
    :as="as"
    :as-child="asChild"
    data-dismissable-layer
    data-editable-root
    @vue:mounted="bindFormReset"
    @pointerdown.capture="onPointerDownCapture"
  >
    <slot
      :model-value="modelValue"
      :is-editing="isEditing"
      :is-empty="isEmpty"
      :submit="submitImperative"
      :cancel="cancel"
      :edit="edit"
    />

    <VisuallyHidden
      v-if="field"
      :id="field.id()"
      ref="nativeInput"
      as="input"
      feature="focusable"
      aria-hidden="true"
      tabindex="-1"
      :value="modelValue ?? ''"
      :name="resolvedName()"
      :form="form || undefined"
      :disabled="resolvedDisabled()"
      :required="field ? field.required(required) : required"
      @focus="focusControl"
    />
    <VisuallyHiddenInput
      v-else-if="name && isFormControl"
      type="text"
      :value="modelValue"
      :name="name"
      :form="form || undefined"
      :disabled="disabled"
      :required="required"
    />
  </Primitive>
</template>
