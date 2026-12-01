const opaqueIds = /* @__PURE__ */ new WeakMap<object, number>()
let opaqueCount = 0
const WALK_BUDGET = 64_000_000
const TYPED_ARRAY = /^(?:Big)?(?:Int|Uint|Float)\d+(?:Clamped)?Array$/

/** One top-level serialization. */
interface Walk {
  /**
   * `false` on the first pass, which throws on a value with no form of its own
   * and reads a link back into a cycle by its position. `true` on the pass
   * that follows it, see `serializeValue`.
   */
  lenient: boolean
  /** The form of each finished object; while it's being walked, its position (first pass) or `undefined`. */
  forms: Map<object, string | undefined>
  /** Characters of every child form so far. */
  spent: number
  /** First pass: the objects being walked, outermost first. */
  path: object[]
  /**
   * Second pass: the objects a first pass was walking when it failed. A first
   * pass of any of them reaches the same failure, so none is given one again;
   * without this a deep value is read again at every level.
   */
  failed?: WeakSet<object>
}

/**
 * Thrown by the first pass on a value with no form, and by the second once it
 * has spent its budget. Not an `Error`, so it captures no stack trace.
 */
const NO_FORM = /* @__PURE__ */ Object.freeze({})

/** A first pass over `value`. When it fails, the objects on its path are added to `failed`. */
function strictForm(value: unknown, failed: WeakSet<object>): string {
  const walk: Walk = { lenient: false, forms: new Map(), spent: 0, path: [] }
  try {
    return formOf(value, walk)
  }
  catch (error) {
    for (const item of walk.path)
      failed.add(item)
    throw error
  }
}

function identity(value: unknown): string {
  let id = opaqueIds.get(value as object)
  if (id === undefined)
    opaqueIds.set(value as object, id = ++opaqueCount)
  return `Opaque(${id})`
}

function child(value: unknown, walk: Walk, key?: boolean): string {
  // Past the budget the whole value reads as its identity: stop reading it.
  if (walk.lenient && walk.spent > WALK_BUDGET)
    throw NO_FORM
  const form = formOf(value, walk, key)
  walk.spent += form.length
  return form
}

function formOf(value: unknown, walk: Walk, key?: boolean): string {
  if (value === null)
    return 'null'
  switch (typeof value) {
    case 'string':
      return key ? value : `'${value}'`
    case 'bigint':
      return `${value}n`
    case 'function': {
      const source = Function.prototype.toString.call(value)
      return source.endsWith('[native code] }')
        ? `${value.name}()[native]`
        : `${value.name}(${value.length})${source.replace(/\s*\n\s*/g, '')}`
    }
    case 'object':
      return objectForm(value, walk)
  }
  // number, boolean, undefined, symbol
  return String(value)
}

function objectForm(value: object, walk: Walk): string {
  const known = walk.forms.get(value)
  if (known)
    return known
  if (walk.lenient && (walk.forms.has(value) || walk.spent > WALK_BUDGET))
    return identity(value)
  if (walk.lenient && !walk.failed!.has(value)) {
    // A part the first pass can read keeps that form, cycles included.
    try {
      const form = strictForm(value, walk.failed!)
      walk.forms.set(value, form)
      return form
    }
    catch {}
  }
  walk.forms.set(value, walk.lenient ? undefined : `#${walk.forms.size}`)
  let form: string
  try {
    if (walk.lenient) {
      form = entriesOf(value, walk)
    }
    else {
      walk.path.push(value)
      form = entriesOf(value, walk)
      walk.path.pop()
    }
  }
  catch (error) {
    if (!walk.lenient)
      throw error
    return identity(value)
  }
  if (walk.lenient && walk.spent > WALK_BUDGET)
    return identity(value)
  walk.forms.set(value, form)
  return form
}

function sortedEntries(prefix: string, entries: Iterable<[unknown, unknown]>, walk: Walk): string {
  // Second pass: each entry is a `[key,value]` form (a key is quoted, so it
  // can't pass for several), sorted whole so equal keys can't tie.
  if (walk.lenient)
    return `${prefix}{${Array.from(entries, ([key, item]) => `[${child(key, walk)},${child(item, walk)}]`).sort()}}`
  // First pass: values are walked in key order, so a link back into a cycle
  // reads the same whatever order the keys were added in.
  const keyed: [string, unknown, unknown][] = []
  for (const [key, item] of entries)
    keyed.push([child(key, walk, true), item, key])
  keyed.sort(byKey)
  let form = `${prefix}{`
  for (let i = 0; i < keyed.length; i++)
    form += `${i ? ',' : ''}${keyed[i][0]}:${child(keyed[i][1], walk)}`
  return `${form}}`
}

/** Number keys (of a `Map`) in numeric order, so `2, 10` and `'2', '10'` don't read the same; others by form. */
function byKey([a, , rawA]: [string, unknown, unknown], [b, , rawB]: [string, unknown, unknown]): number {
  if (typeof rawA === 'number' && typeof rawB === 'number')
    return rawA - rawB
  return a < b ? -1 : a > b ? 1 : 0
}

function entriesOf(value: any, walk: Walk): string {
  const raw: string = Object.prototype.toString.call(value)
  let tag = raw === '[object Object]' ? 'Object' : raw.slice(8, -1)
  if (tag === 'Object') {
    const constructor = value.constructor
    const name: string = constructor === Object || constructor == null ? '' : String(constructor.name)
    if (name && (globalThis as any)[name] === constructor) {
      tag = name
    }
    else {
      // Second pass: a value reaches it only once the first pass failed on it,
      // `toJSON` included, so it reads the fields.
      if (!walk.lenient && typeof value.toJSON === 'function') {
        try {
          const json = value.toJSON()
          return name + (json !== null && typeof json === 'object' ? formOf(json, walk) : `(${formOf(json, walk)})`)
        }
        catch (error) {
          // Second pass: the fields are still readable.
          if (!walk.lenient)
            throw error
        }
      }
      // Second pass: `#` and the constructor name for anything but a plain
      // object, so a class named `Map` or `Object`, or a record with a null or
      // other prototype, doesn't read as the built-in or a plain object.
      const prefix = !walk.lenient
        ? name
        : Object.getPrototypeOf(value) === Object.prototype ? '' : `#${constructor?.name}`
      return sortedEntries(prefix, Object.entries(value), walk)
    }
  }
  if (tag === 'Array') {
    let form = '['
    if (walk.lenient) {
      // Second pass: by its iterator, as the previous fallback did.
      let first = true
      for (const item of value) {
        form += `${first ? '' : ','}${child(item, walk)}`
        first = false
      }
    }
    else {
      // First pass: by index, so an array's own iterator can't hide its items.
      for (let i = 0; i < value.length; i++)
        form += `${i ? ',' : ''}${child(value[i], walk)}`
    }
    return `${form}]`
  }
  if (tag === 'Set')
    return `Set[${Array.from(value, item => child(item, walk)).sort()}]`
  if (tag === 'Date')
    return Number.isNaN(value.getTime()) ? 'Date(null)' : `Date(${value.toISOString()})`
  if (tag === 'RegExp' || tag === 'Error' || tag === 'URL')
    return `${tag}(${value})`
  if (tag === 'ArrayBuffer')
    return `ArrayBuffer[${new Uint8Array(value)}]`
  if (TYPED_ARRAY.test(tag))
    // By index, so its own iterator can't hide its items.
    return `${tag}[${Array.prototype.join.call(value, ',')}]`
  if (walk.lenient && tag.startsWith('Temporal.'))
    return `${tag}(${String(value)})`
  // `Map`, `URLSearchParams`, `FormData`, `Headers`… The second pass only reads
  // a `Map` this way: anything else is read by identity, as before.
  if (walk.lenient && tag === 'Map')
    return sortedEntries(tag, value, walk) // by its iterator, as the previous fallback did
  if (!walk.lenient && typeof value.entries === 'function')
    return sortedEntries(tag, value.entries(), walk)
  throw NO_FORM
}

/**
 * A string form of `value`, equal for structurally equal values; never throws.
 * Its only use is as a key in memory, so it can change between versions.
 *
 * Primitives, arrays, plain and class objects (by class name, or by `toJSON`
 * when they have one), `Map`, `Set`, `Date`, `RegExp`, `Error`, `URL`, typed
 * arrays and other built-ins with `entries()` all have a form. On a first pass a
 * link back into a cycle reads as the position of its target, so two
 * equal-shaped cycles compare equal.
 *
 * Anything else makes the first pass throw, and the value is read again with:
 * - any part the first pass can read on its own: that form;
 * - Temporal: its type and ISO string, which include the calendar and time zone.
 *   Unlike `.equals` this works for every Temporal type, across types and
 *   against non-Temporal values;
 * - anything with no form (`Blob`/`File`, a `WeakMap`, a DOM node), a link back
 *   into a cycle, and anything that throws while read: its identity, as its
 *   contents can't be read synchronously.
 *
 * Either way, an object is serialized once however many paths reach it, so a
 * graph with shared nodes stays linear. Forms can still grow quickly and each is
 * a new string, so the second pass spends at most `WALK_BUDGET` characters. Past
 * that the whole value uses its identity, never part of it: the outcome depends
 * on the total, not on the order of siblings, and two equal values that large
 * compare as different. The budget clears 100,000 six-field rows.
 *
 * @internal
 */
export function serializeValue(value: unknown): string {
  const first: Walk = { lenient: false, forms: new Map(), spent: 0, path: [] }
  let failed: WeakSet<object>
  try {
    return formOf(value, first)
  }
  catch {
    failed = new WeakSet(first.path)
  }
  try {
    return formOf(value, { lenient: true, forms: new Map(), spent: 0, path: [], failed })
  }
  catch {}
  return identity(value)
}

/** Structural equality that never throws: both sides compared by `serializeValue`. */
export function isEqual(a: unknown, b: unknown): boolean {
  if (a === b)
    return true
  // Two primitives of the same kind that are not `===` only still match as
  // `NaN`/`NaN`; skip serializing both sides to find that out. This is the
  // per-item path of the value-based groups (ToggleGroup, RadioGroup).
  const type = typeof a
  const typeOfB = typeof b
  if (type === typeOfB) {
    if (type === 'string' || type === 'boolean')
      return false
    if (type === 'number')
      return Number.isNaN(a) && Number.isNaN(b)
  }
  return serializeValue(a) === serializeValue(b)
}

/**
 * How two values are matched: a key both objects are compared by, or a custom
 * equality function. The single identity strategy shared by Listbox, Combobox
 * and Select (#2824).
 */
export type By<T> = string | ((a: T, b: T) => boolean)

export function valueComparator<T>(value: T | T[] | undefined, currentValue: T, comparator?: By<T>) {
  if (value === undefined)
    return false
  else if (Array.isArray(value))
    return value.some(val => compare(val, currentValue, comparator))
  else
    return compare(value, currentValue, comparator)
}

export function compare<T>(value?: T, currentValue?: T, comparator?: By<T>) {
  if (value === undefined || currentValue === undefined)
    return false

  // `null` is an empty selection (Combobox): never hand it to a comparator
  // that reads properties off its arguments.
  if (value === null || currentValue === null)
    return value === currentValue

  // A comparison function is the caller's whole identity strategy, so it runs
  // for every value, strings included (v2 skipped it for strings).
  if (typeof comparator === 'function')
    return comparator(value, currentValue)

  if (typeof value === 'string')
    return value === currentValue

  if (typeof comparator === 'string')
    return value?.[comparator as keyof T] === currentValue?.[comparator as keyof T]

  return isEqual(value, currentValue)
}
