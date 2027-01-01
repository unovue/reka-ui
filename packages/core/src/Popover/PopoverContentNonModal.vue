<script setup lang="ts">
import type { PopoverContentImplEmits, PopoverContentImplProps } from './PopoverContentImpl.vue'
import { ref, watch } from 'vue'
import { hasFocusLeftScope, returnFocus } from '@/FocusScope/utils'
import { injectPopperRootContext } from '@/Popper/PopperRootContext'
import { useForwardExpose, useForwardPropsEmits } from '@/shared'
import PopoverContentImpl from './PopoverContentImpl.vue'
import { injectPopoverRootContext } from './PopoverRoot.vue'

const props = withDefaults(defineProps<PopoverContentImplProps & { present?: boolean }>(), { present: true })
const emits = defineEmits<PopoverContentImplEmits>()
const rootContext = injectPopoverRootContext()
const popperContext = injectPopperRootContext('popover')

/** Whether `target` is in the element of a `PopoverAnchor`. A virtual anchor holds no element. */
function isWithinCustomAnchor(target: Node) {
  const anchor = rootContext.hasCustomAnchor.value ? popperContext.anchor.value : undefined
  return anchor instanceof Element && anchor.contains(target)
}
const hasInteractedOutsideRef = ref(false)
const hasPointerDownOutsideRef = ref(false)

const forwarded = useForwardPropsEmits(props, emits)
const { forwardRef, currentElement } = useForwardExpose()

// When `unmountOnHide` is `false` the content stays mounted on close, so
// `close-auto-focus` never fires. Restore focus to the trigger manually once
// the content is no longer present, unless the user interacted outside or
// something else took focus meanwhile, e.g. a layer opened while this one was
// animating out.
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
    v-bind="forwarded"
    :ref="forwardRef"
    :trap-focus="false"
    :disable-outside-pointer-events="false"
    @close-auto-focus="
      (event) => {
        if (!event.defaultPrevented) {
          // Focus that something else took meanwhile, e.g. a layer opened by the same click, stays there
          if (!hasInteractedOutsideRef && !hasFocusLeftScope(event.target)) returnFocus(rootContext.triggerElement.value);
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
        const targetIsTrigger = rootContext.triggerElement.value?.contains(target);
        if (targetIsTrigger) event.preventDefault();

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
