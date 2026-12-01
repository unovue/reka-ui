<script lang="ts">
import type { PrimitiveProps } from '@/Primitive'
import type { StringOrNumber } from '@/shared/types'
import { useForwardElement } from '@/shared'

export interface TabsTriggerProps extends PrimitiveProps {
  /** A unique value that associates the trigger with a content. */
  value: StringOrNumber
  /** When `true`, prevents the user from interacting with the tab. */
  disabled?: boolean
  /**
   * Id of the element, which the content with the same `value` points its
   * `aria-labelledby` at. Defaults to one derived from the Root's id and `value`.
   */
  id?: string
}
</script>

<script setup lang="ts">
import { mergeProps, onActivated, onDeactivated, onScopeDispose } from 'vue'
import { renderAsControl } from '@/Primitive/renderAs'
import { useRovingFocusItem } from '@/RovingFocus/useRovingFocusItem'
import { useUntrackedAttrs } from '@/shared/splitWrapperAttrs'
import { useAgentItem } from '@/shared/useAgentRegistration'
import { injectTabsRootContext } from './TabsRoot.vue'
import { getTabsTriggerSurface } from './useTabs'
import { isInsideKeepAlive, useHydratedId, useTabsPartId } from './utils'

defineOptions({
  // `$attrs` are merged under the roving and trigger bindings: the precedence
  // the former `RovingFocusItem` wrapper gave them.
  inheritAttrs: false,
})

const props = withDefaults(defineProps<TabsTriggerProps>(), {
  disabled: false,
  as: 'button',
})

const { forwardRef, currentElement, expose } = useForwardElement()
defineExpose(expose)
const rootContext = injectTabsRootContext()
// Registered for the root's automatic selection of the first enabled tab.
const entry = { element: currentElement, props }
useAgentItem(rootContext, props, currentElement)
rootContext.triggers?.add(entry)
onScopeDispose(() => rootContext.triggers?.delete(entry))
// A trigger cached by `KeepAlive` is out of the document while deactivated.
// The hooks cost two closures per trigger, so only a trigger that can be
// deactivated registers them.
if (isInsideKeepAlive()) {
  onDeactivated(() => rootContext.triggers?.delete(entry))
  onActivated(() => rootContext.triggers?.add(entry))
}

// id/aria/data-state + the mousedown/keydown/focus handlers all come from the
// shared surface builder (single source with `useTabs()`); the roving item
// (arrow-key nav, as a composable) and the tag-dependent `type` stay in the SFC.
const surface = getTabsTriggerSurface(rootContext, () => props.value, () => props.disabled)
const hydratedId = useHydratedId(currentElement, surface.attrs)
// Without a hydrated id, `value` and `id` are the part's own props.
useTabsPartId(rootContext.customTriggerIds, props, hydratedId)

const roving = useRovingFocusItem({
  element: currentElement,
  focusable: () => !props.disabled,
  active: () => surface.state.value.state === 'checked',
})!

function renderAttrs(attrs: Record<string, unknown>) {
  const own = surface.attrs.value
  return mergeProps(attrs, roving.attrs(), { type: props.as === 'button' ? 'button' : undefined, ...own, id: props.id || own.id })
}

// Fallthrough attrs, read in render only: an attrs change re-renders the part.
const consumerAttrs = useUntrackedAttrs()
</script>

<template>
  <component
    :is="renderAsControl(as, asChild)"
    :ref="forwardRef"
    v-bind="renderAttrs(consumerAttrs)"
  >
    <slot />
  </component>
</template>
