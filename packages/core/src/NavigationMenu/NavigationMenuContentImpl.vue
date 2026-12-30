<script lang="ts">
import type { ComputedRef, InjectionKey, Ref } from 'vue'
import type {
  DismissableLayerEmits,
  DismissableLayerProps,
} from '@/DismissableLayer'
import { useCollection } from '@/Collection'

export type NavigationMenuContentImplEmits = DismissableLayerEmits

export interface NavigationMenuContentImplProps extends DismissableLayerProps {}

/** Whether the content is animating out, by itself or inside one that is. */
const CONTENT_EXITING: InjectionKey<ComputedRef<boolean>> = Symbol('NavigationMenuContentExiting')
</script>

<script setup lang="ts">
import type { PrimitiveProps } from '@/Primitive'
import { computed, getCurrentInstance, inject, mergeProps, provide } from 'vue'
import { DISMISSABLE_LAYER_WRAPPER, dismissableLayerOptions, useDismissableLayer } from '@/DismissableLayer/useDismissableLayer'
import { renderAs } from '@/Primitive/renderAs'
import { useContentId, useContentMounted, useForwardElement } from '@/shared'
import { splitWrapperAttrs } from '@/shared/splitWrapperAttrs'
import { injectNavigationMenuItemContext } from './NavigationMenuItem.vue'
import { injectNavigationMenuContext } from './NavigationMenuRoot.vue'
import { mergeConsumerListenersFirst, useNavigationMenuContent } from './useNavigationMenu'

defineOptions({
  inheritAttrs: false,
})

const props = defineProps<NavigationMenuContentImplProps>()
const emits = defineEmits<NavigationMenuContentImplEmits>()

const { getItems } = useCollection({ key: 'NavigationMenu' })
const { forwardRef, currentElement, expose } = useForwardElement()
defineExpose(expose)

const menuContext = injectNavigationMenuContext()
const itemContext = injectNavigationMenuItemContext()
// A consumer `id` is the content's id; the trigger's `aria-controls` references it only while
// this element is rendered.
useContentId(itemContext, currentElement)
useContentMounted(itemContext, currentElement)

const {
  isLastActiveValue,
  content,
  onEscapeKeyDown,
  onPointerDownOutside,
  onFocusOutside,
  onDismiss,
} = useNavigationMenuContent({
  context: menuContext,
  itemContext,
  contentElement: currentElement as Ref<HTMLElement | undefined>,
  getItems: () => getItems().map(i => i.ref),
  emit: emits,
})

// The content was a `<DismissableLayer>` that rendered its element; the layer
// is a composable on that element now. `layerWrapper` is what the layer
// received, so consumer attrs named after its props and events still
// configure it, and never render. Consumer `@pointerenter` / `@pointerleave` /
// `@keydown` run before the content's own (as on the trigger and in v2).
// (`$attrs` read through the instance proxy tracks.)
const instance = getCurrentInstance()!
const layerWrapper = computed(() => splitWrapperAttrs(mergeProps(mergeConsumerListenersFirst(instance.proxy!.$attrs, { ...content.attrs.value, ...props }), {
  onEscapeKeyDown,
  onPointerDownOutside,
  onFocusOutside,
  onDismiss,
}), DISMISSABLE_LAYER_WRAPPER))
const layerOptions = dismissableLayerOptions(currentElement as Ref<HTMLElement | undefined>, () => layerWrapper.value)
// The last active content stays mounted while the viewport animates out, with the sub
// menus open in it: Escape and outside interactions are not theirs to take then. A
// menu of its own in there (e.g. in a Dialog the content opened) stays active.
const isAncestorExiting = inject(CONTENT_EXITING, undefined)
const isExiting = computed(() => isLastActiveValue.value || (!menuContext.isRootMenu && !!isAncestorExiting?.value))
provide(CONTENT_EXITING, isExiting)
const layer = useDismissableLayer({
  ...layerOptions,
  exiting: () => isExiting.value || layerOptions.exiting?.(),
})
</script>

<template>
  <component
    :is="renderAs(layerWrapper.props.as as PrimitiveProps['as'], layerWrapper.props.asChild as boolean | undefined)"
    :ref="forwardRef"
    v-bind="mergeProps(layer.attrs(), layerWrapper.rest)"
  >
    <slot />
  </component>
</template>
