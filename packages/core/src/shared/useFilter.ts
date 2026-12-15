import type { MaybeRef } from 'vue'
import { computed, unref } from 'vue'

const MAX_LENGTH_DELTA = 2
const PRINTABLE_ASCII = /^[\x20-\x7E]*$/
const PUNCTUATION_OR_SPACE = /[\p{P}\s]/u
const CONSECUTIVE_DIGITS = /\p{Decimal_Number}{2}/u
const VARIABLE_LENGTH_CHAR = /[ßẞÆæǢǣǼǽŒœ\p{M}\p{Default_Ignorable_Code_Point}\p{Cc}]/u

function canChangeLength(text: string, options?: Intl.CollatorOptions) {
  if (options?.ignorePunctuation && PUNCTUATION_OR_SPACE.test(text))
    return true
  if (options?.numeric && CONSECUTIVE_DIGITS.test(text))
    return true
  if (PRINTABLE_ASCII.test(text))
    return false

  // NFKC detects compatibility expansions (e.g. ﬃ → ffi). Only the collator
  // decides equality, including for letters like ß that NFKC leaves intact.
  return VARIABLE_LENGTH_CHAR.test(text) || text.normalize('NFKC').length !== text.length
}

/**
 * Provides locale-aware string filtering functions.
 * Uses `Intl.Collator` for comparison to ensure proper Unicode handling.
 *
 * @param options - Optional collator options to customize comparison behavior.
 *   See [Intl.CollatorOptions](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/Collator/Collator#options) for details.
 * @returns An object with methods to check if a string starts with, ends with, or contains a substring.
 *
 * @example
 * const { startsWith, endsWith, contains } = useFilter();
 *
 * startsWith('hello', 'he'); // true
 * endsWith('hello', 'lo'); // true
 * contains('hello', 'ell'); // true
 */
export function useFilter(options?: MaybeRef<Intl.CollatorOptions>) {
  const computedOptions = computed(() => unref(options))
  const collator = computed(() => new Intl.Collator('en', { usage: 'search', ...computedOptions.value }))

  function matches(string: string, substring: string, method: 'startsWith' | 'endsWith' | 'includes') {
    if (substring.length === 0)
      return true

    string = string.normalize('NFC')
    substring = substring.normalize('NFC')

    // Track reactive collator options even when the exact match succeeds.
    const compare = collator.value.compare
    if (string[method](substring))
      return true

    function matchesLength(length: number) {
      const last = string.length - length
      if (last < 0)
        return false
      const first = method === 'endsWith' ? last : 0
      const stop = method === 'startsWith' ? 0 : last
      for (let start = first; start <= stop; start++) {
        if (compare(string.slice(start, start + length), substring) === 0)
          return true
      }
      return false
    }

    // Prefix and suffix searches compare the whole label when it's shorter
    // than the query, even for expansions the heuristic below doesn't detect.
    const initialLength = method === 'includes' ? substring.length : Math.min(string.length, substring.length)
    if (initialLength > 0 && matchesLength(initialLength))
      return true

    if (string.length < substring.length - MAX_LENGTH_DELTA)
      return false

    const options = computedOptions.value
    if (!canChangeLength(string, options) && !canChangeLength(substring, options))
      return false

    // Keep misses linear in the label length, even for long lists. A nonempty
    // query must match a nonempty span, even if the collator ignores it.
    const min = Math.max(1, substring.length - MAX_LENGTH_DELTA)
    const max = Math.min(string.length, substring.length + MAX_LENGTH_DELTA)
    for (let length = min; length <= max; length++) {
      if (length !== initialLength && matchesLength(length))
        return true
    }
    return false
  }

  return {
    startsWith: (string: string, substring: string) => matches(string, substring, 'startsWith'),
    endsWith: (string: string, substring: string) => matches(string, substring, 'endsWith'),
    contains: (string: string, substring: string) => matches(string, substring, 'includes'),
  }
}
