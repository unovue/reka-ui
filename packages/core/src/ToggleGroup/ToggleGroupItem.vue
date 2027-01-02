<script lang="ts">
import type { AcceptableValue } from '@/shared/types'
import type { ToggleProps } from '@/Toggle'
import { useForwardElement, useForwardScopeId } from '@/shared'

export interface ToggleGroupItemProps extends Omit<ToggleProps, 'name' | 'form' | 'required' | 'modelValue' | 'defaultValue'> {
  /**
   * A string value for the toggle group item. All items within a toggle group should use a unique value.
   */
  value: AcceptableValue
}
</script>

<script setup lang="ts">
import { computed, getCurrentInstance, mergeProps } from 'vue'
import { renderAsControl } from '@/Primitive/renderAs'
import { useRovingFocusItem } from '@/RovingFocus/useRovingFocusItem'
import { emitToAttrs, hasModelListener, omitModelAttrs } from '@/shared/modelListenerAttrs'
import { ownElementProps } from '@/shared/partSurface'
import { useUntrackedAttrs } from '@/shared/splitWrapperAttrs'
import { useAgentItem } from '@/shared/useAgentRegistration'
import { emitControlledChange } from '@/shared/useControllableState'
import { injectToggleGroupRootContext } from './ToggleGroupRoot.vue'
import { getToggleGroupItemSurface } from './useToggleGroup'

defineOptions({
  // `$attrs` are merged under the roving bindings and over the toggle's own:
  // the precedence the former nested `Toggle` gave them.
  inheritAttrs: false,
})

const props = withDefaults(defineProps<ToggleGroupItemProps>(), {
  as: 'button',
})

defineSlots<{
  default?: (props: {
    /** Current value */
    modelValue: boolean | null | undefined
    /** Current state */
    state: typeof surface.state.value.state
    /** Current pressed state */
    pressed: boolean | null | undefined
    /** Current disabled state */
    disabled: boolean
  }) => any
}>()

const rootContext = injectToggleGroupRootContext()
// pressed/disabled and the toggle attrs (`aria-pressed`, `disabled`,
// `data-state`, `data-disabled`) come from the shared surface builder (single
// derivation with `useToggleGroup().getItemSurface`).
const surface = getToggleGroupItemSurface(rootContext, () => props.value, () => props.disabled)
const disabled = computed(() => surface.state.value.disabled)
const pressed = computed(() => surface.state.value.state === 'checked')

const { forwardRef, currentElement, expose } = useForwardElement()
defineExpose(expose)
useAgentItem(rootContext, props, currentElement)
// `ToggleGroupItem` renders a two-node fragment, so the parent's scoped-style id
// is not auto-forwarded; pass it through manually so consumer `<style scoped>` works.
const scopeIdAttrs = useForwardScopeId()

// Arrow-key navigation (as a composable; the group handles the keys). A group
// switching `rovingFocus` re-mounts its items, so this is decided once.
const roving = rootContext.rovingFocus.value
  ? useRovingFocusItem({
      element: currentElement,
      focusable: () => !disabled.value,
      active: () => pressed.value,
    })
  : null

// Fallthrough attrs, read in render only: an attrs change re-renders the part.
const attrs = useUntrackedAttrs()

// The props a toggle takes that an item does not: a consumer attr for one is
// not rendered.
const TOGGLE_ONLY_PROPS = ['name', 'form', 'required', 'modelValue', 'defaultValue']

// A press changes the group's value (reason `item-press`). A consumer
// `beforeUpdate:modelValue` / `update:modelValue` listener hears it, with the
// toggle's reason `trigger-press`, and can cancel it; the group's change is
// chained after the `update:modelValue` listeners, as before.
const instance = getCurrentInstance()
function commitPress(_pressed: boolean, details: { event?: Event }) {
  rootContext.changeModelValue(props.value, 'item-press', details.event)
}
function onClick(event: MouseEvent) {
  if (disabled.value)
    return
  if (!hasModelListener(attrs, 'modelValue'))
    return commitPress(true, { event })
  emitControlledChange((name, value, details) => emitToAttrs(instance, attrs, name, [value, details], name === 'update:modelValue' ? commitPress : undefined), 'modelValue', !pressed.value, 'trigger-press', event)
}

// The template renders the fragment a `Toggle` renders: its element, then the
// slot of its hidden input, which a group item never fills (`v-if="false"`).
// Same nodes as before, and no scoped-style fallthrough onto the element.
//
// Consumer attrs win over the toggle attrs, roving attrs win over the consumer
// attrs, and the click handler runs after the consumer's (which observes the
// pre-press state). Without attrs or roving focus, nothing is merged but the
// toggle attrs.
function elementProps() {
  const { onClick: _onClick, ...toggleAttrs } = surface.attrs.value
  const own = { ...scopeIdAttrs, value: props.value }
  const consumer = ownElementProps(omitModelAttrs(attrs, 'modelValue', TOGGLE_ONLY_PROPS), roving ? mergeProps(roving.attrs(), own) : own)
  return mergeProps(toggleAttrs, consumer)
}
</script>

<template>
  <component
    :is="renderAsControl(as, asChild)"
    :ref="forwardRef"
    :type="as === 'button' ? 'button' : undefined"
    v-bind="elementProps()"
    @click="onClick"
  >
    <slot
      :model-value="pressed"
      :disabled="disabled"
      :pressed="pressed"
      :state="surface.state.value.state"
    />
  </component>
  <template v-if="false" />
</template>
