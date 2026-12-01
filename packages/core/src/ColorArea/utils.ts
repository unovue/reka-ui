import { clamp } from '@/shared'
import { linearScale } from '@/shared/linearScale'

export { linearScale }

export function convertValueToPercentage(value: number, min: number, max: number) {
  if (max === min)
    return 0
  const maxSteps = max - min
  const percentPerStep = 100 / maxSteps
  const percentage = percentPerStep * (value - min)
  return clamp(percentage, 0, 100)
}

export function getThumbPosition(percentage: number): string {
  return `${percentage}%`
}
