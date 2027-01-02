<script setup lang="ts">
import type { PopoverContentImplEmits, PopoverContentImplProps } from './PopoverContentImpl.vue'
import { ref, watch } from 'vue'
import { findVisible, getTabbableCandidates, hasFocusLeftScope, returnFocus } from '@/FocusScope/utils'
import { injectPopperRootContext } from '@/Popper/PopperRootContext'
import { containsComposed, getActiveElement, useForwardElement, useForwardPropsEmits } from '@/shared'
import { getPopupRootStore } from '@/shared/popupHandle'
import PopoverContentImpl from './PopoverContentImpl.vue'
import { injectPopoverRootContext } from './PopoverRoot.vue'

const props = withDefaults(defineProps<PopoverContentImplProps & { present?: boolean }>(), { present: true })
const emits = defineEmits<PopoverContentImplEmits>()
const rootContext = injectPopoverRootContext()
const handleStore = getPopupRootStore(rootContext)
const popperContext = injectPopperRootContext('popover')

/** Whether `target` is in the element of a `PopoverAnchor`. A virtual anchor holds no element. */
function isWithinCustomAnchor(target: Node | null | undefined) {
  const anchor = rootContext.hasCustomAnchor.value ? popperContext.anchor.value : undefined
  return !!target && anchor instanceof Element && containsComposed(anchor, target)
}

/**
 * Whether opening leaves the focus where it is: it is in the `PopoverAnchor` (an input that
 * opens the popover on focus, or as you type) and the content has nothing tabbable and visible
 * to move it to. The content element itself would take it otherwise, and typing would stop. Focus
 * on a trigger inside the anchor opens the popover like any trigger.
 */
function keepsFocusInAnchor(content: HTMLElement) {
  const active = getActiveElement(content)
  const trigger = rootContext.triggerElement.value
  return isWithinCustomAnchor(active)
    && !(trigger && containsComposed(trigger, active))
    && !findVisible(getTabbableCandidates(content), content)
}
const hasInteractedOutsideRef = ref(false)
const hasPointerDownOutsideRef = ref(false)

const forwarded = useForwardPropsEmits(props, emits)

const { forwardRef, currentElement, expose } = useForwardElement()
defineExpose(expose)

// A content kept mounted while closed never unmounts its focus scope, so
// `closeAutoFocus` does not fire on close. Return focus to the trigger once the
// content is no longer present, unless the user interacted outside or
// something else took focus meanwhile.
watch(() => props.present, (isPresent, wasPresent) => {
  if (!isPresent && wasPresent) {
    if (!hasInteractedOutsideRef.value && !hasFocusLeftScope(currentElement.value ?? null))
      returnFocus(rootContext.triggerElement.value)
    hasInteractedOutsideRef.value = false
    hasPointerDownOutsideRef.value = false
  }
})
</script>

<template>
  <PopoverContentImpl
    :ref="forwardRef"
    v-bind="forwarded"
    :trap-focus="false"
    :disable-outside-pointer-events="false"
    @open-auto-focus="
      (event) => {
        if (!event.defaultPrevented && keepsFocusInAnchor(event.target as HTMLElement)) event.preventDefault();
      }
    "
    @close-auto-focus="
      (event) => {
        if (!event.defaultPrevented) {
          // Hidden kept-mounted content returned focus when it hid; its final unmount leaves focus alone.
          // Focus that something else took meanwhile, e.g. a layer opened by the same click, stays there.
          if (!hasInteractedOutsideRef && present && !hasFocusLeftScope(event.target)) returnFocus(rootContext.triggerElement.value);
          // Always prevent auto focus because we either focus manually or want user agent focus
          event.preventDefault();
        }

        hasInteractedOutsideRef = false;
        hasPointerDownOutsideRef = false;
      }
    "
    @interact-outside="
      async (event) => {
        // Focus on a custom anchor is not outside: an input used as the anchor that opens the
        // popover on focus gets its `focusin` once the content has mounted, and would close
        // what it has just opened. It is no interaction outside either, so closing later still
        // returns the focus to the trigger. A press on the anchor still dismisses.
        if (event.detail.originalEvent.type === 'focusin' && isWithinCustomAnchor(event.target as HTMLElement)) {
          event.preventDefault();
          return;
        }

        if (!event.defaultPrevented) {
          hasInteractedOutsideRef = true;
          if (event.detail.originalEvent.type === 'pointerdown') {
            hasPointerDownOutsideRef = true;
          }
        }

        // Prevent dismissing when clicking the trigger.
        // As the trigger is already setup to close, without doing so would
        // cause it to close and immediately open.
        const target = event.target as HTMLElement;
        const trigger = rootContext.triggerElement.value;
        const targetIsTrigger = !!trigger && containsComposed(trigger, target);
        if (targetIsTrigger) event.preventDefault();

        // Another detached trigger of the same handle: its click moves the open
        // popover there (Base UI), so this press is not a dismissal.
        if (handleStore?.handle.value && handleStore.containsTrigger(target)) {
          event.preventDefault();
          hasInteractedOutsideRef = false;
        }

        // On Safari if the trigger is inside a container with tabIndex={0}, when clicked
        // we will get the pointer down outside event on the trigger, but then a subsequent
        // focus outside event on the container, we ignore any focus outside event when we've
        // already had a pointer down outside event.
        if (
          event.detail.originalEvent.type === 'focusin'
          && hasPointerDownOutsideRef
        ) {
          event.preventDefault();
        }
      }
    "
  >
    <slot />
  </PopoverContentImpl>
</template>
