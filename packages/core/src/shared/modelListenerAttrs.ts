import { camelize } from 'vue'

/**
 * A group item used to render a nested component that declared a model
 * (`beforeUpdate:<name>` / `update:<name>`) and props of its own. A consumer
 * attribute for one of those reached the nested component: its listeners were
 * called on a change and its props were consumed, so neither landed on the
 * element. An item that renders its element itself keeps that with these.
 */

/** Whether `key` is a listener for `beforeUpdate:<name>` / `update:<name>`, as Vue's emit options match it. */
function isModelListener(key: string, name: string): boolean {
  if (!key.startsWith('on'))
    return false
  const event = key.endsWith('Once') ? key.slice(2, -4) : key.slice(2)
  return event === `Update:${name}` || event === `BeforeUpdate:${name}`
}

/**
 * The attributes without the model listeners of `name` and the given props
 * (matched camelized, as props are). Returns `attrs` itself when it holds none.
 * @internal
 */
export function omitModelAttrs(attrs: Record<string, unknown>, name: string, props: readonly string[]): Record<string, unknown> {
  let out: Record<string, unknown> | undefined
  for (const key in attrs) {
    if (isModelListener(key, name) || props.includes(camelize(key))) {
      if (!out) {
        out = {}
        for (const k in attrs) {
          if (k === key)
            break
          out[k] = attrs[k]
        }
      }
    }
    else if (out) {
      out[key] = attrs[key]
    }
  }
  return out ?? attrs
}

/** Whether the attributes hold a listener for the model `name`. @internal */
export function hasModelListener(attrs: Record<string, unknown>, name: string): boolean {
  for (const key in attrs) {
    if (isModelListener(key, name))
      return true
  }
  return false
}

const calledOnce = new WeakMap<object, Set<string>>()

function call(handler: unknown, args: unknown[]) {
  if (Array.isArray(handler)) {
    for (const fn of handler)
      fn(...args)
  }
  else if (typeof handler === 'function') {
    handler(...args)
  }
}

/**
 * Calls the attribute listeners of `event`, as `emit` would on the nested
 * component: `on<Event>`, then `on<Event>Once` the first time.
 * @internal
 */
export function emitToAttrs(attrs: Record<string, unknown>, event: string, ...args: unknown[]) {
  const key = `on${event[0].toUpperCase()}${event.slice(1)}`
  call(attrs[key], args)
  const once = attrs[`${key}Once`]
  if (once) {
    let called = calledOnce.get(attrs)
    if (!called)
      calledOnce.set(attrs, called = new Set())
    if (!called.has(key)) {
      called.add(key)
      call(once, args)
    }
  }
}
