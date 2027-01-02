import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { acquireBodyPointerEvents, releaseBodyPointerEvents } from './bodyPointerEvents'

afterEach(() => {
  document.body.style.removeProperty('pointer-events')
})

describe('bodyPointerEvents', () => {
  it('should restore the original value only when the last owner releases', () => {
    document.body.style.pointerEvents = 'auto'
    const first = {}
    const second = {}

    acquireBodyPointerEvents(document, first)
    expect(document.body.style.pointerEvents).toBe('none')
    acquireBodyPointerEvents(document, second)

    releaseBodyPointerEvents(document, first)
    expect(document.body.style.pointerEvents).toBe('none')

    releaseBodyPointerEvents(document, second)
    expect(document.body.style.pointerEvents).toBe('auto')
  })

  it('should count an owner that acquires twice once', () => {
    const owner = {}
    acquireBodyPointerEvents(document, owner)
    acquireBodyPointerEvents(document, owner)

    releaseBodyPointerEvents(document, owner)
    expect(document.body.style.pointerEvents).toBe('')
  })

  it('should ignore a release from an owner that never acquired', () => {
    const owner = {}
    releaseBodyPointerEvents(document, owner)
    expect(document.body.style.pointerEvents).toBe('')

    acquireBodyPointerEvents(document, owner)
    releaseBodyPointerEvents(document, {})
    expect(document.body.style.pointerEvents).toBe('none')

    releaseBodyPointerEvents(document, owner)
    expect(document.body.style.pointerEvents).toBe('')
  })

  it('should save the original again after a full release', () => {
    const owner = {}
    acquireBodyPointerEvents(document, owner)
    releaseBodyPointerEvents(document, owner)

    document.body.style.pointerEvents = 'auto'
    acquireBodyPointerEvents(document, owner)
    releaseBodyPointerEvents(document, owner)
    expect(document.body.style.pointerEvents).toBe('auto')
  })

  it('should track each document separately', () => {
    const iframe = document.createElement('iframe')
    document.body.appendChild(iframe)
    onTestFinished(() => iframe.remove())
    const iframeDocument = iframe.contentDocument!
    const owner = {}

    acquireBodyPointerEvents(document, owner)
    acquireBodyPointerEvents(iframeDocument, owner)

    releaseBodyPointerEvents(iframeDocument, owner)
    expect(iframeDocument.body.style.pointerEvents).toBe('')
    expect(document.body.style.pointerEvents).toBe('none')

    releaseBodyPointerEvents(document, owner)
    expect(document.body.style.pointerEvents).toBe('')
  })
})

// What the guard lets through needs trusted input: see DismissableLayerGuard.browser.test.ts.
describe('bodyPointerEvents with the guard (useBodyStyle: false)', () => {
  it('should leave the body style alone', () => {
    const owner = {}
    acquireBodyPointerEvents(document, owner, false)
    expect(document.body.style.pointerEvents).toBe('')
    releaseBodyPointerEvents(document, owner)
    expect(document.body.style.pointerEvents).toBe('')
  })

  it('should save the current inline declaration when a styled owner joins a guard', () => {
    const styled = {}
    const anotherStyled = {}
    const guarded = {}
    acquireBodyPointerEvents(document, guarded, false)
    document.body.style.setProperty('pointer-events', 'auto', 'important')

    acquireBodyPointerEvents(document, styled)
    acquireBodyPointerEvents(document, anotherStyled)
    expect(document.body.style.pointerEvents).toBe('none')
    expect(document.body.style.getPropertyPriority('pointer-events')).toBe('')

    releaseBodyPointerEvents(document, styled)
    expect(document.body.style.pointerEvents).toBe('none')

    releaseBodyPointerEvents(document, anotherStyled)
    expect(document.body.style.pointerEvents).toBe('auto')
    expect(document.body.style.getPropertyPriority('pointer-events')).toBe('important')

    document.body.style.pointerEvents = 'inherit'
    releaseBodyPointerEvents(document, guarded)
    expect(document.body.style.pointerEvents).toBe('inherit')
  })

  it('should let synthetic events through, as the body style does', () => {
    const button = document.createElement('button')
    document.body.appendChild(button)
    onTestFinished(() => button.remove())
    const onClick = vi.fn()
    button.addEventListener('click', onClick)
    const owner = {}
    acquireBodyPointerEvents(document, owner, false)
    onTestFinished(() => releaseBodyPointerEvents(document, owner))

    button.click()
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    expect(onClick).toHaveBeenCalledTimes(2)
  })
})
