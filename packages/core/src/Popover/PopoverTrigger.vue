<script lang="ts">
import type { PrimitiveProps } from '@/Primitive'
import { useForwardExpose, useId, useRenderedContentId, useTriggerId } from '@/shared'

export interface PopoverTriggerProps extends PrimitiveProps {}
</script>

<script setup lang="ts">
import { watch } from 'vue'
import { PopperAnchor } from '@/Popper'
import { Primitive } from '@/Primitive'
import { injectPopoverRootContext } from './PopoverRoot.vue'

const props = withDefaults(defineProps<PopoverTriggerProps>(), {
  as: 'button',
})

const rootContext = injectPopoverRootContext()

const { forwardRef, currentElement: triggerElement } = useForwardExpose()

useTriggerId(rootContext, triggerElement, () => useId(undefined, 'reka-popover-trigger'))
rootContext.contentId ||= useId(undefined, 'reka-popover-content')
const contentId = useRenderedContentId(rootContext)
// Not only on mount: swapping the `asChild` content replaces the element later
watch(triggerElement, (el) => {
  rootContext.triggerElement.value = el
}, { immediate: true })
</script>

<template>
  <component
    :is="rootContext.hasCustomAnchor.value ? Primitive : PopperAnchor"
    :scope="rootContext.hasCustomAnchor.value ? undefined : 'popover'"
    as-child
  >
    <Primitive
      :id="rootContext.triggerId"
      :ref="forwardRef"
      :type="as === 'button' ? 'button' : undefined"
      aria-haspopup="dialog"
      :aria-expanded="rootContext.open.value"
      :aria-controls="rootContext.open.value ? contentId : undefined"
      :data-state="rootContext.open.value ? 'open' : 'closed'"
      :as="as"
      :as-child="props.asChild"
      @click="rootContext.onOpenToggle"
    >
      <slot />
    </Primitive>
  </component>
</template>
