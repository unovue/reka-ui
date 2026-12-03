import { CalendarDate } from '@internationalized/date'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h, nextTick } from 'vue'
import { DateRangeFieldInput, DateRangeFieldRoot } from '@/DateRangeField'
import { DateFieldInput, DateFieldRoot } from '.'

const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!

function mountForm() {
  const submitted: (FormDataEntryValue | null)[][] = []
  mount({
    render: () => h('form', {
      onSubmit: (event: SubmitEvent) => {
        event.preventDefault()
        const data = new FormData(event.target as HTMLFormElement)
        submitted.push([data.get('date'), data.get('range')])
      },
    }, [
      h(DateFieldRoot, { name: 'date', locale: 'en-GB', placeholder: new CalendarDate(2026, 1, 1) }, {
        default: ({ segments }: { segments: { part: any, value: string }[] }) => segments.map(item =>
          h(DateFieldInput, { 'key': item.part, 'part': item.part, 'data-testid': item.part }, () => item.value)),
      }),
      h(DateRangeFieldRoot, { name: 'range', locale: 'en-GB', placeholder: new CalendarDate(2026, 1, 1) }, {
        default: ({ segments }: { segments: Record<'start' | 'end', { part: any, value: string }[]> }) => (['start', 'end'] as const).flatMap(type =>
          segments[type].map(item => h(DateRangeFieldInput, { 'key': `${type}-${item.part}`, 'part': item.part, type, 'data-testid': `${type}-${item.part}` }, () => item.value))),
      }),
      h('button', { 'type': 'submit', 'data-testid': 'submit' }, 'Save'),
    ]),
  }, { attachTo: document.body })
  return submitted
}

describe('a typed day the month doesn\'t have, in a form in a real browser', () => {
  it('doesn\'t submit from Enter on a segment, and submits the snapped date from the button', async () => {
    const submitted = mountForm()
    await nextTick()

    get('day').focus()
    await userEvent.keyboard('31112026')
    await expect.poll(() => get('day').textContent?.trim()).toBe('31')
    expect(get('year').textContent?.trim()).toBe('2026')

    // Enter on a segment is not an implicit submission, so no submit can see the held-back value.
    await userEvent.keyboard('{Enter}')
    await nextTick()
    expect(submitted).toEqual([])
    expect(get('day').textContent?.trim()).toBe('31')

    await userEvent.click(get('submit'))

    expect(submitted).toEqual([['2026-11-30', '']])
    expect(get('day').textContent?.trim()).toBe('30')
  })

  it('keeps the typed day while Tab moves between the segments, and snaps it on the Tab that leaves', async () => {
    mountForm()
    await nextTick()

    get('day').focus()
    await userEvent.keyboard('31112026')
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    expect(document.activeElement).toBe(get('month'))
    expect(get('day').textContent?.trim()).toBe('31')

    await userEvent.keyboard('{Tab}{Tab}')
    expect(document.activeElement).toBe(get('start-day'))
    await expect.poll(() => get('day').textContent?.trim()).toBe('30')
  })

  it('snaps each half of a range as focus leaves it, and submits both', async () => {
    const submitted = mountForm()
    await nextTick()

    get('start-day').focus()
    // Typing the year's last digit moves focus on to the end of the range.
    await userEvent.keyboard('31112026')
    expect(document.activeElement).toBe(get('end-day'))
    await expect.poll(() => get('start-day').textContent?.trim()).toBe('30')

    await userEvent.keyboard('30022027')
    expect(get('end-day').textContent?.trim()).toBe('30')
    await userEvent.click(get('submit'))

    expect(get('end-day').textContent?.trim()).toBe('28')
    expect(submitted).toEqual([['', '2026-11-30 - 2027-02-28']])
  })
})
