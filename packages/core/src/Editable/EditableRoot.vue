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
  cancel: (restoreFocus?: boolean) => void
  submit: (restoreFocus?: boolean) => void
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

function getDeepActiveElement(rootElement: HTMLElement) {
  const rootNode = rootElement.getRootNode() as Document | ShadowRoot
  let activeElement = rootNode.activeElement
  const isShadowRoot = rootNode.nodeType === 11 && 'host' in rootNode
  if (!activeElement && isShadowRoot)
    activeElement = rootElement.ownerDocument.activeElement

  const ownerDocument = rootElement.ownerDocument
  while (activeElement?.shadowRoot?.activeElement)
    activeElement = activeElement.shadowRoot.activeElement
  return activeElement
}

function containsComposed(container: HTMLElement, element: Element | null) {
  if (!element)
    return false

  for (let node: Element | null = element; node; node = node.parentElement ?? ((node.getRootNode() as ShadowRoot).host as Element | undefined) ?? null) {
    if (node === container)
      return true
  }
  return false
}

function restoreFocusAfterEdit() {
  const rootElement = currentElement.value
  if (!rootElement)
    return

  nextTick(() => {
    const ownerDocument = rootElement.ownerDocument
    const activeElement = getDeepActiveElement(rootElement) ?? ownerDocument.activeElement
    if (
      activeElement
      && (
        (activeElement !== ownerDocument.body && activeElement !== ownerDocument.documentElement && !containsComposed(rootElement, activeElement))
        || ((activeElement === ownerDocument.body || activeElement === ownerDocument.documentElement) && !ownerDocument.hasFocus())
      )
    ) {
      return
    }

    const editTrigger = editTriggerRef.value?.()
    const editTriggerDisabled = disabled.value
      || !editTrigger
      || contextDisabled(editTrigger)
    const preview = previewRef.value?.()
    const target = editTriggerDisabled ? preview : editTrigger
    if (!target)
      return

    if (target === preview)
      isRestoringFocus.value = true

    target.focus({ preventScroll: true })

    if (target === preview)
      isRestoringFocus.value = false
  })
}

function contextDisabled(element: HTMLElement) {
  return element.matches(':disabled')
    || element.hasAttribute('disabled')
    || element.getAttribute('aria-disabled') === 'true'
}

function cancel(restoreFocus = true) {
  const rootElement = currentElement.value
  const ownerDocument = rootElement?.ownerDocument
  const deepActiveElement = rootElement ? getDeepActiveElement(rootElement) : null
  const documentActiveElement = ownerDocument?.activeElement
  const activeElement = deepActiveElement
    ?? (
      documentActiveElement === ownerDocument?.body
      || documentActiveElement === ownerDocument?.documentElement
        ? documentActiveElement
        : null
    )
  const shouldRestoreFocus = restoreFocus
    && !!ownerDocument
    && !!rootElement
    && (
      !!activeElement
      || ownerDocument.activeElement === ownerDocument.body
      || ownerDocument.activeElement === ownerDocument.documentElement
    )
    && (
      (
        (activeElement === ownerDocument.body || activeElement === ownerDocument.documentElement)
        && ownerDocument.hasFocus()
      )
      || containsComposed(rootElement, activeElement)
    )

  isEditing.value = false
  emits('update:state', 'cancel')

  if (shouldRestoreFocus)
    restoreFocusAfterEdit()
}

function edit() {
  if (disabled.value)
    return
  isEditing.value = true
  inputValue.value = modelValue.value

  emits('update:state', 'edit')
}

function submit(restoreFocus = true) {
  const rootElement = currentElement.value
  const ownerDocument = rootElement?.ownerDocument
  const deepActiveElement = rootElement ? getDeepActiveElement(rootElement) : null
  const documentActiveElement = ownerDocument?.activeElement
  const activeElement = deepActiveElement
    ?? (
      documentActiveElement === ownerDocument?.body
      || documentActiveElement === ownerDocument?.documentElement
        ? documentActiveElement
        : null
    )
  const shouldRestoreFocus = restoreFocus
    && !!ownerDocument
    && !!rootElement
    && (
      !!activeElement
      || ownerDocument.activeElement === ownerDocument.body
      || ownerDocument.activeElement === ownerDocument.documentElement
    )
    && (
      (
        (activeElement === ownerDocument.body || activeElement === ownerDocument.documentElement)
        && ownerDocument.hasFocus()
      )
      || containsComposed(rootElement, activeElement)
    )

  modelValue.value = inputValue.value
  isEditing.value = false

  emits('update:state', 'submit')
  emits('submit', inputValue.value)

  if (shouldRestoreFocus)
    restoreFocusAfterEdit()
}

function handleDismiss() {
  if (isEditing.value) {
    if (submitMode.value === 'blur' || submitMode.value === 'both')
      submit(false)
    else
      cancel(false)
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
