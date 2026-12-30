// `compare` / `valueComparator` moved to `@/shared/compare` (#2824); re-exported so existing imports keep working.
export { compare, valueComparator } from '@/shared'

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
