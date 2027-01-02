<script lang="ts">
import type { ComputedRef, Ref } from 'vue'
import type { AcceptableValue, DataOrientation, Direction, FormFieldProps, SingleOrMultipleProps } from '../shared/types'
import type { ToggleGroupChangeReason } from './useToggleGroup'
import type { PrimitiveProps } from '@/Primitive'
import type { BaseChangeReason, ChangeEventDetails } from '@/shared'
import { createRekaContext, useDirection, useFormControl, useForwardElement } from '@/shared'
import VisuallyHiddenInput from '@/VisuallyHidden/VisuallyHiddenInput.vue'

export interface ToggleGroupRootProps<T = AcceptableValue | AcceptableValue[]>
  extends PrimitiveProps, FormFieldProps, SingleOrMultipleProps<T> {
  /** When `false`, navigating through the items using arrow keys will be disabled. */
  rovingFocus?: boolean
  /** When `true`, prevents the user from interacting with the toggle group and all its items. */
  disabled?: boolean
  /** The orientation of the component, which determines how focus moves: `horizontal` for left/right arrows and `vertical` for up/down arrows. */
  orientation?: DataOrientation
  /** The reading direction of the combobox when applicable. <br> If omitted, inherits globally from `ConfigProvider` or assumes LTR (left-to-right) reading mode. */
  dir?: Direction
  /** When `loop` and `rovingFocus` is `true`, keyboard navigation will loop from last item to first, and vice versa. */
  loop?: boolean
}
export type ToggleGroupRootEmits = {
  /** Event handler called before the value changes; call `details.cancel()` to keep the current value. */
  'beforeUpdate:modelValue': [payload: AcceptableValue | AcceptableValue[], details: ChangeEventDetails<ToggleGroupChangeReason>]
  /** Event handler called when the value changes. */
  'update:modelValue': [payload: AcceptableValue | AcceptableValue[], details: ChangeEventDetails<ToggleGroupChangeReason>]
}

export interface ToggleGroupRootContext {
  isSingle: ComputedRef<boolean>
  modelValue: Ref<AcceptableValue | AcceptableValue[] | undefined>
  /** Returns `false` when the value is unchanged or the change was cancelled. */
  changeModelValue: (value: AcceptableValue, reason?: ToggleGroupChangeReason | BaseChangeReason, event?: Event) => boolean
  dir?: Ref<Direction>
  orientation?: DataOrientation
  loop: Ref<boolean>
  rovingFocus: Ref<boolean>
  disabled?: Ref<boolean>
}

export const [injectToggleGroupRootContext, provideToggleGroupRootContext]
  = createRekaContext<ToggleGroupRootContext>('ToggleGroupRoot')
</script>

<script setup lang="ts">
import { mergeProps, useAttrs, watch } from 'vue'
import { useFieldBinding } from '@/Field/useFieldBinding'
import { useFieldFocusWithin } from '@/Field/useFieldFocusWithin'
import { Slot } from '@/Primitive'
import { renderAs } from '@/Primitive/renderAs'
import { RovingFocusGroup } from '@/RovingFocus'
import { provideRovingFocusNoActiveItem } from '@/RovingFocus/useRovingFocusGroup'
import { formResetBinder } from '@/shared/formReset'
import { useUntrackedAttrs } from '@/shared/splitWrapperAttrs'
import { useAgentRegistration } from '@/shared/useAgentRegistration'
import { resetControllableState } from '@/shared/useControllableState'
import { useToggleGroup } from './useToggleGroup'

// A group switching `rovingFocus` swaps the template's wrapper, which re-mounts
// the items (they decide once whether they rove), so the group stays a
// wrapper here. Without roving focus `Slot` only passes `dir` and the consumer
// attrs down, as `Primitive as-child` did.

const props = withDefaults(defineProps<ToggleGroupRootProps>(), {
  loop: true,
  rovingFocus: true,
  disabled: false,
})
const emits = defineEmits<ToggleGroupRootEmits>()

defineSlots<{
  default?: (props: {
    /** Current toggle values */
    modelValue: typeof modelValue.value
  }) => any
}>()

// `dir` resolution (ConfigProvider-aware) stays in the shell; the composable
// owns the single/multiple model (`useControllableState`) and the emits.
const dir = useDirection(() => props.dir)
const { forwardRef, currentElement, expose } = useForwardElement()
defineExpose(expose)

// The Field reads the `id` attr through `attrs` from other components' render
// (a `FieldLabel`'s `for`), so that read stays tracked; it only happens inside
// a Field. Every other read is in this part's render, which an attrs change
// re-runs, so it needs no tracking.
const attrs = useAttrs()
const consumerAttrs = useUntrackedAttrs()

// The item a Field focuses (an invalid submit, a non-native label's click):
// the first pressed one, else the first enabled one.
function getFocusTarget() {
  const items = Array.from(currentElement.value?.querySelectorAll<HTMLElement>('[aria-pressed]') ?? [])
    .filter(item => !item.hasAttribute('disabled') && !item.hasAttribute('data-disabled'))
  return items.find(item => item.getAttribute('aria-pressed') === 'true') ?? items[0]
}

// Optional Field participation: `null` outside a `FieldRoot`, so every
// binding below is inert without a Field. The group is the field's control:
// it takes the field's id and aria wiring, and its items don't.
const field = useFieldBinding({
  id: () => attrs.id as string | undefined,
  element: getFocusTarget,
  getValue: () => modelValue.value,
  required: () => props.required,
  // An item's value can be `''`, which still counts as pressed.
  isFilled: value => Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null,
})
// Getters rather than computeds: cheap, and free for a standalone group.
const resolvedName = () => field ? field.name(props.name) : props.name
const resolvedRequired = () => field ? field.required(props.required) : props.required
const resolvedDisabled = () => field ? field.disabled(props.disabled) : props.disabled

const { modelValue, root, context, isControlled } = useToggleGroup({
  type: () => props.type,
  modelValue: () => props.modelValue,
  defaultValue: props.defaultValue,
  emit: emits,
  // The Field hears its own commits by reason (`change`): user input, or, for
  // a programmatic one (`setModelValue` and the like), only the watcher below,
  // which also reports a parent-driven change.
  onUpdate: field?.change,
  disabled: resolvedDisabled,
  orientation: props.orientation,
  dir,
  loop: () => props.loop,
  rovingFocus: () => props.rovingFocus,
})
const isFormControl = useFormControl(currentElement, props)

provideToggleGroupRootContext(context)
// A group with no value has no pressed item. Without roving focus there is no group to tell.
provideRovingFocusNoActiveItem(() => props.rovingFocus && (modelValue.value == null || (Array.isArray(modelValue.value) && modelValue.value.length === 0)))
useAgentRegistration('toggle-group', context, props, currentElement)

// A native reset of the owning form puts the value back to `defaultValue`.
function onFormReset(event: Event) { resetControllableState(isControlled, event) }

if (field)
  watch(modelValue, value => field.sync(value))

// Touched once focus leaves the whole group, not on every item-to-item move.
const focusWithin = useFieldFocusWithin(field, currentElement as Ref<HTMLElement | undefined>)

// The consumer's `$attrs` fall through to the wrapper, under these bindings,
// so they're only read here for the Field's wiring: its aria ids are merged
// with the consumer's, and its state attributes yield to the consumer's.
function renderAttrs(attrs: Record<string, unknown>) {
  if (!field)
    return root.attrs.value
  return field.fillDataAttributes(mergeProps(
    root.attrs.value,
    { id: field.id(), ...field.ariaAttrs(attrs, resolvedDisabled()), onFocusin: focusWithin!.onFocusin, onFocusout: focusWithin!.onFocusout },
  ), Object.keys(attrs))
}

const bindFormReset = formResetBinder(onFormReset, false, props)
</script>

<template>
  <component
    :is="rovingFocus ? RovingFocusGroup : Slot"
    v-bind="rovingFocus ? { asChild: true, orientation, dir, loop } : { dir }"
  >
    <component
      :is="renderAs(as, asChild)"
      :ref="forwardRef"
      v-bind="renderAttrs(consumerAttrs)"
      @vue:mounted="bindFormReset"
    >
      <slot :model-value="modelValue" />

      <VisuallyHiddenInput
        v-if="resolvedName() && isFormControl"
        :name="resolvedName()!"
        :form="form || undefined"
        :required="resolvedRequired()"
        :disabled="resolvedDisabled()"
        :value="modelValue"
      />
    </component>
  </component>
</template>
