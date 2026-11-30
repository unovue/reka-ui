import { describe, expect, it, vi } from 'vitest'
import { mergeProps } from 'vue'
import { ownElementProps } from './partSurface'

describe('ownElementProps', () => {
  const own = () => ({ role: 'option', class: 'own', onClick: vi.fn() })

  it('returns its own props as they are when there are no attrs', () => {
    const props = own()
    expect(ownElementProps({}, props)).toBe(props)
  })

  it('merges attrs under its own props, as mergeProps(attrs, own)', () => {
    const attrs = { role: 'button', class: 'consumer', onClick: vi.fn(), title: 't' }
    const props = own()
    expect(ownElementProps(attrs, props)).toEqual(mergeProps(attrs, props))
    expect(ownElementProps(attrs, own()).role).toBe('option')
  })

  it('merges attrs over its own props with attrsOverOwn', () => {
    const attrs = { role: 'button', class: 'consumer' }
    const props = ownElementProps(attrs, own(), true)
    expect(props.role).toBe('button')
    expect(props.class).toBe('own consumer')
  })

  it('returns its own props as they are when the only attr is skipKey', () => {
    const props = own()
    expect(ownElementProps({ id: 'x' }, props, false, 'id')).toBe(props)
  })

  it('merges every attr, skipKey included, when there are other attrs', () => {
    const attrs = { id: 'x', title: 't' }
    const props = own()
    expect(ownElementProps(attrs, props, false, 'id')).toEqual(mergeProps(attrs, props))
  })
})
