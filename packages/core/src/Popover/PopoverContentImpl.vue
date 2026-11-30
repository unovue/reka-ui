<script lang="ts">
import type {
  DismissableLayerDismissDetails,
  DismissableLayerEmits,
  DismissableLayerProps,
  FocusOutsideEvent,
  PointerDownOutsideEvent,
} from '@/DismissableLayer'
import type { FocusScopeProps } from '@/FocusScope'
import type { PopperContentProps } from '@/Popper'
import { reactiveOmit } from '@vueuse/shared'

export type PopoverContentImplEmits = DismissableLayerEmits & {
  /**
   * Event handler called when auto-focusing on open.
   * Can be prevented.
   */
  openAutoFocus: [event: Event]
  /**
   * Event handler called when auto-focusing on close.
   * Can be prevented.
   */
  closeAutoFocus: [event: Event]
}

export interface PopoverContentImplProps extends PopperContentProps, DismissableLayerProps {
  /**
   * Id of the element, which the trigger's `aria-controls` points at.
   * Auto-generated when not provided.
   */
  id?: string
}

interface PopoverContentImplPrivateProps extends PopoverContentImplProps {
  /**
   * Whether focus should be trapped within the `MenuContent`
   * @defaultValue false
   */
  trapFocus?: FocusScopeProps['trapped']
  /** Element left interactive through the modal internal backdrop (the trigger). */
  backdropCutout?: HTMLElement | null
  /** Internal: whether a kept-mounted content is currently shown. */
  present?: boolean
}
</script>

<script setup lang="ts">
import { computed, getCurrentInstance, mergeProps } from 'vue'
import { DISMISSABLE_LAYER_WRAPPER, dismissableLayerOptions, useDismissableLayer } from '@/DismissableLayer/useDismissableLayer'
import { FOCUS_SCOPE_WRAPPER, focusScopeOptions, useFocusScope } from '@/FocusScope/useFocusScope'
import { PopperContent } from '@/Popper'
import { useContentElement, useContentMounted, useFocusGuards, useForwardElement, useForwardProps } from '@/shared'
import { liveWrapperProp, splitWrapperAttrs } from '@/shared/splitWrapperAttrs'
import { injectPopoverRootContext } from './PopoverRoot.vue'
import { getPopoverContentSurface } from './usePopover'

defineOptions({
  inheritAttrs: false,
})

const props = withDefaults(defineProps<PopoverContentImplPrivateProps>(), { present: true })
const emits = defineEmits<PopoverContentImplEmits>()

const forwarded = useForwardProps(reactiveOmit(props, 'trapFocus', 'disableOutsidePointerEvents', 'backdropCutout', 'present'))
const { forwardRef, currentElement, expose } = useForwardElement()
defineExpose(expose)

const rootContext = injectPopoverRootContext()
useFocusGuards(currentElement)
// The trigger's `aria-controls` points at the id this element rendered (a hydrated element
// keeps the server's), and only while it is rendered.
useContentElement(rootContext, currentElement)
useContentMounted(rootContext, currentElement)

// id/role/aria-labelledby/data-state come from the shared surface builder
// (single source with `usePopover()`); the focus scope, the dismissable layer
// (which hands the dismiss reason + event to `onOpenChange`), PopperContent
// and the `--reka-popover-*` CSS variables stay in the SFC.
const content = getPopoverContentSurface(rootContext)

// The content was `<FocusScope as-child>` around `<DismissableLayer
// as-child>` around `PopperContent`; both wrappers are composables on its
// element now. Each `*Wrapper` is what that component received, merged as the
// template merged it: the content's attrs fell through over the root
// `FocusScope`'s bindings, and each as-child slot merged what its component
// rendered under the next one's bindings. So consumer attrs named after their
// props and events still configure them, and never render. (`$attrs` read
// through the instance proxy tracks.) Values that follow the open state are
// not merged in, so that an open or a close does not split the attrs again:
// each is read live through `liveWrapperProp`, with the precedence the merge
// gave it. Add a new one there too, not to the merged object.
const instance = getCurrentInstance()!
const focusScopeWrapper = computed(() => splitWrapperAttrs(mergeProps({
  asChild: true,
  loop: true,
  onMountAutoFocus: (event: Event) => emits('openAutoFocus', event),
  onUnmountAutoFocus: (event: Event) => emits('closeAutoFocus', event),
}, instance.proxy!.$attrs), FOCUS_SCOPE_WRAPPER))
const getFocusScopeWrapper = () => focusScopeWrapper.value
// The content's attrs came after these: a consumer attr wins.
const scope = useFocusScope({
  ...focusScopeOptions(currentElement, getFocusScopeWrapper),
  trapped: liveWrapperProp(getFocusScopeWrapper, 'trapped', () => props.trapFocus, true),
  present: liveWrapperProp(getFocusScopeWrapper, 'present', () => props.present, true),
})
const layerWrapper = computed(() => splitWrapperAttrs(mergeProps(mergeProps(scope.attrs(), focusScopeWrapper.value.rest), {
  asChild: true,
  onPointerDownOutside: (event: PointerDownOutsideEvent) => emits('pointerDownOutside', event),
  onInteractOutside: (event: PointerDownOutsideEvent | FocusOutsideEvent) => emits('interactOutside', event),
  onEscapeKeyDown: (event: KeyboardEvent) => emits('escapeKeyDown', event),
  onFocusOutside: (event: FocusOutsideEvent) => emits('focusOutside', event),
  onDismiss: (details: DismissableLayerDismissDetails) => rootContext.onOpenChange(false, details.reason, details.event),
}), DISMISSABLE_LAYER_WRAPPER))
const getLayerWrapper = () => layerWrapper.value
// These came after the content's attrs: the content's own value wins.
const layer = useDismissableLayer({
  ...dismissableLayerOptions(currentElement, getLayerWrapper),
  // A closing content hands Escape and outside interaction back to the layer
  // below at once, while it animates out.
  present: liveWrapperProp(getLayerWrapper, 'present', () => rootContext.open.value && props.present, false),
  disableOutsidePointerEvents: liveWrapperProp(getLayerWrapper, 'disableOutsidePointerEvents', () => props.disableOutsidePointerEvents, false),
  backdropCutout: liveWrapperProp(getLayerWrapper, 'backdropCutout', () => props.backdropCutout, false),
})
</script>

<template>
  <PopperContent
    :ref="forwardRef"
    scope="popover"
    :present="props.present"
    v-bind="mergeProps(layer.attrs(), layerWrapper.rest, forwarded, content.attrs.value, props.id ? { id: props.id } : {})"
    :style="{
      '--reka-popover-content-transform-origin':
        'var(--reka-popper-transform-origin)',
      '--reka-popover-content-available-width':
        'var(--reka-popper-available-width)',
      '--reka-popover-content-available-height':
        'var(--reka-popper-available-height)',
      '--reka-popover-trigger-width': 'var(--reka-popper-anchor-width)',
      '--reka-popover-trigger-height': 'var(--reka-popper-anchor-height)',
    }"
  >
    <slot />
  </PopperContent>
</template>
