<script lang="ts">
import type { PrimitiveProps } from '@/Primitive'
import type { StringOrNumber } from '@/shared/types'
import { disabledAttr, useForwardExpose } from '@/shared'

export interface TabsTriggerProps extends PrimitiveProps {
  /** A unique value that associates the trigger with a content. */
  value: StringOrNumber
  /** When `true`, prevents the user from interacting with the tab. */
  disabled?: boolean
}
</script>

<script setup lang="ts">
import { computed, mergeProps } from 'vue'
import { Primitive } from '@/Primitive'
import { useRovingFocusItem } from '@/RovingFocus/useRovingFocusItem'
import { useAgentItem } from '@/shared/useAgentRegistration'
import { injectTabsRootContext } from './TabsRoot.vue'
import { makeContentId, makeTriggerId, useTabSelected, useTabsPartId } from './utils'

defineOptions({
  // `$attrs` are merged under the roving and the trigger's own bindings, the precedence the
  // `RovingFocusItem` wrapper gave them.
  inheritAttrs: false,
})

const props = withDefaults(defineProps<TabsTriggerProps>(), {
  disabled: false,
  as: 'button',
})

const { forwardRef, currentElement } = useForwardExpose()
const rootContext = injectTabsRootContext()
useAgentItem(rootContext, props, currentElement)

const triggerId = useTabsPartId(rootContext.triggerIds, props, currentElement, () => makeTriggerId(rootContext.baseId, props.value))
const contentId = computed(() => rootContext.contentIds.value.has(props.value)
  ? rootContext.renderedContentIds.value.get(props.value) ?? makeContentId(rootContext.baseId, props.value)
  : undefined)

const isSelected = useTabSelected(rootContext, () => props.value)

const roving = useRovingFocusItem({
  element: currentElement,
  focusable: () => !props.disabled,
  active: isSelected,
})

// A click that ends a mouse press, a touch or a key has already been answered by `mousedown`,
// `keydown` or `focus`, and changes nothing. A click that follows none of them is the whole
// interaction and activates the tab: a scripted `click()`, a label in `manual` mode, assistive
// technology that sends no press.
//
// Whether a mouse button went down on the trigger since its last click. A click made with a
// pointer ends such a press, unless it was made on a label and passed on to the trigger.
let pressed = false
// The Enter or Space that is down on the trigger, whose click comes with or after it.
let heldKey: string | undefined
// Whether focus or a click has activated the tab in this task: a label focuses its control and
// clicks it, in an order that depends on the browser.
let answered = false
function answer() {
  answered = true
  setTimeout(() => answered = false)
  rootContext.changeModelValue(props.value)
}

function handleMousedown(event: MouseEvent) {
  pressed = true
  if (event.defaultPrevented)
    return
  // only call handler if it's the left button (mousedown gets triggered by all mouse buttons)
  // but not when the control key is pressed (avoiding MacOS right click)
  if (!props.disabled && event.button === 0 && event.ctrlKey === false) {
    rootContext.changeModelValue(props.value)
  }
  else {
    // prevent focus to avoid accidental activation
    event.preventDefault()
  }
}

function handleKeydown(event: KeyboardEvent) {
  heldKey = event.key
  if (!event.defaultPrevented)
    rootContext.changeModelValue(props.value)
}

function handleKeyup(event: KeyboardEvent) {
  // After this task: the click of a Space comes in the task of its release.
  if (event.key === heldKey)
    setTimeout(() => heldKey = undefined)
}

function handleFocus() {
  // handle 'automatic' activation if necessary
  // ie. activate tab following focus
  const isAutomaticActivation = rootContext.activationMode !== 'manual'
  if (!isSelected() && !props.disabled && isAutomaticActivation && !answered)
    answer()
}

function handleBlur() {
  // The release of a key goes to whatever has the focus by then, or nowhere once the window lost it.
  heldKey = undefined
}

function handleClick(event: MouseEvent) {
  // `detail` counts the presses of a click made with a pointer: it is 0 for every other click.
  const endsPress = pressed && event.detail > 0
  pressed = false
  if (endsPress || heldKey !== undefined || answered || event.defaultPrevented || props.disabled)
    return
  answer()
}
</script>

<template>
  <Primitive
    v-bind="mergeProps($attrs, roving.attrs())"
    :id="triggerId"
    :ref="forwardRef"
    role="tab"
    :type="as === 'button' ? 'button' : undefined"
    :as="as"
    :as-child="asChild"
    :aria-selected="isSelected() ? 'true' : 'false'"
    :aria-controls="contentId"
    :data-state="isSelected() ? 'active' : 'inactive'"
    :disabled="disabledAttr(disabled, props.as, props.asChild)"
    :data-disabled="disabled ? '' : undefined"
    :data-orientation="rootContext.orientation.value"
    @mousedown="handleMousedown"
    @keydown.enter.space="handleKeydown"
    @keyup="handleKeyup"
    @focus="handleFocus"
    @blur="handleBlur"
    @click="handleClick"
  >
    <slot />
  </Primitive>
</template>
