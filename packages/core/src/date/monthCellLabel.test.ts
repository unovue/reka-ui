import { afterEach, describe, expect, it, vi } from 'vitest'
import { getMonthCellLabel } from './monthCellLabel'

function label(locale: string, month: number) {
  const date = new Date(1980, month - 1, 1)
  const parts = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).formatToParts(date)
  const short = new Intl.DateTimeFormat(locale, { month: 'short' }).format(date)
  return { short, name: getMonthCellLabel(parts, short) }
}

const cases: [locale: string, month: number, expected: string][] = [
  ['en', 1, 'Jan 1980'],
  ['de', 3, 'Mär 1980'],
  ['ja', 3, '1980年3月'],
  ['hu', 3, '1980. márc.'],
  // The abbreviation differs from the long form only by combining marks.
  ['hi', 7, 'जुल॰ 1980'],
]

describe('getMonthCellLabel', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each(cases)('%s month %i reads %s', (locale, month, expected) => {
    expect(label(locale, month).name).toBe(expected)
  })

  it.each(cases)('%s month %i reads %s without Intl.Segmenter', (locale, month, expected) => {
    vi.stubGlobal('Intl', { ...Intl, DateTimeFormat: Intl.DateTimeFormat, Segmenter: undefined })
    expect(label(locale, month).name).toBe(expected)
  })
})
