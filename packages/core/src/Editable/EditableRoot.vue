<script lang="ts">
import type { Ref } from 'vue'
import type { PrimitiveProps } from '@/Primitive'
import type { Direction, FormFieldProps } from '@/shared/types'
import { useFocusOutside, usePointerDownOutside } from '@/DismissableLayer'
import { createRekaContext, useDirection, useFormControl } from '@/shared'

type ActivationMode = 'focus' | 'dblclick' | 'none'
type SubmitMode = 'blur' | 'enter' | 'none' | 'both'

type EditableRootContext = {
  id: Ref<string | undefined>
  name: Ref<string | undefined>
  maxLength: Ref<number | undefined>
  disabled: Ref<boolean>
  modelValue: Ref<string | null | undefined>
  inputValue: Ref<string | null | undefined>
  placeholder: Ref<{ edit: string, preview: string }>
  isEditing: Ref<boolean>
  submitMode: Ref<SubmitMode>
  activationMode: Ref<ActivationMode>
  selectOnFocus: Ref<boolean>
  edit: () => void
  cancel: () => void
  submit: () => void
  inputRef: Ref<HTMLInputElement | undefined>
  startWithEditMode: Ref<boolean>
  isEmpty: Ref<boolean>
  readonly: Ref<boolean>
  autoResize: Ref<boolean>
  editTriggerRef: Ref<(() => HTMLElement | undefined) | undefined>
  previewRef: Ref<(() => HTMLElement | undefined) | undefined>
  isRestoringFocus: Ref<boolean>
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
  /** Event handler called whenever the model value changes */
  'update:modelValue': [value: string]
  /** Event handler called when a value is submitted */
  'submit': [value: string | null | undefined]
  /** Event handler called when the editable field changes state */
  'update:state': [state: 'edit' | 'submit' | 'cancel']
}

export const [injectEditableRootContext, provideEditableRootContext]
  = createRekaContext<EditableRootContext>('EditableRoot')
</script>

<script setup lang="ts">
import { useVModel } from '@vueuse/core'
import { computed, nextTick, ref, toRefs, watch } from 'vue'
import { Primitive, usePrimitiveElement } from '@/Primitive'
import { VisuallyHiddenInput } from '@/VisuallyHidden'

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
    /** Function to submit the value of the editable */
    submit: () => void
    /** Function to cancel the value of the editable */
    cancel: () => void
    /** Function to set the editable in edit mode */
    edit: () => void
  }) => any
}>()

const {
  id,
  name,
  defaultValue,
  startWithEditMode,
  placeholder: propPlaceholder,
  maxLength,
  disabled,
  dir: propDir,
  submitMode,
  activationMode,
  selectOnFocus,
  readonly,
  autoResize,
  required,
} = toRefs(props)

const inputRef = ref<HTMLInputElement | undefined>()
const dir = useDirection(propDir)
const isEditing = ref(startWithEditMode.value ?? false)

const modelValue = useVModel(props, 'modelValue', emits, {
  defaultValue: defaultValue.value ?? '',
  passive: (props.modelValue === undefined) as false,
})

const { primitiveElement, currentElement } = usePrimitiveElement()

const isFormControl = useFormControl(currentElement)

const placeholder = computed(() => {
  return typeof propPlaceholder.value === 'string' ? { edit: propPlaceholder.value, preview: propPlaceholder.value } : propPlaceholder.value
})

const inputValue = ref(modelValue.value)

watch(() => modelValue.value, () => {
  inputValue.value = modelValue.value
}, { immediate: true, deep: true })

// The focused element in the root's own document or shadow root, so focus inside a nested shadow
// root reads as its host. `null` when nothing there has focus.
function getFocusedElement(rootElement: HTMLElement) {
  const ownerDocument = rootElement.ownerDocument
  const activeElement = (rootElement.getRootNode() as Document | ShadowRoot).activeElement
  return activeElement && activeElement !== ownerDocument.body && activeElement !== ownerDocument.documentElement
    ? activeElement
    : null
}

// Nothing in the page has focus: the focused input or trigger was just hidden, or the browser did not
// focus the clicked trigger (Safari).
function isFocusLost(ownerDocument: Document) {
  const activeElement = ownerDocument.activeElement
  return (!activeElement || activeElement === ownerDocument.body || activeElement === ownerDocument.documentElement)
    && ownerDocument.hasFocus()
}

function isDisabledElement(element: HTMLElement) {
  return element.matches(':disabled') || element.hasAttribute('disabled') || element.getAttribute('aria-disabled') === 'true'
}

// Once an edit ends, the input and the cancel/submit triggers are hidden: move the focus to the edit
// trigger, or to the preview when there is no enabled edit trigger, so a keyboard user keeps their place.
// Called before the `update:state` and `submit` emits: a control that a listener focuses, inside the
// editable or outside, keeps the focus.
function restoreFocusAfterEdit() {
  const rootElement = currentElement.value
  if (!rootElement)
    return

  const focusedOnEnd = getFocusedElement(rootElement)
  nextTick(() => {
    const focused = getFocusedElement(rootElement)
    // Still on the element focused when the edit ended (the input or trigger now hidden), or on nothing.
    const shouldRestore = focused
      ? focused === focusedOnEnd && rootElement.contains(focused)
      : isFocusLost(rootElement.ownerDocument)
    if (!shouldRestore)
      return

    const editTrigger = editTriggerRef.value?.()
    const preview = previewRef.value?.()
    const target = (disabled.value || !editTrigger || isDisabledElement(editTrigger)) ? preview : editTrigger
    if (!target)
      return

    // With `activationMode: 'focus'`, focusing the preview must not start a new edit.
    isRestoringFocus.value = target === preview
    target.focus({ preventScroll: true })
    isRestoringFocus.value = false
  })
}

// `restoreFocus` is false when the edit ends because the focus or a pointer went outside
// (`handleDismiss`): the focus then stays where the user sent it.
function endEdit(state: 'submit' | 'cancel', restoreFocus: boolean) {
  const wasEditing = isEditing.value
  if (state === 'submit')
    modelValue.value = inputValue.value
  isEditing.value = false

  if (restoreFocus && wasEditing)
    restoreFocusAfterEdit()

  emits('update:state', state)
  if (state === 'submit')
    emits('submit', inputValue.value)
}

function cancel() {
  endEdit('cancel', true)
}

function edit() {
  if (disabled.value)
    return
  isEditing.value = true
  inputValue.value = modelValue.value

  emits('update:state', 'edit')
}

function submit() {
  endEdit('submit', true)
}

function handleDismiss() {
  if (isEditing.value) {
    if (submitMode.value === 'blur' || submitMode.value === 'both')
      endEdit('submit', false)
    else
      endEdit('cancel', false)
  }
}

const pointerDownOutside = usePointerDownOutside(() => handleDismiss(), currentElement, isEditing)
const focusOutside = useFocusOutside(() => handleDismiss(), currentElement, isEditing)

const isEmpty = computed(() => modelValue.value === '')
const editTriggerRef = ref<(() => HTMLElement | undefined)>()
const previewRef = ref<(() => HTMLElement | undefined)>()
const isRestoringFocus = ref(false)

defineExpose({
  /** Function to submit the value of the editable */
  submit,
  /** Function to cancel the value of the editable */
  cancel,
  /** Function to set the editable in edit mode */
  edit,
})

provideEditableRootContext({
  id,
  name,
  disabled,
  isEditing,
  maxLength,
  modelValue,
  inputValue,
  placeholder,
  edit,
  cancel,
  submit,
  activationMode,
  submitMode,
  selectOnFocus,
  inputRef,
  startWithEditMode,
  isEmpty,
  readonly,
  autoResize,
  editTriggerRef,
  previewRef,
  isRestoringFocus,
})
</script>

<template>
  <Primitive
    v-bind="$attrs"
    ref="primitiveElement"
    :as="as"
    :as-child="asChild"
    :dir="dir"
    data-dismissable-layer
    data-editable-root
    @focus.capture="focusOutside.onFocusCapture"
    @blur.capture="focusOutside.onBlurCapture"
    @pointerdown.capture="pointerDownOutside.onPointerDownCapture"
  >
    <slot
      :model-value="modelValue"
      :is-editing="isEditing"
      :is-empty="isEmpty"
      :submit="submit"
      :cancel="cancel"
      :edit="edit"
    />

    <VisuallyHiddenInput
      v-if="isFormControl && name"
      type="text"
      :value="modelValue"
      :name="name"
      :disabled="disabled"
      :required="required"
    />
  </Primitive>
</template>
