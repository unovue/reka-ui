<script lang="ts">
import type { ComponentPublicInstance } from 'vue'
import type { PopperContentProps } from '@/Popper'
import type { PrimitiveProps } from '@/Primitive'
import { defu } from 'defu'
import { useContentElement, useContentMounted, useForwardExpose } from '@/shared'
import { resolveElement } from '@/shared/resolveElement'
import { injectTooltipProviderContext } from './TooltipProvider.vue'

export type TooltipContentImplEmits = {
  /** Event handler called when focus moves to the destructive action after opening. It can be prevented by calling `event.preventDefault` */
  escapeKeyDown: [event: KeyboardEvent]
  /** Event handler called when a pointer event occurs outside the bounds of the component. It can be prevented by calling `event.preventDefault`. */
  pointerDownOutside: [event: Event]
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
import { useEventListener } from '@vueuse/core'
import { computed, onMounted, ref, watchPostEffect } from 'vue'
import { DismissableLayer } from '@/DismissableLayer'
import { PopperContent } from '@/Popper'
import { VisuallyHidden } from '@/VisuallyHidden'
import { injectTooltipRootContext } from './TooltipRoot.vue'
import { TOOLTIP_OPEN } from './utils'

const props = withDefaults(defineProps<TooltipContentImplProps>(), {
  avoidCollisions: undefined,
  asChild: undefined,
  hideWhenDetached: undefined,
})
const emits = defineEmits<TooltipContentImplEmits>()

const rootContext = injectTooltipRootContext()
const providerContext = injectTooltipProviderContext()

const { forwardRef, currentElement } = useForwardExpose()

// The element the trigger is described by.
const description = ref<ComponentPublicInstance>()
const descriptionElement = computed(() => resolveElement(description.value))

// The hidden label sits inside the content element, so its own text is left
// out of the fallback, or the label would repeat what it showed before (an
// `ariaLabel` that was just removed, for example).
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

const contentText = ref('')
watchPostEffect((onCleanup) => {
  const content = currentElement.value
  const label = descriptionElement.value
  if (props.ariaLabel || !content || !label)
    return

  const updateText = () => {
    contentText.value = textWithout(content, label)
  }
  updateText()
  // A slotted child can update its own text without rerendering TooltipContent.
  const observer = new MutationObserver((records) => {
    if (records.some(record => !label.contains(record.target)))
      updateText()
  })
  observer.observe(content, { subtree: true, childList: true, characterData: true })
  onCleanup(() => observer.disconnect())
})
useContentElement(rootContext, descriptionElement)
useContentMounted(rootContext, descriptionElement)

const popperContentProps = computed(() => {
  const { ariaLabel: _, ...restProps } = props

  return defu(restProps, providerContext.content.value ?? {}, {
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

onMounted(() => {
  // Close the tooltip if the trigger is scrolled
  useEventListener(window, 'scroll', (event) => {
    const target = event.target as HTMLElement
    if (target?.contains(rootContext.trigger.value!))
      rootContext.onClose()
  }, { capture: true })
  // Force-mounted content already listens when its own root opens.
  useEventListener(document, TOOLTIP_OPEN, (event: CustomEvent<unknown>) => {
    if (event.detail !== rootContext.openEventId)
      rootContext.onClose()
  })
})
</script>

<template>
  <DismissableLayer
    as-child
    :disable-outside-pointer-events="false"
    @escape-key-down="emits('escapeKeyDown', $event)"
    @pointer-down-outside="(event) => {
      if (rootContext.disableClosingTrigger.value && rootContext.trigger.value?.contains(event.target as HTMLElement))
        event.preventDefault()

      emits('pointerDownOutside', event)
    }"
    @focus-outside.prevent
    @dismiss="rootContext.onClose()"
  >
    <PopperContent
      :ref="forwardRef"
      scope="tooltip"
      :data-state="rootContext.stateAttribute.value"
      v-bind="{ ...$attrs, ...popperContentProps }"
      :style="{
        '--reka-tooltip-content-transform-origin': 'var(--reka-popper-transform-origin)',
        '--reka-tooltip-content-available-width': 'var(--reka-popper-available-width)',
        '--reka-tooltip-content-available-height': 'var(--reka-popper-available-height)',
        '--reka-tooltip-trigger-width': 'var(--reka-popper-anchor-width)',
        '--reka-tooltip-trigger-height': 'var(--reka-popper-anchor-height)',
      }"
    >
      <slot />
      <VisuallyHidden
        :id="rootContext.contentId"
        ref="description"
        role="tooltip"
      >
        {{ props.ariaLabel || contentText }}
      </VisuallyHidden>
    </PopperContent>
  </DismissableLayer>
</template>
