import { render } from '@testing-library/vue'
import { describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { useFocusGuards } from './useFocusGuards'

function makeConsumer(element?: () => HTMLElement | null | undefined) {
  return defineComponent({
    setup() {
      useFocusGuards(element)
      return () => null
    },
  })
}

describe('useFocusGuards', () => {
  it('inserts a guard pair at the document body edges when no element is given (back-compat)', () => {
    const wrapper = render(makeConsumer())
    const guards = document.body.querySelectorAll('[data-reka-focus-guard]')
    expect(guards.length).toBe(2)
    expect((document.body.firstElementChild as HTMLElement).hasAttribute('data-reka-focus-guard')).toBe(true)
    expect((document.body.lastElementChild as HTMLElement).hasAttribute('data-reka-focus-guard')).toBe(true)
    wrapper.unmount()
    expect(document.body.querySelectorAll('[data-reka-focus-guard]').length).toBe(0)
  })

  it('scopes guards to the shadow root, refcounted per root', () => {
    const host = document.body.appendChild(document.createElement('div'))
    const shadowRoot = host.attachShadow({ mode: 'open' })
    const anchor = shadowRoot.appendChild(document.createElement('div'))

    const Consumer = makeConsumer(() => anchor)
    const first = render(Consumer, { container: shadowRoot.appendChild(document.createElement('div')) })
    const second = render(Consumer, { container: shadowRoot.appendChild(document.createElement('div')) })

    const guards = () => shadowRoot.querySelectorAll('[data-reka-focus-guard]')
    expect(guards().length).toBe(2)
    expect((shadowRoot.firstChild as HTMLElement).hasAttribute('data-reka-focus-guard')).toBe(true)
    expect((shadowRoot.lastChild as HTMLElement).hasAttribute('data-reka-focus-guard')).toBe(true)
    // The document body must NOT get guards for the shadow-scoped consumers.
    expect(document.body.querySelectorAll('[data-reka-focus-guard]').length).toBe(0)

    first.unmount()
    expect(guards().length).toBe(2) // one consumer still active — refcount holds
    second.unmount()
    expect(guards().length).toBe(0)
    host.remove()
  })

  const isGuard = (node: Element | null | undefined) => !!node?.hasAttribute('data-reka-focus-guard')

  it('shares one guard pair between consumers and removes it with the last one', () => {
    const first = render(makeConsumer())
    const second = render(makeConsumer())
    const guards = () => document.querySelectorAll('[data-reka-focus-guard]')
    expect(guards().length).toBe(2)
    first.unmount()
    expect(guards().length).toBe(2)
    second.unmount()
    expect(guards().length).toBe(0)
  })

  it('moves the last guard back to the end when content was appended after it', () => {
    const first = render(makeConsumer())
    const appended = document.body.appendChild(document.createElement('div'))
    expect(document.body.lastElementChild).toBe(appended)

    const second = render(makeConsumer())
    expect(isGuard(document.body.firstElementChild)).toBe(true)
    expect(isGuard(document.body.lastElementChild)).toBe(true)
    expect(document.querySelectorAll('[data-reka-focus-guard]').length).toBe(2)

    first.unmount()
    second.unmount()
    appended.remove()
    expect(document.querySelectorAll('[data-reka-focus-guard]').length).toBe(0)
  })

  it('does not move guards that are already at the document edges', async () => {
    // Containers exist before the guards go in, so mounting adds nothing to <body>.
    const containerA = document.body.appendChild(document.createElement('div'))
    const containerB = document.body.appendChild(document.createElement('div'))
    const first = render(makeConsumer(), { container: containerA })

    const records: MutationRecord[] = []
    const observer = new MutationObserver(list => records.push(...list))
    observer.observe(document.body, { childList: true })
    const second = render(makeConsumer(), { container: containerB })
    await Promise.resolve()
    records.push(...observer.takeRecords())
    observer.disconnect()
    expect(records.length).toBe(0)
    expect(isGuard(document.body.firstElementChild)).toBe(true)
    expect(isGuard(document.body.lastElementChild)).toBe(true)

    first.unmount()
    second.unmount()
    containerA.remove()
    containerB.remove()
    expect(document.querySelectorAll('[data-reka-focus-guard]').length).toBe(0)
  })

  it('does not move guards that are already at the shadow root edges', async () => {
    const host = document.body.appendChild(document.createElement('div'))
    const shadowRoot = host.attachShadow({ mode: 'open' })
    const anchor = shadowRoot.appendChild(document.createElement('div'))
    const containerA = shadowRoot.appendChild(document.createElement('div'))
    const containerB = shadowRoot.appendChild(document.createElement('div'))

    const Consumer = makeConsumer(() => anchor)
    const first = render(Consumer, { container: containerA })
    expect(isGuard(shadowRoot.firstElementChild)).toBe(true)
    expect(isGuard(shadowRoot.lastElementChild)).toBe(true)

    const records: MutationRecord[] = []
    const observer = new MutationObserver(list => records.push(...list))
    observer.observe(shadowRoot, { childList: true })
    const second = render(Consumer, { container: containerB })
    await Promise.resolve()
    records.push(...observer.takeRecords())
    observer.disconnect()
    expect(records.length).toBe(0)
    expect(shadowRoot.querySelectorAll('[data-reka-focus-guard]').length).toBe(2)

    first.unmount()
    second.unmount()
    expect(shadowRoot.querySelectorAll('[data-reka-focus-guard]').length).toBe(0)
    host.remove()
  })
})
