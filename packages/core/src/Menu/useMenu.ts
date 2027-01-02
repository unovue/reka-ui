import type { ComputedRef, MaybeRefOrGetter, Ref } from 'vue'
import type { MenuContentContext } from './MenuContentImpl.vue'
import type { MenuContext, MenuRootContext } from './MenuRoot.vue'
import type { Direction, GraceIntent, Side } from './utils'
import type { BaseChangeReason, ChangeEventDetails, DisclosureState, LastChangeDetails, PartSurface, SetStateOptions } from '@/shared'
import { computed, nextTick, onBeforeUnmount, onUnmounted, ref, shallowRef, toValue, watch } from 'vue'
import { hasFocusLeftScope } from '@/FocusScope/utils'
import { createPartSurface, disclosureState, getActiveElement, getterRef, useArrowNavigation, useControllableState, useTypeahead } from '@/shared'
import { createKeyedSelector, useSelectorKey } from '@/shared/createKeyedSelector'
import { resolveDirection } from '@/shared/useDirection'
import { useIsUsingKeyboard } from '@/shared/useIsUsingKeyboard'
import { contentHidden, createMenuContext, FIRST_LAST_KEYS, focusFirst, isMouseEvent, isPointerInGraceArea, ITEM_SELECT, LAST_KEYS, SELECTION_KEYS, setMenuContentFocus } from './utils'

// =============================================================================
// Headless composables for the Menu (overlay) family — issue #2723.
//
// Validates that the useX() pattern extends to an OVERLAY family, and documents
// where it bends. Findings: docs/superpowers/pocs/2723-menu-overlay-composable.md.
//
// Four shapes are exercised:
//  1. useMenuRoot()            — state-only root (NO surface); returns the two
//                                context objects the SFC provides. This is the
//                                overlay-root contract: `{ state, context }`.
//  2. createMenuItemSurface()  — the attr-bearing item render surface (role/
//                                aria/data-* + hover-highlight handlers). A
//                                context-SCOPED FACTORY: it creates per-instance
//                                refs (isFocused) and needs the item's element,
//                                so unlike Tabs' builders it is NOT pure and must
//                                be called exactly once per item instance.
//  3. createMenuItemSelectSurface() — the select protocol (click/pointer/keydown +
//                                the CustomEvent-token close-on-select). Pure
//                                handlers, no data-*. `onSelect` is a callback
//                                channel (never a merged DOM listener).
//  4. useMenuContent()         — the overlay BRAIN (typeahead/arrow-nav/pointer-
//                                grace/highlight). Returns the role=menu surface +
//                                MenuContentContext; the 4 wrappers stay in the SFC.
// =============================================================================

// -----------------------------------------------------------------------------
// 1. useMenuRoot — state-only overlay root
// -----------------------------------------------------------------------------

/** Why the menu's `open` state changed (#2828); the `reason` of `ChangeEventDetails`. */
export type MenuOpenChangeReason
  = | 'trigger-press'
    | 'trigger-hover'
    | 'item-press'
    | 'list-navigation'
    | 'sibling-open'
    | 'escape-key'
    | 'outside-press'
    | 'focus-outside'

export interface UseMenuRootProps {
  /**
   * Controlled open state. A getter/ref resolving to `undefined` is uncontrolled;
   * a writable `Ref` (with no `emit`/`onUpdate`) is written back ("ref-owned").
   */
  open?: MaybeRefOrGetter<boolean | undefined>
  /** Initial open state when uncontrolled. @defaultValue `false` */
  defaultOpen?: boolean
  /** Reading direction. Falls back to the nearest `ConfigProvider`, then `'ltr'`. */
  dir?: MaybeRefOrGetter<Direction | undefined>
  /** @defaultValue `true` */
  modal?: MaybeRefOrGetter<boolean | undefined>
  /** When `false`, the content and its submenus stay mounted while closed. @defaultValue `true` */
  unmountOnHide?: MaybeRefOrGetter<boolean | undefined>
  /** Component `emit`; receives `beforeUpdate:open` then `update:open`. */
  emit?: (event: any, ...args: any[]) => void
  /** Called before a change commits; `details.cancel()` vetoes it. */
  onBeforeUpdate?: (value: boolean, details: ChangeEventDetails<MenuOpenChangeReason>) => void
  /** Called after a change commits. */
  onUpdate?: (value: boolean, details: ChangeEventDetails<MenuOpenChangeReason>) => void
  /**
   * Called once the content's open (`true`) or close (`false`) transitions and
   * animations have finished (`update:openComplete`), reported by the content's
   * `Presence` through `context.notifyOpenComplete`.
   */
  onOpenComplete?: (value: boolean) => void
}

export interface UseMenuRootReturn {
  open: ComputedRef<boolean>
  /** Returns `false` when the change was a no-op or cancelled via `beforeUpdate:open`. */
  onOpenChange: (value: boolean, reason?: MenuOpenChangeReason | BaseChangeReason, event?: Event, options?: SetStateOptions) => boolean
  /** Returns `false` when the change was a no-op or cancelled via `beforeUpdate:open`. */
  onClose: (reason?: MenuOpenChangeReason | BaseChangeReason, event?: Event) => boolean
  lastChangeDetails: Readonly<Ref<LastChangeDetails<MenuOpenChangeReason>>>
  isControlled: ComputedRef<boolean>
  /** The `MenuContext` value — the SFC provides this verbatim. */
  menuContext: MenuContext
  /** The `MenuRootContext` value — the SFC provides this verbatim. */
  menuRootContext: MenuRootContext
}

/**
 * Headless Menu root. Renders NO element attributes (the SFC renders only
 * its slot), so there is NO `PartSurface` — the return is pure state plus the
 * two context objects. This is the overlay-root contract: `{ state, context }`.
 *
 * NOT callable outside `setup()` — `useIsUsingKeyboard` binds a mount lifecycle.
 * (Overlay roots are inherently lifecycle-bound; test in a mount harness.)
 *
 * @experimental Signatures may change in 3.x minors.
 * @lifecycle setup
 */
export function useMenuRoot(props: UseMenuRootProps = {}): UseMenuRootReturn {
  const { state: open, setState, lastChangeDetails, isControlled } = useControllableState<boolean, MenuOpenChangeReason>({
    prop: props.open,
    defaultValue: props.defaultOpen ?? false,
    name: 'open',
    emit: props.emit,
    onBeforeUpdate: props.onBeforeUpdate,
    onUpdate: props.onUpdate,
  })
  const dir = resolveDirection(props.dir)
  const modal = computed<boolean>(() => toValue(props.modal) ?? true)
  // A getter, not a computed: it only reads a prop.
  const unmountOnHide = getterRef<boolean>(() => toValue(props.unmountOnHide) ?? true)
  const content = ref<HTMLElement>()
  const isUsingKeyboardRef = useIsUsingKeyboard()

  function onOpenChange(value: boolean, reason?: MenuOpenChangeReason | BaseChangeReason, event?: Event, options?: SetStateOptions): boolean {
    return setState(value, reason, event, options)
  }
  function onClose(reason?: MenuOpenChangeReason | BaseChangeReason, event?: Event): boolean {
    return setState(false, reason, event)
  }

  const menuContext = createMenuContext({
    open,
    onOpenChange,
    content,
    onContentChange: (element) => {
      content.value = element
    },
    notifyOpenComplete: value => props.onOpenComplete?.(value),
  })
  const menuRootContext: MenuRootContext = {
    onClose,
    dir: dir as Ref<Direction>,
    isUsingKeyboardRef,
    modal: modal as Ref<boolean>,
    unmountOnHide: unmountOnHide as Ref<boolean>,
  }

  return { open, onOpenChange, onClose, lastChangeDetails, isControlled, menuContext, menuRootContext }
}

// -----------------------------------------------------------------------------
// 2. createMenuItemSurface — the item render surface (MenuItemImpl)
// -----------------------------------------------------------------------------

export type MenuItemState = { disabled: boolean, highlighted: boolean }

export interface MenuItemBaseSurface extends PartSurface<MenuItemState> {
  /** Focus-driven half of the highlight (item also reads content's shared ref). */
  isFocused: Ref<boolean>
  isHighlighted: ComputedRef<boolean>
}

export interface MenuItemBaseOptions {
  disabled?: MaybeRefOrGetter<boolean | undefined>
  /**
   * The item's own element ref (populated by the SFC after mount). REQUIRED: the
   * highlight identity check and pointer handlers compare against this element,
   * so a standalone caller must pass a ref it will populate.
   */
  currentElement: Ref<HTMLElement | undefined>
}

/**
 * The attr-bearing item surface shared by every item variant (they all render
 * through `MenuItemImpl`). A context-SCOPED FACTORY: it creates `isFocused` and
 * closes over `currentElement`, so call it EXACTLY ONCE per item instance (never
 * re-derive) — this is the axiom Tabs' pure builders don't need.
 *
 * `highlightedElement` is content-owned shared state; the item both reads it (for
 * `isHighlighted`) and writes it (on pointer-enter/focus) through the context.
 *
 * @experimental Signatures may change in 3.x minors.
 * @lifecycle setup
 */
export function createMenuItemSurface(
  contentContext: MenuContentContext,
  options: MenuItemBaseOptions,
): MenuItemBaseSurface {
  const { currentElement } = options
  const isDisabled = computed(() => toValue(options.disabled) ?? false)
  const isFocused = ref(false)
  // The content's highlight as a keyed selector (one cell per held element),
  // so a highlight move re-renders only the old and the new item. A content
  // context built without it compares against the shared ref, as before.
  const isElementHighlighted = contentContext.highlight
    ? useSelectorKey(contentContext.highlight, () => currentElement.value)
    : () => currentElement.value != null && contentContext.highlightedElement.value === currentElement.value
  const isHighlighted = getterRef(() => isFocused.value || isElementHighlighted())

  async function handlePointerMove(event: PointerEvent) {
    if (event.defaultPrevented || !isMouseEvent(event))
      return
    if (isDisabled.value) {
      contentContext.onItemLeave(event)
    }
    else {
      const defaultPrevented = contentContext.onItemEnter(event)
      if (!defaultPrevented) {
        const item = event.currentTarget as HTMLElement
        contentContext.highlightedElement.value = item
        const isInputFocused = ['INPUT', 'TEXTAREA'].includes(getActiveElement()?.tagName || '')
        if (!isInputFocused)
          item.focus({ preventScroll: true })
      }
    }
  }

  async function handlePointerLeave(event: PointerEvent) {
    await nextTick()
    if (event.defaultPrevented)
      return
    if (!isMouseEvent(event))
      return
    // Stale-leave guard: if another item already claimed the highlight (its
    // synchronous pointermove ran before this nextTick), don't reset state.
    if (contentContext.highlightedElement.value !== currentElement.value)
      return
    const isMovingToSubmenu = contentContext.onItemLeave(event)
    if (!isMovingToSubmenu && contentContext.highlightedElement.value === currentElement.value)
      contentContext.highlightedElement.value = undefined
  }

  async function handleFocus(event: FocusEvent) {
    // `currentTarget` is only set during dispatch; read it before awaiting.
    const item = event.currentTarget as HTMLElement
    await nextTick()
    if (event.defaultPrevented || isDisabled.value)
      return
    isFocused.value = true
    contentContext.highlightedElement.value = item
  }

  async function handleBlur(event: FocusEvent) {
    await nextTick()
    if (event.defaultPrevented)
      return
    isFocused.value = false
  }

  const surface = createPartSurface<MenuItemState>(
    computed(() => ({
      'role': 'menuitem',
      'tabindex': -1,
      'aria-disabled': isDisabled.value || undefined,
      'onPointermove': handlePointerMove,
      'onPointerleave': handlePointerLeave,
      'onFocus': handleFocus,
      'onBlur': handleBlur,
    })),
    () => ({ disabled: isDisabled.value, highlighted: isHighlighted.value }),
  )

  return { props: surface.props, state: surface.state, attrs: surface.attrs, isFocused, isHighlighted }
}

// -----------------------------------------------------------------------------
// 3. createMenuItemSelectSurface — the select protocol (MenuItem)
// -----------------------------------------------------------------------------

export interface MenuItemSelectOptions {
  disabled?: MaybeRefOrGetter<boolean | undefined>
  currentElement: Ref<HTMLElement | undefined>
  /**
   * Select callback channel. The SFC passes `e => emits('select', e)`. NOT a DOM
   * event — `e` is a cancelable CustomEvent token; calling `preventDefault()` on
   * it keeps the menu open. This stays a callback (never a merged listener).
   */
  onSelect: (event: Event) => void
  /** Content search buffer, to suppress Space selection while typing ahead. */
  searchRef: Ref<string>
}

export interface MenuItemSelectSurface {
  /** Handlers only — no `state` (select semantics render no `data-*`). */
  props: ComputedRef<Record<string, any>>
  isPointerDownRef: Ref<boolean>
}

/**
 * The select layer added on top of the base surface. Ported verbatim from
 * `MenuItem.vue`: the CustomEvent-token protocol (emit → `await nextTick()` →
 * close unless `defaultPrevented`), and the pointerdown/pointerup/keydown wiring.
 * Handlers stay async so the `defaultPrevented`-after-`nextTick` consumer veto
 * keeps working once bound via `mergeProps` (surface handlers first).
 *
 * A context-SCOPED FACTORY (it owns `isPointerDownRef`), so — like
 * `createMenuItemSurface` — call it exactly once per item instance.
 *
 * @experimental Signatures may change in 3.x minors.
 * @lifecycle pure
 */
export function createMenuItemSelectSurface(
  rootContext: MenuRootContext,
  options: MenuItemSelectOptions,
): MenuItemSelectSurface {
  const isDisabled = computed(() => toValue(options.disabled) ?? false)
  const isPointerDownRef = ref(false)

  async function handleSelect(event?: Event) {
    const menuItem = options.currentElement.value
    if (!isDisabled.value && menuItem) {
      // `detail.originalEvent` is the click behind the selection; checkbox and
      // radio items report it as `details.event` on their model change (#2828).
      const itemSelectEvent = new CustomEvent(ITEM_SELECT, { bubbles: true, cancelable: true, detail: { originalEvent: event } })
      options.onSelect(itemSelectEvent)
      await nextTick()
      if (itemSelectEvent.defaultPrevented)
        isPointerDownRef.value = false
      else
        rootContext.onClose('item-press', event)
    }
  }

  return {
    props: computed(() => ({
      onClick: handleSelect,
      onPointerdown: () => {
        isPointerDownRef.value = true
      },
      onPointerup: async (event: PointerEvent) => {
        await nextTick()
        if (event.defaultPrevented)
          return
        // Pointer down can move to a different item which should activate on
        // pointer up; dispatch a click so click-based triggers compose and
        // Firefox doesn't get stuck in text-selection mode when the menu closes.
        if (!isPointerDownRef.value)
          (event.currentTarget as HTMLElement)?.click()
      },
      onKeydown: async (event: KeyboardEvent) => {
        const isTypingAhead = options.searchRef.value !== ''
        if (isDisabled.value || (isTypingAhead && event.key === ' '))
          return
        if (SELECTION_KEYS.includes(event.key)) {
          (event.currentTarget as HTMLElement)?.click()
          // Selection keys should only select: prevent Space from scrolling and
          // prevent keydown re-firing on a new target if focus moved.
          event.preventDefault()
        }
      },
    })),
    isPointerDownRef,
  }
}

// -----------------------------------------------------------------------------
// 4. useMenuContent — the overlay BRAIN (MenuContentImpl)
//
// The finding this proves: the recipe deferred overlays because "their logic
// lives in content-part wrappers", but the MAJORITY of MenuContentImpl's logic —
// typeahead, arrow-nav, the pointer-grace/direction machine, and highlight
// ownership — is wrapper-INDEPENDENT and extracts here. FocusScope/DismissableLayer/
// RovingFocusGroup/PopperContent (+ the two mount side-effects useFocusGuards /
// useBodyScrollLock) stay in the SFC. The wrappers are the shell; this is the brain.
//
// The one genuine seam: `RovingFocusGroup.getItems()` is a template-instance-ref
// call the composable cannot make — the SFC injects it as `getItems`.
// -----------------------------------------------------------------------------

export interface MenuContentItem { ref: HTMLElement, value?: any }

export interface UseMenuContentOptions {
  menuContext: MenuContext
  rootContext: MenuRootContext
  /** The content element ref (the SFC's `useForwardElement` currentElement). */
  contentElement: Ref<HTMLElement | undefined>
  /**
   * Roving-focus/collection items. `rovingFocusGroupRef.getItems()` is a
   * template-instance-ref call the composable can't make — the SFC injects it.
   * This is the wrapper seam.
   */
  getItems: () => MenuContentItem[]
  /** @defaultValue `false` */
  loop?: MaybeRefOrGetter<boolean | undefined>
  /** `openAutoFocus` passthrough (SFC: `e => emits('openAutoFocus', e)`). */
  onOpenAutoFocus?: (event: Event) => void
  /**
   * Space pressed during a typeahead search is added to the search instead of
   * selecting the focused item. @defaultValue `true`
   */
  spaceExtendsTypeahead?: MaybeRefOrGetter<boolean | undefined>
  /**
   * Whether a content kept mounted while closed (`unmountOnHide: false`) is shown.
   * @defaultValue `true`
   */
  present?: MaybeRefOrGetter<boolean | undefined>
  /**
   * Focuses the content as its own focus would: `entryFocus`, then the first
   * item, or the content itself when no item takes focus (the roving focus
   * group's `focusEntry`). Without it the content element is focused.
   */
  focusEntry?: (options?: FocusOptions) => void
}

export type MenuContentState = { state: DisclosureState }

export interface UseMenuContentReturn {
  /** The `role=menu` surface for `PopperContent`; positioning props stay in the SFC. */
  content: PartSurface<MenuContentState>
  /** The context the SFC provides via `provideMenuContentContext`. */
  contentContext: MenuContentContext
  /** `FocusScope` `@mount-auto-focus` — focuses content, honors the openAutoFocus veto. */
  handleMountAutoFocus: (event: Event) => void
  /** `RovingFocusGroup` `v-model:current-tab-stop-id`. */
  currentItemId: Ref<string | null>
  highlightedElement: Ref<HTMLElement | undefined>
  searchRef: Ref<string>
}

/**
 * Headless Menu content — the keyboard/pointer/highlight brain. Returns the
 * `role=menu` surface + the `MenuContentContext` value; the SFC keeps the four
 * component wrappers and the two mount side-effects. Owns watchers + `onUnmounted`,
 * so it runs inside the mounted content's `setup()` (not standalone-callable).
 *
 * @experimental Signatures may change in 3.x minors.
 * @lifecycle setup
 */
export function useMenuContent(options: UseMenuContentOptions): UseMenuContentReturn {
  const { menuContext, rootContext, contentElement, getItems } = options
  const loop = () => toValue(options.loop) ?? false

  const timerRef = ref(0)
  const pointerGraceTimerRef = ref(0)
  const pointerGraceIntentRef = ref<GraceIntent | null>(null)
  const pointerDirRef = ref<Side>('right')
  const lastPointerXRef = ref(0)
  const currentItemId = ref<string | null>(null)
  const highlightedElement = ref<HTMLElement>()
  const highlight = createKeyedSelector<HTMLElement>(() => highlightedElement.value)
  const filterElement = ref<HTMLElement>()
  // A deep `ref` would unwrap `trigger` to the element, so `trigger.value` would always be `undefined`.
  const activeSubmenuContext = shallowRef<{ onOpenChange: MenuContext['onOpenChange'], trigger: Ref<HTMLElement | undefined> }>()

  const spaceExtendsTypeahead = () => toValue(options.spaceExtendsTypeahead) ?? true
  // The typeahead buffer, and the filter's text (`DropdownMenuFilter`), which is no
  // typeahead search: it doesn't run out, and a letter typed on an item starts a search of its own.
  const { search, handleTypeaheadSearch, resetTypeahead } = useTypeahead()
  const filterSearch = ref('')
  // Items skip Space while the filter has text or, with `spaceExtendsTypeahead`, a typeahead search is in progress.
  const searchRef = computed<string>({
    get: () => (spaceExtendsTypeahead() && search.value) || filterSearch.value,
    set: (value) => {
      filterSearch.value = value
    },
  })

  // A content kept mounted while closed leaves the focus scope and layer stacks but
  // doesn't unmount, so nothing returns focus. Let the menu know once it is hidden, with
  // the element that had focus before it was shown, which an unmount would focus back.
  let focusedBeforeShow: HTMLElement | null = null
  watch(() => toValue(options.present) ?? true, (present, wasPresent) => {
    if (present) {
      if (!wasPresent)
        focusedBeforeShow = getActiveElement() as HTMLElement | null
    }
    else if (wasPresent) {
      // Opens afresh next time, as a remounted content would: from the first item, no search.
      currentItemId.value = null
      highlightedElement.value = undefined
      filterSearch.value = ''
      resetTypeahead()
      const container = contentElement.value
      contentHidden(menuContext, { container, focusedBeforeShow, focusLeft: hasFocusLeftScope(container ?? null) })
      focusedBeforeShow = null
    }
  }, { immediate: true })
  /**
   * The enabled items in order, from the collection's cached order instead of
   * a selector query over the content on every key; `undefined` (query the
   * content) when the collection has none.
   */
  function navigationItems(): HTMLElement[] | undefined {
    const items = getItems()
    if (!items?.length)
      return undefined
    // `getItems()` already leaves out the disabled items (any `data-disabled`),
    // the same rule as the fallback selector below.
    return items.map(item => item.ref)
  }

  function arrowNavigation(event: KeyboardEvent, current: HTMLElement, focus: boolean) {
    const itemsArray = navigationItems()
    return useArrowNavigation(
      event,
      current,
      itemsArray ? undefined : contentElement.value,
      { loop: loop(), arrowKeyOptions: 'vertical', dir: rootContext?.dir.value, focus, attributeName: '[data-reka-collection-item]:not([data-disabled])', itemsArray },
    )
  }

  function onKeydownNavigation(event: KeyboardEvent) {
    const el = arrowNavigation(event, (highlightedElement.value || getActiveElement()) as HTMLElement, false)
    if (el) {
      highlightedElement.value = el
      el.scrollIntoView({ block: 'nearest' })
    }
  }

  function onKeydownEnter() {
    if (highlightedElement.value)
      highlightedElement.value.click()
  }

  function isPointerMovingToSubmenu(event: PointerEvent) {
    const isMovingTowards = pointerDirRef.value === pointerGraceIntentRef.value?.side
    return isMovingTowards && isPointerInGraceArea(event, pointerGraceIntentRef.value?.area)
  }

  function handleMountAutoFocus(event: Event) {
    options.onOpenAutoFocus?.(event)
    if (event.defaultPrevented)
      return
    // The content's entry decides: `entryFocus` focuses the first item (keyboard
    // opens), else the content itself takes focus.
    event.preventDefault()
    if (options.focusEntry)
      options.focusEntry({ preventScroll: true })
    else
      contentElement.value?.focus({ preventScroll: true })
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.defaultPrevented)
      return
    // submenu key events bubble through portals; only handle keys in this menu.
    const target = event.target as HTMLElement
    const isKeyDownInside = target.closest('[data-reka-menu-content]') === event.currentTarget
    const isKeyDownInTextField = ['input', 'textarea'].includes(target.tagName.toLowerCase())
    const isModifierKey = event.ctrlKey || event.altKey || event.metaKey
    const isCharacterKey = event.key.length === 1

    const el = arrowNavigation(event, getActiveElement() as HTMLElement, true)
    if (el)
      return el?.focus()

    // With `spaceExtendsTypeahead`, Space selects the item when no search is in progress;
    // otherwise it's part of the search.
    // Only on this menu's own items (or the content): other controls in it, and a submenu's
    // key bubbling up, keep Space as is.
    const collectionItems = getItems() ?? []
    if (!spaceExtendsTypeahead()) {
      // Space never goes into the search
      if (event.key === ' ' || event.code === 'Space')
        return
    }
    else if (event.key === ' ' || event.code === 'Space') {
      const isOnItem = target === event.currentTarget || collectionItems.some(item => item.ref === target)
      if (search.value === '' || !isKeyDownInside || !isOnItem)
        return
      // MenuItem skips Space during a search, so prevent the scroll here
      event.preventDefault()
    }

    if (isKeyDownInside) {
      if (event.key === 'Tab' && rootContext.modal.value)
        event.preventDefault()
      if (!isModifierKey && isCharacterKey && !isKeyDownInTextField)
        handleTypeaheadSearch(event.key, collectionItems)
    }

    if (event.target !== contentElement.value)
      return
    if (!FIRST_LAST_KEYS.includes(event.key))
      return
    event.preventDefault()
    const candidateNodes = [...collectionItems.map(item => item.ref)]
    if (LAST_KEYS.includes(event.key))
      candidateNodes.reverse()
    focusFirst(candidateNodes)
  }

  function handleBlur(event: FocusEvent) {
    // clear the search buffer when focus leaves the menu
    // @ts-expect-error the provided currentTarget and target should be HTMLElement
    if (!event?.currentTarget?.contains?.(event.target)) {
      window.clearTimeout(timerRef.value)
      search.value = ''
      searchRef.value = ''
    }
  }

  function handlePointerMove(event: PointerEvent) {
    if (!isMouseEvent(event))
      return
    const target = event.target as HTMLElement
    const pointerXHasChanged = lastPointerXRef.value !== event.clientX
    // not `event.movementX` — Safari always returns 0 on a pointer event.
    if ((event?.currentTarget as HTMLElement)?.contains(target) && pointerXHasChanged) {
      pointerDirRef.value = event.clientX > lastPointerXRef.value ? 'right' : 'left'
      lastPointerXRef.value = event.clientX
    }
  }

  function handlePointerEnter(event: PointerEvent) {
    if (!isMouseEvent(event))
      return
    // hovering a menu content (main or sub) focuses its filter element if present
    if (filterElement.value)
      filterElement.value.focus()
  }

  watch(highlightedElement, (el) => {
    if (activeSubmenuContext.value && (el === undefined || el !== activeSubmenuContext.value.trigger.value)) {
      // Only close when the highlight moves to a DIFFERENT parent item; a
      // disappearing highlight (pointer left all items) must not close it.
      if (el === undefined)
        return
      // The highlight moved to a sibling item — the only path by which one
      // submenu opening (or another item taking the highlight) closes the
      // previously open submenu. A close vetoed via `beforeUpdate:open` keeps
      // the submenu open, so it must stay the active one.
      if (activeSubmenuContext.value.onOpenChange(false, 'sibling-open'))
        activeSubmenuContext.value = undefined
    }
  })

  watch(contentElement, (el) => {
    if (el && options.focusEntry)
      setMenuContentFocus(el, options.focusEntry)
    menuContext.onContentChange(el)
  })

  onBeforeUnmount(() => {
    // Clear before a replacement registers its content, as the watcher stops on unmount.
    // Another content may have registered since, so only clear our own registration.
    if (contentElement.value && menuContext.content.value === contentElement.value)
      menuContext.onContentChange(undefined)
  })

  onUnmounted(() => {
    window.clearTimeout(timerRef.value)
  })

  const contentContext: MenuContentContext = {
    // A closed menu that is still animating out does not take focus from what opened since.
    onItemEnter: event => !menuContext.open.value || isPointerMovingToSubmenu(event),
    onItemLeave: (event) => {
      if (isPointerMovingToSubmenu(event))
        return true
      const isInputFocused = ['INPUT', 'TEXTAREA'].includes(getActiveElement()?.tagName || '')
      if (menuContext.open.value && !isInputFocused)
        contentElement.value?.focus()
      currentItemId.value = null
      return false
    },
    onTriggerLeave: event => isPointerMovingToSubmenu(event),
    searchRef,
    highlightedElement,
    highlight,
    onKeydownNavigation,
    onKeydownEnter,
    filterElement,
    onFilterElementChange: (el) => {
      filterElement.value = el
    },
    activeSubmenuContext,
    pointerGraceTimerRef,
    onPointerGraceIntentChange: (intent) => {
      pointerGraceIntentRef.value = intent
    },
  }

  const content = createPartSurface<MenuContentState>(
    computed(() => ({
      'role': 'menu',
      'aria-orientation': 'vertical',
      // Functional selector (submenu `closest()` scoping) — lives in `props`,
      // exempt from the no-`data-*` rule; NOT routed through stateToDataAttrs.
      'data-reka-menu-content': '',
      'dir': rootContext.dir.value,
      'onKeydown': handleKeyDown,
      'onBlur': handleBlur,
      'onPointermove': handlePointerMove,
      'onPointerenter': handlePointerEnter,
    })),
    () => ({ state: disclosureState(menuContext.open.value) }),
  )

  return { content, contentContext, handleMountAutoFocus, currentItemId, highlightedElement, searchRef }
}
