import { isEqual } from 'ohash'

/**
 * Whether the event is a select-all shortcut (`Ctrl`, `Meta` or `Alt` with `A`).
 *
 * Layouts for non-Latin scripts report their own character for the `A` key, e.g. `ф`
 * for Russian, so the physical key is used for these. Latin layouts that move `A`
 * (AZERTY, Dvorak) keep matching by character, and `Alt`/`AltGr` combinations that
 * type a character (`Option+A` is `å` on macOS) are not a shortcut.
 */
export function isSelectAllShortcut(event: KeyboardEvent) {
  const isMetaKey = event.altKey || event.ctrlKey || event.metaKey
  if (!isMetaKey)
    return false

  if (event.key === 'a')
    return true

  const isNonLatin = event.key.length === 1 && event.key.charCodeAt(0) > 127
  return isNonLatin && !event.altKey && event.code === 'KeyA'
}

export function queryCheckedElement(parentEl: HTMLElement | null) {
  return parentEl?.querySelector('[data-state=checked]') as HTMLElement | null
}

export function valueComparator<T>(value: T | T[] | undefined, currentValue: T, comparator?: string | ((a: T, b: T) => boolean)) {
  if (value === undefined)
    return false
  else if (Array.isArray(value))
    return value.some(val => compare(val, currentValue, comparator))
  else
    return compare(value, currentValue, comparator)
}

export function compare<T>(value?: T, currentValue?: T, comparator?: string | ((a: T, b: T) => boolean)) {
  if (value === undefined || currentValue === undefined)
    return false

  if (typeof value === 'string')
    return value === currentValue

  if (typeof comparator === 'function')
    return comparator(value, currentValue)

  if (typeof comparator === 'string')
    return value?.[comparator as keyof T] === currentValue?.[comparator as keyof T]

  return isEqual(value, currentValue)
}
