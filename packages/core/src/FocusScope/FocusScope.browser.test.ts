import type { VNode } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { server, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref, vShow, withDirectives } from 'vue'
import { isMacWebKit } from '@/test/browser'
import { FocusScope } from '.'
import { getTabbableCandidates } from './utils'

type Wrapper = ReturnType<typeof mount>
let wrapper: Wrapper | undefined

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

function radios(checked: string | null, disabled?: string) {
  return ['a', 'b', 'c'].map(value => h('input', {
    'type': 'radio',
    'name': 'size',
    value,
    'checked': value === checked,
    'disabled': value === disabled,
    'aria-label': value,
    'data-testid': value,
  }))
}

// A trapped, looping scope with a native radio group placed either after or before a button.
// The scope is last in the document, so a Tab that is not caught leaves the page.
function mountScope({ checked, disabled, radiosFirst = false, inForm = false }: { checked: string | null, disabled?: string, radiosFirst?: boolean, inForm?: boolean }) {
  const button = h('button', { 'type': 'button', 'data-testid': 'button' }, 'Button')
  const children = () => radiosFirst ? [...radios(checked, disabled), button] : [button, ...radios(checked, disabled)]
  const Fixture = defineComponent({
    setup() {
      return () => h('div', [
        h('button', { 'data-testid': 'outside' }, 'Outside'),
        h(FocusScope, { loop: true, trapped: true }, () => inForm ? [h('form', children())] : children()),
      ])
    },
  })
  wrapper = mount(Fixture, { attachTo: document.body })
  return (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
}

function radio(name: string, value: string, { checked = false, ...attrs }: { checked?: boolean, [key: string]: unknown } = {}) {
  return h('input', { 'type': 'radio', name, value, checked, 'aria-label': value, 'data-testid': value, ...attrs })
}

function button(id: string) {
  return h('button', { 'type': 'button', 'data-testid': id }, id)
}

// A trapped, looping scope around `children`, last in the document after `outside`.
function mountChildren(children: () => VNode[], outside: VNode[] = []) {
  const Fixture = defineComponent({
    setup() {
      return () => h('div', [
        h('button', { 'data-testid': 'outside' }, 'Outside'),
        ...outside,
        h(FocusScope, { 'loop': true, 'trapped': true, 'data-testid': 'scope' }, children),
      ])
    },
  })
  wrapper = mount(Fixture, { attachTo: document.body })
  return (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
}

// Tabs to buttons and radios: see `isMacWebKit`.
describe.skipIf(isMacWebKit)('given a trapped FocusScope with a native radio group, in a real browser', () => {
  it.each(['a', 'b', 'c'])('wraps Tab from the checked radio "%s" back to the first element', async (checked) => {
    const get = mountScope({ checked })
    await expect.poll(() => document.activeElement).toBe(get('button'))

    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get(checked))
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('button'))
  })

  it('wraps Tab from the checked radio of a group inside a form', async () => {
    const get = mountScope({ checked: 'b', inForm: true })
    await expect.poll(() => document.activeElement).toBe(get('button'))

    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('b'))
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('button'))
  })

  it('wraps Tab from a radio group with nothing checked back to the first element', async () => {
    const get = mountScope({ checked: null })
    await expect.poll(() => document.activeElement).toBe(get('button'))

    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('a'))
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('button'))
  })

  // WebKit gives a group whose checked radio is disabled no tab stop at all, so its Tab
  // leaves the button for the page, which the scope can't tell from its candidates.
  it.skipIf(server.browser === 'webkit')('wraps Tab from a radio group whose checked radio is disabled', async () => {
    const get = mountScope({ checked: 'b', disabled: 'b' })
    await expect.poll(() => document.activeElement).toBe(get('button'))

    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('a'))
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('button'))
  })

  it('wraps Shift+Tab from the checked radio back to the last element', async () => {
    const get = mountScope({ checked: 'b', radiosFirst: true })
    // The group's tab stop is its checked radio, so that is what the scope focuses on mount.
    await expect.poll(() => document.activeElement).toBe(get('b'))

    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    expect(document.activeElement).toBe(get('button'))
  })

  it('wraps Tab from the last element to the checked radio of a leading group', async () => {
    const get = mountScope({ checked: 'b', radiosFirst: true })
    await expect.poll(() => document.activeElement).toBe(get('b'))

    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('button'))
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('b'))
  })

  // With nothing checked, the browser stops at a group's first radio when tabbing forwards and
  // at its last radio when tabbing backwards, even when another element sits between them.
  it('does not wrap Tab early from a radio group that another element interleaves', async () => {
    const get = mountChildren(() => [button('1'), radio('size', 'a'), button('2'), radio('size', 'c')])
    await expect.poll(() => document.activeElement).toBe(get('1'))

    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('a'))
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('2'))
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('1'))
  })

  // The scope wraps to the group's last radio. From there the browser's own Shift+Tab goes
  // on: Chromium skips the group's first radio, while Firefox and WebKit stop on it too.
  it('does not wrap Shift+Tab early from a radio group that another element interleaves', async () => {
    const get = mountChildren(() => [button('1'), radio('size', 'a'), button('2'), radio('size', 'c')])
    await expect.poll(() => document.activeElement).toBe(get('1'))

    const stops = server.browser === 'chromium' ? ['c', '2', '1'] : ['c', '2', 'a', '1']
    for (const stop of stops) {
      await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
      expect(document.activeElement).toBe(get(stop))
    }
  })

  it('wraps between two radio groups at the first and last edges', async () => {
    const get = mountChildren(() => [
      radio('first', 'x'),
      radio('first', 'y', { checked: true }),
      button('middle'),
      radio('last', 'p'),
      radio('last', 'q'),
    ])
    await expect.poll(() => document.activeElement).toBe(get('y'))

    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('middle'))
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('p'))
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('y'))
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    expect(document.activeElement).toBe(get('q'))
    // Firefox's own Shift+Tab from an unchecked radio stops at its group's first radio.
    if (server.browser === 'firefox') {
      await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
      expect(document.activeElement).toBe(get('p'))
    }
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    expect(document.activeElement).toBe(get('middle'))
  })
})

// A radio that is not rendered can't take focus, so the group's tab stop is its first radio
// (in tabbing order) that is.
// Tabs to buttons and radios: see `isMacWebKit`.
describe.skipIf(isMacWebKit)('given a trapped FocusScope with a partly hidden radio group, in a real browser', () => {
  it('reaches the group with Tab when its first radio has visibility: hidden', async () => {
    const get = mountChildren(() => [button('button'), radio('size', 'a', { style: 'visibility: hidden' }), radio('size', 'b')])
    await expect.poll(() => document.activeElement).toBe(get('button'))

    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('b'))
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('button'))
  })

  it('reaches the group with Tab when its first radio is hidden by v-show', async () => {
    const get = mountChildren(() => [
      button('button'),
      withDirectives(radio('size', 'a'), [[vShow, false]]),
      radio('size', 'b'),
      radio('size', 'c'),
    ])
    await expect.poll(() => document.activeElement).toBe(get('button'))

    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('b'))
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('button'))
  })

  it('reaches the group with Shift+Tab when its last radio has display: none', async () => {
    const get = mountChildren(() => [radio('size', 'a'), radio('size', 'b'), radio('size', 'c', { style: 'display: none' }), button('button')])
    await expect.poll(() => document.activeElement).toBe(get('a'))

    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    expect(document.activeElement).toBe(get('button'))
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    expect([get('a'), get('b')]).toContain(document.activeElement)
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    expect(document.activeElement).toBe(get('button'))
  })
})

// Script can focus a radio that is not its group's tab stop. Tab then moves on from that radio.
// Tabs to buttons and radios: see `isMacWebKit`.
describe.skipIf(isMacWebKit)('given a trapped FocusScope with focus on an unchecked radio of a checked group, in a real browser', () => {
  const children = () => [button('1'), radio('size', 'a'), button('2'), radio('size', 'c', { checked: true })]

  it('moves Tab to the element after the focused radio', async () => {
    const get = mountChildren(children)
    await expect.poll(() => document.activeElement).toBe(get('1'))

    get('a')!.focus()
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('2'))
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('c'))
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('1'))
  })

  it('moves Shift+Tab to the element before the focused radio', async () => {
    const get = mountChildren(children)
    await expect.poll(() => document.activeElement).toBe(get('1'))

    get('a')!.focus()
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    expect(document.activeElement).toBe(get('1'))
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    expect(document.activeElement).toBe(get('c'))
  })
})

// Tabs to buttons: see `isMacWebKit`.
it.skipIf(isMacWebKit)('wraps Tab and Shift+Tab past inert elements and their descendants', async () => {
  const get = mountChildren(() => [
    h('button', { inert: true }, 'Inert'),
    button('first'),
    button('last'),
    h('section', { inert: true }, [button('nested')]),
  ])
  await expect.poll(() => document.activeElement).toBe(get('first'))

  await userEvent.keyboard('{Tab}')
  expect(document.activeElement).toBe(get('last'))
  await userEvent.keyboard('{Tab}')
  expect(document.activeElement).toBe(get('first'))
  await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
  expect(document.activeElement).toBe(get('last'))
})

// A control inside `<fieldset disabled>` can't take focus, but its own `disabled` stays false.
// Tabs to buttons and radios: see `isMacWebKit`.
describe.skipIf(isMacWebKit)('given a trapped FocusScope with a disabled fieldset, in a real browser', () => {
  const disabledFieldset = (children: VNode[]) => h('fieldset', { disabled: true }, children)

  it('reaches an enabled radio with Shift+Tab when the checked radio of its group is in the fieldset', async () => {
    const get = mountChildren(() => [button('button'), disabledFieldset([radio('size', 'a', { checked: true })]), radio('size', 'b')])
    await expect.poll(() => document.activeElement).toBe(get('button'))

    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    expect(document.activeElement).toBe(get('b'))
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    expect(document.activeElement).toBe(get('button'))
  })

  it('focuses the enabled radio on mount and wraps Tab back to it', async () => {
    const get = mountChildren(() => [disabledFieldset([radio('size', 'a', { checked: true })]), radio('size', 'b'), button('button')])
    await expect.poll(() => document.activeElement).toBe(get('b'))

    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('button'))
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('b'))
  })

  it('wraps Tab from the last enabled element before a button in the fieldset', async () => {
    const get = mountChildren(() => [button('1'), button('2'), disabledFieldset([button('disabled')])])
    await expect.poll(() => document.activeElement).toBe(get('1'))

    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('2'))
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('1'))
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    expect(document.activeElement).toBe(get('2'))
  })

  // Controls in the first legend of a disabled fieldset stay enabled.
  it('keeps a checked radio in the first legend of the fieldset as its group\'s tab stop', async () => {
    const get = mountChildren(() => [button('button'), disabledFieldset([h('legend', [radio('size', 'a', { checked: true })])]), radio('size', 'b')])
    await expect.poll(() => document.activeElement).toBe(get('button'))

    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('a'))
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('button'))
  })
})

// Tab pressed inside an iframe never reaches the scope's own `keydown` handler (#2128).
// Tabs to buttons: see `isMacWebKit`.
describe.skipIf(isMacWebKit)('given a trapped FocusScope with an iframe at its edge, in a real browser', () => {
  function frame() {
    return h('iframe', { 'srcdoc': '<input>', 'title': 'Frame', 'data-testid': 'frame' })
  }

  async function mountFrame(children: () => VNode[], after: VNode[] = []) {
    const Fixture = defineComponent({
      setup() {
        return () => h('div', [button('before'), h(FocusScope, { loop: true, trapped: true }, children), ...after])
      },
    })
    wrapper = mount(Fixture, { attachTo: document.body })
    const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
    const input = () => (get('frame') as HTMLIFrameElement).contentDocument?.querySelector('input')
    await expect.poll(input).toBeTruthy()
    return { get, input }
  }

  async function expectFocusInFrame({ get, input }: Awaited<ReturnType<typeof mountFrame>>) {
    await expect.poll(() => document.activeElement).toBe(get('frame'))
    await expect.poll(() => input()!.ownerDocument.activeElement).toBe(input())
  }

  it.each([
    ['nothing', []],
    ['a button', [button('after')]],
  ])('wraps Tab from an iframe that is last to the first element, with %s after the scope', async (_, after) => {
    const fixture = await mountFrame(() => [button('first'), button('second'), frame()], after)
    const { get } = fixture
    await expect.poll(() => document.activeElement).toBe(get('first'))

    // Twice, so that the second lap starts from what the first one left behind
    for (let lap = 0; lap < 2; lap++) {
      await userEvent.keyboard('{Tab}')
      expect(document.activeElement).toBe(get('second'))
      await userEvent.keyboard('{Tab}')
      await expectFocusInFrame(fixture)
      await userEvent.keyboard('{Tab}')
      await expect.poll(() => document.activeElement).toBe(get('first'))
    }
  })

  it('wraps Shift+Tab from an iframe that is first to the last element', async () => {
    const fixture = await mountFrame(() => [frame(), button('second'), button('last')])
    const { get } = fixture
    get('second')!.focus()

    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    await expectFocusInFrame(fixture)
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    await expect.poll(() => document.activeElement).toBe(get('last'))
  })

  it('leaves nothing in the document once focus is out of the iframe, or the scope unmounts', async () => {
    const fixture = await mountFrame(() => [button('first'), frame(), button('last')])
    const { get } = fixture
    await expect.poll(() => document.activeElement).toBe(get('first'))
    const count = document.querySelectorAll('*').length

    await userEvent.keyboard('{Tab}')
    await expectFocusInFrame(fixture)
    await userEvent.keyboard('{Tab}')
    await expect.poll(() => document.activeElement).toBe(get('last'))
    expect(document.querySelectorAll('*').length).toBe(count)

    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    await expectFocusInFrame(fixture)
    wrapper!.unmount()
    wrapper = undefined
    expect(document.querySelectorAll('body span').length).toBe(0)
  })

  it('drops the guards while another scope is on top, and restores them once it is gone', async () => {
    const showSecond = ref(false)
    const prevent = (event: Event) => event.preventDefault()
    const Fixture = defineComponent({
      setup() {
        return () => h('div', [
          h(FocusScope, { loop: true, trapped: true }, () => [button('first'), frame()]),
          button('after'),
          showSecond.value && h(FocusScope, { onMountAutoFocus: prevent, onUnmountAutoFocus: prevent }, () => [button('other')]),
        ])
      },
    })
    wrapper = mount(Fixture, { attachTo: document.body })
    const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
    const input = () => (get('frame') as HTMLIFrameElement).contentDocument?.querySelector('input')
    const guards = () => document.querySelectorAll('[data-reka-focus-scope-guard]').length
    await expect.poll(input).toBeTruthy()
    await expect.poll(() => document.activeElement).toBe(get('first'))
    await userEvent.keyboard('{Tab}')
    await expectFocusInFrame({ get, input })
    await expect.poll(guards).toBe(2)

    // The second scope leaves the focus in the iframe of the first one, which is now paused.
    showSecond.value = true
    await expect.poll(guards).toBe(0)
    expect(document.activeElement).toBe(get('frame'))

    showSecond.value = false
    await expect.poll(guards).toBe(2)
    await userEvent.keyboard('{Tab}')
    await expect.poll(() => document.activeElement).toBe(get('first'))

    await userEvent.keyboard('{Tab}')
    await expectFocusInFrame({ get, input })
    showSecond.value = true
    await expect.poll(() => get('other')).toBeTruthy()
    await userEvent.keyboard('{Tab}')
    await expect.poll(() => document.activeElement).toBe(get('after'))
  })

  it.each([true, false])('keeps focus in a scope that becomes trapped while its iframe has the focus, with loop %s', async (loop) => {
    const trapped = ref(false)
    const Fixture = defineComponent({
      setup() {
        return () => h('div', [
          h(FocusScope, { loop, trapped: trapped.value, onMountAutoFocus: (event: Event) => event.preventDefault() }, () => [button('first'), frame()]),
          button('after'),
        ])
      },
    })
    wrapper = mount(Fixture, { attachTo: document.body })
    const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
    const input = () => (get('frame') as HTMLIFrameElement).contentDocument?.querySelector('input')
    await expect.poll(input).toBeTruthy()
    input()!.focus()
    await expectFocusInFrame({ get, input })

    trapped.value = true
    await expect.poll(() => document.querySelectorAll('[data-reka-focus-scope-guard]').length).toBe(2)
    await userEvent.keyboard('{Tab}')
    await expect.poll(() => document.activeElement).toBe(get(loop ? 'first' : 'frame'))
  })

  it('keeps the focus in the iframe, not on the element focused before the scope was untrapped', async () => {
    const trapped = ref(true)
    const Fixture = defineComponent({
      setup() {
        return () => h('div', [
          h(FocusScope, { trapped: trapped.value }, () => [button('first'), button('second'), frame()]),
          button('after'),
        ])
      },
    })
    wrapper = mount(Fixture, { attachTo: document.body })
    const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
    const input = () => (get('frame') as HTMLIFrameElement).contentDocument?.querySelector('input')
    await expect.poll(input).toBeTruthy()
    await expect.poll(() => document.activeElement).toBe(get('first'))

    trapped.value = false
    await nextTick()
    input()!.focus()
    await expectFocusInFrame({ get, input })
    trapped.value = true
    await expect.poll(() => document.querySelectorAll('[data-reka-focus-scope-guard]').length).toBe(2)
    await userEvent.keyboard('{Tab}')
    await expect.poll(() => document.activeElement).toBe(get('frame'))
  })
})

describe('getTabbableCandidates with native radio groups, in a real browser', () => {
  it('keeps the unchecked radios when the checked one is not tabbable', async () => {
    const get = mountChildren(() => [
      button('button'),
      radio('size', 'a'),
      radio('size', 'b', { checked: true, tabindex: -1 }),
      radio('size', 'c'),
      radio('color', 'red'),
      h('span', { style: { display: 'none' } }, [radio('color', 'blue', { checked: true })]),
    ])
    await expect.poll(() => document.activeElement).toBe(get('button'))

    const ids = getTabbableCandidates(get('scope')!).map(element => element.dataset.testid)
    expect(ids).toEqual(['button', 'a', 'c', 'red', 'blue'])
  })

  it('keeps radios of the same name in another form as their own group', async () => {
    const get = mountChildren(() => [
      h('form', [radio('size', 'a'), radio('size', 'b', { checked: true })]),
      h('form', [radio('size', 'c'), radio('size', 'd')]),
    ])
    await expect.poll(() => document.activeElement).toBe(get('b'))

    const ids = getTabbableCandidates(get('scope')!).map(element => element.dataset.testid)
    expect(ids).toEqual(['b', 'c', 'd'])
  })

  it('looks for the checked radio among the candidates only', async () => {
    const get = mountChildren(
      () => [button('button'), radio('size', 'a'), radio('size', 'b')],
      [radio('size', 'page', { checked: true })],
    )
    await expect.poll(() => document.activeElement).toBe(get('button'))

    const ids = getTabbableCandidates(get('scope')!).map(element => element.dataset.testid)
    expect(ids).toEqual(['button', 'a', 'b'])
  })
})
