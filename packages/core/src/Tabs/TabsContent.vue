<script lang="ts">
import type { PrimitiveProps } from '@/Primitive'
import type { StringOrNumber } from '@/shared/types'
import { useForwardElement } from '@/shared'

export interface TabsContentProps extends PrimitiveProps {
  /** A unique value that associates the content with a trigger. */
  value: StringOrNumber
  /**
   * Id of the element, which the trigger with the same `value` points its
   * `aria-controls` at. Defaults to one derived from the Root's id and `value`.
   */
  id?: string
  /**
   * Used to force mounting when more control is needed. Useful when
   * controlling animation with Vue animation libraries.
   */
  forceMount?: boolean
}
</script>

<script setup lang="ts">
import { mergeProps, onMounted, onScopeDispose, shallowRef, watch } from 'vue'
import { ManagedPresence } from '@/Presence/usePresence'
import { renderAs } from '@/Primitive/renderAs'
import { useUntrackedAttrs } from '@/shared/splitWrapperAttrs'
import { onNextFrame } from '@/shared/timeout'
import { injectTabsRootContext } from './TabsRoot.vue'
import { getTabsContentSurface } from './useTabs'
import { useHydratedId, useTabsPartId } from './utils'

defineOptions({ inheritAttrs: false })

const props = defineProps<TabsContentProps>()

const { forwardRef, currentElement, expose } = useForwardElement()
defineExpose(expose)
const rootContext = injectTabsRootContext()
const surface = getTabsContentSurface(rootContext, () => props.value)
const hydratedId = useHydratedId(currentElement, surface.attrs)
// Without a hydrated id, `value` and `id` are the part's own props.
useTabsPartId(rootContext.customContentIds, props, hydratedId)

// id/role/aria-labelledby/tabindex + data-state/data-orientation from the shared
// surface builder (selection is read from its `state`, not re-derived); the
// presence (an inactive panel leaves the DOM, element and all, unless
// `unmountOnHide` is off: #2476), the registration, `hidden`, and the
// mount-animation `style` stay in the SFC.

// No mount animation either while the root has yet to select its first tab
// (`undefined`): the automatic selection lands before the next frame. A panel
// that starts inactive under a selected root never suppresses it, so it gets
// a constant instead of a ref and a mount hook.
const preventedRef = surface.state.value.state === 'checked' || rootContext.modelValue.value === undefined
  ? shallowRef(true)
  : undefined
if (preventedRef) {
  onMounted(() => {
    onNextFrame(() => {
      preventedRef.value = false
    })
  })
}

// What a `<Presence>` around the element did, without its component instance:
// the same state, transitions and lifecycle attributes.
const present = () => props.forceMount || surface.state.value.state === 'checked'
const presence = new ManagedPresence(present(), currentElement)

// The trigger's `aria-controls` names the panel only while the panel
// element is in the DOM, which with `unmountOnHide` is only while it is shown.
// A `value` change moves the registration to the new value. The same watcher
// then runs what the `Presence` watcher on `[present, node]` did.
watch(
  [currentElement, () => props.value, present, () => presence.node()],
  ([element, value, isPresent, node], [prevElement, previous, prevPresent, prevNode]) => {
    if (prevPresent !== undefined && (element !== prevElement || value !== previous)) {
      rootContext.unregisterContent(previous as StringOrNumber)
      if (element)
        rootContext.registerContent(value)
    }
    presence.update(isPresent, node, prevPresent, prevNode)
  },
  { immediate: true },
)

// With the scope rather than `onBeforeUnmount`: it stops on unmount too, without a hook of its own.
onScopeDispose(() => {
  rootContext.unregisterContent(props.value)
})

// Fallthrough attrs, read in render only: an attrs change re-renders the part.
const attrs = useUntrackedAttrs()

function renderAttrs() {
  const own = surface.attrs.value
  const isPresent = presence.isPresent()
  return mergeProps(
    {
      ...own,
      id: props.id || own.id,
      hidden: !isPresent,
      ...presence.statusAttrs(),
      style: { animationDuration: preventedRef?.value ? '0s' : undefined },
    },
    attrs,
    // Last: a `display` from the consumer (inline, or a `flex` class) would show the hidden panel.
    isPresent ? {} : { style: { display: 'none' } },
  )
}
</script>

<template>
  <component
    :is="renderAs(as, asChild)"
    v-if="!rootContext.unmountOnHide.value || present() || presence.isPresent()"
    v-bind="renderAttrs()"
    :ref="forwardRef"
  >
    <slot />
  </component>
</template>
