import { describe, expect, it } from 'vitest'
import { handleDecimalOperation } from '@/NumberField/utils'
import { roundToStepPrecision, snapValueToStep } from './clamp'

describe('roundToStepPrecision', () => {
  it.each([
    [0.30000000000000004, 0.1, 0.3],
    [1.2500000001, 0.25, 1.25],
    [7, 1, 7],
  ])('rounds %s to the precision of step %s', (value, step, expected) => {
    expect(roundToStepPrecision(value, step)).toBe(expected)
  })

  it.each([
    [1e-7, 1e-7],
    [1.5e-7, 1.5e-7],
    [3.0000000000000004e-7, 3e-7],
  ])('keeps %s with a step written in exponent notation', (value, expected) => {
    expect(roundToStepPrecision(value, value === 1.5e-7 ? 1.5e-7 : 1e-7)).toBe(expected)
  })

  it('carries the decimals of min as well as of step', () => {
    expect(roundToStepPrecision(0.125, 0.1, 0.025)).toBe(0.125)
  })
})

describe('snapValueToStep', () => {
  it('snaps to a step written in exponent notation', () => {
    expect(snapValueToStep(1e-7, 0, undefined, 1e-7)).toBe(1e-7)
    expect(snapValueToStep(2.4e-7, 0, undefined, 1e-7)).toBe(2e-7)
    expect(snapValueToStep(1.5e-7, 0, 1, 1.5e-7)).toBe(1.5e-7)
  })

  it('still snaps ordinary decimal and whole steps', () => {
    expect(snapValueToStep(0.26, 0, 1, 0.1)).toBe(0.3)
    expect(snapValueToStep(7, 0, 10, 5)).toBe(5)
    expect(snapValueToStep(12, 0, 10, 5)).toBe(10)
  })
})

describe('snapValueToStep with a max between two steps', () => {
  it.each([
    [0.31, 0, 0.2999999, 0.1, 0.2],
    [5, 0, 2.9999999, 1, 2],
    [1, 0.025, 0.3249999, 0.1, 0.225],
  ])('snaps %s (min %s, max %s, step %s) to the last step at or below max', (value, min, max, step, expected) => {
    expect(snapValueToStep(value, min, max, step)).toBe(expected)
  })

  it('keeps a max that is itself a step', () => {
    expect(snapValueToStep(0.5, 0, 0.3, 0.1)).toBe(0.3)
    expect(snapValueToStep(1, 0.025, 0.325, 0.1)).toBe(0.325)
  })

  it('does not pass a max just below a step when there is no min', () => {
    expect(snapValueToStep(0.5, undefined, 0.2999999, 0.1)).toBe(0.2)
  })
})

describe('handleDecimalOperation', () => {
  it('keeps an operand written in exponent notation', () => {
    expect(handleDecimalOperation('+', 0, 1e-7)).toBe(1e-7)
    expect(handleDecimalOperation('+', 0, 1.5e-7)).toBe(1.5e-7)
    expect(handleDecimalOperation('-', 1e-7, 1e-7)).toBe(0)
  })

  it('avoids binary floating point noise on decimals', () => {
    expect(handleDecimalOperation('+', 0.1, 0.2)).toBe(0.3)
    expect(handleDecimalOperation('-', 0.3, 0.1)).toBe(0.2)
  })

  it('falls back to native arithmetic past the safe integer range', () => {
    expect(handleDecimalOperation('+', 1e20, 0.5)).toBe(1e20 + 0.5)
  })
})
