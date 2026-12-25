import type { MaybeRef } from 'vue'
import { computed, hasInjectionContext, unref } from 'vue'
import { useLocale } from './useLocale'

const PRINTABLE_ASCII = /^[\x20-\x7E]*$/
const MARKS = /\p{M}/gu
const PUNCTUATION_OR_SPACE = /[\p{P}\s]/u
const CONSECUTIVE_DIGITS = /\p{Decimal_Number}{2}/u

function canChangeLength(text: string, options?: Intl.CollatorOptions) {
  if (options?.ignorePunctuation && PUNCTUATION_OR_SPACE.test(text))
    return true
  if (options?.numeric && CONSECUTIVE_DIGITS.test(text))
    return true
  if (PRINTABLE_ASCII.test(text))
    return false

  // Only rule out expansions when every NFC character is a single printable
  // ASCII character with optional accents. Compare the original text below.
  const bases = text.normalize('NFD').replace(MARKS, '')
  return bases.length !== text.length || !PRINTABLE_ASCII.test(bases)
}

/**
 * Provides locale-aware string filtering functions.
 * Uses `Intl.Collator` for comparison to ensure proper Unicode handling.
 *
 * The collator uses the `ConfigProvider` locale (`useLocale()`, #2824 item 10).
 * Outside a component `setup()` there is no provider to read, so it falls back to `'en'`.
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
  const locale = hasInjectionContext() ? useLocale() : computed(() => 'en')
  const createCollator = (collatorOptions: Intl.CollatorOptions) => {
    try {
      return new Intl.Collator(locale.value, collatorOptions)
    }
    catch (error) {
      // An invalid BCP 47 tag (`en_US`, a POSIX locale) throws a `RangeError`;
      // filtering must keep working, so fall back to the v2 collator.

      if (process.env.NODE_ENV !== 'production')
        console.warn(`[reka-ui] useFilter: invalid locale "${locale.value}", falling back to "en".`, error)
      return new Intl.Collator('en', collatorOptions)
    }
  }
  const collator = computed(() => createCollator({ usage: 'search', ...computedOptions.value }))
  const prefixCompare = computed(() => {
    const compare = collator.value.compare
    if (computedOptions.value?.usage !== 'sort')
      return compare

    // Sort collation can reorder a prefix when the next character is added
    // (e.g. Thai vowels). Use search order for navigation, never for equality.
    const search = createCollator({ ...computedOptions.value, usage: 'search' }).compare
    return (a: string, b: string) => {
      const result = compare(a, b)
      return result === 0 ? 0 : search(a, b) || result
    }
  })

  function matches(string: string, substring: string, method: 'startsWith' | 'endsWith' | 'includes') {
    if (substring.length === 0)
      return true

    string = string.normalize('NFC')
    substring = substring.normalize('NFC')

    // Track reactive collator options even when the exact match succeeds.
    const compare = collator.value.compare
    if (string[method](substring))
      return true

    if (!string.length)
      return false

    // Try the query length first, or the whole label if it's shorter.
    const length = Math.min(string.length, substring.length)
    const last = string.length - length
    const first = method === 'endsWith' ? last : 0
    const stop = method === 'startsWith' ? 0 : last
    for (let start = first; start <= stop; start++) {
      if (compare(string.slice(start, start + length), substring) === 0)
        return true
    }

    const options = computedOptions.value
    if (!canChangeLength(string, options) && !canChangeLength(substring, options))
      return false

    // Search nonempty prefixes at each possible start. Keep surrogate pairs
    // together, since a lone surrogate can sort after the complete character.
    const offsets = [0]
    for (const char of string)
      offsets.push(offsets.at(-1)! + char.length)

    const probe = prefixCompare.value
    const starts = method === 'startsWith' ? 1 : offsets.length - 1
    // Ignored punctuation can change how a following mark collates. In that
    // case compare the full suffix, even if its first character is ignored.
    const skipIgnored = method !== 'startsWith' && string.search(MARKS) < 0 && substring.search(MARKS) < 0
    for (let i = 0; i < starts; i++) {
      const start = offsets[i]
      const char = string.slice(start, offsets[i + 1])
      if (skipIgnored && i + 1 < starts && compare(char, '') === 0) {
        if (method === 'includes' && compare(char, substring) === 0)
          return true
        continue
      }

      const longest = probe(string.slice(start), substring)
      if (longest === 0)
        return true
      if (method === 'endsWith' || i + 2 === offsets.length)
        continue

      // Narrow the end position by collation order instead of testing every
      // length. Ignored characters can make several adjacent ends match.
      const shortest = probe(char, substring)
      if (shortest === 0)
        return true
      if (shortest > 0 || longest < 0)
        continue
      let low = i + 2
      let high = offsets.length - 2
      while (low <= high) {
        const mid = Math.floor((low + high) / 2)
        const result = probe(string.slice(start, offsets[mid]), substring)
        if (result === 0)
          return true
        if (result < 0)
          low = mid + 1
        else
          high = mid - 1
      }
    }
    return false
  }

  return {
    startsWith: (string: string, substring: string) => matches(string, substring, 'startsWith'),
    endsWith: (string: string, substring: string) => matches(string, substring, 'endsWith'),
    contains: (string: string, substring: string) => matches(string, substring, 'includes'),
  }
}
