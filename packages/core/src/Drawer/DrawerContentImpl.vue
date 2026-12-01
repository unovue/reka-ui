<script lang="ts">
import type {
  DismissableLayerEmits,
  DismissableLayerProps,
} from '@/DismissableLayer'

export type DrawerContentImplEmits = DismissableLayerEmits & {
  openAutoFocus: [event: Event]
  closeAutoFocus: [event: Event]
}

export interface DrawerContentImplProps extends DismissableLayerProps {
  trapFocus?: boolean
  /**
   * Initial focus target when the drawer opens.
   * - `true` / default: focus the first focusable element inside
   * - `false`: do not focus anything
   * - element ref: focus that specific element
   */
  initialFocus?: boolean | HTMLElement | null
  /**
   * Final focus target when the drawer closes.
   * - `true` / default: focus the trigger
   * - `false`: do not restore focus
   * - element ref: focus that specific element
   */
  finalFocus?: boolean | HTMLElement | null
}
</script>

<script setup lang="ts">
import { computed, getCurrentInstance, mergeProps } from 'vue'
import { DISMISSABLE_LAYER_WRAPPER, dismissableLayerOptions, useDismissableLayer } from '@/DismissableLayer/useDismissableLayer'
import { FOCUS_SCOPE_WRAPPER, focusScopeOptions, useFocusScope } from '@/FocusScope/useFocusScope'
import { renderAs } from '@/Primitive/renderAs'
import { useContentElement, useContentMounted, useForwardElement } from '@/shared'
import { liveWrapperProp, splitWrapperAttrs } from '@/shared/splitWrapperAttrs'
import { injectDrawerRootContext } from './DrawerRoot.vue'
import { useDrawerContent } from './useDrawer'
import { registerDrawerCssProperties } from './utils'

defineOptions({
  inheritAttrs: false,
})

const props = withDefaults(defineProps<DrawerContentImplProps & {
  /** Whether the content is currently visible. Forwarded to the focus scope and
   * the dismissable layer, so a force-mounted drawer auto-focuses on open and
   * stays out of the layer and scope stacks while closed. */
  present?: boolean
}>(), {
  initialFocus: true,
  finalFocus: true,
  present: true,
})
const emits = defineEmits<DrawerContentImplEmits>()

const rootContext = injectDrawerRootContext()
const { forwardRef, currentElement, expose } = useForwardElement()
// The trigger's `aria-controls` points at the id this element rendered (a hydrated element
// keeps the server's), and only while it is rendered.
useContentElement(rootContext, currentElement)
useContentMounted(rootContext, currentElement)
defineExpose(expose)

registerDrawerCssProperties()

// Snap points, swipe dismiss, dismiss reasons and the
// nested-drawer CSS vars live in the composable; the focus scope and the
// dismissable layer stay here. `$attrs` merges AFTER the surface (consumer attrs win, handlers chain).
const {
  content,
  onDismiss,
  onEscapeKeyDown,
  onPointerDownOutside,
  onFocusOutside,
  onInteractOutside,
  onMountAutoFocus,
} = useDrawerContent({
  rootContext,
  contentElement: currentElement,
  initialFocus: () => props.initialFocus,
  onEscapeKeyDown: event => emits('escapeKeyDown', event),
  onPointerDownOutside: event => emits('pointerDownOutside', event),
  onFocusOutside: event => emits('focusOutside', event),
  onInteractOutside: event => emits('interactOutside', event),
  onOpenAutoFocus: event => emits('openAutoFocus', event),
})

// The content was `<FocusScope as-child>` around a `<DismissableLayer>` that
// rendered its element; both are composables on that element now. Each
// `*Wrapper` is what that component received, merged as the template merged
// it: the content's attrs fell through over the root `FocusScope`'s bindings,
// and its as-child slot merged what it rendered under the layer's. So
// consumer attrs named after their props and events still configure them,
// and never render. (`$attrs` read through the instance proxy tracks.)
const instance = getCurrentInstance()!
const focusScopeWrapper = computed(() => splitWrapperAttrs(mergeProps({
  asChild: true,
  loop: true,
  onMountAutoFocus,
  onUnmountAutoFocus: (event: Event) => emits('closeAutoFocus', event),
}, instance.proxy!.$attrs), FOCUS_SCOPE_WRAPPER))
const getFocusScopeWrapper = () => focusScopeWrapper.value
// The focus scope's values that follow the open state are not merged in, so that
// an open or a close does not split the attrs again: each is read live through
// `liveWrapperProp`, with the precedence the merge gave it (the content's attrs
// came after these: a consumer attr wins). Add a new one there too, not to the
// merged object. The layer's are still merged: the surface's attrs, which
// change with the open state, reach the element through its `rest`. The
// content's attrs come in again after the surface's, so that a consumer attr
// still wins over it, but only what the focus scope left (its `rest`): a focus
// scope prop or listener given as an attr configures the focus scope alone, and
// never renders.
const scope = useFocusScope({
  ...focusScopeOptions(currentElement, getFocusScopeWrapper),
  trapped: liveWrapperProp(getFocusScopeWrapper, 'trapped', () => props.trapFocus, true),
  present: liveWrapperProp(getFocusScopeWrapper, 'present', () => props.present, true),
})
const layerWrapper = computed(() => splitWrapperAttrs(mergeProps(mergeProps(scope.attrs(), focusScopeWrapper.value.rest), mergeProps({
  as: props.as,
  asChild: props.asChild,
  present: props.present,
  // Closed but still animating out: the layer below takes Escape and presses.
  exiting: !rootContext.open.value,
  disableOutsidePointerEvents: props.disableOutsidePointerEvents,
}, mergeProps(content.attrs.value, focusScopeWrapper.value.rest), {
  onDismiss,
  onEscapeKeyDown,
  onFocusOutside,
  onInteractOutside,
  onPointerDownOutside,
})), DISMISSABLE_LAYER_WRAPPER))
const layer = useDismissableLayer(dismissableLayerOptions(currentElement, () => layerWrapper.value))
</script>

<template>
  <component
    :is="renderAs(as, asChild)"
    :ref="forwardRef"
    v-bind="mergeProps(layer.attrs(), layerWrapper.rest)"
  >
    <slot />
  </component>
</template>
