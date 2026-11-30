import { describe, expect, it, vi } from 'vitest'
import { mergeProps } from 'vue'
import { ownElementProps } from './partSurface'

describe('ownElementProps', () => {
  const own = () => ({ role: 'option', class: 'own', onClick: vi.fn() })

  it('copies its own props onto the base when there are no attrs', () => {
    const ref = () => {}
    const props = ownElementProps({ ref, 'data-x': '' }, {}, own())
    expect(Object.keys(props)).toEqual(['ref', 'data-x', 'role', 'class', 'onClick'])
    expect(props.ref).toBe(ref)
  })

  it('merges attrs under its own props, as mergeProps(base, attrs, own)', () => {
    const attrs = { role: 'button', class: 'consumer', onClick: vi.fn(), title: 't' }
    const a = own()
    const b = own()
    b.onClick = a.onClick
    expect(ownElementProps({ id: 'x' }, attrs, a)).toEqual(mergeProps({ id: 'x' }, attrs, b))
    expect(ownElementProps({ id: 'x' }, attrs, own()).role).toBe('option')
  })

  it('merges attrs over its own props with attrsOverOwn', () => {
    const attrs = { role: 'button', class: 'consumer' }
    const props = ownElementProps({}, attrs, own(), true)
    expect(props.role).toBe('button')
    expect(props.class).toBe('own consumer')
  })
})
