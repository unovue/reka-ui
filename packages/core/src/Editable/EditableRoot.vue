<script lang="ts">
import type { PrimitiveProps } from '@/Primitive'
import type { Direction, FormFieldProps } from '@/shared/types'
import { useFocusOutside, usePointerDownOutside } from '@/DismissableLayer'
import { createTriggerPressTracker, isComposedAncestor, isLayerExist } from '@/DismissableLayer/utils'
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
  onTriggerPointerDown: (event: PointerEvent) => void
  inputRef: Ref<HTMLInputElement | undefined>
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
import { computed, onBeforeUnmount, ref, shallowRef, toRefs, watch, watchEffect } from 'vue'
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

// The submit mode when a focus move out of the editable was let through for the pressed trigger's
// `click` to end the edit, unset when none was: settling the move later decides as it would have then.
let heldSubmitMode: SubmitMode | undefined
// The settling of a held focus move, after the press that held it ended without its `click`.
let settleTimerId: number | undefined

function dropHeldDismiss() {
  heldSubmitMode = undefined
  window.clearTimeout(settleTimerId)
  settleTimerId = undefined
}

// A new value replaces the draft the held focus move would have settled: that draft is gone, and the
// new value is not one the user edited.
watch(() => modelValue.value, () => dropHeldDismiss())

function cancel() {
  isEditing.value = false
  emits('update:state', 'cancel')
}

function edit() {
  if (disabled.value)
    return
  isEditing.value = true
  inputValue.value = modelValue.value
  // A press held back the focus move of an earlier edit: it is not this edit's to settle.
  dropHeldDismiss()

  emits('update:state', 'edit')
}

function submit() {
  modelValue.value = inputValue.value
  isEditing.value = false

  emits('update:state', 'submit')
  emits('submit', inputValue.value)
}

function handleDismiss(mode = submitMode.value) {
  if (isEditing.value) {
    if (mode === 'blur' || mode === 'both')
      submit()
    else
      cancel()
  }
}

// A focus move held back already decided how the edit ends, with the submit mode set then.
const pointerDownOutside = usePointerDownOutside(() => handleDismiss(heldSubmitMode), currentElement, isEditing)

// The editable's own press tracker: a trigger rendered `asChild` into e.g. a menu trigger shares its
// element, and the menu's record in the shared tracker must neither replace this one nor be replaced.
const { trackTriggerPress, isTriggerPressInFlight, endTriggerPress, isAnotherPointer } = createTriggerPressTracker()
// The cancel or submit trigger being pressed, while its record lasts.
const pressedTrigger = shallowRef<Element>()

// Whether the focus is in the editable or in a layer above it, as `useFocusOutside` tells.
function isFocusInLayer(rootElement: HTMLElement) {
  const activeElement = (rootElement.getRootNode() as Document | ShadowRoot).activeElement
    ?? rootElement.ownerDocument.activeElement
  return !!activeElement && isLayerExist(rootElement, activeElement as HTMLElement)
}

function onTriggerPointerDown(event: PointerEvent) {
  // Not tracked: the press being held keeps the trigger and its focus move.
  if (isAnotherPointer(event))
    return
  const trigger = event.currentTarget as Element
  trackTriggerPress(event, () => {
    pressedTrigger.value = undefined
    if (!heldSubmitMode)
      return
    // The press ended without its `click` ending the edit (e.g. the pointer left the trigger): settle
    // the focus move it held back, unless the focus came back or went to a layer above the editable.
    // In the next task: a press that ended the record moves the focus once its `pointerdown` is done,
    // and a press outside dismisses the edit itself.
    // A press that gets neither a `click` nor a `pointercancel` (e.g. released outside the window in
    // Firefox) only ends at the next `pointerdown`, so its focus move settles then. Ending it at its
    // `pointerup` instead would settle before the trigger's `click`, which comes after.
    window.clearTimeout(settleTimerId)
    settleTimerId = window.setTimeout(() => {
      const mode = heldSubmitMode
      dropHeldDismiss()
      const rootElement = currentElement.value
      if (mode && rootElement && !isFocusInLayer(rootElement))
        handleDismiss(mode)
    })
  })
  // Not tracked for a press other than the primary one.
  pressedTrigger.value = isTriggerPressInFlight(trigger) ? trigger : undefined
  // This press ended the one before, whose held focus move is still to settle: the focus stays where
  // that press left it, so this press holds it in turn, for its own `click` to end the edit first.
  if (pressedTrigger.value && settleTimerId !== undefined) {
    window.clearTimeout(settleTimerId)
    settleTimerId = undefined
  }
}

onBeforeUnmount(() => {
  endTriggerPress()
  dropHeldDismiss()
})

// The element each `focusin` focused, recorded as it is dispatched: `useFocusOutside` reports the
// event ticks later, when the focus may have moved on. Listened for on the root's shadow root, the
// shadow roots around that one, and the document: each sees the focused element as deep as its own
// tree goes, where the document only sees the outermost shadow host. The innermost one that sees the
// event, the last to capture it, records it.
const focusTargets = new WeakMap<Event, Node>()
watchEffect((cleanupFn) => {
  const rootElement = currentElement.value
  if (!isEditing.value || !rootElement)
    return
  const rootNodes: Node[] = []
  for (let rootNode: Node | undefined = rootElement.getRootNode(); rootNode; rootNode = (rootNode as ShadowRoot).host?.getRootNode())
    rootNodes.push(rootNode)
  const recordFocusTarget = (event: Event) => focusTargets.set(event, event.target as Node)
  for (const rootNode of rootNodes)
    rootNode.addEventListener('focusin', recordFocusTarget, true)
  cleanupFn(() => {
    for (const rootNode of rootNodes)
      rootNode.removeEventListener('focusin', recordFocusTarget, true)
  })
})

const focusOutside = useFocusOutside((event) => {
  // WebKit does not focus a pressed button but its focusable ancestor (#3360): pressing the cancel or
  // submit trigger inside e.g. a dialog focuses the dialog. That press must not end the edit before
  // the trigger's own `click` does, as the focus moving out of the editable would.
  const rootElement = currentElement.value
  const trigger = pressedTrigger.value
  if (rootElement && trigger && rootElement.contains(trigger)) {
    // Not recorded when the root is detached from the document.
    const originalEvent = event.detail.originalEvent
    const focused = focusTargets.get(originalEvent) ?? originalEvent.target as Node | null
    if (focused && isComposedAncestor(focused, rootElement)) {
      // The first focus move of the press decides.
      heldSubmitMode ??= submitMode.value
      return
    }
  }
  handleDismiss(heldSubmitMode)
}, currentElement, isEditing)

function onFocusCapture() {
  focusOutside.onFocusCapture()
  // The focus came back: a focus move held back before it is undone, and the next one is judged anew.
  if (isEditing.value)
    dropHeldDismiss()
}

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
  onTriggerPointerDown,
  activationMode,
  submitMode,
  selectOnFocus,
  inputRef,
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
    @focus.capture="onFocusCapture"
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
