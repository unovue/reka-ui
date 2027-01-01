<script lang="ts">
import type { FocusScopeNode } from './utils'
import type { PrimitiveProps } from '@/Primitive'
import { getActiveElement, useForwardExpose } from '@/shared'

const FOCUS_SCOPE_NODE_KEY = Symbol('FocusScopeNode')

export type FocusScopeEmits = {
  /**
   * Event handler called when auto-focusing on mount.
   * Can be prevented.
   */
  mountAutoFocus: [event: Event]

  /**
   * Event handler called when auto-focusing on unmount.
   * Can be prevented.
   */
  unmountAutoFocus: [event: Event]
}

export interface FocusScopeProps extends PrimitiveProps {
  /**
   * When `true`, tabbing from last item will focus first tabbable
   * and shift+tab from first item will focus last tababble.
   * @defaultValue false
   */
  loop?: boolean

  /**
   * When `true`, focus cannot escape the focus scope via keyboard,
   * pointer, or a programmatic focus.
   * @defaultValue false
   */
  trapped?: boolean

  /**
   * Whether the scope is currently visible. Lets a consumer keep the scope
   * mounted but hidden (e.g. `display: none`) and still get correct auto-focus:
   * the mount auto-focus is skipped while not present, and re-runs when it
   * becomes present again. Defaults to `true` so consumers that mount the scope
   * only while visible are unaffected.
   * @defaultValue true
   */
  present?: boolean
}
</script>

<script setup lang="ts">
import { isClient } from '@vueuse/shared'
import { inject, nextTick, provide, reactive, ref, watch, watchEffect } from 'vue'
import { Primitive } from '@/Primitive'
import { createFocusGuard } from '@/shared/useFocusGuards'
import { createFocusScopesStack } from './stack'
import {
  AUTOFOCUS_ON_MOUNT,
  AUTOFOCUS_ON_UNMOUNT,
  containsComposed,
  EVENT_OPTIONS,
  findVisible,
  focus,
  focusFirst,
  focusScopeNodes,
  getTabbableCandidates,
  getTabbableEdges,
  getTabStopsAfter,
  hasFocusLeftScope,
  returnFocus,
} from './utils'

const props = withDefaults(defineProps<FocusScopeProps>(), {
  loop: false,
  trapped: false,
  // `present` MUST default to `true`. It is typed `boolean`, so Vue's boolean
  // prop casting would otherwise coerce an absent prop to `false` (not
  // `undefined`), and the `props.present !== false` gates below would then skip
  // adding the scope to the stack for every consumer that doesn't pass `present`
  // (e.g. Combobox/Select content). That scope would never pause an ancestor
  // trap, so a Combobox input inside a Dialog could not be focused (#2749).
  present: true,
})
const emits = defineEmits<FocusScopeEmits>()

const { currentRef, currentElement } = useForwardExpose()
const lastFocusedElementRef = ref<HTMLElement | null>(null)
const focusScopesStack = createFocusScopesStack()

// Lets `hasFocusLeftScope` tell the scopes nested in this one from unrelated ones.
const scopeNode: FocusScopeNode = { parent: inject<FocusScopeNode | undefined>(FOCUS_SCOPE_NODE_KEY, undefined) }
provide(FOCUS_SCOPE_NODE_KEY, scopeNode)
watch(currentElement, (container) => {
  if (container)
    focusScopeNodes.set(container, scopeNode)
}, { immediate: true })

// Set while the scope is trapped, see `addFrameGuards`.
let syncFrameGuards: (() => void) | undefined

const focusScope = reactive({
  paused: false,
  pause() {
    this.paused = true
    syncFrameGuards?.()
  },
  resume() {
    this.paused = false
    syncFrameGuards?.()
    // The focused element may have been removed while another scope was on top.
    recoverRemovedFocus()
  },
})

// When the focused element gets removed from the DOM, browsers move focus
// back to the document.body. In this case, we move focus to the container
// to keep focus trapped correctly.
// -- related: https://github.com/unovue/reka-ui/issues/518
// Reka UI tentative solution:
// instead of leaning on document.activeElement, we use lastFocusedElementRef.value to check
// if the element still exist inside the container,
// if not then we focus to the container
function recoverRemovedFocus() {
  const container = currentElement.value
  const lastFocusedElement = lastFocusedElementRef.value

  // A paused scope is covered by another one (e.g. a nested dialog, whose modal layer
  // marks this container `aria-hidden`), so it must not pull focus back. It recovers
  // when it is resumed instead.
  // Without a previously focused element there is nothing to recover: mutations may be
  // triggered by something unrelated to focus, e.g. class is set on an element.
  if (!props.trapped || focusScope.paused || !container || lastFocusedElement === null)
    return

  // Confirm focus was actually orphaned before pulling it back. `lastFocusedElement`
  // is only tracked while the scope is not paused, so an open popper (which pauses
  // this trap and only resumes it in a `setTimeout`) leaves it pointing at a stale
  // element. Without this check, an element focused inside the container during that
  // window — e.g. a view swapped in by the popper's `select` handler focusing its own
  // input on mount — would be robbed of focus.
  // -- related: https://github.com/unovue/reka-ui/issues/2886
  // `getActiveElement()` descends into shadow roots, so the check has to cross them too.
  const activeElement = getActiveElement()
  if (activeElement && containsComposed(container, activeElement)) {
    // `handleFocusIn` does not record focus that moved in while the scope was paused, so record
    // it here. Otherwise the trap would later try to restore focus to a removed element.
    lastFocusedElementRef.value = activeElement as HTMLElement
    return
  }

  if (!container.contains(lastFocusedElement))
    focus(container)
}

watchEffect((cleanupFn) => {
  if (!isClient)
    return
  const container = currentElement.value
  if (!props.trapped)
    return

  // Attach focus listeners to the scope's root node (a shadow root when
  // teleported into one, otherwise the document). On `document`, focus events
  // originating inside a shadow root are retargeted to the host, so
  // `container.contains(target)` never matches and focus escapes the trap.
  // -- related: https://github.com/unovue/reka-ui/issues/1667
  const ownerDocument = container?.ownerDocument ?? document
  const root = container ? (container.getRootNode() as Document | ShadowRoot) : ownerDocument

  // Tab pressed inside an iframe never reaches `handleKeyDown`, so focus could leave the scope
  // from there. While focus is in an iframe of the scope, a guard on each side of the container
  // catches it on its way out. They have their own attribute, as `useFocusGuards` moves and
  // removes every guard that has the default one.
  // -- related: https://github.com/unovue/reka-ui/issues/2128
  let frameGuards: HTMLElement[] = []
  let frameTimer: ReturnType<typeof setTimeout> | undefined

  function removeFrameGuards() {
    frameGuards.forEach(guard => guard.remove())
    frameGuards = []
  }

  function addFrameGuards() {
    const activeElement = getActiveElement()
    if (focusScope.paused || !container || frameGuards.length || activeElement?.tagName !== 'IFRAME' || !containsComposed(container, activeElement))
      return
    // Without `loop`, a guard sends the focus back to the last focused element.
    lastFocusedElementRef.value ??= activeElement as HTMLElement
    frameGuards = [createFocusGuard('data-reka-focus-scope-guard'), createFocusGuard('data-reka-focus-scope-guard')]
    container.before(frameGuards[0])
    container.after(frameGuards[1])
  }

  // A paused scope must not catch the focus, so it has no guards until it is resumed.
  syncFrameGuards = () => focusScope.paused ? removeFrameGuards() : addFrameGuards()

  // The window loses focus to the iframe. Firefox updates `activeElement` only after the event.
  function scheduleFrameGuards() {
    clearTimeout(frameTimer)
    frameTimer = setTimeout(addFrameGuards, 0)
  }

  function handleFocusIn(event: FocusEvent) {
    const target = event.target as HTMLElement | null
    const guardIndex = frameGuards.indexOf(target!)
    removeFrameGuards()
    if (focusScope.paused || !container)
      return
    if (guardIndex !== -1 && props.loop) {
      const [first, last] = getTabbableEdges(container)
      lastFocusedElementRef.value = (guardIndex === 0 ? last : first) ?? lastFocusedElementRef.value
      focus(lastFocusedElementRef.value, { select: true })
    }
    else if (container.contains(target)) {
      lastFocusedElementRef.value = target
    }
    else {
      focus(lastFocusedElementRef.value, { select: true })
    }
  }

  function handleFocusOut(event: FocusEvent) {
    if (focusScope.paused || !container)
      return
    const relatedTarget = event.relatedTarget as HTMLElement | null

    // A `focusout` event with a `null` `relatedTarget` will happen in at least two cases:
    //
    // 1. When the user switches app/tabs/windows/the browser itself loses focus.
    // 2. In Google Chrome, when the focused element is removed from the DOM.
    //
    // We let the browser do its thing here because:
    //
    // 1. The browser already keeps a memory of what's focused for when the page gets refocused.
    // 2. In Google Chrome, if we try to focus the deleted focused element (as per below), it
    //    throws the CPU to 100%, so we avoid doing anything for this reason here too.
    if (relatedTarget === null)
      return

    // If the focus has moved to an actual legitimate element (`relatedTarget !== null`)
    // that is outside the container, we move focus to the last valid focused element inside.
    if (!container.contains(relatedTarget))
      focus(lastFocusedElementRef.value, { select: true })
  }

  function handleMutations(mutations: MutationRecord[]) {
    // Ensure mutations removed nodes from the DOM at all.
    if (mutations.some(m => m.removedNodes.length > 0))
      recoverRemovedFocus()
  }

  // A shadow root never sees a light-DOM `focusin`: when focus escapes to an
  // element outside the shadow tree, the event fires on the owner document, not
  // the root. So when the scope lives in a shadow root we also listen on the
  // document and use a composed (deep) containment check, since `event.target`
  // is retargeted to the shadow host at the document level.
  function handleDocumentFocusIn(event: FocusEvent) {
    if (focusScope.paused || !container)
      return
    const target = event.composedPath()[0] as HTMLElement | null
    if (!containsComposed(container, target))
      focus(lastFocusedElementRef.value, { select: true })
  }

  root.addEventListener('focusin', handleFocusIn as EventListener)
  root.addEventListener('focusout', handleFocusOut as EventListener)
  if (root !== ownerDocument)
    ownerDocument.addEventListener('focusin', handleDocumentFocusIn as EventListener)
  ownerDocument.defaultView?.addEventListener('blur', scheduleFrameGuards)
  // The scope can become trapped while the focus is already in an iframe, without a blur event.
  if (getActiveElement()?.tagName === 'IFRAME')
    scheduleFrameGuards()
  const mutationObserver = new MutationObserver(handleMutations)
  if (container)
    mutationObserver.observe(container, { childList: true, subtree: true })

  cleanupFn(() => {
    root.removeEventListener('focusin', handleFocusIn as EventListener)
    root.removeEventListener('focusout', handleFocusOut as EventListener)
    if (root !== ownerDocument)
      ownerDocument.removeEventListener('focusin', handleDocumentFocusIn as EventListener)
    ownerDocument.defaultView?.removeEventListener('blur', scheduleFrameGuards)
    clearTimeout(frameTimer)
    syncFrameGuards = undefined
    removeFrameGuards()
    mutationObserver.disconnect()
  })
})

// Dispatch the mount auto-focus event and move focus to the first tabbable
// candidate (or the container as a fallback). Shared by the physical-mount path
// and the visibility path below so both behave identically. Consumers (e.g.
// Dialog's `openAutoFocus`) may `preventDefault()` to opt out of default focus.
function dispatchMountAutoFocus(container: HTMLElement, previouslyFocusedElement: HTMLElement | null) {
  const mountEvent = new CustomEvent(AUTOFOCUS_ON_MOUNT, EVENT_OPTIONS)
  const handleMountAutoFocus = (ev: Event) => emits('mountAutoFocus', ev)
  container.addEventListener(AUTOFOCUS_ON_MOUNT, handleMountAutoFocus)
  container.dispatchEvent(mountEvent)
  container.removeEventListener(AUTOFOCUS_ON_MOUNT, handleMountAutoFocus)

  if (!mountEvent.defaultPrevented) {
    focusFirst(getTabbableCandidates(container), { select: true })
    if (getActiveElement() === previouslyFocusedElement)
      focus(container)
  }
}

watchEffect(async (cleanupFn) => {
  const container = currentElement.value

  // A cleanup registered after the `await` below never runs when the effect was stopped
  // meanwhile (e.g. the scope unmounted within the same tick), which would leave this scope
  // in the stack, paused others and retaining its container. So note the stop here, before it.
  let isStale = false
  cleanupFn(() => {
    isStale = true
  })

  await nextTick()
  if (!container || isStale)
    return
  // A scope that mounts hidden (`present: false`, e.g. a closed Dialog with
  // `unmountOnHide: false`) must stay out of the scope stack: adding it would
  // pause the currently active scope and break its focus trap. The `present`
  // watcher below adds/removes it as it becomes visible.
  if (props.present !== false)
    focusScopesStack.add(focusScope)
  const previouslyFocusedElement = getActiveElement() as HTMLElement | null
  const hasFocusedCandidate = container.contains(previouslyFocusedElement)

  // When force-mounted while closed (e.g. Dialog `unmountOnHide: false`), the
  // consumer keeps the scope mounted but flags it as not present. Skip the
  // mount auto-focus in that case, otherwise it fires `mountAutoFocus` and
  // steals focus into a hidden scope. The `present` watcher below re-runs the
  // auto-focus once the scope becomes present again.
  // NOTE: `props.present` must stay read *after* the `await` above so this
  // effect does not track it — re-running on `present` changes would dispatch
  // the unmount auto-focus cleanup below on every close.
  if (!hasFocusedCandidate && props.present !== false)
    dispatchMountAutoFocus(container, previouslyFocusedElement)

  cleanupFn(() => {
    const unmountEvent = new CustomEvent(AUTOFOCUS_ON_UNMOUNT, EVENT_OPTIONS)
    const unmountEventHandler = (ev: Event) => {
      emits('unmountAutoFocus', ev)
    }
    container.addEventListener(AUTOFOCUS_ON_UNMOUNT, unmountEventHandler)
    scopeNode.focusLeftAtUnmount = hasFocusLeftScope(container)
    container.dispatchEvent(unmountEvent)

    // Signal that blur events fired below are system-initiated (focus trap
    // cleanup), not user-initiated. Consumers can use this to skip validation.
    container.setAttribute('data-focus-scope-unmounting', '')

    setTimeout(() => {
      // Focus goes back to where it was, unless something else took it meanwhile, e.g. a
      // layer opened by the click that closed this one.
      if (!unmountEvent.defaultPrevented && !hasFocusLeftScope(container))
        returnFocus(previouslyFocusedElement ?? document.body, { select: true })

      // we need to remove the listener after we `dispatchEvent`
      container.removeEventListener(AUTOFOCUS_ON_UNMOUNT, unmountEventHandler)

      focusScopesStack.remove(focusScope)
      container.removeAttribute('data-focus-scope-unmounting')
      scopeNode.focusLeftAtUnmount = undefined
    }, 0)
  })
})

// Force-mounted scopes (e.g. Dialog `unmountOnHide: false`) stay mounted across
// open/close and toggle `present` instead of unmounting, so mount/unmount-keyed
// behavior must be re-keyed on `present`: stack membership (which pauses other
// scopes' traps) and the mount auto-focus (which only fires on physical mount).
// Awaiting `nextTick` lets the consumer's visibility change (e.g. `v-show`)
// apply first, so the focus targets exist. Consumers that don't pass `present`
// default it to `true` (see `withDefaults`); since it never changes for them,
// this watcher never fires and the main effect above owns their stack membership.
watch(() => props.present, async (present, prevPresent) => {
  if (!isClient)
    return

  if (present === false && prevPresent === true) {
    focusScopesStack.remove(focusScope)
    return
  }

  if (present !== true || prevPresent !== false)
    return

  focusScopesStack.add(focusScope)

  await nextTick()
  const container = currentElement.value
  if (!container)
    return

  const previouslyFocusedElement = getActiveElement() as HTMLElement | null
  if (!container.contains(previouslyFocusedElement))
    dispatchMountAutoFocus(container, previouslyFocusedElement)
})

function handleKeyDown(event: KeyboardEvent) {
  if (!props.loop && !props.trapped)
    return
  if (focusScope.paused)
    return
  // A component inside the scope already moved focus for this Tab (e.g. NavigationMenu content),
  // so wrapping now would move it a second time.
  if (event.defaultPrevented)
    return

  const isTabKey
    = event.key === 'Tab' && !event.altKey && !event.ctrlKey && !event.metaKey
  const focusedElement = getActiveElement() as HTMLElement | null

  if (isTabKey && focusedElement) {
    const container = event.currentTarget as HTMLElement
    const candidates = getTabbableCandidates(container)
    const [first, last] = getTabbableEdges(container, candidates)
    const hasTabbableElementsInside = first && last

    // we can only wrap focus if we have tabbable edges
    if (!hasTabbableElementsInside) {
      if (focusedElement === container)
        event.preventDefault()
    }
    else {
      // Wrap when no visible tab stop is left in the tabbing direction.
      const tabbingOrder = event.shiftKey ? [...candidates].reverse() : candidates
      if (!findVisible(getTabStopsAfter(tabbingOrder, focusedElement), container)) {
        event.preventDefault()
        if (props.loop)
          focus(event.shiftKey ? last : first, { select: true })
      }
    }
  }
}
</script>

<template>
  <Primitive
    ref="currentRef"
    tabindex="-1"
    :as-child="asChild"
    :as="as"
    @keydown="handleKeyDown"
  >
    <slot />
  </Primitive>
</template>
