import type { ComputedRef, EffectScope, MaybeRefOrGetter, Ref } from 'vue'
import { getCurrentInstance, getCurrentScope, onBeforeUpdate, onMounted, onScopeDispose, onUpdated, toValue, watch } from 'vue'

// `true` only in the `reka-ui/vapor` build (see vapor/README.md)
const IS_VAPOR = !!(typeof __VAPOR__ === 'boolean' && __VAPOR__)

const generatedIds = new WeakMap<object, Record<string, string>>()
/** Per context and slot: the mounted parts' ids, in the order they claimed the slot. */
const slotClaims = new WeakMap<object, Map<string, Array<{ id: string }>>>()

/**
 * Records the ids a Root generated for its context's id slots, so `usePartId`
 * can fall back to them however many parts wrote the slot in between.
 *
 * @internal
 * @lifecycle pure
 */
export function setGeneratedIds<T extends object>(context: T, ids: Partial<Record<keyof T & string, string>>) {
  generatedIds.set(context, { ...generatedIds.get(context), ...ids } as Record<string, string>)
}

/**
 * The id recorded with `setGeneratedIds()` for a context slot, if any.
 *
 * @internal
 */
export function getGeneratedId(context: object, key: string): string | undefined {
  return generatedIds.get(context)?.[key]
}

function getClaims(context: object, key: string) {
  let slots = slotClaims.get(context)
  if (!slots)
    slotClaims.set(context, slots = new Map())
  let claims = slots.get(key)
  if (!claims)
    slots.set(key, claims = [])
  return claims
}

/**
 * A part's `id` prop, mirrored into the context slot its paired element reads
 * (`aria-controls`, `aria-labelledby`, `aria-describedby`). The
 * consumer's id wins over the generated one.
 *
 * - The part renders the returned id (its own `id`, else the generated one),
 *   never the slot, so its element does not depend on what another part wrote.
 * - Every mounted part with an `id` claims the slot; the slot holds the id of
 *   the first claim still mounted, else the generated id. So removing a prop
 *   or unmounting a part hands the slot to the next part's id (or the
 *   generated one), never to a stale value. Id-less parts claim nothing.
 * - The id is written at setup, so the first render already uses it.
 * - With `element` (the part's rendered element), an `id` the element renders
 *   other than the one the part passes is claimed once rendered: with `asChild`,
 *   an `id` on the child element wins over the one passed down.
 *
 * The generated id comes from `setGeneratedIds()`, else from the slot's value
 * at setup. An empty string counts as no id, like `useId`'s `deterministicId`.
 *
 * @internal
 * @lifecycle setup
 */
/**
 * Whether the part in setup may render an element id other than the one it passes: one
 * that renders another element (`asChild`, `as="template"`, a component as `as`), or one
 * that hydrates server HTML, whose element keeps the id the server rendered.
 *
 * @internal
 */
export function rendersForeignId() {
  const instance = getCurrentInstance()
  if (!instance)
    return true
  const { as, asChild } = instance.props as { as?: unknown, asChild?: boolean }
  // Hydration assigns the server element to the vnode before the component's setup runs.
  return !!instance.vnode?.el || !!asChild || as === 'template' || (as != null && typeof as !== 'string')
}

/**
 * One part's id and its claim on the context slot: the state `usePartId` keeps, on
 * one object with its methods on the prototype rather than in closures. It is also
 * the readonly ref `usePartId` returns.
 */
class PartId<K extends string> {
  // Ref markers as prototype getters: no per-instance slots.
  get __v_isRef(): true { return true }
  get __v_isReadonly(): true { return true }
  // Allocated on the first claim: most parts never get an `id` prop.
  claim: { id: string } | undefined = undefined
  // An id the rendered element has of its own (an `asChild` child's), which wins.
  childId: string | undefined = undefined
  last: string | undefined = undefined
  // The scope that releases the claim, registered with the first claim; unset when the
  // caller releases it on dispose itself.
  scope: EffectScope | undefined = undefined

  constructor(
    readonly id: MaybeRefOrGetter<string | undefined>,
    readonly context: Record<K, string>,
    readonly key: K,
    readonly generated: string,
  ) {}

  get value(): string {
    return toValue(this.id) || this.generated
  }

  sync(claims: Array<{ id: string }>) {
    const next = claims[0]?.id ?? this.generated
    if (this.context[this.key] !== next)
      this.context[this.key] = next
  }

  release() {
    if (!this.claim)
      return
    const claims = getClaims(this.context, this.key)
    const index = claims.indexOf(this.claim)
    if (index === -1)
      return
    claims.splice(index, 1)
    this.sync(claims)
  }

  update(next: string | undefined) {
    if (!next)
      return this.release()
    if (!this.claim) {
      this.claim = { id: '' }
      this.scope?.run(() => onScopeDispose(() => this.release()))
    }
    this.claim.id = next
    const claims = getClaims(this.context, this.key)
    if (!claims.includes(this.claim))
      claims.push(this.claim)
    this.sync(claims)
  }

  refresh() {
    const next = this.childId || toValue(this.id) || undefined
    if (next !== this.last)
      this.update(this.last = next)
  }
}

export function usePartId<K extends string>(
  id: MaybeRefOrGetter<string | undefined>,
  context: Record<K, string>,
  key: K,
  element?: Readonly<Ref<Element | null | undefined>>,
): ComputedRef<string> {
  const part = new PartId(id, context, key, getGeneratedId(context, key) ?? context[key])
  const watchesChild = !!element && rendersForeignId()
  // An id-less part never claims the slot, so it registers no dispose callback.
  if (!watchesChild)
    part.scope = getCurrentScope()
  const refresh = () => part.refresh()
  if (typeof id === 'function' && getCurrentInstance()) {
    // A getter over the part's own props (every caller passes `() => props.id`):
    // a new prop value always re-renders the part, so re-checking before each
    // update matches a pre-flush watcher without one per part.
    // Vapor props change without an update, so the Vapor build watches the id instead.
    refresh()
    if (IS_VAPOR)
      watch(() => toValue(id), refresh, { flush: 'sync' })
    else
      onBeforeUpdate(refresh)
  }
  else {
    watch(() => toValue(id), refresh, { immediate: true })
  }
  // The child renders in a slot, which can change its id without updating the part, so
  // once the element has an id of its own, the attribute is watched. Only a part that
  // renders another element (`asChild`, `as="template"`, or a component as `as`), or one
  // that hydrates server HTML, whose element keeps the id the server rendered, can render
  // an id other than its own. A part that renders a tag on the client renders exactly its
  // id, and gets no hooks for it.
  let observer: MutationObserver | undefined
  let observed: Element | undefined
  if (watchesChild) {
    const syncChild = () => {
      const el = element.value ?? undefined
      const rendered = el?.id
      part.childId = rendered && rendered !== (toValue(id) || part.generated) ? rendered : undefined
      refresh()
      if (el !== observed && (part.childId || observer) && typeof MutationObserver !== 'undefined') {
        observed = el
        observer ??= new MutationObserver(syncChild)
        observer.disconnect()
        if (el)
          observer.observe(el, { attributes: true, attributeFilter: ['id'] })
      }
    }
    onMounted(syncChild)
    onUpdated(syncChild)
    onScopeDispose(() => {
      observer?.disconnect()
      part.release()
    })
  }

  return part as unknown as ComputedRef<string>
}
