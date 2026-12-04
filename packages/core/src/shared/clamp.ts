/**
 * The `clamp` function restricts a number within a specified range by returning the value itself if it
 * falls within the range, or the closest boundary value if it exceeds the range.
 * @param {number} value - The `value` parameter represents the number that you want to clamp within
 * the specified range defined by `min` and `max` values.
 * @param {number} min - If the `value` parameter is less than the `min` value, the
 * function will return the `min` value.
 * @param {number} max - If the `value` parameter is greater than the `max` value,
 * the function will return `max`.
 * @returns The `clamp` function returns the value of `value` constrained within the range defined by
 * `min` and `max`.
 */
export function clamp(value: number, min: number = Number.NEGATIVE_INFINITY, max: number = Number.POSITIVE_INFINITY): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * The function `roundToStepPrecision` rounds a number to a specified precision step.
 * @param {number} value - The `value` parameter is the number that you want to round to a specific
 * precision based on the `step` parameter.
 * @param {number} step - The `step` parameter in the `roundToStepPrecision` function represents the
 * interval at which you want to round the `value`. For example, if `step` is 0.5, the `value` will be
 * rounded to the nearest half.
 * @returns the `roundedValue` after rounding it to the precision specified by the `step`.
 */
export function roundToStepPrecision(value: number, step: number, min?: number) {
  let roundedValue = value
  const stepDecimals = getDecimalCount(step)
  // Keep one extra digit for fractional steps when rounding intermediate calculations.
  let precision = stepDecimals > 0 ? stepDecimals + 1 : 0
  // Steps are counted from `min`, so a grid value carries the decimals of `min` as well as of `step`
  // (min 0.025 with step 0.1 gives 0.125).
  if (min !== undefined && !Number.isNaN(min))
    precision = Math.max(precision, getDecimalCount(min))
  if (precision > 0) {
    const pow = 10 ** precision
    const scaled = roundedValue * pow
    if (Number.isFinite(scaled))
      roundedValue = Math.round(scaled) / pow
  }
  return roundedValue
}

/**
 * Returns the number of decimal places in `value`, including values written in exponent notation
 * (`1.5e-7` has 8).
 */
export function getDecimalCount(value: number) {
  const [coefficient, exponent = '0'] = String(value).split('e')
  const fractionDigits = coefficient.split('.')[1]?.length ?? 0
  return Math.max(0, fractionDigits - Number(exponent))
}

/**
 * The last step counted from `origin` that is not above `max`. The step count is rounded first, so
 * that floating point noise does not drop a `max` that is itself a step (`0.3 / 0.1` is `2.99…`);
 * that rounding can also lift a `max` just below a step onto it, which is taken back here.
 */
function lastStepWithin(origin: number, max: number, step: number) {
  const steps = Math.floor(roundToStepPrecision((max - origin) / step, step))
  const value = origin + steps * step
  return roundToStepPrecision(value, step, origin) > max ? origin + (steps - 1) * step : value
}

/**
 * The function `snapValueToStep` snaps a given value to the nearest step within a specified range.
 * @param {number} value - The `value` parameter represents the number that you want to snap to the
 * nearest step value.
 * @param {number | undefined} min - The `min` parameter represents the minimum value that the `value`
 * should be snapped to. If `value` is less than `min`, it will be snapped to `min`. If `min` is not
 * provided (undefined), then the snapping will not consider a minimum value.
 * @param {number | undefined} max - The `max` parameter represents the maximum value that the `value`
 * should be snapped to. It ensures that the snapped value does not exceed this maximum value.
 * @param {number} step - The `step` parameter in the `snapValueToStep` function represents the
 * interval at which the `value` should be snapped to. It determines the granularity of the snapping
 * operation. For example, if `step` is 5, the `value` will be snapped to the nearest multiple of
 * @returns a number that has been snapped to the nearest step value within the specified range of minimum and maximum values.
 */
export function snapValueToStep(value: number, min: number | undefined, max: number | undefined, step: number): number {
  min = Number(min)
  max = Number(max)
  const remainder = ((value - (Number.isNaN(min) ? 0 : min)) % step)
  let snappedValue = roundToStepPrecision(Math.abs(remainder) * 2 >= step
    ? value + Math.sign(remainder) * (step - Math.abs(remainder))
    : value - remainder, step, min)

  if (!Number.isNaN(min)) {
    if (snappedValue < min)
      snappedValue = min
    else if (!Number.isNaN(max) && snappedValue > max)
      snappedValue = lastStepWithin(min, max, step)
  }
  else if (!Number.isNaN(max) && snappedValue > max) {
    snappedValue = lastStepWithin(0, max, step)
  }

  // correct floating point behavior by rounding to step precision
  snappedValue = roundToStepPrecision(snappedValue, step, min)

  return snappedValue
}
