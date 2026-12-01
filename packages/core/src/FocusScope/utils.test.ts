import { afterEach, describe, expect, it, vi } from 'vitest'
import { getTabbableCandidates } from './utils'

describe('getTabbableCandidates', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  function fixture() {
    const container = document.createElement('div')
    container.innerHTML = [
      ...Array.from({ length: 200 }, (_, i) => `<div>${i}</div>`),
      '<button id="a">a</button>',
      '<button id="b">b</button>',
      '<button id="disabled" disabled>disabled</button>',
      '<fieldset disabled><button id="in-fieldset">in fieldset</button></fieldset>',
      '<input type="hidden" id="hidden">',
      '<div tabindex="0" id="div-tabbable">div</div>',
      '<button id="c">c</button>',
    ].join('')
    document.body.append(container)
    return container
  }

  it('returns the enabled, visible tabbable elements in DOM order', () => {
    const container = fixture()
    expect(getTabbableCandidates(container).map(node => node.id)).toEqual(['a', 'b', 'div-tabbable', 'c'])
  })

  it('skips elements without a `tabIndex` (no HTML, SVG or MathML focus interface)', () => {
    const container = fixture()
    container.prepend(document.createElementNS('urn:example', 'item'))
    expect(getTabbableCandidates(container).map(node => node.id)).toEqual(['a', 'b', 'div-tabbable', 'c'])
  })

  it('matches `:disabled` only against elements that are tabbable', () => {
    const container = fixture()
    const tabbable = [...container.querySelectorAll<HTMLElement>('*')].filter(el => el.tabIndex >= 0).length
    expect(tabbable).toBeLessThan(10)
    const matches = vi.spyOn(Element.prototype, 'matches')

    getTabbableCandidates(container)

    const disabledMatches = matches.mock.calls.filter(([selector]) => selector === ':disabled').length
    expect(disabledMatches).toBeLessThanOrEqual(tabbable)
  })
})
