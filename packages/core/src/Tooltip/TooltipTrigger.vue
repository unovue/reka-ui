<script lang="ts">
import { useForwardExpose, useId, useRenderedContentId } from '@/shared'

export type TooltipTriggerDataState
  = | 'closed'
    | 'delayed-open'
    | 'instant-open'

export interface TooltipTriggerProps extends PopperAnchorProps {}
</script>

<script setup lang="ts">
import type { PopperAnchorProps } from '@/Popper'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { PopperAnchor } from '@/Popper'
import {
  Primitive,
} from '@/Primitive'
import { injectTooltipProviderContext } from './TooltipProvider.vue'
import { injectTooltipRootContext } from './TooltipRoot.vue'

const props = withDefaults(defineProps<TooltipTriggerProps>(), {
  as: 'button',
})
const rootContext = injectTooltipRootContext()
const providerContext = injectTooltipProviderContext()

rootContext.contentId ||= useId(undefined, 'reka-tooltip-content')
const contentId = useRenderedContentId(rootContext)

const { forwardRef, currentElement: triggerElement } = useForwardExpose()

const isPointerDown = ref(false)
const hasPointerMoveOpened = ref(false)

const tooltipListeners = computed(() => {
  if (rootContext.disabled.value)
    return {}

  return {
    click: handleClick,
    focus: handleFocus,
    pointermove: handlePointerMove,
    pointerleave: handlePointerLeave,
    pointerdown: handlePointerDown,
    blur: handleBlur,
  }
})

watch(triggerElement, (el) => {
  rootContext.onTriggerChange(el)
}, { immediate: true })

let pointerUpTimer: ReturnType<typeof setTimeout> | undefined
function handlePointerUp() {
  pointerUpTimer = setTimeout(() => {
    isPointerDown.value = false
  }, 1)
}

// The listener is registered on the document and fires once, so a trigger that unmounts
// mid-press would stay referenced by it until the next pointer release.
onBeforeUnmount(() => {
  document.removeEventListener('pointerup', handlePointerUp)
  clearTimeout(pointerUpTimer)
})

function handlePointerDown() {
  if (rootContext.open.value && !rootContext.disableClosingTrigger.value) {
    rootContext.onClose()
  }
  isPointerDown.value = true
  document.addEventListener('pointerup', handlePointerUp, { once: true })
}

function handlePointerMove(event: PointerEvent) {
  if (event.pointerType === 'touch')
    return
  if (
    !hasPointerMoveOpened.value && !providerContext.isPointerInTransitRef.value
  ) {
    rootContext.onTriggerEnter()
    hasPointerMoveOpened.value = true
  }
}

function handlePointerLeave() {
  rootContext.onTriggerLeave()
  hasPointerMoveOpened.value = false
}

function handleFocus(event: FocusEvent) {
  if (isPointerDown.value)
    return

  if (rootContext.ignoreNonKeyboardFocus.value && !(event.target as HTMLElement).matches?.(':focus-visible'))
    return

  rootContext.onOpen()
}

function handleBlur() {
  rootContext.onClose()
}

function handleClick() {
  if (!rootContext.disableClosingTrigger.value)
    rootContext.onClose()
}
</script>

<template>
  <PopperAnchor
    scope="tooltip"
    as-child
    :reference="reference ?? triggerElement"
  >
    <Primitive
      :ref="forwardRef"
      :aria-describedby="
        rootContext.open.value ? contentId : undefined
      "
      :data-state="rootContext.stateAttribute.value"
      :as="as"
      :as-child="props.asChild"
      v-bind="!props.asChild && as === 'button' ? { type: $attrs.type ?? 'button' } : {}"
      data-grace-area-trigger
      v-on="tooltipListeners"
    >
      <slot />
    </Primitive>
  </PopperAnchor>
</template>
