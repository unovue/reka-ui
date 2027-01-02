<script lang="ts">
import type { Ref } from 'vue'
import type { CheckboxGroupChangeReason } from './useCheckboxGroup'
import type { FieldRootContext } from '@/Field/FieldRoot.vue'
import type { PrimitiveHTMLAttributes } from '@/Primitive'
import type { RovingFocusGroupProps } from '@/RovingFocus'
import type { useRovingFocusItem } from '@/RovingFocus/useRovingFocusItem'
import type { BaseChangeReason, ChangeEventDetails } from '@/shared'
import type { AcceptableValue, FormFieldProps } from '@/shared/types'
import { computed, mergeProps, toRef, useAttrs, watch } from 'vue'
import { usePrimitiveElement } from '@/Primitive'
import { renderAs } from '@/Primitive/renderAs'
import { createRekaContext, useDirection, useFormControl } from '@/shared'

export interface CheckboxGroupRootProps<T = AcceptableValue> extends Pick<RovingFocusGroupProps, 'as' | 'asChild' | 'dir' | 'orientation' | 'loop'>, FormFieldProps, /* @vue-ignore */ PrimitiveHTMLAttributes {
  /** The value of the checkbox when it is initially rendered. Use when you do not need to control its value. */
  defaultValue?: T[]
  /** The controlled value of the checkbox. Can be binded with v-model. */
  modelValue?: T[]
  /** When `false`, navigating through the items using arrow keys will be disabled. */
  rovingFocus?: boolean
  /** When `true`, prevents the user from interacting with the checkboxes */
  disabled?: boolean
  /**
   * The maximum number of values that can be selected. Once reached, the unchecked
   * checkboxes get `aria-disabled` but stay focusable, so consider telling users
   * about the limit. Style them with `[aria-disabled="true"]`.
   */
  max?: number | null
  /**
   * Every value a parent checkbox (`CheckboxRoot` with `parent`) controls. The parent is
   * checked when all of them are in the model, unchecked when none are, and indeterminate otherwise.
   */
  allValues?: T[]
}

export type CheckboxGroupRootEmits<T = AcceptableValue> = {
  /** Event handler called before the value of the checkbox group changes; `details.cancel()` vetoes the change. */
  'beforeUpdate:modelValue': [value: T[], details: ChangeEventDetails<CheckboxGroupChangeReason>]
  /** Event handler called when the value of the checkbox changes. */
  'update:modelValue': [value: T[], details: ChangeEventDetails<CheckboxGroupChangeReason>]
}

/** A checkbox of the group, as a parent checkbox reads it. @internal */
export interface CheckboxGroupItem {
  value: () => AcceptableValue
  disabled: () => boolean
  id: () => string | undefined
  isParent: () => boolean
}

export interface CheckboxGroupRootContext {
  modelValue: Ref<AcceptableValue[]>
  rovingFocus: Ref<boolean>
  disabled: Ref<boolean>
  max: Ref<number | null | undefined>
  /** The values a parent checkbox controls (`allValues`). */
  allValues: Ref<AcceptableValue[] | undefined>
  /** The group's checkboxes, read by a parent checkbox. */
  items: Set<CheckboxGroupItem>
  /**
   * Route every write through the group's model (`beforeUpdate` + `update`);
   * returns `false` when unchanged or cancelled. Descendants never assign
   * `modelValue.value` directly.
   */
  changeModelValue: (value: AcceptableValue[], reason?: CheckboxGroupChangeReason | BaseChangeReason, event?: Event) => boolean
  /**
   * The Field the group is the control of, if any. Its checkboxes leave
   * focus reporting to the group, which reports touched once focus leaves it.
   * @internal
   */
  field?: FieldRootContext
  /**
   * What a checkbox of a `rovingFocus` group registers as a roving item with. Handed over by the
   * group, so a checkbox outside one does not bundle the roving focus and collection code.
   * @internal
   */
  useRovingFocusItem?: typeof useRovingFocusItem
}

export const [injectCheckboxGroupRootContext, provideCheckboxGroupRootContext]
  = createRekaContext<CheckboxGroupRootContext>('CheckboxGroupRoot')
</script>

<script setup lang="ts" generic="T extends AcceptableValue = AcceptableValue">
import { useFieldBinding } from '@/Field/useFieldBinding'
import { useFieldFocusWithin } from '@/Field/useFieldFocusWithin'
import { RovingFocusGroup } from '@/RovingFocus'
import { provideRovingFocusNoActiveItem } from '@/RovingFocus/useRovingFocusGroup'
import { useRovingFocusItem as useRovingItem } from '@/RovingFocus/useRovingFocusItem'
import { formResetBinder } from '@/shared/formReset'
import { useUntrackedAttrs } from '@/shared/splitWrapperAttrs'
import { resetControllableState } from '@/shared/useControllableState'
import { VisuallyHiddenInput } from '@/VisuallyHidden'
import { useCheckboxGroup } from './useCheckboxGroup'

defineOptions({
  // `$attrs` are bound explicitly (after the roving props, as they fell
  // through before), so the Field's aria ids can be merged with them.
  inheritAttrs: false,
})

const props = withDefaults(defineProps<CheckboxGroupRootProps<T>>(), {
  rovingFocus: true,
})
const emits = defineEmits<CheckboxGroupRootEmits<T>>()

const max = toRef(props, 'max')

const rovingFocus = toRef(props, 'rovingFocus')
// Checkboxes are never active. Without roving focus there is no group to tell.
provideRovingFocusNoActiveItem(() => rovingFocus.value)

const dir = useDirection(() => props.dir)

const { primitiveElement, currentElement, expose } = usePrimitiveElement()
defineExpose(expose)
const isFormControl = useFormControl(currentElement, props)
// The Field reads the `id` attr through `attrs` from other components' render
// (a `FieldLabel`'s `for`), so that read stays tracked; it only happens inside
// a Field. Every other read is in this part's render, which an attrs change
// re-runs, so it needs no tracking.
const attrs = useAttrs()
const consumerAttrs = useUntrackedAttrs()

// The checkbox a Field focuses (an invalid submit, a non-native label's
// click): the first checked one, else the first enabled one.
function getFocusTarget() {
  const checkboxes = Array.from(currentElement.value?.querySelectorAll<HTMLElement>('[role="checkbox"]') ?? [])
    .filter(checkbox => !checkbox.hasAttribute('disabled') && !checkbox.hasAttribute('data-disabled'))
  return checkboxes.find(checkbox => checkbox.getAttribute('aria-checked') === 'true') ?? checkboxes[0]
}

// Optional Field participation: `null` outside a `FieldRoot`, so every
// binding below is inert without a Field. The group is the field's control:
// it takes the field's id and label, and its checkboxes don't register.
const field = useFieldBinding({
  id: () => attrs.id as string | undefined,
  element: getFocusTarget,
  getValue: () => modelValue.value,
  required: () => props.required,
})
// Getters rather than computeds: cheap, and free for a standalone group.
const resolvedName = () => field ? field.name(props.name) : props.name
const resolvedRequired = () => field ? field.required(props.required) : props.required
// Without a `name`, render the field only while a required group is empty, so the
// checked values never become unnamed form fields.
const showHiddenInput = () => (!!resolvedName() || (!!resolvedRequired() && !modelValue.value?.length)) && isFormControl.value
const disabled = field ? computed(() => field.disabled(props.disabled)) : toRef(props, 'disabled')

// Controlled/uncontrolled + `beforeUpdate:` / `update:` emits live in the
// composable's `useControllableState` (`modelValue === undefined` → uncontrolled).
const { modelValue, context, isControlled } = useCheckboxGroup<T>({
  modelValue: () => props.modelValue,
  defaultValue: props.defaultValue,
  emit: emits,
  // The Field hears its own commits by reason (`change`): user input, or, for
  // a programmatic one (`setModelValue` and the like), only the watcher below,
  // which also reports a parent-driven change.
  onUpdate: field?.change,
  disabled,
  rovingFocus,
  max,
  allValues: () => props.allValues,
})

if (field)
  watch(modelValue, value => field.sync(value))

// A native reset of the owning form puts the value back to `defaultValue`.
function onFormReset(event: Event) { resetControllableState(isControlled, event) }

// Touched once focus leaves the whole group, not on every checkbox-to-checkbox move.
const focusWithin = useFieldFocusWithin(field, currentElement as Ref<HTMLElement | undefined>)

// Without roving focus the group renders its own element (no wrapper), so
// `as` / `asChild` are only props of `RovingFocusGroup`.
const rovingFocusProps = computed(() => {
  return rovingFocus.value ? { as: props.as, asChild: props.asChild, loop: props.loop, dir: dir.value, orientation: props.orientation } : {}
})

provideCheckboxGroupRootContext(field
  ? { ...context, field: field.context, useRovingFocusItem: useRovingItem }
  : { ...context, useRovingFocusItem: useRovingItem })

// `$attrs` isn't reactive, so the Field's wiring is read during render. Its
// state attributes fill in what's left unset; its aria ids are merged with the consumer's.
function renderAttrs(attrs: Record<string, unknown>) {
  if (!field)
    return mergeProps(rovingFocusProps.value, attrs)
  return field.fillDataAttributes(mergeProps(
    rovingFocusProps.value,
    attrs,
    {
      // Named by the field's label, so it needs a role that can be named.
      role: attrs.role ?? 'group',
      id: field.id(),
      ...field.ariaAttrs(attrs, disabled.value),
      onFocusin: focusWithin!.onFocusin,
      onFocusout: focusWithin!.onFocusout,
    },
  ))
}

const bindFormReset = formResetBinder(onFormReset, false, props)
</script>

<template>
  <component
    :is="rovingFocus ? RovingFocusGroup : renderAs(as, asChild)"
    ref="primitiveElement"
    v-bind="renderAttrs(consumerAttrs)"
    @vue:mounted="bindFormReset"
  >
    <slot />

    <VisuallyHiddenInput
      v-if="showHiddenInput()"
      :name="resolvedName() ?? ''"
      :form="form || undefined"
      :value="modelValue"
      :required="resolvedRequired()"
      :disabled="disabled"
    />
  </component>
</template>
