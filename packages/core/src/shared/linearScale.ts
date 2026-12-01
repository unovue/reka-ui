/**
 * Maps `value` linearly from the `input` range onto the `output` range. A
 * degenerate range (either end pair equal) maps everything to `output[0]`.
 *
 * https://github.com/tmcw-up-for-adoption/simple-linear-scale/blob/master/index.js
 *
 * @internal
 */
export function linearScale(input: readonly [number, number], output: readonly [number, number]) {
  return (value: number) => {
    if (input[0] === input[1] || output[0] === output[1])
      return output[0]
    const ratio = (output[1] - output[0]) / (input[1] - input[0])
    return output[0] + ratio * (value - input[0])
  }
}
