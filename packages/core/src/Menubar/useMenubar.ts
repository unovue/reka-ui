import type { ComputedRef, MaybeRefOrGetter, Ref } from 'vue'
import type { MenubarMenuContext } from './MenubarMenu.vue'
import type { MenubarRootContext } from './MenubarRoot.vue'
import type { MenuOpenChangeReason } from '@/Menu'
import type { MenuContentHideEvent, MenuContext, MenuRootContext } from '@/Menu/MenuRoot.vue'
import type { BaseChangeReason, ChangeEventDetails, LastChangeDetails, PartSurface } from '@/shared'
import type { Direction } from '@/shared/types'
import { computed, nextTick, ref, toValue, watch } from 'vue'
import { isTriggerPressInFlight, trackTriggerPress } from '@/DismissableLayer/utils'
import { focus } from '@/FocusScope/utils'
import { useMenuRoot } from '@/Menu/useMenu'
import { createPartSurface, defineReactiveIds, getterRef, peekReactiveId, useControllableState } from '@/shared'
import { isDisabledItem } from '@/shared/isDisabledItem'
import { resolveDirection } from '@/shared/useDirection'
import { wrapArray } from '@/shared/useTypeahead'

// =============================================================================
// Headless composables for the Menubar family — issue #2723.
//
// Menubar owns ONE model — `modelValue`, the value of the open menu (`''` when
// none is) — through `useControllableState`, so every open/close/switch goes
// through one cancellable `beforeUpdate:modelValue`. Each `MenubarMenu` is a
// Menu whose `open` is DERIVED from that model: `useMenubarMenu()` composes
// `useMenuRoot()` with `open = modelValue === value` and routes the Menu's own
// close requests (item select, Escape, outside press) back to the menubar model
// with their reason. RovingFocusGroup/Collection/PopperRoot/MenuContent stay
// wrappers in the SFCs.
// =============================================================================

/**
 * Why the menubar's `modelValue` changed — the Menu union: `trigger-press`
 * (pointer down, Enter/Space/ArrowDown on a trigger), `trigger-hover` (moving
 * to another trigger while a menu is open), `list-navigation` (ArrowLeft/Right
 * inside a menu), and the Menu close reasons (`item-press`, `escape-key`,
 * `outside-press`, `focus-outside`).
 */
export type MenubarChangeReason = MenuOpenChangeReason

/** Semantic state of a menubar trigger (`data-highlighted`, `data-popup-open` while open, `data-disabled`). No `data-state` (#1407), so an `asChild` control keeps its own. */
export type MenubarTriggerState = { highlighted: boolean, popupOpen: boolean, disabled: boolean }

/** A Collection item as `useCollection().getItems()` returns it. */
export interface MenubarCollectionItem { ref: HTMLElement }

const TRIGGER_KEYS = ['Enter', ' ', 'ArrowDown']

/** The root surface: `role="menubar"`; renders no `data-*`. */
export function getMenubarRootSurface(): PartSurface<Record<string, never>> {
  return createPartSurface<Record<string, never>>(() => ({ role: 'menubar' }), () => ({}))
}

export interface UseMenubarProps {
  /**
   * Controlled value of the open menu. A getter/ref resolving to `undefined` is
   * uncontrolled; a writable `Ref` (with no `emit`/`onUpdate`) is written back.
   */
  modelValue?: MaybeRefOrGetter<string | undefined>
  /** Initial open menu when uncontrolled. @defaultValue `''` */
  defaultValue?: string
  /** Reading direction. Falls back to the nearest `ConfigProvider`, then `'ltr'`. */
  dir?: MaybeRefOrGetter<Direction | undefined>
  /** Loop keyboard navigation between menus. @defaultValue `false` */
  loop?: MaybeRefOrGetter<boolean | undefined>
  /** When `false`, each menu's content and submenus stay mounted while closed. @defaultValue `true` */
  unmountOnHide?: MaybeRefOrGetter<boolean | undefined>
  /** Component `emit`; receives `beforeUpdate:modelValue` then `update:modelValue`. */
  emit?: (event: any, ...args: any[]) => void
  /** Called before a change commits; `details.cancel()` vetoes it. */
  onBeforeUpdate?: (value: string, details: ChangeEventDetails<MenubarChangeReason>) => void
  /** Called after a change commits. */
  onUpdate?: (value: string, details: ChangeEventDetails<MenubarChangeReason>) => void
}

export interface UseMenubarReturn {
  /** The value of the open menu; `''` when every menu is closed. */
  modelValue: ComputedRef<string>
  /** Opens the menu `value` (or switches to it). Returns `false` when unchanged or cancelled. */
  onMenuOpen: (value: string, reason?: MenubarChangeReason | BaseChangeReason, event?: Event) => boolean
  /** Closes the open menu. Returns `false` when unchanged or cancelled. */
  onMenuClose: (reason?: MenubarChangeReason | BaseChangeReason, event?: Event) => boolean
  /** Closes the open menu, or opens `value` when none is. Returns `false` when unchanged or cancelled. */
  onMenuToggle: (value: string, reason?: MenubarChangeReason | BaseChangeReason, event?: Event) => boolean
  /** The `RovingFocusGroup` tab stop (`v-model:current-tab-stop-id`). */
  currentTabStopId: Ref<string | null>
  lastChangeDetails: Readonly<Ref<LastChangeDetails<MenubarChangeReason>>>
  isControlled: ComputedRef<boolean>
  /** `role="menubar"` for the root element. */
  root: PartSurface<Record<string, never>>
  /** The `MenubarRootContext` value — the SFC provides this verbatim. */
  context: MenubarRootContext
}

/**
 * Headless Menubar root: the open-menu model and the roving tab stop. The SFC
 * keeps `RovingFocusGroup` (arrow keys between triggers) and the Collection.
 *
 * SSR-safe and callable outside `setup()` — no watchers or lifecycle hooks.
 *
 * @experimental Signatures may change in 3.x minors.
 * @lifecycle pure
 */
export function useMenubar(props: UseMenubarProps = {}): UseMenubarReturn {
  const { state: modelValue, setState, lastChangeDetails, isControlled } = useControllableState<string, MenubarChangeReason>({
    prop: props.modelValue,
    defaultValue: props.defaultValue ?? '',
    name: 'modelValue',
    emit: props.emit,
    onBeforeUpdate: props.onBeforeUpdate,
    onUpdate: props.onUpdate,
  })
  const dir = resolveDirection(props.dir)
  const loop = computed<boolean>(() => toValue(props.loop) ?? false)
  const currentTabStopId = ref<string | null>(null)

  /**
   * Move the tab stop to `value` once the menu is open: a cancelled or no-op
   * request (or a controlled parent that ignored it) leaves it alone. A
   * controlled parent applies the new value when it re-renders, so it is
   * checked again after that flush.
   */
  function moveTabStopWhenOpen(value: string) {
    if (modelValue.value === value) {
      currentTabStopId.value = value
      return
    }
    nextTick(() => {
      if (modelValue.value === value)
        currentTabStopId.value = value
    })
  }
  function onMenuOpen(value: string, reason?: MenubarChangeReason | BaseChangeReason, event?: Event) {
    const changed = setState(value, reason, event)
    if (changed)
      moveTabStopWhenOpen(value)
    return changed
  }
  function onMenuClose(reason?: MenubarChangeReason | BaseChangeReason, event?: Event) {
    return setState('', reason, event)
  }
  function onMenuToggle(value: string, reason?: MenubarChangeReason | BaseChangeReason, event?: Event) {
    const opening = !modelValue.value
    const changed = setState(opening ? value : '', reason, event)
    // Same rule as `onMenuOpen`: only an open that went through moves the tab stop.
    if (changed && opening)
      moveTabStopWhenOpen(value)
    return changed
  }

  const context: MenubarRootContext = {
    modelValue,
    dir: dir as Ref<Direction>,
    loop: loop as Ref<boolean>,
    // A getter, not a computed: it only reads a prop.
    unmountOnHide: getterRef(() => toValue(props.unmountOnHide) ?? true) as Ref<boolean>,
    onMenuOpen,
    onMenuClose,
    onMenuToggle,
  }

  return {
    modelValue,
    onMenuOpen,
    onMenuClose,
    onMenuToggle,
    currentTabStopId,
    lastChangeDetails,
    isControlled,
    root: getMenubarRootSurface(),
    context,
  }
}

export interface UseMenubarMenuOptions {
  /** The menu's value (the SFC hands its `useId(props.value)`); also its trigger id. */
  value: string
  /** The content id. Defaults to `<value>-content`; the SFC hands an SSR-stable `useId`. */
  contentId?: string
  /** Disables the returned trigger surface. */
  disabled?: MaybeRefOrGetter<boolean | undefined>
  /**
   * The menubar triggers, for the returned content's ArrowLeft/Right switching
   * (`useCollection({ key: 'Menubar' }).getItems`, or the trigger elements of a
   * standalone bar). Without it the content does not switch menus.
   */
  getItems?: () => MenubarCollectionItem[]
  /**
   * Called once the menu content's open (`true`) or close (`false`)
   * transitions and animations have finished. The SFC emits
   * `update:openComplete`.
   */
  onOpenComplete?: (value: boolean) => void
}

export interface UseMenubarMenuReturn {
  /** `true` while the menubar's `modelValue` is this menu's value. */
  open: ComputedRef<boolean>
  /** The trigger surface; it focuses `context.triggerElement` when hover switches to it. */
  trigger: PartSurface<MenubarTriggerState>
  /** The content surface plus its `MenuContent` handlers. */
  content: MenubarContentSurface
  /** The `MenubarMenuContext` value — the SFC provides this verbatim. */
  context: MenubarMenuContext
  /** The `MenuContext` value from `useMenuRoot()` — the SFC provides this verbatim. */
  menuContext: MenuContext
  /** The `MenuRootContext` value from `useMenuRoot()` — the SFC provides this verbatim. */
  menuRootContext: MenuRootContext
}

/**
 * One menu of the menubar. Composes `useMenuRoot()` with `open` derived from the
 * menubar model and `modal: false`; a Menu close request (item select, Escape,
 * outside press) becomes `onMenuClose(reason, event)` on the menubar, so it is
 * reported — and cancellable — through `beforeUpdate:modelValue`.
 *
 * NOT callable outside `setup()` — `useMenuRoot()` binds `useIsUsingKeyboard`
 * and the keyboard-open flag resets through a watcher.
 *
 * @experimental Signatures may change in 3.x minors.
 * @lifecycle setup
 */
export function useMenubarMenu(rootContext: MenubarRootContext, options: UseMenubarMenuOptions): UseMenubarMenuReturn {
  const { value } = options
  const open = computed(() => rootContext.modelValue.value === value)
  const wasKeyboardTriggerOpenRef = ref(false)

  watch(open, () => {
    if (!open.value)
      wasKeyboardTriggerOpenRef.value = false
  })

  const { menuContext, menuRootContext } = useMenuRoot({
    open,
    modal: false,
    dir: rootContext.dir,
    unmountOnHide: rootContext.unmountOnHide,
    // Menu only requests a change when dismissing, so close the menubar on
    // the same events (and with the same reason).
    onUpdate: (next, details) => {
      if (!next)
        rootContext.onMenuClose(details.reason, details.event)
    },
    onOpenComplete: options.onOpenComplete,
  })

  // Reactive ids: the trigger and the content adopt a consumer `id`, which the other one references.
  const context = defineReactiveIds<MenubarMenuContext, 'triggerId' | 'contentId'>({
    value,
    triggerElement: ref<HTMLElement>(),
    wasKeyboardTriggerOpenRef,
  }, { triggerId: value, contentId: options.contentId ?? `${value}-content` })

  return {
    open,
    trigger: createMenubarTriggerSurface(rootContext, context, {
      disabled: options.disabled,
      // Read through the context: the trigger SFC swaps in its own element ref on mount.
      triggerElement: () => context.triggerElement.value,
    }),
    content: createMenubarContentSurface(rootContext, context, { getItems: options.getItems ?? (() => []) }),
    context,
    menuContext,
    menuRootContext,
  }
}

export interface MenubarTriggerOptions {
  disabled?: MaybeRefOrGetter<boolean | undefined>
  /** The trigger's own element (the SFC's `useForwardElement` element); focused on hover-switch. */
  triggerElement: MaybeRefOrGetter<HTMLElement | undefined | null>
}

/**
 * The trigger surface: `role="menuitem"`, aria wiring, the `data-value`
 * selector the arrow navigation reads, and the pointer/keyboard handlers ported
 * verbatim from `MenubarTrigger`. A context-scoped FACTORY (it owns the
 * per-instance focus flag behind `data-highlighted`): call it once per trigger.
 *
 * @experimental Signatures may change in 3.x minors.
 * @lifecycle pure
 */
export function createMenubarTriggerSurface(
  rootContext: MenubarRootContext,
  menuContext: MenubarMenuContext,
  options: MenubarTriggerOptions,
): PartSurface<MenubarTriggerState> {
  const isDisabled = () => toValue(options.disabled) ?? false
  const isFocused = ref(false)
  const open = computed(() => rootContext.modelValue.value === menuContext.value)

  return createPartSurface<MenubarTriggerState>(
    () => ({
      // Untracked: the trigger writes its id itself (`useTriggerIdInRender`), before it renders.
      'id': peekReactiveId(menuContext, 'triggerId'),
      'role': 'menuitem',
      'aria-haspopup': 'menu',
      'aria-expanded': open.value,
      'aria-controls': open.value ? menuContext.contentId : undefined,
      'disabled': isDisabled(),
      // Functional selector: the content's ArrowLeft/Right navigation reads it.
      'data-value': menuContext.value,
      'onPointerdown': (event: PointerEvent) => {
        if (event.defaultPrevented)
          return
        // Lets the content tell the focus WebKit gives the menubar for this press (#3360).
        trackTriggerPress(event)
        // only call handler if it's the left button (mousedown gets triggered by all mouse buttons)
        // but not when the control key is pressed (avoiding MacOS right click)
        if (!isDisabled() && event.button === 0 && event.ctrlKey === false) {
          rootContext.onMenuOpen(menuContext.value, 'trigger-press', event)
          // prevent trigger focusing when opening
          // this allows the content to be given focus without competition
          if (!open.value)
            event.preventDefault()
        }
      },
      'onPointerenter': (event: PointerEvent) => {
        const menubarOpen = Boolean(rootContext.modelValue.value)
        if (menubarOpen && !open.value) {
          rootContext.onMenuOpen(menuContext.value, 'trigger-hover', event)
          toValue(options.triggerElement)?.focus()
        }
      },
      'onKeydown': (event: KeyboardEvent) => {
        if (!TRIGGER_KEYS.includes(event.key))
          return
        if (isDisabled() || event.defaultPrevented)
          return
        const changed = event.key === 'ArrowDown'
          ? rootContext.onMenuOpen(menuContext.value, 'trigger-press', event)
          : rootContext.onMenuToggle(menuContext.value, 'trigger-press', event)
        // Mark a keyboard open only when this key actually opened the menu: a
        // cancelled or no-op request must not leave the flag set for a later
        // pointer open (which would then get keyboard entry focus). A controlled
        // parent applies the open when it re-renders, so it is checked after that flush.
        if (changed) {
          menuContext.wasKeyboardTriggerOpenRef.value = true
          nextTick(() => {
            if (!open.value)
              menuContext.wasKeyboardTriggerOpenRef.value = false
          })
        }
        // prevent keydown from scrolling window / first focused item to execute
        // that keydown (inadvertently closing the menu)
        event.preventDefault()
      },
      'onFocus': () => {
        isFocused.value = true
      },
      'onBlur': () => {
        isFocused.value = false
      },
    }),
    () => ({ highlighted: isFocused.value, popupOpen: open.value, disabled: isDisabled() }),
  )
}

/**
 * The value of the menu ArrowLeft/Right moves to from `currentValue`, or
 * `undefined` at the end of a non-looping bar. Disabled triggers are skipped.
 */
function getNextMenuValue(items: MenubarCollectionItem[], currentValue: string, reverse: boolean, loop: boolean) {
  let candidateValues = items.filter(i => !isDisabledItem(i.ref)).map(i => i.ref.dataset.value)
  if (reverse)
    candidateValues.reverse()

  const currentIndex = candidateValues.indexOf(currentValue)

  candidateValues = loop
    ? wrapArray(candidateValues, currentIndex + 1)
    : candidateValues.slice(currentIndex + 1)

  return candidateValues[0]
}

export interface MenubarContentOptions {
  /** The menubar triggers (`useCollection({ key: 'Menubar' }).getItems`). */
  getItems: () => MenubarCollectionItem[]
}

export interface MenubarContentSurface extends PartSurface<Record<string, never>> {
  /** `MenuContent` `closeAutoFocus`: refocuses the trigger once the whole menubar closed. */
  onCloseAutoFocus: (event: Event) => void
  /** `MenuContent` `focusOutside`: moving focus to another trigger does not dismiss. */
  onFocusOutside: (event: Event) => void
  /** `MenuContent` `interactOutside`. */
  onInteractOutside: (event: Event) => void
  /** `MenuContent` `entryFocus`: only a keyboard open focuses the first item. */
  onEntryFocus: (event: Event) => void
  /** ArrowLeft/ArrowRight inside the menu switches to the neighbouring menu (`list-navigation`). */
  onKeydown: (event: KeyboardEvent) => void
  /**
   * `MenuContext.onContentHide`: a content kept mounted while closed (`unmountOnHide: false`)
   * is hidden, not unmounted, so no `closeAutoFocus` returns focus. Returns it to the trigger as on unmount, unless another menu of the menubar opened in its place, or focus moved on to another layer.
   */
  onContentHide: (event: MenuContentHideEvent) => void
}

/**
 * The content surface: `id`, `aria-labelledby`, the `data-reka-menubar-content`
 * selector, and the `MenuContent` handlers ported verbatim from
 * `MenubarContent`. A context-scoped FACTORY (it owns the per-instance
 * "interacted outside" flag): call it once per content instance.
 *
 * @experimental Signatures may change in 3.x minors.
 * @lifecycle pure
 */
export function createMenubarContentSurface(
  rootContext: MenubarRootContext,
  menuContext: MenubarMenuContext,
  options: MenubarContentOptions,
): MenubarContentSurface {
  let hasInteractedOutside = false
  const surface = createPartSurface<Record<string, never>>(
    () => ({
      'id': menuContext.contentId,
      'aria-labelledby': menuContext.triggerId,
      // Functional selector, not state.
      'data-reka-menubar-content': '',
    }),
    () => ({}),
  )

  function onKeydown(event: KeyboardEvent) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft')
      return
    const target = event.target as HTMLElement
    const targetIsSubTrigger = target.hasAttribute('data-reka-menubar-subtrigger')

    const prevMenuKey = rootContext.dir.value === 'rtl' ? 'ArrowRight' : 'ArrowLeft'
    const isPrevKey = prevMenuKey === event.key
    const isNextKey = !isPrevKey

    // Prevent navigation when we're opening a submenu
    if (isNextKey && targetIsSubTrigger)
      return
    // or when we're closing a submenu rendered inside this content
    if (isPrevKey && target.closest('[data-reka-menubar-content]') !== event.currentTarget)
      return

    const nextValue = getNextMenuValue(options.getItems(), menuContext.value, isPrevKey, rootContext.loop.value)
    if (nextValue)
      rootContext.onMenuOpen(nextValue, 'list-navigation', event)
  }

  return {
    ...surface,
    onCloseAutoFocus: (event) => {
      // A consumer `closeAutoFocus` listener that prevented it keeps the focus where it is.
      if (!event.defaultPrevented) {
        const menubarOpen = Boolean(rootContext.modelValue.value)
        if (!menubarOpen && !hasInteractedOutside)
          focus(menuContext.triggerElement.value)

        // Always prevent auto focus because we either focus manually or want user agent focus
        event.preventDefault()
      }

      hasInteractedOutside = false
    },
    onFocusOutside: (event) => {
      const target = event.target as HTMLElement
      const isMenubarTrigger = options.getItems().filter(i => !isDisabledItem(i.ref)).some(i => i.ref.contains(target))
      // WebKit does not focus a pressed button but its focusable ancestor: pressing a
      // trigger focuses the menubar itself, which must not close the menu it opens (#3360).
      const trigger = menuContext.triggerElement.value
      const isMenubar = isTriggerPressInFlight(trigger) && target === trigger?.closest('[role=menubar]')
      if (isMenubarTrigger || isMenubar)
        event.preventDefault()
    },
    onInteractOutside: () => {
      hasInteractedOutside = true
    },
    onEntryFocus: (event) => {
      if (!menuContext.wasKeyboardTriggerOpenRef.value)
        event.preventDefault()
    },
    onKeydown,
    onContentHide: ({ focusLeft }) => {
      const menubarOpen = Boolean(rootContext.modelValue.value)
      if (!menubarOpen && !hasInteractedOutside && !focusLeft)
        focus(menuContext.triggerElement.value)
      hasInteractedOutside = false
    },
  }
}

/**
 * The submenu content's ArrowRight handler, ported verbatim from
 * `MenubarSubContent`: from a non-sub-trigger item it switches to the next
 * menu of the bar (`list-navigation`).
 *
 * @experimental Signatures may change in 3.x minors.
 * @lifecycle pure
 */
export function createMenubarSubContentKeydown(
  rootContext: MenubarRootContext,
  menuContext: MenubarMenuContext,
  options: MenubarContentOptions,
): (event: KeyboardEvent) => void {
  return (event) => {
    // The opposite key closes the submenu, which `MenuSubContent` handles.
    if (event.key !== (rootContext.dir.value === 'rtl' ? 'ArrowLeft' : 'ArrowRight'))
      return
    const target = event.target as HTMLElement
    const targetIsSubTrigger = target.hasAttribute('data-reka-menubar-subtrigger')

    // Prevent navigation when we're opening a submenu
    if (targetIsSubTrigger)
      return

    const nextValue = getNextMenuValue(options.getItems(), menuContext.value, false, rootContext.loop.value)
    if (nextValue)
      rootContext.onMenuOpen(nextValue, 'list-navigation', event)
  }
}
