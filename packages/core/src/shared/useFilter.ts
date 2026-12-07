import type { MaybeRef } from 'vue'
import { computed, unref } from 'vue'

const PRINTABLE_ASCII = /^[\x20-\x7E]*$/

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

    if (matchesLength(substring.length))
      return true

    // Printable ASCII matches have equal lengths unless punctuation is ignored
    // or numbers with different numbers of leading zeroes compare equal.
    const options = computedOptions.value
    if (!options?.ignorePunctuation && !options?.numeric && PRINTABLE_ASCII.test(string) && PRINTABLE_ASCII.test(substring))
      return false

    // Collation can expand one character into several (e.g. ß and ss), or
    // ignore characters. The matching span can be shorter or longer than the query.
    if (compare('', substring) === 0)
      return true
    for (let length = 1; length <= string.length; length++) {
      if (length !== substring.length && matchesLength(length))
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
