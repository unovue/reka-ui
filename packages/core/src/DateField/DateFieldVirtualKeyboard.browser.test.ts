import { CalendarDate, Time } from '@internationalized/date'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { cdp, server, userEvent } from 'vitest/browser'
import { h, nextTick } from 'vue'
import { DateRangeFieldInput, DateRangeFieldRoot } from '@/DateRangeField'
import { TimeFieldInput, TimeFieldRoot } from '@/TimeField'
import { TimeRangeFieldInput, TimeRangeFieldRoot } from '@/TimeRangeField'
import { DateFieldInput, DateFieldRoot } from '.'

const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!
const text = (id: string) => get(id).textContent?.trim()

const log: string[] = []
function record(e: Event) {
  const k = e as KeyboardEvent & InputEvent
  log.push(e.type === 'keydown' ? `keydown:${k.key}:${k.keyCode}:${e.isTrusted}` : `beforeinput:${k.inputType}:${k.data}:${e.isTrusted}`)
}

let wrapper: ReturnType<typeof mount> | undefined
function mountFields() {
  log.length = 0
  wrapper = mount({
    render: () => h('div', { onKeydownCapture: record, onBeforeinputCapture: record }, [
      h(DateFieldRoot, { locale: 'en-GB', placeholder: new CalendarDate(2026, 1, 1) }, {
        default: ({ segments }: any) => segments.map((item: any) =>
          h(DateFieldInput, { 'key': item.part, 'part': item.part, 'data-testid': item.part }, () => item.value)),
      }),
      h(TimeFieldRoot, { locale: 'en-US', hourCycle: 12, defaultValue: new Time(9, 30) }, {
        default: ({ segments }: any) => segments.map((item: any) =>
          h(TimeFieldInput, { 'key': item.part, 'part': item.part, 'data-testid': `t-${item.part}` }, () => item.value)),
      }),
      h(DateRangeFieldRoot, { locale: 'en-GB', placeholder: new CalendarDate(2026, 1, 1) }, {
        default: ({ segments }: any) => (['start', 'end'] as const).flatMap(type =>
          segments[type].map((item: any) => h(DateRangeFieldInput, { 'key': `${type}-${item.part}`, 'part': item.part, type, 'data-testid': `${type}-${item.part}` }, () => item.value))),
      }),
      h(TimeRangeFieldRoot, { locale: 'en-GB', hourCycle: 24 }, {
        default: ({ segments }: any) => (['start', 'end'] as const).flatMap(type =>
          segments[type].map((item: any) => h(TimeRangeFieldInput, { 'key': `${type}-${item.part}`, 'part': item.part, type, 'data-testid': `tr-${type}-${item.part}` }, () => item.value))),
      }),
    ]),
  }, { attachTo: document.body })
}

afterEach(() => wrapper?.unmount())

/** What an Android virtual keyboard sends for one key: an unidentified keydown, then the text through `beforeinput`. */
async function virtualKey(char: string) {
  await cdp().send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Unidentified', windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229 })
  await cdp().send('Input.insertText', { text: char })
  await cdp().send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Unidentified', windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229 })
}

async function virtualBackspace() {
  await cdp().send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Unidentified', windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229, commands: ['deleteBackward'] })
  await cdp().send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Unidentified', windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229 })
}

/** Browser/IME sequence that reports the concrete key on keydown(229) first and still fires insertText beforeinput after. */
async function imePassThroughKey(char: string) {
  await cdp().send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: char, windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229 })
  await cdp().send('Input.insertText', { text: char })
  await cdp().send('Input.dispatchKeyEvent', { type: 'keyUp', key: char, windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229 })
}

describe.runIf(server.browser === 'chromium')('segments typed into from a virtual keyboard, in a real browser', () => {
  it('takes digits delivered through beforeinput, once each, and moves on between segments', async () => {
    mountFields()
    await nextTick()
    await userEvent.click(get('day'))
    for (const char of '15062027')
      await virtualKey(char)
    await nextTick()
    expect([text('day'), text('month'), text('year')]).toEqual(['15', '06', '2027'])
  })

  it('takes the digits of an Arabic keyboard, whichever event reports them', async () => {
    mountFields()
    await nextTick()
    await userEvent.click(get('day'))
    for (const char of '١٥٠٦')
      await virtualKey(char)
    for (const char of '٢٠٢٧')
      await imePassThroughKey(char)
    await nextTick()
    expect([text('day'), text('month'), text('year')]).toEqual(['15', '06', '2027'])
  })

  it('deletes backwards from a deletion delivered through beforeinput', async () => {
    mountFields()
    await nextTick()
    await userEvent.click(get('day'))
    await virtualKey('1')
    await virtualKey('5')
    await userEvent.click(get('day'))
    await virtualBackspace()
    await nextTick()
    expect(text('day')).toBe('01')
  })

  it('deletes backwards through beforeinput when the caret is collapsed at the start of a segment', async () => {
    mountFields()
    await nextTick()
    await userEvent.click(get('day'))
    await virtualKey('1')
    await virtualKey('5')
    await userEvent.click(get('day'))
    const dayEl = get('day')
    window.getSelection()?.collapse(dayEl.firstChild!, 0)
    await virtualBackspace()
    await nextTick()
    expect(text('day')).toBe('01')
  })

  it('applies each digit once when keydown(229) with the concrete key precedes insertText', async () => {
    mountFields()
    await nextTick()
    await userEvent.click(get('day'))
    await imePassThroughKey('1')
    await nextTick()
    expect(text('day')).toBe('01')

    await imePassThroughKey('1')
    await nextTick()
    expect(text('day')).toBe('11')
    expect(document.activeElement).toBe(get('month'))

    // Single digit that auto-advances focus from month to year must not leak into year.
    await imePassThroughKey('5')
    await nextTick()
    expect(text('month')).toBe('05')
    expect(document.activeElement).toBe(get('year'))
    expect(text('year')).toBe('yyyy')
  })

  it('applies each digit once when the previous key is released between a keydown(229) and its insertText', async () => {
    mountFields()
    await nextTick()
    await userEvent.click(get('year'))
    const key = (type: 'rawKeyDown' | 'keyUp', char: string) => cdp().send('Input.dispatchKeyEvent', { type, key: char, windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229 })
    await key('rawKeyDown', '1')
    await cdp().send('Input.insertText', { text: '1' })
    await key('rawKeyDown', '2')
    await key('keyUp', '1')
    await cdp().send('Input.insertText', { text: '2' })
    await key('keyUp', '2')
    await nextTick()
    expect(text('year')).toBe('12')
  })

  it('keeps IME composition working without double-applying committed digits', async () => {
    mountFields()
    await nextTick()
    await userEvent.click(get('day'))
    await cdp().send('Input.imeSetComposition', { text: 'ni', selectionStart: 2, selectionEnd: 2 })
    await cdp().send('Input.insertText', { text: '你' })
    await nextTick()
    expect(text('day')).toBe('dd')

    await cdp().send('Input.imeSetComposition', { text: '5', selectionStart: 1, selectionEnd: 1 })
    await cdp().send('Input.insertText', { text: '5' })
    await nextTick()
    expect(text('day')).toBe('05')
    expect(document.activeElement).toBe(get('month'))
  })

  it('takes digits and the day period in a time field, and digits in a range field', async () => {
    mountFields()
    await nextTick()
    await userEvent.click(get('t-hour'))
    for (const char of '0745')
      await virtualKey(char)
    await nextTick()
    expect([text('t-hour'), text('t-minute')]).toEqual(['7', '45'])
    expect(document.activeElement).toBe(get('t-dayPeriod'))
    await virtualKey('p')
    await nextTick()
    expect(text('t-dayPeriod')).toBe('PM')

    await userEvent.click(get('start-day'))
    for (const char of '0102202603022026')
      await virtualKey(char)
    await nextTick()
    expect([text('start-day'), text('start-month'), text('start-year'), text('end-day'), text('end-month'), text('end-year')]).toEqual(['01', '02', '2026', '03', '02', '2026'])
  })

  it('takes digits in a time range field', async () => {
    mountFields()
    await nextTick()
    await userEvent.click(get('tr-start-hour'))
    for (const char of '09301745')
      await virtualKey(char)
    await nextTick()
    expect([text('tr-start-hour'), text('tr-start-minute'), text('tr-end-hour'), text('tr-end-minute')]).toEqual(['09', '30', '17', '45'])
  })
})

describe('segments typed into from a hardware keyboard, in a real browser', () => {
  it('applies a key once, without a beforeinput', async () => {
    mountFields()
    await nextTick()
    await userEvent.click(get('day'))
    await userEvent.keyboard('1')
    await nextTick()
    expect(text('day')).toBe('01')
    expect(log.filter(entry => entry.startsWith('beforeinput'))).toEqual([])
  })
})
