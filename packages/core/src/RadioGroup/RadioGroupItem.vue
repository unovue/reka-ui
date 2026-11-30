<script lang="ts">
import type { ComputedRef } from 'vue'
import type { RadioProps } from './Radio.vue'
import type { SelectEvent } from './utils'
import { createRekaContext, useForwardElement, useForwardScopeId } from '@/shared'

export interface RadioGroupItemProps extends Omit<RadioProps, 'checked'> {}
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
import { mergeProps } from 'vue'
import { useRovingFocusItem } from '@/RovingFocus/useRovingFocusItem'
import { useUntrackedAttrs } from '@/shared/splitWrapperAttrs'
import { useAgentItem } from '@/shared/useAgentRegistration'
import Radio from './Radio.vue'
import { injectRadioGroupRootContext } from './RadioGroupRoot.vue'
import { getRadioGroupItemState, preventEnterKeydown } from './useRadioGroup'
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
// `useRadioGroup()`); the leaf `Radio` binds the attrs from the same builder, so
// only that state is read here and handed down as props.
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
// `RadioGroupItem` sets `inheritAttrs: false` and wraps the multi-root `Radio`, so the
// parent's scoped-style id is not auto-forwarded; pass it through manually so consumer
// `<style scoped>` keeps working. (issue #2751)
const scopeIdAttrs = useForwardScopeId()

// Arrow-key navigation (as a composable; the group handles the keys).
const roving = useRovingFocusItem({
  element: currentElement,
  focusable: () => !disabled.value,
  active: () => checked.value,
})!

// Fallthrough attrs, read in render only: an attrs change re-renders the part.
const attrs = useUntrackedAttrs()
</script>

<template>
  <Radio
    v-bind="mergeProps(roving.attrs(), { ...scopeIdAttrs, ...attrs, ...props })"
    :ref="forwardRef"
    :checked="checked"
    :required="required"
    :disabled="disabled"
    @update:checked="(_checked, details) => rootContext.changeModelValue(value, 'item-press', details?.event)"
    @select="emits('select', $event)"
    @keydown="preventEnterKeydown"
    @focus="handleFocus"
  >
    <slot
      :checked="checked"
      :required="required"
      :disabled="disabled"
    />
  </Radio>
</template>
