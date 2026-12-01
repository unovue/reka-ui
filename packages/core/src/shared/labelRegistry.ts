import type { By } from './compare'
import { shallowRef, triggerRef } from 'vue'
import { compare, serializeValue } from './compare'

/**
 * The sticky label registry (#2824): items register the text they render so a
 * value can be displayed after its item unmounted (filtered out, virtualized
 * away, closed content). Entries are matched with `by`, the last write for a
 * value wins, and nothing is ever removed automatically. Shared by Listbox,
 * Combobox and Select.
 */
export interface LabelRegistry<T> {
  register: (value: T, label: string, disabled?: boolean) => void
  get: (value: T) => string | undefined
  /** The entry of `value`, by the same lookup as `get`. */
  entry: (value: T) => { value: T, label: string, disabled: boolean } | undefined
  entries: () => Array<{ value: T, label: string, disabled: boolean }>
}

/**
 * Whether two values are plain objects with the same fields. Items re-register
 * on every render, so this never looks deeper: a field may hold anything (a
 * `Blob`, an element), or be large.
 */
function isShallowCopy(a: unknown, b: unknown): boolean {
  if (!isPlainObject(a) || !isPlainObject(b))
    return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && a[key] === b[key])
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype
}

/**
 * Creates a sticky label registry matched with `by`.
 *
 * Every identity that `compare` resolves without a custom function is indexed
 * in a Map, so a registration is O(1) rather than a scan:
 * - a primitive value (or a primitive `value[by]` under a key `by`) by its
 *   tagged string form;
 * - an object value with no `by` by its `serializeValue` form, which is
 *   exactly what the default `isEqual` comparison compares (no digest: the
 *   crypto code would only grow every listbox bundle). The trade-off is
 *   memory: the key is the whole serialized object, so a large object value
 *   keeps a string about the size of its JSON in the index for the life of
 *   the registry. Pass `by` (a key) for large or deeply nested objects; the key
 *   is then the primitive `value[by]`.
 *
 * Only a function `by` (no stable key exists) and the rare leftovers (an
 * `undefined` value, a non-primitive `value[by]`) fall back to a `compare`
 * scan, and the index a value was last found at is tried first. The
 * entries array is mutated in place and the ref triggered, so a
 * registration never copies the whole registry.
 *
 * @internal
 * @lifecycle pure
 */
export function createLabelRegistry<T>(by?: By<T>): LabelRegistry<T> {
  // Writes go to the raw array and only trigger the ref, so a registration
  // never tracks the registry: an item registering from an effect would
  // otherwise re-run on every other item's registration.
  const list: Array<{ value: T, label: string, disabled: boolean }> = []
  const labelEntries = shallowRef(list)
  const labelIndex = new Map<string, number>()

  function labelKey(value: T): string | undefined {
    if (typeof by === 'function')
      return undefined
    const keyed = typeof by === 'string' && value !== null && typeof value === 'object'
    const key: unknown = keyed ? (value as Record<string, unknown>)[by as string] : value
    const type = typeof key
    if (type === 'string' || type === 'number' || type === 'bigint' || type === 'boolean')
      // Tagged so a plain `'1'`, a `1` and a `{ id: 1 }` under `by: 'id'` never collide.
      return `${keyed ? 'k' : 'v'}:${type}:${String(key)}`
    if (by === undefined && type === 'object')
      return `h:${serializeValue(key)}`
    return undefined
  }

  // Under a function `by` (or a value with no usable key) a lookup is a scan.
  // Remember where each value was last found; one compare confirms it, so a
  // mutated or reused value still falls back to the exact scan. Entries are
  // never removed or reordered, so a remembered index stays a valid slot.
  const objectHint = new WeakMap<object, number>()
  const primitiveHint = new Map<unknown, number>()

  function hintOf(value: T): number | undefined {
    return value !== null && typeof value === 'object' ? objectHint.get(value) : primitiveHint.get(value)
  }
  function remember(value: T, index: number) {
    if (index === -1)
      return
    if (value !== null && typeof value === 'object')
      objectHint.set(value, index)
    else
      primitiveHint.set(value, index)
  }

  function labelIndexOf(value: T, key = labelKey(value)) {
    if (key !== undefined)
      return labelIndex.get(key) ?? -1
    const hint = hintOf(value)
    if (hint !== undefined && list[hint] && compare(list[hint].value, value, by))
      return hint
    const index = list.findIndex(i => compare(i.value, value, by))
    remember(value, index)
    return index
  }

  return {
    register: (value, label, disabled = false) => {
      const key = labelKey(value)
      const index = labelIndexOf(value, key)
      const current = list[index]
      // Items re-register on every render; only an actual change is written.
      if (current && current.label === label && current.disabled === disabled) {
        if (current.value !== value) {
          // The last value wins: under `by`, a refetched object can have the
          // same identity and new fields. A copy with the same fields (an inline
          // `:value` re-created by every render) is no change, so it triggers nothing.
          const changed = !isShallowCopy(current.value, value)
          current.value = value
          if (changed)
            triggerRef(labelEntries)
        }
        return
      }
      const entry = { value, label, disabled }
      if (index === -1) {
        if (key !== undefined)
          labelIndex.set(key, list.length)
        else
          remember(value, list.length)
        list.push(entry)
      }
      else {
        list[index] = entry
      }
      triggerRef(labelEntries)
    },
    get: (value) => {
      // Read the entries first so a lookup that misses still tracks them: the
      // index Map is not reactive, and a later registration must re-run it.
      const entries = labelEntries.value
      const index = labelIndexOf(value)
      return index === -1 ? undefined : entries[index].label
    },
    entry: (value) => {
      const entries = labelEntries.value
      return entries[labelIndexOf(value)]
    },
    entries: () => [...labelEntries.value],
  }
}
