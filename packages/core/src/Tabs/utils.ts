import type { Ref } from 'vue'
import type { StringOrNumber } from '@/shared/types'
import { getCurrentInstance, onBeforeUpdate, onMounted, onScopeDispose, shallowRef, watch } from 'vue'
import { rendersForeignId } from '@/shared/usePartId'

// `true` only in the `reka-ui/vapor` build (see vapor/README.md)
const IS_VAPOR = !!(typeof __VAPOR__ === 'boolean' && __VAPOR__)

/**
 * Whether the current component renders inside a `KeepAlive`, so that it can
 * be deactivated (Vue walks the same parent chain for `onDeactivated`).
 *
 * @lifecycle setup
 */
export function isInsideKeepAlive(): boolean {
  let parent = getCurrentInstance()?.parent
  while (parent) {
    if ((parent.type as { __isKeepAlive?: boolean }).__isKeepAlive)
      return true
    parent = parent.parent
  }
  return false
}

export function makeTriggerId(baseId: string, value: StringOrNumber) {
  return `${baseId}-trigger-${value}`
}

export function makeContentId(baseId: string, value: StringOrNumber) {
  return `${baseId}-content-${value}`
}

/**
 * The id a part's element kept from the server render when it differs from the
 * one the client generated (the ids diverge when something else consumed ids
 * before the tabs on one side only). Hydration keeps the server's attribute, so
 * the paired part's reference has to follow the element, not the client id. The
 * same goes for an `id` on an `asChild` part's child. `undefined` for a part that
 * can only render its own id. Pass it to `useTabsPartId` after the consumer `id`.
 *
 * @lifecycle setup
 */
export function useHydratedId(element: Readonly<Ref<HTMLElement | null>>, attrs: { readonly value: { id?: string } }): Readonly<Ref<string | undefined>> | undefined {
  // Only a part that may render an id other than its own does: a hydrating one (the server's),
  // or an `asChild` one (its child's). See `rendersForeignId`.
  if (!getCurrentInstance() || !rendersForeignId())
    return undefined
  const id = shallowRef<string>()
  onMounted(() => {
    const rendered = element.value?.id
    if (rendered && rendered !== attrs.value.id)
      id.value = rendered
  })
  return id
}

/**
 * The entry one part keeps in a by-value id map, on one object with its methods
 * on the prototype rather than in closures.
 */
class TabsPartId {
  // The entry this part wrote. It is only removed while the map still holds it:
  // when two parts swap `value`s in one update, the other part may already have
  // written its id under this part's previous value.
  registered: { key: StringOrNumber, id: string } | undefined = undefined

  constructor(
    readonly ids: Ref<Map<StringOrNumber, string>>,
    readonly props: { readonly value: StringOrNumber, readonly id?: string },
    readonly hydratedId: Readonly<Ref<string | undefined>> | undefined,
  ) {}

  /** The part's `id` prop, else the id its element kept from the server render. */
  id(): string | undefined {
    return this.props.id || this.hydratedId?.value
  }

  check() {
    this.sync(this.props.value, this.id())
  }

  release() {
    const { registered, ids } = this
    if (!registered || ids.value.get(registered.key) !== registered.id)
      return
    const map = new Map(ids.value)
    map.delete(registered.key)
    ids.value = map
  }

  sync(key: StringOrNumber, next: string | undefined) {
    const { registered, ids } = this
    // `registered &&`, not `registered?.key`: an undefined `value` would match the missing entry.
    if (registered && registered.key === key && registered.id === next)
      return
    this.release()
    this.registered = undefined
    if (!next)
      return
    if (ids.value.get(key) !== next)
      ids.value = new Map(ids.value).set(key, next)
    this.registered = { key, id: next }
  }
}

/**
 * Keeps a part's `id` prop in the Root's by-value id map (`customTriggerIds` /
 * `customContentIds`), so the paired part's `aria-labelledby` / `aria-controls`
 * follows it (the consumer's id wins), else the id its element kept from the
 * server render (`hydratedId`, see `useHydratedId`). Follows `value` and `id`
 * changes and drops the entry on unmount.
 *
 * Without a `hydratedId`, `value` and `id` are the part's own props: a new prop
 * value always re-renders the part, so the entry is then checked before each
 * update instead of by a watcher of its own. Vapor props change without an
 * update, so the Vapor build keeps the watcher.
 *
 * @lifecycle setup
 */
export function useTabsPartId(
  ids: Ref<Map<StringOrNumber, string>>,
  props: { readonly value: StringOrNumber, readonly id?: string },
  hydratedId: Readonly<Ref<string | undefined>> | undefined,
) {
  const part = new TabsPartId(ids, props, hydratedId)
  const propsOnly = !hydratedId
  if (!IS_VAPOR && propsOnly && getCurrentInstance()) {
    const check = () => part.check()
    check()
    onBeforeUpdate(check)
  }
  else {
    watch([() => props.value, () => part.id()], ([key, next]) => part.sync(key, next), { immediate: true })
  }
  onScopeDispose(() => part.release())
}
