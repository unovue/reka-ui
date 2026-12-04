// Combining marks stay with their letter ("जुलाई" is one word, not three).
const NON_WORD_CHARACTERS = /[^\p{L}\p{M}\p{N}]+/gu
const DIGIT_LETTER_BOUNDARY = /(?<=\p{N})(?=\p{L})|(?<=\p{L})(?=\p{N})/gu

let segmenter: Intl.Segmenter | undefined

function toWords(text: string): string[] {
  const cleaned = text.toLowerCase().replace(NON_WORD_CHARACTERS, ' ').trim()
  if (typeof Intl.Segmenter === 'function') {
    segmenter ??= new Intl.Segmenter(undefined, { granularity: 'word' })
    return Array.from(segmenter.segment(cleaned), part => part.segment.trim()).filter(Boolean)
  }
  // Without a word segmenter, split where digits meet letters as well, so
  // "1980年3月" still contains "3月" as whole words.
  return cleaned.replace(DIGIT_LETTER_BOUNDARY, ' ').split(' ').filter(Boolean)
}

function containsWords(text: string, visible: string): boolean {
  const haystack = toWords(text)
  const needle = toWords(visible)
  for (let start = 0; start + needle.length <= haystack.length; start++) {
    if (needle.every((word, offset) => word === haystack[start + offset]))
      return true
  }
  return false
}

/**
 * Accessible name for a month cell that shows `shortMonth` as its text.
 *
 * The locale's own "month year" wording is used whenever it already contains the
 * visible text as whole words ("1980年3月" for "3月", "tháng 3 năm 1980" for
 * "Tháng 3"). Where it does not ("January 1980" for "Jan", "März 1980" for
 * "Mär"), the visible text takes the month's place, so the name still contains
 * what is shown and keeps the locale's order of month and year.
 *
 * @internal
 */
export function getMonthCellLabel(parts: Intl.DateTimeFormatPart[], shortMonth: string): string {
  const label = parts.map(part => part.value).join('')
  if (containsWords(label, shortMonth))
    return label
  return parts.map(part => part.type === 'month' ? shortMonth : part.value).join('')
}
