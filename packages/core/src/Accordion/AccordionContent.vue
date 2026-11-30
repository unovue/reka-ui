<script lang="ts">
import type { CollapsibleContentProps } from '../Collapsible'
import type { SplitWrapperAttrs } from '@/shared/splitWrapperAttrs'

export interface AccordionContentProps extends CollapsibleContentProps {}

// What `CollapsibleContent` would have taken from the attrs it received: its props are this part's
// own, so none of them reach the attrs, and it declares one event, `contentFound`. Its listeners are
// the attrs Vue matches to that event for a component declaring it (`splitWrapperAttrs` with
// `{ props: {}, emits: ['contentFound'] }`): exactly these two keys.
function splitCollapsibleAttrs(vnodeProps: Record<string, unknown>): SplitWrapperAttrs {
  const listeners: Record<string, unknown> = {}
  const rest: Record<string, unknown> = {}
  for (const key in vnodeProps) {
    if (key === 'onContentFound' || key === 'onContentFoundOnce')
      listeners[key] = vnodeProps[key]
    else
      rest[key] = vnodeProps[key]
  }
  return { props: {}, listeners, rest }
}
</script>

<script setup lang="ts">
import { mergeProps } from 'vue'
import { renderAs } from '@/Primitive/renderAs'
import { createWrapperEmit, useUntrackedAttrs } from '@/shared/splitWrapperAttrs'
import { useCollapsibleContent } from '../Collapsible/useCollapsibleContent'
import { injectAccordionItemContext } from './AccordionItem.vue'
import { injectAccordionRootContext } from './AccordionRoot.vue'
import { getAccordionContentSurface } from './useAccordion'

defineOptions({
  inheritAttrs: false,
})

const props = defineProps<AccordionContentProps>()

const rootContext = injectAccordionRootContext()
const itemContext = injectAccordionItemContext()
const surface = getAccordionContentSurface(rootContext, itemContext)

// The part renders the element of the `CollapsibleContent` it used to render, with the same
// setup: that component received the content surface's attrs under this part's own, and the
// listeners for its `contentFound` event among them.
const attrs = useUntrackedAttrs()
const collapsibleAttrs = () => splitCollapsibleAttrs(mergeProps(surface.attrs.value, attrs))
const emitCollapsible = createWrapperEmit(collapsibleAttrs)
const content = useCollapsibleContent(props, event => emitCollapsible('onContentFound', event))
defineExpose(content.expose)
</script>

<template>
  <component
    :is="renderAs(as, props.asChild)"
    v-bind="content.attrs(collapsibleAttrs().rest)"
    :ref="content.forwardRef"
  >
    <slot v-if="content.showsSlot()" />
  </component>
</template>
