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

// What a `click` on the trigger follows: a mouse press or a key the trigger has already answered,
// or the focus that activated the tab (a label focuses its control, then clicks it). Such a click
// changes nothing. A click that follows none of them is the whole interaction, and activates the
// tab: a scripted `click()`, a label, assistive technology that sends no press.
const PRESS = 1
const KEY = 2
const FOCUS = 4
let answered = 0
function release(source: number) {
  // After this task: the click of a release comes in the task of that release.
  setTimeout(() => answered &= ~source)
}
/** Holds `source` until the `mouseup` or `keyup` that ends it, wherever that one lands. */
function hold(source: number, event: Event, end: 'mouseup' | 'keyup') {
  if (answered & source)
    return
  answered |= source
  const target = (event.currentTarget as HTMLElement).ownerDocument
  target.addEventListener(end, () => release(source), { capture: true, once: true })
}

function handleMousedown(event: MouseEvent) {
  hold(PRESS, event, 'mouseup')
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
  hold(KEY, event, 'keyup')
  if (!event.defaultPrevented)
    rootContext.changeModelValue(props.value)
}

function handleFocus() {
  // handle 'automatic' activation if necessary
  // ie. activate tab following focus
  const isAutomaticActivation = rootContext.activationMode !== 'manual'
  if (!isSelected() && !props.disabled && isAutomaticActivation) {
    answered |= FOCUS
    release(FOCUS)
    rootContext.changeModelValue(props.value)
  }
}

function handleClick(event: MouseEvent) {
  if (answered || event.defaultPrevented || props.disabled)
    return
  rootContext.changeModelValue(props.value)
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
    @focus="handleFocus"
    @click="handleClick"
  >
    <slot />
  </Primitive>
</template>
