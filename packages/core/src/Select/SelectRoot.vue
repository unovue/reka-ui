<script lang="ts">
import type { Ref } from 'vue'
import type { AcceptableValue, Direction, FormFieldProps } from '@/shared/types'
import { useCollection } from '@/Collection'
import { createRekaContext, defineReactiveIds, isNullish, useDirection, useFormControl } from '@/shared'
import { compare, valueComparator } from './utils'

export interface SelectRootProps<T = AcceptableValue> extends FormFieldProps {
  /** The controlled open state of the Select. Can be bind as `v-model:open`. */
  open?: boolean
  /** The open state of the select when it is initially rendered. Use when you do not need to control its open state. */
  defaultOpen?: boolean
  /** The value of the select when initially rendered. Use when you do not need to control the state of the Select */
  defaultValue?: T | Array<T>
  /** The controlled value of the Select. Can be bind as `v-model`. */
  modelValue?: T | Array<T>
  /** The value of the hidden native select option when the model value is nullish. */
  nullableValue?: string
  /** Use this to compare objects by a particular field, or pass your own comparison function for complete control over how objects are compared. */
  by?: string | ((a: T, b: T) => boolean)
  /** The reading direction of the combobox when applicable. <br> If omitted, inherits globally from `ConfigProvider` or assumes LTR (left-to-right) reading mode. */
  dir?: Direction
  /** Whether multiple options can be selected or not. */
  multiple?: boolean
  /** Native html input `autocomplete` attribute. */
  autocomplete?: string
  /** The `id` of the `form` the hidden native select belongs to. Useful when the Select is rendered outside of its form. */
  form?: string
  /** When `true`, prevents the user from interacting with Select */
  disabled?: boolean
}

export type SelectRootEmits<T = AcceptableValue> = {
  /** Event handler called when the value changes. */
  'update:modelValue': [value: T]
  /** Event handler called when the open state of the context menu changes. */
  'update:open': [value: boolean]
}

export interface SelectRootContext<T> {
  triggerElement: Ref<HTMLElement | undefined>
  onTriggerChange: (node: HTMLElement | undefined) => void
  valueElement: Ref<HTMLElement | undefined>
  onValueElementChange: (node: HTMLElement) => void
  contentId: string
  modelValue: Ref<T | Array<T> | undefined>
  onValueChange: (value: T) => void
  open: Ref<boolean>
  multiple: Ref<boolean>
  required?: Ref<boolean>
  by?: string | ((a: T, b: T) => boolean)
  onOpenChange: (open: boolean) => void
  dir: Ref<Direction>
  triggerPointerDownPosRef: Ref<{ x: number, y: number } | null>
  isEmptyModelValue: Ref<boolean>
  disabled?: Ref<boolean>

  optionsSet: Ref<Set<SelectOption>>
  onOptionAdd: (option: SelectOption) => void
  onOptionRemove: (option: SelectOption) => void
}

export const [injectSelectRootContext, provideSelectRootContext]
  = createRekaContext<SelectRootContext<AcceptableValue>>('SelectRoot')

interface SelectOption { value: any, disabled?: boolean, textContent: string }
</script>

<script setup lang="ts" generic="T extends AcceptableValue = AcceptableValue">
import { useVModel } from '@vueuse/core'
import { computed, ref, toRaw, toRefs, watch } from 'vue'
import { injectFieldRootContext } from '@/Field'
import { PopperRoot } from '@/Popper'
import { useAgentRegistration } from '@/shared/useAgentRegistration'
import BubbleSelect from './BubbleSelect.vue'

defineOptions({
  inheritAttrs: false,
})

const props = withDefaults(defineProps<SelectRootProps<T>>(), {
  modelValue: undefined,
  open: undefined,
  nullableValue: '',
})
const emits = defineEmits<SelectRootEmits<T>>()

defineSlots<{
  default?: (props: {
    /** Current input values */
    modelValue: typeof modelValue.value
    /** Current open state */
    open: typeof open.value
  }) => any
}>()

const { multiple, dir: propDir } = toRefs(props)

// Optional Field participation: `injectFieldRootContext(null)` returns
// `null` (instead of throwing) outside a `FieldRoot`, so every binding below
// is inert — and byte-for-byte identical to before — when there is no Field.
// `SelectTrigger` (the focusable element) registers the Select as the
// field's control and owns the id/aria wiring. Field's `name`/`required`/
// `disabled` act as fallbacks for the local props (local props always win).
const fieldContext = injectFieldRootContext(null)

const resolvedName = computed(() => props.name ?? fieldContext?.name.value)
// `required` is a plain (non-optional-default) `Boolean` prop, so Vue casts
// it to `false` rather than `undefined` when omitted — `props.required` can
// never actually be `undefined`. Only fall back to the Field's `required`
// when a Field is present, so standalone output is untouched.
const required = computed(() => (fieldContext ? (props.required || fieldContext.required.value) : props.required))
const disabled = computed(() => Boolean(props.disabled || fieldContext?.disabled.value))

const modelValue = useVModel(props, 'modelValue', emits, {
  // @ts-expect-error Missing infer for AcceptableValue
  defaultValue: props.defaultValue ?? (multiple.value ? [] : undefined),
  passive: (props.modelValue === undefined) as false,
  deep: true,
}) as Ref<T | T[] | undefined>

const open = useVModel(props, 'open', emits, {
  defaultValue: props.defaultOpen,
  passive: (props.open === undefined) as false,
}) as Ref<boolean>

const triggerElement = ref<HTMLElement>()
const valueElement = ref<HTMLElement>()
const triggerPointerDownPosRef = ref({
  x: 0,
  y: 0,
})

const isEmptyModelValue = computed(() => {
  if (multiple.value && Array.isArray(modelValue.value))
    return modelValue.value?.length === 0
  else
    return isNullish(modelValue.value)
})

// `dirty` is reported from `handleValueChange` instead (the user-driven
// path) — this watcher also fires for a programmatic/parent-driven
// `modelValue` change, which should update `filled` but must not mark the
// field dirty.
watch(modelValue, () => {
  fieldContext?.reportControlState({ filled: !isEmptyModelValue.value })
})

useCollection({ isProvider: true })
const dir = useDirection(propDir)

const isFormControl = useFormControl(triggerElement)
const optionsSet = ref<Set<SelectOption>>(new Set())
const bubbleSelect = ref<{ selectElement?: HTMLElement }>()

// The native `select` only associates the correct default value if the corresponding
// `option` is rendered as a child **at the same time** as itself.
// Because it might take a few renders for our items to gather the information to build
// the native `option`(s), we generate a key on the `select` to make sure Vue re-builds it
// each time the options change. It also changes with `multiple`, as the two modes bind
// the selection differently (`value` vs `option.selected`).
const nativeSelectKey = computed(() => {
  return `${multiple.value ? 'multiple' : 'single'}:${Array.from(optionsSet.value)
    .map(option => option.value)
    .join(';')}`
})

// Switching `multiple` rebuilds the native select (see `nativeSelectKey`), and the new one's
// watcher starts at the new value. When the value changed in that same update, the form is
// notified here, once the new select and its options are rendered.
watch([multiple, modelValue], ([isMultiple, value], [wasMultiple, previousValue]) => {
  if (isMultiple !== wasMultiple && value !== previousValue)
    bubbleSelect.value?.selectElement?.dispatchEvent(new Event('change', { bubbles: true }))
}, { flush: 'post' })

function handleValueChange(value: T) {
  let nextValue: T | T[]
  if (multiple.value) {
    const array = Array.isArray(modelValue.value) ? [...modelValue.value] : []
    const index = array.findIndex(i => compare(i, value, props.by))
    index === -1 ? array.push(value) : array.splice(index, 1)
    nextValue = [...array]
  }
  else {
    nextValue = value
  }
  modelValue.value = nextValue

  // User-driven selection (as opposed to a programmatic/parent-driven
  // `modelValue` change, handled by the `watch` above) — this is what
  // should mark the field dirty and run on-change validation.
  //
  // Report the resulting selection explicitly: a controlled `modelValue` only
  // updates once the parent re-renders, and in `multiple` mode `value` is the
  // single item just added *or removed*.
  fieldContext?.handleControlInput({ value: nextValue })
}

// Every item looks its option up when it mounts and when it unmounts, so the lookup must not
// walk the whole set: that made mounting a list quadratic in its length. The options with a
// primitive value are also kept by that value, and a value that can only match itself is
// looked up there. Any other value goes through the comparator, option by option.
const optionIndex = new Map<unknown, SelectOption>()

function isPrimitive(value: SelectOption['value']) {
  return value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint'
}

/**
 * Whether `valueComparator` can match `value` to that same value only. A string is compared
 * with `===` before `by` is read. Without `by`, the other primitives are compared by a
 * serialized form no other value has.
 */
function matchesItselfOnly(value: SelectOption['value']) {
  return typeof value === 'string' || (props.by === undefined && isPrimitive(value))
}

function getOption(value: SelectOption['value']) {
  if (value === undefined)
    return undefined
  if (matchesItselfOnly(value)) {
    const option = optionIndex.get(value)
    // The set is on the root context, so an option deleted from it directly is no match
    return option && toRaw(optionsSet.value).has(option) ? option : undefined
  }
  for (const option of optionsSet.value) {
    if (valueComparator(value, option.value, props.by))
      return option
  }
}

function removeOption(option: SelectOption) {
  const rawOption = toRaw(option)
  optionsSet.value.delete(rawOption)
  if (optionIndex.get(rawOption.value) === rawOption)
    optionIndex.delete(rawOption.value)
}

const agentContext = provideSelectRootContext(defineReactiveIds({
  triggerElement,
  onTriggerChange: (node) => {
    triggerElement.value = node
  },
  valueElement,
  onValueElementChange: (node) => {
    valueElement.value = node
  },
  contentId: '',
  modelValue,
  // @ts-expect-error Missing infer for AcceptableValue
  onValueChange: handleValueChange,
  // @ts-expect-error Missing infer for AcceptableValue
  by: props.by,
  open,
  multiple,
  required,
  onOpenChange: (value) => {
    open.value = value
  },
  dir,
  triggerPointerDownPosRef,
  disabled,
  isEmptyModelValue,

  optionsSet,
  onOptionAdd: (option) => {
    const existingOption = getOption(option.value)
    if (existingOption)
      removeOption(existingOption)

    optionsSet.value.add(option)
    if (isPrimitive(option.value))
      optionIndex.set(option.value, toRaw(option))
  },
  onOptionRemove: (option) => {
    const existingOption = getOption(option.value)
    if (existingOption)
      removeOption(existingOption)
  },
}, ['contentId']))
useAgentRegistration('select', agentContext, props)
</script>

<template>
  <PopperRoot scope="select">
    <slot
      :model-value="modelValue"
      :open="open"
    />

    <BubbleSelect
      v-if="(isFormControl || form) && resolvedName"
      :key="nativeSelectKey"
      ref="bubbleSelect"
      aria-hidden="true"
      tabindex="-1"
      :multiple="multiple"
      :required="required"
      :name="resolvedName"
      :autocomplete="autocomplete"
      :form="form"
      :disabled="disabled"
      :value="modelValue"
    >
      <option
        v-if="isNullish(modelValue)"
        :value="nullableValue"
        selected
      />
      <option
        v-for="option in Array.from(optionsSet)"
        :key="option.value ?? ''"
        v-bind="option"
        :selected="multiple ? valueComparator(modelValue, option.value, by) : undefined"
      />
    </BubbleSelect>
  </PopperRoot>
</template>
