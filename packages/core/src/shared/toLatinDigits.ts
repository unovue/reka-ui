const DECIMAL_DIGIT = /\p{Decimal_Number}/u
const NON_LATIN_DIGITS = /(?!\d)\p{Decimal_Number}/gu

/**
 * Replace the decimal digits of every script (`٣`, `۳`, `३`, `３`) with `0` to `9`, and keep the rest of the text.
 */
export function toLatinDigits(value: string) {
  return value.replace(NON_LATIN_DIGITS, (digit) => {
    // Unicode encodes the digits of a script as ten consecutive characters, from zero to nine,
    // so the value is the distance to the start of the run. Some runs directly follow each other.
    const codePoint = digit.codePointAt(0)!
    let distance = 0
    while (DECIMAL_DIGIT.test(String.fromCodePoint(codePoint - distance - 1)))
      distance++
    return String(distance % 10)
  })
}
