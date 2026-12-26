/*
  * Implementation ported from https://github.com/melt-ui/melt-ui/blob/develop/src/lib/builders/date-field/_internal/helpers.ts
*/

import type { DateSegmentPart, EditableSegmentPart, SegmentPart, TimeSegmentPart } from './types'

export const DATE_SEGMENT_PARTS = ['day', 'month', 'year'] as const
export const TIME_SEGMENT_PARTS = ['hour', 'minute', 'second', 'dayPeriod'] as const
export const NON_EDITABLE_SEGMENT_PARTS = ['literal', 'timeZoneName', 'era'] as const
// Written out rather than spread from the lists above: a spread is an iteration
// a bundler cannot prove free of side effects, so an unused one stays in the bundle.
export const EDITABLE_SEGMENT_PARTS = ['day', 'month', 'year', 'hour', 'minute', 'second', 'dayPeriod'] as const
export const ALL_SEGMENT_PARTS = ['day', 'month', 'year', 'hour', 'minute', 'second', 'dayPeriod', 'literal', 'timeZoneName', 'era'] as const

export function isDateSegmentPart(part: unknown): part is DateSegmentPart {
  return DATE_SEGMENT_PARTS.includes(part as DateSegmentPart)
}

export function isTimeSegmentPart(part: unknown): part is TimeSegmentPart {
  return TIME_SEGMENT_PARTS.includes(part as TimeSegmentPart)
}

export function isSegmentPart(part: string): part is EditableSegmentPart {
  return EDITABLE_SEGMENT_PARTS.includes(part as EditableSegmentPart)
}

export function isAnySegmentPart(part: unknown): part is SegmentPart {
  return ALL_SEGMENT_PARTS.includes(part as EditableSegmentPart)
}
