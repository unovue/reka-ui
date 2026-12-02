import type { InjectionKey, Ref } from 'vue'
import type { RovingFocusItemMeta } from './useRovingFocusItem'
import type { Direction, Orientation } from './utils'
import type { ElementSourceLike } from '@/Collection/Collection'
import type { KeyedSelector } from '@/shared/createKeyedSelector'
import { computed, getCurrentInstance, inject, nextTick, onMounted, provide, ref, shallowRef, ssrContextKey } from 'vue'
import { getCollectionMeta, useCollection, useCollectionSlot } from '@/Collection'
import { callListeners } from '@/shared/callListeners'
import { createRekaContext } from '@/shared/createContext'
import { createKeyedSelector } from '@/shared/createKeyedSelector'
import { getActiveElement } from '@/shared/getActiveElement'
import { isDisabledItem } from '@/shared/isDisabledItem'
import { getterRef } from '@/shared/partSurface'
import { useDirection } from '@/shared/useDirection'
import { ENTRY_FOCUS, EVENT_OPTIONS, focusFirst, getFocusIntent, wrapArray } from './utils'

export interface RovingContext {
  orientation: Ref<Orientation | undefined>
  dir: Ref<Direction>
  loop: Ref<boolean>
  currentTabStopId: Ref<string | null | undefined>
  /** Keyed by tab stop id: whether the item is the current tab stop. */
  tabStop: KeyedSelector<string>
  onItemFocus: (tabStopId: string) => void
  onItemShiftTab: () => void
  onFocusableItemAdd: () => void
  onFocusableItemRemove: () => void
  /** The group's element: an item rendered outside it (teleported) listens itself. */
  rootElement: { readonly value: unknown }
  /** Arrow keys for an item outside the group's element (its keydown never reaches the group). */
  onDetachedItemKeydown: (event: KeyboardEvent) => void
  /**
   * Before mount, whether the item asking is the group's only tab stop: the first
   * active item to ask (setup runs in document order, on the server and when
   * hydrating alike), or the first focusable one when the group knows that no item
   * will be active (`provideRovingFocusNoActiveItem`).
   */
  claimPreMountTabStop: (tabStopId: string, active: boolean) => boolean
}

export const [injectRovingFocusGroupContext, provideRovingFocusGroupContext]
  = createRekaContext<RovingContext>('RovingFocusGroup')

const NO_ACTIVE_ITEM_KEY: InjectionKey<(() => boolean) | undefined> = Symbol('RovingFocusGroupNoActiveItem')

/**
 * Tells the next roving focus group below whether none of its items will render
 * `active`, so that its first focusable item can be the tab stop in the HTML rendered
 * before mount (on the server, or until hydration). Without it, only an active item can be.
 * Call it in the setup of a component that renders the group.
 *
 * @internal
 * @lifecycle setup
 */
export function provideRovingFocusNoActiveItem(getter: () => boolean) {
  provide(NO_ACTIVE_ITEM_KEY, getter)
}

export interface UseRovingFocusGroupOptions {
  /** The group's element (its `useForwardElement().currentElement`). */
  element: ElementSourceLike
  /**
   * Whether none of the items will render `active`: the first focusable item is then the tab
   * stop before mount. For a part that renders the group itself; a part that renders
   * `RovingFocusGroup` calls `provideRovingFocusNoActiveItem` instead.
   */
  noActiveItem?: () => boolean
  orientation?: () => Orientation | undefined
  /** Resolved against `ConfigProvider` when unset, as the `dir` prop is. */
  dir?: () => Direction | undefined
  loop?: () => boolean | undefined
  /** The current tab stop, when the owner holds (or `v-model`s) it. */
  currentTabStopId?: Ref<string | null | undefined>
  preventScrollOnEntryFocus?: () => boolean | undefined
  /** The `entryFocus` event; calling `preventDefault()` keeps the focus on the group. */
  onEntryFocus?: (event: Event) => void
  /**
   * For a part that replaced `<RovingFocusGroup as-child>`: its consumer's
   * attrs named after a `RovingFocusGroup` prop or event (`dir`,
   * `orientation`, `loop`, `currentTabStopId`, `defaultCurrentTabStopId`,
   * `preventScrollOnEntryFocus`, `onEntryFocus`, `onUpdate:currentTabStopId`)
   * configure the group over the part's own options, as they did when they
   * fell through to the wrapper's props. Bind `roving.consumerAttrs($attrs)`,
   * which leaves them out, instead of `$attrs`.
   *
   * `true`: the attrs fell through to a wrapper that was the part's root, so
   * they win over the part's own options, and their listeners run after the
   * part's. `'under'`: they reached the wrapper through an `as-child` slot
   * (under its bindings), so they only fill in options the part leaves
   * unset, and their listeners run before the part's.
   */
  consumerAttrs?: boolean | 'under'
}

/** `RovingFocusGroup`'s props and events, camelCase → kebab-case. */
const GROUP_PROPS: Record<string, string> = {
  dir: 'dir',
  orientation: 'orientation',
  loop: 'loop',
  currentTabStopId: 'current-tab-stop-id',
  defaultCurrentTabStopId: 'default-current-tab-stop-id',
  preventScrollOnEntryFocus: 'prevent-scroll-on-entry-focus',
}
const ENTRY_FOCUS_KEYS = ['onEntryFocus']
const UPDATE_KEYS = ['onUpdate:currentTabStopId', 'onUpdate:current-tab-stop-id']
const GROUP_EVENTS = [...ENTRY_FOCUS_KEYS, ...UPDATE_KEYS].flatMap(key => [key, `${key}Once`])
const GROUP_KEYS = new Set([...Object.keys(GROUP_PROPS), ...Object.values(GROUP_PROPS), ...GROUP_EVENTS])

/**
 * Reads the consumer attrs that name a group prop, as Vue would have resolved
 * them for `RovingFocusGroup`: either spelling, and a boolean prop set by its
 * bare name. Reading `$attrs` through the instance proxy tracks it.
 */
function consumerGroupAttrs() {
  const instance = getCurrentInstance()!
  const read = (key: string): { value: unknown } | undefined => {
    const attrs = instance.proxy!.$attrs
    if (key in attrs)
      return { value: attrs[key] }
    const kebab = GROUP_PROPS[key]
    if (kebab !== key && kebab in attrs)
      return { value: attrs[kebab] }
    return undefined
  }
  const readBoolean = (key: string) => {
    const attr = read(key)
    if (!attr)
      return undefined
    return attr.value === '' || attr.value === GROUP_PROPS[key] ? true : attr.value as boolean | undefined
  }
  // Once listeners (`@entry-focus.once`) run on the first emit only, as Vue
  // runs them for a component's declared events.
  const fired = new Set<string>()
  /** Calls the consumer's listeners for an event (any spelling, `Once` included). */
  const emit = (keys: string[], arg: unknown) => {
    const attrs = instance.proxy!.$attrs
    const key = keys.find(k => k in attrs)
    if (key)
      callListeners(attrs[key], instance, [arg])
    const onceKey = keys.map(k => `${k}Once`).find(k => k in attrs)
    if (onceKey && !fired.has(onceKey)) {
      fired.add(onceKey)
      callListeners(attrs[onceKey], instance, [arg])
    }
  }
  return { read, readBoolean, emit }
}

const OUTLINE_NONE = /* @__PURE__ */ Object.freeze({ outline: 'none' })

/**
 * A `RovingFocusGroup`, as a composable: provides the group context and the
 * collection its items register with, and returns the attrs to bind on the
 * owner's own element (`tabindex`, `data-orientation`, `dir`, the outline
 * reset and the focus/keyboard handlers). A part that wrapped its element in
 * `<RovingFocusGroup as-child>` renders it directly instead.
 *
 * Bind the attrs over the consumer's and under the part's own
 * (`mergeProps($attrs, roving.attrs(), own)`, with `inheritAttrs: false`):
 * the precedence the `as-child` wrapper gave them.
 *
 * @internal
 * @lifecycle setup
 */
export function useRovingFocusGroup(options: UseRovingFocusGroupOptions) {
  if (options.consumerAttrs)
    options = withConsumerAttrs(options)
  const orientation = getterRef(() => options.orientation?.())
  const loop = getterRef(() => !!options.loop?.())
  const dir = useDirection(() => options.dir?.())
  const currentTabStopId = options.currentTabStopId ?? ref<string | null | undefined>()
  const isTabbingBackOut = ref(false)
  let isClickFocus = false
  const focusableItemsCount = ref(0)
  // The group is tabbable once it has a focusable item. Its items set up while
  // its first render is patched, so a client-side mount (not hydrating, not on
  // the server) assumes one until it has mounted: the items counting themselves
  // then changes nothing the render read, instead of rendering the group again.
  const instance = getCurrentInstance()
  const mounting = shallowRef(!!instance && !instance.vnode.el && !inject(ssrContextKey, null))
  if (mounting.value)
    onMounted(() => mounting.value = false)
  const noFocusableItem = computed(() => !mounting.value && focusableItemsCount.value === 0)

  const { getItems, getItem } = useCollection({ isProvider: true })
  useCollectionSlot(options.element)

  /** The roving item `node` is, or is inside (this group's items only). */
  function findItem(node: Element | null, root: Element) {
    for (; node && node !== root; node = node.parentElement) {
      const item = getItem(node as HTMLElement, true)
      if (item)
        return getCollectionMeta<RovingFocusItemMeta>(item)?.roving ? item : undefined
    }
    return undefined
  }

  /**
   * Arrow-key navigation for every item, delegated here instead of a listener
   * per item. Bubbling runs it after the item's own handlers (and anything
   * between the item and the group), so an `asChild` item or a consumer can
   * still claim a key with `preventDefault()`.
   */
  function onKeydown(event: KeyboardEvent) {
    if (event.defaultPrevented)
      return
    const item = findItem(event.target as Element | null, event.currentTarget as Element)
    if (item)
      navigate(event, item)
  }

  /** An item outside the group's element (teleported) listens on itself. */
  function onDetachedItemKeydown(event: KeyboardEvent) {
    // Same element as the item's own handlers, so `stopPropagation()` there
    // doesn't skip this listener: honour it like the delegated path does.
    if (event.defaultPrevented || event.cancelBubble)
      return
    const item = getItem(event.currentTarget as HTMLElement, true)
    if (item && getCollectionMeta<RovingFocusItemMeta>(item)?.roving)
      navigate(event, item)
  }

  function navigate(event: KeyboardEvent, item: { ref: HTMLElement }) {
    if (event.key === 'Tab' && event.shiftKey) {
      isTabbingBackOut.value = true
      return
    }

    if (event.target !== item.ref)
      return

    const focusIntent = getFocusIntent(event, orientation.value, dir.value)
    if (focusIntent === undefined)
      return
    const allowShiftKey = getCollectionMeta<RovingFocusItemMeta>(item)!.allowShiftKey()
    if (event.metaKey || event.ctrlKey || event.altKey || (allowShiftKey ? false : event.shiftKey))
      return
    event.preventDefault()
    let candidateNodes = getItems().map(i => i.ref)

    if (focusIntent === 'last') {
      candidateNodes.reverse()
    }
    else if (focusIntent === 'prev' || focusIntent === 'next') {
      if (focusIntent === 'prev')
        candidateNodes.reverse()
      const currentIndex = candidateNodes.indexOf(item.ref)

      candidateNodes = loop.value
        ? wrapArray(candidateNodes, currentIndex + 1)
        : candidateNodes.slice(currentIndex + 1)
    }

    nextTick(() => focusFirst(candidateNodes))
  }

  // Set while `focusEntry` focuses the group itself, whose entry already ran.
  let isEnteredFocus = false

  /**
   * Dispatches `entryFocus` on the group's element and, unless it is
   * prevented, focuses the entry item: the active, highlighted or current tab
   * stop item, else the first. Returns whether an item took focus.
   */
  function enter(group: EventTarget) {
    const entryFocusEvent = new CustomEvent(ENTRY_FOCUS, EVENT_OPTIONS)
    group.dispatchEvent(entryFocusEvent)
    options.onEntryFocus?.(entryFocusEvent)

    if (entryFocusEvent.defaultPrevented)
      return false
    const items = getItems().map(i => i.ref).filter(i => !isDisabledItem(i))
    const activeItem = items.find(item => item.getAttribute('data-active') === '')
    const highlightedItem = items.find(item => item.getAttribute('data-highlighted') === '')
    const currentItem = items.find(
      item => item.id === currentTabStopId.value,
    )
    const candidateItems = [activeItem, highlightedItem, currentItem, ...items].filter(
      Boolean,
    ) as typeof items
    focusFirst(candidateItems, !!options.preventScrollOnEntryFocus?.())
    return items.includes(getActiveElement(group as Node) as HTMLElement)
  }

  function onFocus(event: FocusEvent) {
    // We normally wouldn't need this check, because we already check
    // that the focus is on the current target and not bubbling to it.
    // We do this because Safari doesn't focus buttons when clicked, and
    // instead, the wrapper will get focused and not through a bubbling event.
    const isKeyboardFocus = !isClickFocus

    if (
      event.currentTarget
      && event.target === event.currentTarget
      && isKeyboardFocus
      && !isTabbingBackOut.value
      && !isEnteredFocus
    ) {
      enter(event.currentTarget)
    }
    isClickFocus = false
  }

  /**
   * What focusing the group's element does, without focusing it on the way to
   * an item: runs the entry (`entryFocus`, then the entry item), and focuses
   * the element itself only when no item took focus.
   */
  function focusEntry(focusOptions?: FocusOptions) {
    const group = options.element.value as HTMLElement | null | undefined
    if (!group)
      return
    // A focus that skips the entry (a click, tabbing back out) stays a plain focus.
    if (isClickFocus || isTabbingBackOut.value)
      return group.focus(focusOptions)
    if (enter(group))
      return
    // The entry already ran: the group's own focus must not run it again.
    isEnteredFocus = true
    try {
      group.focus(focusOptions)
    }
    finally {
      isEnteredFocus = false
    }
  }

  function onMousedown() {
    isClickFocus = true
  }

  function onMouseup() {
    // reset `isClickFocus` after 1 tick because onFocus might not triggered due to focused element
    setTimeout(() => {
      isClickFocus = false
    }, 1)
  }

  function onBlur() {
    isTabbingBackOut.value = false
  }

  // Read by this group only: a group nested in its items starts without one.
  const inherited = getCurrentInstance() ? inject(NO_ACTIVE_ITEM_KEY, undefined) : undefined
  if (inherited)
    provide(NO_ACTIVE_ITEM_KEY, undefined)
  const hasNoActiveItem = options.noActiveItem ?? inherited
  let preMountTabStopId: string | undefined

  provideRovingFocusGroupContext({
    loop,
    dir,
    orientation,
    currentTabStopId,
    tabStop: createKeyedSelector(() => currentTabStopId.value),
    onItemFocus: (tabStopId) => {
      currentTabStopId.value = tabStopId
    },
    onItemShiftTab: () => {
      isTabbingBackOut.value = true
    },
    onFocusableItemAdd: () => {
      focusableItemsCount.value++
    },
    rootElement: options.element,
    onDetachedItemKeydown,
    onFocusableItemRemove: () => {
      focusableItemsCount.value--
    },
    claimPreMountTabStop: (tabStopId, active) => {
      if (!active && !hasNoActiveItem?.())
        return false
      preMountTabStopId ??= tabStopId
      return preMountTabStopId === tabStopId
    },
  })

  return {
    getItems,
    dir,
    focusEntry,
    /**
     * The consumer's attrs without those that configure the group (see
     * `consumerAttrs`): `RovingFocusGroup` took them as props, so they never
     * reached the element.
     */
    consumerAttrs: (attrs: Record<string, unknown>): Record<string, unknown> => {
      for (const key in attrs) {
        if (GROUP_KEYS.has(key)) {
          const rest: Record<string, unknown> = {}
          for (const k in attrs) {
            if (!GROUP_KEYS.has(k))
              rest[k] = attrs[k]
          }
          return rest
        }
      }
      return attrs
    },
    /** The group's element bindings, read in render. */
    attrs: (): Record<string, unknown> => ({
      'tabindex': isTabbingBackOut.value || noFocusableItem.value ? -1 : 0,
      'data-orientation': orientation.value,
      'dir': dir.value,
      'style': OUTLINE_NONE,
      onMousedown,
      onMouseup,
      onFocus,
      onBlur,
      onKeydown,
    }),
  }
}

export type UseRovingFocusGroupReturn = ReturnType<typeof useRovingFocusGroup>

/** `options`, with the consumer's group attrs merged in (see `consumerAttrs`). */
function withConsumerAttrs(options: UseRovingFocusGroupOptions): UseRovingFocusGroupOptions {
  const { read, readBoolean, emit } = consumerGroupAttrs()
  const under = options.consumerAttrs === 'under'
  /** The consumer's value over the part's option, or (`under`) only for an option the part leaves unset. */
  function pick<V>(attr: { value: unknown } | undefined, option: (() => V) | undefined): V | undefined {
    if (attr && !(under && option))
      return attr.value as V
    return option?.()
  }
  // The wrapper's tab stop started from its `defaultCurrentTabStopId` while
  // its `currentTabStopId` was unset, the part's own `v-model` included.
  const defaultTabStop = read('defaultCurrentTabStopId')?.value as string | null | undefined
  const owned = options.currentTabStopId ?? ref<string | null | undefined>()
  let started = false
  const controlledByConsumer = !(under && options.currentTabStopId)
  const tabStop = computed({
    get: () => {
      const controlled = controlledByConsumer ? read('currentTabStopId') : undefined
      if (controlled && controlled.value !== undefined)
        return controlled.value as string | null
      return owned.value === undefined && !started ? defaultTabStop : owned.value
    },
    set: (value) => {
      // The wrapper's `v-model` emitted on a change only.
      if (value === tabStop.value)
        return
      started = true
      // Merged listeners, in the order the wrapper ran them: a root's
      // fallthrough after the part's own, an `as-child` chain's before.
      if (under)
        emit(UPDATE_KEYS, value)
      owned.value = value
      if (!under)
        emit(UPDATE_KEYS, value)
    },
  })
  return {
    ...options,
    orientation: () => pick(read('orientation'), options.orientation),
    dir: () => pick(read('dir'), options.dir),
    loop: () => {
      const loop = readBoolean('loop')
      return pick(loop === undefined ? undefined : { value: loop }, options.loop)
    },
    preventScrollOnEntryFocus: () => {
      const prevent = readBoolean('preventScrollOnEntryFocus')
      return pick(prevent === undefined ? undefined : { value: prevent }, options.preventScrollOnEntryFocus)
    },
    // A `v-model:current-tab-stop-id` on the part controls the group, as it
    // did the wrapper's (unless, `under`, the part binds its own); the
    // consumer's update listener runs either way.
    currentTabStopId: tabStop,
    onEntryFocus: (event) => {
      if (under)
        emit(ENTRY_FOCUS_KEYS, event)
      options.onEntryFocus?.(event)
      if (!under)
        emit(ENTRY_FOCUS_KEYS, event)
    },
  }
}
