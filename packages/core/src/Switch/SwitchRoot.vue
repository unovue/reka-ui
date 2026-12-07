<script lang="ts">
import type { ComputedRef, Ref } from 'vue'
import type { PrimitiveProps } from '@/Primitive'
import type { FormFieldProps } from '@/shared/types'
import { createRekaContext, disabledAttr, useFormControl, useForwardExpose, useForwardScopeId } from '@/shared'

export interface SwitchRootProps<TrueValue = boolean, FalseValue = TrueValue> extends PrimitiveProps, FormFieldProps {
  /** The state of the switch when it is initially rendered. Use when you do not need to control its state. */
  defaultValue?: NoInfer<TrueValue | FalseValue>
  /** The controlled state of the switch. Can be bind as `v-model`. */
  modelValue?: NoInfer<TrueValue | FalseValue> | null
  /** When `true`, prevents the user from interacting with the switch. */
  disabled?: boolean
  id?: string
  /** The value given as data when submitted with a `name`. */
  value?: string
  /**
   * The value used when the switch is on. Defaults to `true`.
   */
  trueValue?: TrueValue
  /**
   * The value used when the switch is off. Defaults to `false`.
   */
  falseValue?: FalseValue
}

export type SwitchRootEmits<TrueValue = boolean, FalseValue = TrueValue> = {
  /** Event handler called when the value of the switch changes. */
  'update:modelValue': [payload: TrueValue | FalseValue]
}

export interface SwitchRootContext {
  checked: ComputedRef<boolean>
  toggleCheck: () => void
  disabled: Ref<boolean>
}

export const [injectSwitchRootContext, provideSwitchRootContext]
  = createRekaContext<SwitchRootContext>('SwitchRoot')
</script>

<script setup lang="ts" generic="TrueValue = true, FalseValue = false">
import { useEventListener } from '@vueuse/core'
import { computed, toRefs } from 'vue'
import { Primitive, usePrimitiveElement } from '@/Primitive'
import { useAgentRegistration } from '@/shared/useAgentRegistration'
import { useControllableModel } from '@/shared/useControllableModel'
import { VisuallyHiddenInput } from '@/VisuallyHidden'

defineOptions({
  inheritAttrs: false,
})

const props = withDefaults(defineProps<SwitchRootProps<TrueValue, FalseValue>>(), {
  as: 'button',
  modelValue: undefined,
  value: 'on',
  trueValue: (() => true) as unknown as undefined,
  falseValue: (() => false) as unknown as undefined,
})
const emit = defineEmits<SwitchRootEmits<TrueValue, FalseValue>>()

defineSlots<{
  default?: (props: {
    /** Current value */
    modelValue: typeof modelValue.value
    /** Whether the switch is checked */
    checked: typeof checked.value
  }) => any
}>()

const { disabled } = toRefs(props)

const initialValue = (props.defaultValue ?? props.falseValue) as TrueValue | FalseValue
const initiallyControlled = props.modelValue !== undefined
const modelValue = useControllableModel<TrueValue | FalseValue>(props, emit, initialValue)

const checked = computed(() => modelValue.value === props.trueValue)

function toggleCheck() {
  if (disabled.value)
    return

  modelValue.value = checked.value ? props.falseValue as FalseValue : props.trueValue as TrueValue
}

const { forwardRef, currentElement } = useForwardExpose()
const isFormControl = useFormControl(currentElement)
const { primitiveElement: inputRef, currentElement: inputElement } = usePrimitiveElement()
const nativeInput = computed(() => inputElement.value as HTMLInputElement | undefined)

useEventListener(() => nativeInput.value?.form, 'reset', (event) => {
  const input = nativeInput.value
  if (!input || event.target !== input.form)
    return

  const controlled = initiallyControlled || props.modelValue !== undefined
  const resetChecked = controlled ? checked.value : initialValue === props.trueValue
  // The browser applies defaultChecked after dispatch, before form.reset() returns.
  input.defaultChecked = resetChecked
  if (!controlled) {
    // A later listener can cancel the native reset.
    setTimeout(() => {
      if (!event.defaultPrevented && nativeInput.value === input && props.modelValue === undefined && input.checked === resetChecked)
        modelValue.value = initialValue
    }, 0)
  }
})

// Hidden form input is a sibling (not nested) of the control to avoid the
// `nested-interactive` a11y violation; forward the parent scope id for scoped styles.
const scopeIdAttrs = useForwardScopeId()
const ariaLabel = computed(() => props.id && currentElement.value ? (document.querySelector(`[for="${props.id}"]`) as HTMLLabelElement)?.innerText : undefined)

const agentContext = provideSwitchRootContext({
  checked,
  toggleCheck,
  disabled,
})
useAgentRegistration('switch', agentContext, props, currentElement)
</script>

<template>
  <Primitive
    :id="id"
    :ref="forwardRef"
    role="switch"
    :type="as === 'button' ? 'button' : undefined"
    :value="value"
    :aria-label="$attrs['aria-label'] || ariaLabel"
    :aria-checked="checked"
    :aria-required="required"
    :data-state="checked ? 'checked' : 'unchecked'"
    :data-disabled="disabled ? '' : undefined"
    :as-child="asChild"
    :as="as"
    :disabled="disabledAttr(disabled, props.as, props.asChild)"
    v-bind="{ ...scopeIdAttrs, ...$attrs }"
    @click="toggleCheck"
    @keydown.enter.prevent="toggleCheck"
  >
    <slot
      :model-value="modelValue"
      :checked="checked"
    />
  </Primitive>

  <VisuallyHiddenInput
    v-if="isFormControl && name"
    ref="inputRef"
    type="checkbox"
    :name="name"
    :disabled="disabled"
    :required="required"
    :value="value"
    :checked="checked"
    v-bind="scopeIdAttrs"
  />
</template>
