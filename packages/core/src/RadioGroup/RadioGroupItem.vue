<script lang="ts">
import type { ComputedRef } from 'vue'
import type { SelectEvent } from './utils'
import type { PrimitiveProps } from '@/Primitive'
import type { AcceptableValue, FormFieldProps } from '@/shared/types'
import { createRekaContext, getRootNode, useFormControl, useForwardElement, useForwardScopeId } from '@/shared'

export interface RadioGroupItemProps extends PrimitiveProps, Omit<FormFieldProps, 'form'> {
  id?: string
  /** The value given as data when submitted with a `name`. */
  value?: AcceptableValue
  /** When `true`, prevents the user from interacting with the radio item. */
  disabled?: boolean
}
export type RadioGroupItemEmits = {
  select: [event: SelectEvent]
}

export interface RadioGroupItemContext {
  disabled: ComputedRef<boolean>
  checked: ComputedRef<boolean>
}

export const [injectRadioGroupItemContext, provideRadiogroupItemContext]
  = createRekaContext<RadioGroupItemContext>('RadioGroupItem')
</script>

<script setup lang="ts">
import { getCurrentInstance, mergeProps } from 'vue'
import { renderAsControl } from '@/Primitive/renderAs'
import { useRovingFocusItem } from '@/RovingFocus/useRovingFocusItem'
import { emitToAttrs, hasModelListener, omitModelAttrs } from '@/shared/modelListenerAttrs'
import { useUntrackedAttrs } from '@/shared/splitWrapperAttrs'
import { useAgentItem } from '@/shared/useAgentRegistration'
import { emitControlledChange } from '@/shared/useControllableState'
import { VisuallyHiddenInput } from '@/VisuallyHidden'
import { injectRadioGroupRootContext } from './RadioGroupRoot.vue'
import { getRadioGroupItemState, getRadioSurface, preventEnterKeydown } from './useRadioGroup'
import { isArrowKeyPressed } from './utils'

defineOptions({
  inheritAttrs: false,
})

const props = withDefaults(defineProps<RadioGroupItemProps>(), {
  disabled: false,
  as: 'button',
})

const emits = defineEmits<RadioGroupItemEmits>()

defineSlots<{
  default?: (props: {
    /** Current checked state */
    checked: typeof checked.value
    /** Required state */
    required: typeof required.value
    /** Disabled state */
    disabled: typeof disabled.value
  }) => any
}>()

const { forwardRef, currentElement, expose } = useForwardElement()
defineExpose(expose)

const rootContext = injectRadioGroupRootContext()

// checked (`isEqual(modelValue, value)`) and the group-inherited disabled/required
// come from the state the shared surface builder derives from (single source with
// `useRadioGroup()`).
const { checked, disabled, required } = getRadioGroupItemState(rootContext, () => props.value, () => props.disabled, () => props.required)

provideRadiogroupItemContext({ disabled, checked })
useAgentItem(rootContext, props, currentElement)

function handleFocus() {
  // Read now: a fast tap's keyup can land before the deferred selection runs.
  const triggeredByArrowKey = isArrowKeyPressed()
  setTimeout(() => {
    /**
     * Our `RovingFocusGroup` will focus the radio when navigating with arrow keys
     * and we need to 'check' it in that case. We click it to 'check' it (instead
     * of updating `context.value`) so that the radio change event fires.
     */
    const element = currentElement.value
    if (!triggeredByArrowKey || !element?.isConnected || disabled.value)
      return
    // Read focus from the radio's own root so this also works inside a closed shadow root.
    const root = element.getRootNode() as Document | ShadowRoot
    if (root.activeElement === element)
      element.click()
  }, 0)
}
// The item's own listeners, chained after the roving and consumer ones.
const itemListeners = { onKeydown: preventEnterKeydown, onFocus: handleFocus }

// `RadioGroupItem` sets `inheritAttrs: false` and renders a hidden input next to
// its element, so the parent's scoped-style id is not auto-forwarded; pass it
// through manually so consumer `<style scoped>` keeps working. (issue #2751)
const scopeIdAttrs = useForwardScopeId()

// Arrow-key navigation (as a composable; the group handles the keys).
const roving = useRovingFocusItem({
  element: currentElement,
  focusable: () => !disabled.value,
  active: () => checked.value,
})!

const isFormControl = useFormControl(currentElement, { get form() { return rootContext.form?.value } })

// Fallthrough attrs, read in render only: an attrs change re-renders the part.
const attrs = useUntrackedAttrs()

// A consumer `beforeUpdate:checked` / `update:checked` listener hears the press
// (and can cancel it), with the group's change chained after the
// `update:checked` listeners as before, and a `checked` attr is not rendered.
const instance = getCurrentInstance()
function commitCheck(_checked: boolean, details: { event?: Event }) {
  rootContext.changeModelValue(props.value, 'item-press', details.event)
}
function onCheckedChange(_checked: true, event: MouseEvent) {
  // A press on the checked radio changes nothing.
  if (checked.value)
    return
  if (!hasModelListener(attrs, 'checked'))
    return commitCheck(true, { event })
  emitControlledChange((name, value, details) => emitToAttrs(instance, attrs, name, [value, details], name === 'update:checked' ? commitCheck : undefined), 'checked', true, 'item-press', event)
}

// role/aria-checked/disabled/value/required/name + data-state/data-disabled and
// the click protocol (`radio.select` → check → in-form propagation stop) come
// from the shared surface builder.
const radio = getRadioSurface({
  checked,
  disabled,
  required,
  value: () => props.value,
  name: () => props.name,
  onSelect: event => emits('select', event),
  isFormControl,
  onCheckedChange,
})

// DOM-bound: resolves the associated `[for]` label text through the element's
// root (shadow-safe).
function ariaLabel() {
  const element = props.id ? currentElement.value : undefined
  return element ? (getRootNode(element).querySelector(`[for="${props.id}"]`) as HTMLLabelElement)?.innerText : undefined
}

// Listener order is part of the contract: consumer listeners run before the
// surface's click (they observe the pre-check state), so its `onClick` is bound
// separately, after the attrs. Consumer attrs win over the surface's attrs; the
// roving attrs come before the consumer's, as they did.
function elementProps() {
  const { onClick: _onClick, ...radioAttrs } = radio.attrs.value
  return mergeProps(radioAttrs, mergeProps(roving.attrs(), { ...scopeIdAttrs, ...omitModelAttrs(attrs, 'checked', ['checked']) }, itemListeners))
}
</script>

<template>
  <component
    :is="renderAsControl(as, asChild)"
    :id="id"
    :ref="forwardRef"
    :type="as === 'button' ? 'button' : undefined"
    :aria-label="ariaLabel()"
    v-bind="elementProps()"
    @click="radio.props.value.onClick"
  >
    <slot
      :checked="checked"
      :required="required"
      :disabled="disabled"
    />
  </component>

  <VisuallyHiddenInput
    v-if="name && isFormControl"
    type="radio"
    tabindex="-1"
    :value="value"
    :checked="!!checked"
    :name="name"
    :form="rootContext.form?.value || undefined"
    :disabled="disabled"
    :required="required"
  />
</template>
