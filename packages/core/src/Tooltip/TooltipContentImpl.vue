<script lang="ts">
import type { PopperContentProps } from '@/Popper'
import type { PrimitiveProps } from '@/Primitive'
import { containsComposed, useAncestorScroll, useContentElement, useContentMounted, useForwardElement } from '@/shared'
import { injectTooltipProviderContext } from './TooltipProvider.vue'

export type TooltipContentImplEmits = {
  /** Event handler called when focus moves to the destructive action after opening. It can be prevented by calling `event.preventDefault` */
  escapeKeyDown: [event: KeyboardEvent]
  /** Event handler called when a pointer event occurs outside the bounds of the component. It can be prevented by calling `event.preventDefault`. */
  pointerDownOutside: [event: Event]
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Symbol.iterator in value || Symbol.toStringTag in value)
    return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === null || Object.getPrototypeOf(prototype) === null
}

/**
 * The content props, then the provider's `content`, then the defaults: the
 * first value that isn't `null` or `undefined` wins, except that arrays
 * (`collisionBoundary`) are concatenated and plain objects (`collisionPadding`)
 * merged, each key again by the first value that isn't `null` or `undefined`.
 */
function mergeContentProps(...sources: Array<Record<string, any>>): Record<string, any> {
  const merged: Record<string, any> = {}
  for (const source of sources) {
    for (const key in source) {
      const value = source[key]
      const current = merged[key]
      if (value == null)
        continue
      if (current == null) {
        merged[key] = value
      }
      else if (Array.isArray(current) && Array.isArray(value)) {
        merged[key] = [...current, ...value]
      }
      else if (isPlainObject(current) && isPlainObject(value)) {
        const nested = { ...value }
        for (const inner in current) {
          if (current[inner] != null)
            nested[inner] = current[inner]
        }
        merged[key] = nested
      }
    }
  }
  return merged
}

export interface TooltipContentImplProps
  extends PrimitiveProps,
  Pick<
    PopperContentProps,
    | 'side'
    | 'sideOffset'
    | 'fallbackAxisSideDirection'
    | 'align'
    | 'alignOffset'
    | 'avoidCollisions'
    | 'collisionBoundary'
    | 'collisionPadding'
    | 'arrowPadding'
    | 'sticky'
    | 'hideWhenDetached'
    | 'positionStrategy'
    | 'updatePositionStrategy'
  > {
  /**
   * By default, screenreaders will announce the content inside
   * the component. If this is not descriptive enough, or you have
   * content that cannot be announced, use aria-label as a more
   * descriptive label.
   *
   * @defaultValue String
   */
  ariaLabel?: string
}
</script>

<script setup lang="ts">
import type { DismissableLayerDismissDetails, FocusOutsideEvent, PointerDownOutsideEvent } from '@/DismissableLayer'
import { unrefElement, useEventListener } from '@vueuse/core'
import { computed, getCurrentInstance, mergeProps, onBeforeUnmount, onMounted, onUpdated, shallowRef, watch } from 'vue'
import { DISMISSABLE_LAYER_WRAPPER, dismissableLayerOptions, useDismissableLayer } from '@/DismissableLayer/useDismissableLayer'
import { PopperContent } from '@/Popper'
import { splitWrapperAttrs } from '@/shared/splitWrapperAttrs'
import { VisuallyHidden } from '@/VisuallyHidden'
import { injectTooltipRootContext } from './TooltipRoot.vue'
import { getTooltipContentSurface, getTooltipLabelSurface } from './useTooltip'
import { TOOLTIP_OPEN } from './utils'

defineOptions({
  inheritAttrs: false,
})

const props = withDefaults(defineProps<TooltipContentImplProps>(), {
  avoidCollisions: undefined,
  asChild: undefined,
  hideWhenDetached: undefined,
})

const emits = defineEmits<TooltipContentImplEmits>()

const CONTENT_STYLE = {
  '--reka-tooltip-content-transform-origin': 'var(--reka-popper-transform-origin)',
  '--reka-tooltip-content-available-width': 'var(--reka-popper-available-width)',
  '--reka-tooltip-content-available-height': 'var(--reka-popper-available-height)',
  '--reka-tooltip-trigger-width': 'var(--reka-popper-anchor-width)',
  '--reka-tooltip-trigger-height': 'var(--reka-popper-anchor-height)',
}

const rootContext = injectTooltipRootContext()
const providerContext = injectTooltipProviderContext()

const { forwardRef, currentElement, expose } = useForwardElement()
defineExpose(expose)

// data-state / data-delayed on the content and id / role="tooltip" on the
// hidden label come from the shared surface builders (single source with
// `useTooltip()`); the PopperContent positioning, the CSS variables, the
// DismissableLayer wrapper and the scroll / TOOLTIP_OPEN listeners stay here.
// `$attrs` and the positioning props merge AFTER the surface, as before, so a
// consumer's explicit `data-state` still wins.
const content = getTooltipContentSurface(rootContext)
const label = getTooltipLabelSurface(rootContext)
// The element the trigger is described by: the trigger references the id it rendered, and
// only while it is rendered.
const description = shallowRef<InstanceType<typeof VisuallyHidden>>()
const descriptionElement = computed(() => unrefElement(description.value) as HTMLElement | undefined)
useContentElement(rootContext, descriptionElement)
useContentMounted(rootContext, descriptionElement)

// The hidden label repeats the content's text for screen readers. It is written
// to the DOM after each flush rather than rendered from a computed:
// `textContent` is not reactive, so a computed went stale when the text changed
// while open, and it only filled in once the element ref was set, which rendered
// the label again on every open. The label sits inside the content element, so
// its own text is left out of what is read, or each write would repeat it. The
// walk skips the label node itself, wherever it sits; with `asChild` it is a
// sibling of the content element and nothing is skipped. Only text and element
// nodes count: a comment's `textContent` is its data, and comments mark `v-if`
// and slot positions, which `element.textContent` skips.
function textWithout(node: Node, exclude: Node): string {
  if (node === exclude)
    return ''
  if (node.nodeType === Node.TEXT_NODE)
    return node.textContent ?? ''
  if (node.nodeType !== Node.ELEMENT_NODE)
    return ''
  let text = ''
  for (const child of node.childNodes)
    text += textWithout(child, exclude)
  return text
}

// An `ariaLabel` prop is rendered by the template, so it is in the server
// markup and the label needs nothing from the DOM. Without it the label is a
// separate childless element, filled in here: Vue never patches its children,
// and a label with no slot is not updated each time the content renders.
function syncLabel() {
  const labelElement = descriptionElement.value
  const contentElement = currentElement.value
  if (props.ariaLabel || !labelElement || !contentElement)
    return
  const text = textWithout(contentElement, labelElement)
  if (labelElement.textContent !== text)
    labelElement.textContent = text
}

// Text changes inside the slot do not update this component, so the label also
// follows the content's DOM while it is mounted. With `asChild` the consumer can
// replace the content element, so the observer moves to each new element.
let observer: MutationObserver | undefined
watch(currentElement, (contentElement) => {
  observer?.disconnect()
  syncLabel()
  if (!contentElement || typeof MutationObserver === 'undefined')
    return
  observer ??= new MutationObserver((records) => {
    const labelElement = descriptionElement.value
    if (records.some(record => !labelElement?.contains(record.target)))
      syncLabel()
  })
  observer.observe(contentElement, { characterData: true, childList: true, subtree: true })
}, { flush: 'post' })
onMounted(syncLabel)
onUpdated(syncLabel)
onBeforeUnmount(() => observer?.disconnect())

const popperContentProps = computed(() => {
  const { ariaLabel: _, ...restProps } = props

  return mergeContentProps(restProps, providerContext.content.value ?? {}, {
    side: 'top',
    sideOffset: 0,
    align: 'center',
    avoidCollisions: true,
    collisionBoundary: [],
    collisionPadding: 0,
    arrowPadding: 0,
    sticky: 'partial',
    hideWhenDetached: false,
  } satisfies TooltipContentImplProps)
})

// Close the tooltip if the trigger is scrolled (also inside a shadow root)
useAncestorScroll(rootContext.trigger, () => rootContext.onClose())

onMounted(() => {
  // Close this tooltip if another one opens. Force-mounted content already
  // listens when its own root opens, so that event is ignored.
  useEventListener(document, TOOLTIP_OPEN, (event: CustomEvent<unknown>) => {
    if (event.detail !== rootContext.openEventId)
      rootContext.onClose()
  })
})

// `focusOutside` is prevented below, so the layer only dismisses for
// `escape-key` / `outside-press`; the guard keeps `TooltipOpenChangeReason` honest.
function handleDismiss({ reason, event }: DismissableLayerDismissDetails) {
  if (reason === 'focus-outside')
    return
  rootContext.onClose(reason, event)
}

// The content was `<DismissableLayer as-child>` around `PopperContent`; the
// layer is a composable on its element now. `layerWrapper` is what the layer
// received: its bindings with the content's attrs fallen through over them.
// So consumer attrs named after its props and events still configure it,
// and never render. (`$attrs` read through the instance proxy tracks.)
const instance = getCurrentInstance()!
const layerWrapper = computed(() => splitWrapperAttrs(mergeProps({
  asChild: true,
  disableOutsidePointerEvents: false,
  onEscapeKeyDown: (event: KeyboardEvent) => emits('escapeKeyDown', event),
  onPointerDownOutside: (event: PointerDownOutsideEvent) => {
    const trigger = rootContext.trigger.value
    if (rootContext.disableClosingTrigger.value && trigger && containsComposed(trigger, event.target as Node))
      event.preventDefault()

    emits('pointerDownOutside', event)
  },
  onFocusOutside: (event: FocusOutsideEvent) => event.preventDefault(),
  onDismiss: handleDismiss,
}, instance.proxy!.$attrs), DISMISSABLE_LAYER_WRAPPER))
const layer = useDismissableLayer(dismissableLayerOptions(currentElement, () => layerWrapper.value))
</script>

<template>
  <PopperContent
    :ref="forwardRef"
    scope="tooltip"
    v-bind="mergeProps(mergeProps(layer.attrs(), layerWrapper.rest), mergeProps(content.attrs.value, { ...$attrs, ...popperContentProps }, { style: CONTENT_STYLE }))"
  >
    <slot />
    <VisuallyHidden
      v-if="ariaLabel"
      ref="description"
      v-bind="label.attrs.value"
    >
      {{ ariaLabel }}
    </VisuallyHidden>
    <VisuallyHidden
      v-else
      ref="description"
      v-bind="label.attrs.value"
    />
  </PopperContent>
</template>
