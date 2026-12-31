<script lang="ts">
import type { PrimitiveProps } from '@/Primitive'
import type { Direction, FormFieldProps } from '@/shared/types'
import { useFocusOutside, usePointerDownOutside } from '@/DismissableLayer'
import { isTriggerPressInFlight, trackTriggerPress } from '@/DismissableLayer/utils'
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
  cancelFromTrigger: () => void
  submitFromTrigger: () => void
  onTriggerPointerDown: (event: PointerEvent) => void
  inputRef: Ref<HTMLInputElement | undefined>
  editTriggerRef: Ref<HTMLElement | undefined>
  previewRef: Ref<HTMLElement | undefined>
  startWithEditMode: Ref<boolean>
  isEmpty: Ref<boolean>
  readonly: Ref<boolean>
  autoResize: Ref<boolean>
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
import type { Ref } from 'vue'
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
const editTriggerRef = ref<HTMLElement | undefined>()
const previewRef = ref<HTMLElement | undefined>()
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

function getActiveElement(): Element | null {
  const rootElement = currentElement.value
  if (!rootElement)
    return null
  let active: Element | null = (rootElement.getRootNode() as Document | ShadowRoot).activeElement ?? rootElement.ownerDocument.activeElement
  while (active?.shadowRoot?.activeElement)
    active = active.shadowRoot.activeElement
  return active
}

function hasFocusInsideRoot() {
  const rootElement = currentElement.value
  if (!rootElement)
    return false
  const activeElement = (rootElement.getRootNode() as Document | ShadowRoot).activeElement
  return !!(activeElement && rootElement.contains(activeElement))
}

function restoreFocus(focusBefore: Element | null) {
  // Defer focus restoration to a macrotask so an Enter keydown that submitted the edit
  // finishes its default action (including native form submit) before the edit trigger is focused.
  setTimeout(() => {
    nextTick(() => {
      if (isEditing.value || disabled.value)
        return
      // Keep focus that an emitted handler moved. Restore only while focus is still
      // on the element focused before the emit, or has dropped to the document body.
      const focused = getActiveElement()
      if (focused && focused !== focusBefore && focused !== focused.ownerDocument.body)
        return
      if (editTriggerRef.value?.isConnected) {
        editTriggerRef.value.focus({ preventScroll: true })
      }
      else if (activationMode.value !== 'focus' && previewRef.value?.isConnected) {
        previewRef.value.focus({ preventScroll: true })
      }
    })
  }, 0)
}

function cancelEdit(shouldRestoreFocus: boolean) {
  const focusBefore = getActiveElement()
  isEditing.value = false
  emits('update:state', 'cancel')
  if (shouldRestoreFocus)
    restoreFocus(focusBefore)
}

function cancel() {
  cancelEdit(hasFocusInsideRoot())
}

// A trigger click restores focus even when WebKit moved focus outside the root on press.
function cancelFromTrigger() {
  cancelEdit(true)
}

function edit() {
  if (disabled.value)
    return
  isEditing.value = true
  inputValue.value = modelValue.value
  // A focus move that a trigger press held back belongs to the edit before this one.
  isDismissHeld = false

  emits('update:state', 'edit')
}

function submitEdit(shouldRestoreFocus: boolean) {
  const focusBefore = getActiveElement()
  modelValue.value = inputValue.value
  isEditing.value = false

  emits('update:state', 'submit')
  emits('submit', inputValue.value)
  if (shouldRestoreFocus)
    restoreFocus(focusBefore)
}

function submit() {
  submitEdit(hasFocusInsideRoot())
}

function submitFromTrigger() {
  submitEdit(true)
}

function handleDismiss() {
  if (isEditing.value) {
    if (submitMode.value === 'blur' || submitMode.value === 'both')
      submitEdit(false)
    else
      cancelEdit(false)
  }
}

const pointerDownOutside = usePointerDownOutside(() => handleDismiss(), currentElement, isEditing)

// WebKit does not focus a pressed button but its focusable ancestor (#3360): pressing the cancel or
// submit trigger inside e.g. a dialog focuses the dialog. That focus move is held back while the
// trigger is pressed, so the trigger's own `click` ends the edit, not the focus leaving it.
let isTriggerPressed = false
let isDismissHeld = false

function onTriggerPointerDown(event: PointerEvent) {
  trackTriggerPress(event, () => {
    isTriggerPressed = false
    // The press ended without its `click` ending the edit (e.g. the pointer left the trigger):
    // settle the focus move it held back, unless the focus came back.
    const rootElement = currentElement.value
    if (isDismissHeld && rootElement && !rootElement.contains((rootElement.getRootNode() as Document | ShadowRoot).activeElement))
      handleDismiss()
    isDismissHeld = false
  })
  // Not tracked for a press other than the primary one.
  isTriggerPressed = isTriggerPressInFlight(event.currentTarget as Element)
}

// Whether `ancestor` contains `node`, across shadow roots.
function isComposedAncestor(ancestor: Node, node: Node) {
  for (let current: Node | null = node; current; current = current.parentNode ?? (current as ShadowRoot).host ?? null) {
    if (current === ancestor)
      return true
  }
  return false
}

const focusOutside = useFocusOutside((event) => {
  const focused = event.detail.originalEvent.target as Node
  if (isTriggerPressed && currentElement.value && isComposedAncestor(focused, currentElement.value))
    isDismissHeld = true
  else
    handleDismiss()
}, currentElement, isEditing)

const isEmpty = computed(() => modelValue.value === '')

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
  cancelFromTrigger,
  submitFromTrigger,
  onTriggerPointerDown,
  activationMode,
  submitMode,
  selectOnFocus,
  inputRef,
  editTriggerRef,
  previewRef,
  startWithEditMode,
  isEmpty,
  readonly,
  autoResize,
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
