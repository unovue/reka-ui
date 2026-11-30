import { afterEach, describe, expect, it, vi } from 'vitest'
import { TextObserver } from './textObserver'

const flush = () => new Promise(resolve => setTimeout(resolve))

describe('textObserver', () => {
  const observer = new TextObserver()

  afterEach(() => {
    observer.disconnect()
    document.body.innerHTML = ''
  })

  function element(text: string) {
    const el = document.createElement('span')
    el.textContent = text
    document.body.append(el)
    return el
  }

  it('runs only the callback of the element whose text changed', async () => {
    const first = element('first')
    const second = element('second')
    const onFirst = vi.fn()
    const onSecond = vi.fn()
    observer.observe(first, onFirst)
    observer.observe(second, onSecond)

    first.firstChild!.textContent = 'changed'
    await flush()
    expect(onFirst).toHaveBeenCalledTimes(1)
    expect(onSecond).not.toHaveBeenCalled()
  })

  it('runs a callback once for several records in its element', async () => {
    const el = element('text')
    el.append(document.createElement('b'))
    const callback = vi.fn()
    observer.observe(el, callback)

    el.firstChild!.textContent = 'one'
    el.querySelector('b')!.textContent = 'two'
    el.append('three')
    await flush()
    expect(callback).toHaveBeenCalledTimes(1)
  })

  it('stops running the callback of an unobserved element', async () => {
    const el = element('text')
    const callback = vi.fn()
    observer.observe(el, callback)
    observer.unobserve(el)

    el.textContent = 'changed'
    await flush()
    expect(callback).not.toHaveBeenCalled()
  })
})
