import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { commands, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick } from 'vue'
import { settled } from '@/test/scroll'
import { CarouselContent, CarouselItem, CarouselNext, CarouselPrevious, CarouselRoot, CarouselViewport } from '.'

// A step that reverses a smooth scroll still on its way. The hard case is a scroll that has not
// moved yet: the track is still on the snap the second step asks for.

const SIZE = 200
const COUNT = 5
/** Each case runs this many times on a fresh carousel. */
const ROUNDS = 2
/** The trusted keys run more often: what they meet depends on the timing of the browser. */
const TRUSTED_ROUNDS = 4

interface Api { scrollPrev: () => boolean, scrollNext: () => boolean }
type Step = 'next' | 'prev'

function mountCarousel(props: Record<string, unknown> = {}) {
  document.body.innerHTML = ''
  const vertical = props.orientation === 'vertical'
  const rtl = props.dir === 'rtl'
  /** Every `update:modelValue`, in order. */
  const updates: number[] = []
  let api!: Api
  mount(defineComponent({
    setup: () => () => h(CarouselRoot, {
      'aria-label': 'Reverse',
      ...props,
      'style': { width: `${SIZE}px`, margin: '20px' },
      'onUpdate:modelValue': (value: number) => updates.push(value),
    }, {
      default: (slot: Api) => {
        api = slot
        return [
          h(CarouselViewport, { 'data-testid': 'viewport', 'style': vertical ? { height: `${SIZE}px` } : undefined }, () =>
            h(CarouselContent, () => Array.from({ length: COUNT }, (_, i) => h(CarouselItem, {
              key: i,
              style: vertical ? { height: `${SIZE}px` } : { width: `${SIZE}px`, height: '100px' },
            }, () => `Slide ${i + 1}`)))),
          h(CarouselPrevious, { 'data-testid': 'prev' }, () => 'Prev'),
          h(CarouselNext, { 'data-testid': 'next' }, () => 'Next'),
        ]
      },
    }),
  }), { attachTo: document.body })
  const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!
  const viewport = get('viewport')
  const keys = vertical
    ? { next: 'ArrowDown', prev: 'ArrowUp' }
    : rtl ? { next: 'ArrowLeft', prev: 'ArrowRight' } : { next: 'ArrowRight', prev: 'ArrowLeft' }
  const triggers: Record<string, (step: Step) => void> = {
    keys: step => viewport.dispatchEvent(new KeyboardEvent('keydown', { key: keys[step], bubbles: true, cancelable: true })),
    buttons: step => get(step).click(),
    api: step => step === 'next' ? api.scrollNext() : api.scrollPrev(),
  }
  return {
    viewport,
    updates,
    keys,
    triggers,
    /** How far slide `index` rests from the start edge of the viewport, in px: 0 when the carousel rests on it, rotated by a loop or not. */
    offset: (index: number) => {
      const box = viewport.getBoundingClientRect()
      const item = viewport.querySelector(`[data-index="${index}"]`)!.getBoundingClientRect()
      return vertical ? item.top - box.top : rtl ? box.right - item.right : item.left - box.left
    },
  }
}

async function measured(viewport: HTMLElement, index: number) {
  await expect.poll(() => viewport.querySelector(`[data-index="${index}"]`)?.hasAttribute('data-in-view')).toBe(true)
}

afterEach(() => {
  document.body.innerHTML = ''
})

const directions: [string, Record<string, unknown>][] = [
  ['horizontal LTR', {}],
  ['horizontal RTL', { dir: 'rtl' }],
  ['vertical', { orientation: 'vertical' }],
  ['looping', { loop: true }],
]

/**
 * Runs `steps` back to back from `start` and expects the carousel to rest on `end`, having
 * emitted `emitted` and nothing else.
 *
 * Each step follows the previous one after a tick: the track has been told to scroll by then, and
 * no frame has passed, so it has not moved.
 */
async function run(props: Record<string, unknown>, trigger: string, start: number, steps: Step[], end: number, emitted: number[]) {
  for (let round = 0; round < ROUNDS; round++) {
    const { viewport, updates, triggers, offset } = mountCarousel({ ...props, defaultValue: start })
    await measured(viewport, start)
    await settled(viewport)
    for (const step of steps) {
      triggers[trigger](step)
      await nextTick()
    }
    await settled(viewport)
    // A scroll the second step failed to stop is adopted a frame after it moves.
    await new Promise(resolve => requestAnimationFrame(resolve))
    expect(updates, `round ${round + 1}: update:modelValue`).toEqual(emitted)
    expect(Math.abs(offset(end)), `round ${round + 1}: distance from slide ${end}`).toBeLessThan(1)
  }
}

describe.each(directions)('given a %s Carousel stepped back before its scroll has moved', (_, props) => {
  it.each(['keys', 'buttons', 'api'])('rests on the first slide after Next then Previous with the %s', async (trigger) => {
    await run(props, trigger, 0, ['next', 'prev'], 0, [1, 0])
  })

  it.each(['keys', 'buttons', 'api'])('rests on a middle slide after Previous then Next with the %s', async (trigger) => {
    await run(props, trigger, 2, ['prev', 'next'], 2, [1, 2])
  })

  it.each(['keys', 'buttons', 'api'])('rests one slide on after Next, Next, Previous with the %s', async (trigger) => {
    await run(props, trigger, 0, ['next', 'next', 'prev'], 1, [1, 2, 1])
  })

  it('rests on the first slide after trusted Next and Previous keys pressed in a row', async () => {
    // Real keys arrive a few milliseconds apart: the scroll may not have moved, may have moved a
    // little, or (Chromium) may have a first frame on its way that lands after the second key.
    for (let round = 0; round < TRUSTED_ROUNDS; round++) {
      const { viewport, updates, keys, offset } = mountCarousel(props)
      await measured(viewport, 0)
      await settled(viewport)
      viewport.focus()
      await userEvent.keyboard(`{${keys.next}}{${keys.prev}}`)
      await settled(viewport)
      await new Promise(resolve => requestAnimationFrame(resolve))
      expect(updates, `round ${round + 1}: update:modelValue`).toEqual([1, 0])
      expect(Math.abs(offset(0)), `round ${round + 1}: distance from slide 0`).toBeLessThan(1)
    }
  })
})

describe('given a Carousel at rest after a step back', () => {
  it('follows a scroll of the track again', async () => {
    const { viewport, updates, triggers, offset } = mountCarousel()
    await measured(viewport, 0)
    await settled(viewport)
    triggers.api('next')
    await nextTick()
    triggers.api('prev')
    await settled(viewport)
    // A scroll the carousel didn't ask for, as a focus move or a scrollbar makes.
    viewport.scrollTo({ left: 2 * SIZE, behavior: 'instant' })
    await expect.poll(() => updates).toEqual([1, 0, 2])
    await settled(viewport)
    expect(Math.abs(offset(2))).toBeLessThan(1)
  })
})

describe('given a Carousel that gets a key or a wheel while its scroll is on its way', () => {
  it('emits the last snap once when End is pressed again on the way there', async () => {
    const { viewport, updates, offset } = mountCarousel()
    await measured(viewport, 0)
    await settled(viewport)
    viewport.focus()
    await userEvent.keyboard('{End}')
    await expect.poll(() => offset(0)).toBeLessThan(-20)
    await userEvent.keyboard('{End}')
    await settled(viewport)
    expect(updates).toEqual([COUNT - 1])
    expect(Math.abs(offset(COUNT - 1))).toBeLessThan(1)
  })

  it('emits one snap for a wheel gesture that goes on after it paged', async () => {
    const { viewport, updates, offset } = mountCarousel({ wheel: true })
    await measured(viewport, 0)
    await settled(viewport)
    const box = viewport.getBoundingClientRect()
    // A cross-axis wheel pages once; the rest of the gesture arrives while that page scrolls.
    for (let i = 0; i < 8; i++)
      await commands.wheelAt(box.left + 50, box.top + 50, 40)
    await settled(viewport)
    expect(updates).toEqual([1])
    expect(Math.abs(offset(1))).toBeLessThan(1)
  })
})
