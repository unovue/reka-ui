<script lang="ts">
import type { PrimitiveProps } from '@/Primitive'
import { onMounted, onUnmounted, ref, useAttrs, watchPostEffect } from 'vue'
import { getActiveElement, useArrowNavigation, useForwardExpose, useKbd } from '@/shared'

export interface StepperTriggerProps extends PrimitiveProps {
}
</script>

<script setup lang="ts">
import { Primitive } from '@/Primitive'
import { injectStepperItemContext } from './StepperItem.vue'
import { injectStepperRootContext } from './StepperRoot.vue'

withDefaults(defineProps<StepperTriggerProps>(), {
  as: 'button',
})

const rootContext = injectStepperRootContext()
const itemContext = injectStepperItemContext()

const attrs = useAttrs()

// Whether the trigger has mounted. Until then, which parts are rendered is unknown: the
// title and description report themselves once mounted, and usually come after the trigger.
// The server render and the first client render reference both ids so that the server HTML
// names the trigger and hydration matches it; an id without an element is ignored.
const isMounted = ref(false)
onMounted(() => {
  isMounted.value = true
})

// Name the trigger by its title and description so the accessible name matches the visible
// content. Only reference parts that are rendered, and leave the name to a consumer
// `aria-label` or `aria-labelledby`. Plain functions rather than computeds: `attrs` is not
// reactive, but the template re-renders when it changes.
function hasConsumerName() {
  return !!(attrs['aria-label'] || attrs['aria-labelledby'])
}

function getAriaLabelledby() {
  if (hasConsumerName())
    return undefined
  const ids = [
    !isMounted.value || itemContext.hasTitle.value ? itemContext.titleId : undefined,
    !isMounted.value || itemContext.hasDescription.value ? itemContext.descriptionId : undefined,
  ].filter(Boolean)
  return ids.length ? ids.join(' ') : undefined
}

// The description is already part of the name when the trigger names itself by it.
function getAriaDescribedby() {
  if (!hasConsumerName() || (isMounted.value && !itemContext.hasDescription.value))
    return undefined
  return itemContext.descriptionId
}

const kbd = useKbd()

// Triggers register in mount order, which can differ from their order on the page.
function getOrderedItems() {
  return [...rootContext.totalStepperItems.value]
    .sort((a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)
}

// A press can end elsewhere without clicking the trigger. Forget it when the next
// press starts so a click forwarded by a label can activate the trigger.
let pressDocument: Document | undefined
function clearPress() {
  pressDocument?.removeEventListener('mousedown', clearPress, true)
  pressDocument = undefined
}
onUnmounted(clearPress)

function handleMouseDown(event: MouseEvent) {
  clearPress()
  pressDocument = (event.currentTarget as HTMLElement).ownerDocument
  pressDocument.addEventListener('mousedown', clearPress, true)
  if (event.ctrlKey || !itemContext.isFocusable.value)
    event.preventDefault()
  else
    rootContext.changeModelValue(itemContext.step.value)
}

function handleClick(event: MouseEvent) {
  const endsPress = !!pressDocument && event.detail > 0
  clearPress()
  if (!endsPress && !event.ctrlKey && itemContext.isFocusable.value)
    rootContext.changeModelValue(itemContext.step.value)
}

function handleKeyDown(event: KeyboardEvent) {
  event.preventDefault()

  if (!itemContext.isFocusable.value)
    return

  if ((event.key === kbd.ENTER || event.key === kbd.SPACE) && !event.ctrlKey && !event.shiftKey)
    rootContext.changeModelValue(itemContext.step.value)

  if ([kbd.ARROW_LEFT, kbd.ARROW_RIGHT, kbd.ARROW_UP, kbd.ARROW_DOWN].includes(event.key)) {
    useArrowNavigation(event, getActiveElement() as HTMLElement, undefined, {
      itemsArray: getOrderedItems(),
      focus: true,
      loop: false,
      arrowKeyOptions: rootContext.orientation.value,
      dir: rootContext.dir.value,
    })
  }
}

const { forwardRef, currentElement } = useForwardExpose()

watchPostEffect((cleanup) => {
  const element = currentElement.value
  if (!element)
    return
  rootContext.stepperItemValues.set(element, () => itemContext.step.value)
  rootContext.stepperItemDisabled.set(element, itemContext.disabled)
  rootContext.totalStepperItems.value.add(element)
  cleanup(() => {
    rootContext.stepperItemValues.delete(element)
    rootContext.stepperItemDisabled.delete(element)
    rootContext.totalStepperItems.value.delete(element)
  })
})
</script>

<template>
  <Primitive
    :ref="forwardRef"
    :type="as === 'button' ? 'button' : undefined"
    :as="as"
    :as-child="asChild"
    :data-state="itemContext.state.value"
    :disabled="itemContext.disabled.value || !itemContext.isFocusable.value ? '' : undefined"
    :data-disabled="itemContext.disabled.value || !itemContext.isFocusable.value ? '' : undefined"
    :data-orientation="rootContext.orientation.value"
    :tabindex="itemContext.isFocusable.value ? 0 : -1"
    :aria-current="itemContext.isCurrent.value ? 'step' : undefined"
    :aria-describedby="getAriaDescribedby()"
    :aria-labelledby="getAriaLabelledby()"
    @mousedown.left="handleMouseDown"
    @click.left="handleClick"
    @keydown.enter.space.left.right.up.down="handleKeyDown"
  >
    <slot />
  </Primitive>
</template>
