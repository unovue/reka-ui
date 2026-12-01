import type { ListboxItemProps, SelectEvent } from './ListboxItem.vue'
import type { AcceptableValue } from '@/shared/types'
import { computed, getCurrentInstance, getCurrentScope, onMounted, onUnmounted, onUpdated, ref, watch } from 'vue'
import { useCollectionItem } from '@/Collection'
import { useForwardElement } from '@/shared'
import { serializeValue } from '@/shared/compare'
import { getterRef } from '@/shared/partSurface'
import { agentRegistrar, useAgentItem } from '@/shared/useAgentRegistration'
import { injectListboxGroupContext } from './ListboxGroup.vue'
import { provideListboxItemContext } from './ListboxItem.vue'
import { injectListboxRootContext } from './ListboxRoot.vue'
import { getListboxItemSurface } from './useListbox'
import { compare } from './utils'

/** The registry key of a value the registry matches by content, which a re-render must always re-register. */
const ALWAYS_REGISTER = Symbol('always')

export interface UseListboxItemOptions<T> {
  /** The generated id. Each component calls `useId` itself, so its prefix and its place in the id sequence stay its own. */
  id: string
  /** The item's value. ComboboxItem reads a missing `value` as `null`. */
  value: () => T
  /** Whether the item is disabled. ComboboxItem folds in its own root's `disabled`. */
  disabled: () => boolean | undefined
  /** Called with the `select` event before the Listbox handles it; it emits the component's `select`. */
  onSelect: (event: SelectEvent<T>) => void
  /**
   * When `value` and `disabled` are not plain reads of `props.value` and `props.disabled`, the agent bridge
   * (when installed) is given an object that reads them through the getters, rather than the props.
   */
  mapsProps?: boolean
}

/**
 * ListboxItem's setup, shared with ComboboxItem so a Combobox option is one component.
 *
 * The returned `forwardRef` must be bound with `:ref` in the calling component's template: a Vapor
 * build only sets a template ref its own template compiles.
 * @internal
 */
export function useListboxItem<T extends AcceptableValue = AcceptableValue>(
  props: ListboxItemProps<T> | Omit<ListboxItemProps<T>, 'value'>,
  options: UseListboxItemOptions<T>,
) {
  const { id, value, disabled } = options
  // The raw attrs (see `ownElementProps`).
  const attrs = getCurrentInstance()!.attrs

  // The DOM id: a consumer's, else the generated one. `null` removes it, as a
  // merged `id: null` did.
  function elementId() {
    return Object.hasOwn(attrs, 'id') ? attrs.id as string | null | undefined : id
  }
  const { forwardRef, currentElement, expose } = useForwardElement()
  // Registered with the collection from setup; no wrapper component.
  useCollectionItem(currentElement, value)
  const rootContext = injectListboxRootContext()

  // role/tabindex/aria-selected/disabled + the click/Space select protocol and
  // the hover highlight all come from the shared surface builder (single source
  // with `useListboxRoot()`); the collection registration, the SSR id and the
  // label registration stay here. The surface's state is read directly:
  // highlight and selection are keyed-selector cells, so only the items a change
  // flips re-render.
  const surface = getListboxItemSurface(rootContext, value, disabled, {
    element: currentElement,
    onSelect: options.onSelect as (event: SelectEvent<AcceptableValue>) => void,
  })
  const isSelected = getterRef(surface.isSelected)

  // No `v-memo`: the item renders its slot itself, and Vue re-renders it exactly
  // when it must: when its state or attrs change, when something the slot reads
  // changes, or when its parent hands it a new slot function (which may close
  // over new data even when the state is the same, so a memo keyed on the state
  // would show stale content). The item's own state comes from keyed
  // selectors, so a highlight move or a selection change re-renders only the
  // items it flips, as long as no parent re-renders with them: the content keeps
  // its highlight-dependent `tabindex` out of its render for that reason. A
  // parent that does re-render (a `v-for` over data that changed, or a render
  // function reading the model) re-renders every item, as v2 did; a consumer
  // `v-memo` on that `v-for` keeps it to the items whose data changed.

  // Sticky: registered once mounted, never unregistered (#2824). Re-registered
  // from the item's own lifecycle: `onMounted`, then `onUpdated`, since every
  // input `syncLabel` reads re-renders the item when it changes (its props, the
  // slot text, the root `disabled` the surface reads, `isFilteredOut` that the
  // template reads). The exceptions get their own narrow watcher: the root
  // `disabled` (a filtered-out item renders nothing, so it reads none of it) and
  // an object value mutated in place (under a string `by` its key, otherwise its
  // whole content), which the item's render may not read. A new input to
  // `syncLabel` must likewise re-render the item or get its own watcher. The
  // registry ignores a rewrite that changes nothing. Text that changes without
  // re-rendering this item (a child component updating on its own) is what
  // `textValue` is for.
  //
  // A filtered-out item (#2824 item 7) renders nothing, so it has no text to
  // read: it keeps the label it last rendered with.
  const label = ref<string>()

  // Filtering: the item stays mounted (so it keeps its registrations) but
  // renders nothing while filtered out, which also takes it out of the
  // collection that navigation, typeahead and select-all walk.
  const groupContext = injectListboxGroupContext(null)
  const unregisterFilterItem = rootContext.registerFilterItem(id, {
    value,
    label: () => props.textValue ?? label.value,
    group: groupContext?.id,
  })
  onUnmounted(unregisterFilterItem)
  const isFilteredOut = computed(() => rootContext.isFilteredOut(id))

  // What this item last registered: a re-render that changes none of it (a
  // filter keystroke re-rendering a still-visible item) skips the registry.
  // The skip compares the value's registry key: an object mutated in place under
  // `by: 'id'` changes its key and must re-register. An object the registry keys
  // by its whole content (no `by`, or a function `by`) always registers.
  function registryKey(item: T): unknown {
    if (item === null || typeof item !== 'object')
      return item
    const key = typeof rootContext.by === 'string' ? (item as Record<string, unknown>)[rootContext.by] : ALWAYS_REGISTER
    return key !== null && typeof key === 'object' ? ALWAYS_REGISTER : key
  }
  const scope = getCurrentScope()
  let watchingContent = false
  let registered: { value: T, key: unknown, text: string, disabled: boolean } | undefined
  function syncLabel() {
    const current = value()
    // A reused item (index-keyed `v-for`) that now holds another value must not
    // keep the old value's text: forget it, so the item renders once and re-measures.
    // Only a new value: one whose key never equals itself (`NaN`) is not new.
    if (registered && !Object.is(current, registered.value) && !compare(current, registered.value, rootContext.by)) {
      const wasFilteredOut = isFilteredOut.value
      label.value = undefined
      // It rendered nothing with the new value: forgetting the label un-hides it,
      // and the render that follows measures it.
      if (wasFilteredOut && props.textValue === undefined)
        return
    }
    const text = props.textValue ?? (isFilteredOut.value ? label.value : currentElement.value?.textContent ?? '')
    if (text === undefined)
      return
    label.value = text
    const key = registryKey(current)
    const isDisabled = (rootContext.disabled.value || disabled()) ?? false
    if (key !== ALWAYS_REGISTER && registered && registered.value === current && Object.is(registered.key, key) && registered.text === text && registered.disabled === isDisabled)
      return
    registered = { value: current, key, text, disabled: isDisabled }
    rootContext.labels.register(current, text, isDisabled)
    if (typeof rootContext.by !== 'string' && !watchingContent && current !== null && typeof current === 'object')
      watchContent()
  }
  // With no `by`, the registry keys an object value by its serialized content;
  // with a function `by`, it matches it by whatever fields the function reads.
  // Either way a field changed in place changes the match without re-rendering
  // this item. The watcher is created the first time an object value registers,
  // so an item holding a primitive never pays for it.
  function watchContent() {
    watchingContent = true
    scope?.run(() => watch(() => {
      const current = value()
      return current !== null && typeof current === 'object' ? serializeValue(current) : current
    }, syncInPlace, { flush: 'post' }))
  }
  // The key watchers are for a value changed in place. A new value re-renders
  // the item, and `onUpdated` handles it (calling `syncLabel` twice in one flush
  // would measure before the item rendered).
  function syncInPlace() {
    if (registered && Object.is(value(), registered.value))
      syncLabel()
  }

  onMounted(syncLabel)
  onUpdated(syncLabel)
  // An object mutated in place under `by: 'id'` changes its registry key without
  // re-rendering this item. The raw `value[by]` is watched, not `registryKey`,
  // so replacing an object-valued key (which `registryKey` folds into one
  // sentinel) still triggers.
  if (typeof rootContext.by === 'string') {
    const by = rootContext.by
    watch(() => {
      const current = value()
      return current !== null && typeof current === 'object' ? (current as Record<string, unknown>)[by] : current
    }, syncInPlace, { flush: 'post' })
  }
  // A filtered-out item renders nothing, so nothing in its render reads the
  // root `disabled`: watch it so the registry's flag follows.
  watch(() => rootContext.disabled.value, syncInPlace, { flush: 'post' })

  provideListboxItemContext({
    isSelected,
  })
  // The bridge reads `value` and `disabled` off what it is given. Without a
  // bridge this is one property read and the adapter is never made.
  useAgentItem(
    rootContext,
    options.mapsProps && agentRegistrar.item
      ? { get value() { return value() }, get disabled() { return disabled() } }
      : props,
    currentElement,
  )

  return { forwardRef, expose, attrs, elementId, surface, isSelected, isFilteredOut }
}
