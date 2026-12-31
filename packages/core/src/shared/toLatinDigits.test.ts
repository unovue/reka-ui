import { describe, expect, it } from 'vitest'
import { toLatinDigits } from './toLatinDigits'

describe('toLatinDigits', () => {
  it('converts every decimal digit Unicode defines to its value', () => {
    // `Intl` formats 0 to 9 in each numbering system. The algorithmic ones (`roman`, `hebr`) and
    // `hanidec` do not use decimal digits.
    const systems = Intl.supportedValuesOf('numberingSystem').filter((numberingSystem) => {
      const format = new Intl.NumberFormat('en', { numberingSystem, useGrouping: false })
      return /^\p{Decimal_Number}{10}$/u.test(format.format(1234567890))
    })
    expect(systems).toEqual(expect.arrayContaining(['arab', 'arabext', 'deva', 'fullwide', 'mathsans']))

    for (const numberingSystem of systems) {
      const format = new Intl.NumberFormat('en', { numberingSystem, useGrouping: false })
      expect(toLatinDigits(format.format(1234567890)), numberingSystem).toBe('1234567890')
    }
  })

  it('keeps everything else', () => {
    expect(toLatinDigits('')).toBe('')
    expect(toLatinDigits('0123456789')).toBe('0123456789')
    expect(toLatinDigits('ArrowUp')).toBe('ArrowUp')
    expect(toLatinDigits('رمز ٤٢، 五 ½ ²')).toBe('رمز 42، 五 ½ ²')
  })
})
