import { describe, expect, it } from 'vitest'
import { reactive } from 'vue'
import { isEqual, serializeValue } from './compare'

class Foo {
  constructor(public a: unknown) {}
}
class Bar {
  constructor(public a: unknown) {}
}
class WithJSON {
  constructor(public iso: string, public noise: number) {}
  toJSON() {
    return this.iso
  }
}

class ThrowingJSON {
  constructor(public id: number) {}
  toJSON(): never {
    throw new Error('toJSON')
  }
}

/** An array whose own iterator yields `yields` instead of its items. */
function iterating(items: unknown[], yields: unknown[]) {
  const value = [...items]
  Object.defineProperty(value, Symbol.iterator, { value: () => yields[Symbol.iterator]() })
  return value
}

/** A typed array whose own iterator yields `yields` instead of its items. */
function iteratingBytes(items: number[], yields: number[]) {
  const value = new Uint8Array(items)
  Object.defineProperty(value, Symbol.iterator, { value: () => yields[Symbol.iterator]() })
  return value
}

/** A Map holding a Blob, whose own iterator yields only `yields`. */
function iteratingMap(yields: [unknown, unknown][]) {
  const value = new Map<unknown, unknown>([['hidden', new Blob([])]])
  Object.defineProperty(value, Symbol.iterator, { value: () => yields[Symbol.iterator]() })
  return value
}

const file = new File(['x'], 'x.txt')
function formData() {
  const value = new FormData()
  value.append('file', file)
  return value
}

function cycle(label: string) {
  const value: Record<string, unknown> = { label }
  value.self = value
  return value
}

function crossed(order: 'ab' | 'ba') {
  const a: Record<string, unknown> = { name: 'a' }
  const b: Record<string, unknown> = { name: 'b', back: a }
  a.next = b
  return order === 'ab' ? { a, b } : { b, a }
}

const sym = Symbol('s')
const fn = () => 1
const date = (day: number) => Temporal.PlainDate.from({ year: 2024, month: 1, day })

class DateJSON {
  constructor(public id: number) {}
  toJSON() {
    return date(1)
  }
}

const cycleA = cycle('a')
const element = document.createElement('span')

function temporalCycle() {
  const value: Record<string, unknown> = { date: date(1) }
  value.self = value
  return value
}

// Each expectation was recorded from `isEqual` before it stopped using a
// hashing library, and must not change: these values are selection keys.
const pairs: Array<[string, () => unknown, () => unknown, boolean]> = [
  // Primitives
  ['1 / 1', () => 1, () => 1, true],
  ['1 / "1"', () => 1, () => '1', false],
  ['NaN / NaN', () => Number.NaN, () => Number.NaN, true],
  ['0 / -0', () => 0, () => -0, true],
  ['[0] / [-0]', () => [0], () => [-0], true],
  ['[NaN] / [NaN]', () => [Number.NaN], () => [Number.NaN], true],
  ['null / undefined', () => null, () => undefined, false],
  ['[null] / [undefined]', () => [null], () => [undefined], false],
  ['true / false', () => true, () => false, false],
  ['1n / 1n', () => 1n, () => 1n, true],
  ['[1n] / [1]', () => [1n], () => [1], false],
  ['["1"] / [1]', () => ['1'], () => [1], false],
  ['["a,b"] / ["a", "b"]', () => ['a,b'], () => ['a', 'b'], false],
  // Dates
  ['same Date', () => new Date(0), () => new Date(0), true],
  ['different Date', () => new Date(0), () => new Date(1), false],
  ['invalid Dates', () => new Date(Number.NaN), () => new Date(Number.NaN), true],
  ['Date / its ISO string', () => new Date(0), () => new Date(0).toISOString(), false],
  // RegExp, Error, URL
  ['/a/g / /a/g', () => /a/g, () => /a/g, true],
  ['/a/g / /a/i', () => /a/g, () => /a/i, false],
  ['same Error', () => new Error('x'), () => new Error('x'), true],
  ['different Error', () => new Error('x'), () => new Error('y'), false],
  ['same URL', () => new URL('https://a.test/x'), () => new URL('https://a.test/x'), true],
  ['different URL', () => new URL('https://a.test/x'), () => new URL('https://a.test/y'), false],
  // Typed arrays and buffers
  ['same Uint8Array', () => new Uint8Array([1, 2]), () => new Uint8Array([1, 2]), true],
  ['different Uint8Array', () => new Uint8Array([1, 2]), () => new Uint8Array([2, 1]), false],
  ['Uint8Array / array', () => new Uint8Array([1, 2]), () => [1, 2], false],
  ['Uint8Array / Int8Array', () => new Uint8Array([1, 2]), () => new Int8Array([1, 2]), false],
  ['same BigInt64Array', () => new BigInt64Array([1n]), () => new BigInt64Array([1n]), true],
  ['same ArrayBuffer', () => new Uint8Array([1, 2]).buffer, () => new Uint8Array([1, 2]).buffer, true],
  ['different ArrayBuffer', () => new Uint8Array([1, 2]).buffer, () => new Uint8Array([1, 3]).buffer, false],
  // Plain objects and arrays
  ['keys in another order', () => ({ a: 1, b: 2 }), () => ({ b: 2, a: 1 }), true],
  ['nested arrays', () => ({ a: [1, { b: [2] }] }), () => ({ a: [1, { b: [2] }] }), true],
  ['nested arrays differ', () => ({ a: [1, { b: [2] }] }), () => ({ a: [1, { b: [3] }] }), false],
  ['arrays in another order', () => [1, 2], () => [2, 1], false],
  ['array / object with index keys', () => ['a'], () => ({ 0: 'a' }), false],
  ['undefined value / missing key', () => ({ a: 1, b: undefined }), () => ({ a: 1 }), false],
  ['null value / undefined value', () => ({ a: null }), () => ({ a: undefined }), false],
  ['null-prototype object / plain object', () => Object.assign(Object.create(null), { a: 1 }), () => ({ a: 1 }), true],
  ['reactive / plain', () => reactive({ a: [1, { b: 2 }] }), () => ({ a: [1, { b: 2 }] }), true],
  ['sparse / undefined-filled array', () => [, 1], () => [undefined, 1], true], // eslint-disable-line no-sparse-arrays
  ['empty object / empty array', () => ({}), () => [], false],
  // Class instances
  ['two new Foo(1)', () => new Foo(1), () => new Foo(1), true],
  ['new Foo(1) / new Foo(2)', () => new Foo(1), () => new Foo(2), false],
  ['new Foo(1) / { a: 1 }', () => new Foo(1), () => ({ a: 1 }), false],
  ['new Foo(1) / new Bar(1)', () => new Foo(1), () => new Bar(1), false],
  ['toJSON: same JSON, other fields differ', () => new WithJSON('x', 1), () => new WithJSON('x', 2), true],
  ['toJSON: different JSON', () => new WithJSON('x', 1), () => new WithJSON('y', 1), false],
  // Map and Set
  ['Map in another insertion order', () => new Map([['a', 1], ['b', 2]]), () => new Map([['b', 2], ['a', 1]]), true],
  ['Map with different entries', () => new Map([['a', 1]]), () => new Map([['a', 2]]), false],
  ['Map with object keys', () => new Map([[{ k: 1 }, 'v']]), () => new Map([[{ k: 1 }, 'v']]), true],
  ['Map / plain object', () => new Map([['a', 1]]), () => ({ a: 1 }), false],
  ['Set in another insertion order', () => new Set([1, 'a', { b: 2 }]), () => new Set([{ b: 2 }, 'a', 1]), true],
  ['Set with different entries', () => new Set([1, 2]), () => new Set([1, 3]), false],
  ['Set / array', () => new Set([1, 2]), () => [1, 2], false],
  ['URLSearchParams', () => new URLSearchParams('a=1&b=2'), () => new URLSearchParams('b=2&a=1'), true],
  // Symbols and functions
  ['same symbol', () => sym, () => sym, true],
  ['symbols with the same description', () => Symbol('s'), () => Symbol('s'), true],
  ['symbols with different descriptions', () => Symbol('s'), () => Symbol('t'), false],
  ['same function', () => fn, () => fn, true],
  ['functions with the same source', () => () => 1, () => () => 1, true],
  ['functions with different sources', () => () => 1, () => () => 2, false],
  ['objects holding the same symbol', () => ({ s: sym }), () => ({ s: sym }), true],
  ['objects holding same-source functions', () => ({ f: () => 1 }), () => ({ f: () => 1 }), true],
  // Cycles
  ['a cycle with itself, wrapped', () => [cycleA], () => [cycleA], true],
  ['equal-shaped cycles', () => cycle('x'), () => cycle('x'), true],
  ['cycles with different contents', () => cycle('x'), () => cycle('y'), false],
  ['two-node cycles, keys in another order', () => crossed('ab'), () => crossed('ba'), true],
  // Shared, non-cyclic nodes
  ['shared node / equal copies', () => { const s = { a: 1 }; return [s, s] }, () => [{ a: 1 }, { a: 1 }], true],
  // Temporal
  ['same PlainDate', () => date(1), () => date(1), true],
  ['different PlainDate', () => date(1), () => date(2), false],
  ['PlainDate / PlainDateTime', () => date(1), () => date(1).toPlainDateTime('00:00'), false],
  ['PlainDate / its string', () => date(1), () => String(date(1)), false],
  ['ranges of PlainDate', () => ({ start: date(1), end: date(2) }), () => ({ end: date(2), start: date(1) }), true],
  ['ranges of PlainDate differ', () => ({ start: date(1), end: date(2) }), () => ({ start: date(1), end: date(3) }), false],
  ['Temporal cycle copies', () => temporalCycle(), () => temporalCycle(), false],
  ['cycles beside a PlainDate', () => ({ d: date(1), node: cycle('x') }), () => ({ d: date(1), node: cycle('x') }), true],
  ['a key holding delimiters beside a PlainDate', () => ({ 'd': date(1), 'x:1,y': 2 }), () => ({ d: date(1), x: 1, y: 2 }), false],
  ['Map with equal object keys, reversed, beside a PlainDate', () => new Map([[{ k: 1 }, date(1)], [{ k: 1 }, date(2)]]), () => new Map([[{ k: 1 }, date(2)], [{ k: 1 }, date(1)]]), true],
  ['records with a null constructor', () => ({ constructor: null, id: 1 }), () => ({ constructor: null, id: 1 }), true],
  ['records with a null constructor differ', () => ({ constructor: null, id: 1 }), () => ({ constructor: null, id: 2 }), false],
  ['a throwing toJSON: same fields', () => new ThrowingJSON(1), () => new ThrowingJSON(1), true],
  ['a throwing toJSON: different fields', () => new ThrowingJSON(1), () => new ThrowingJSON(2), false],
  ['a throwing toJSON / plain object', () => new ThrowingJSON(1), () => ({ id: 1 }), false],
  ['a toJSON giving a PlainDate: same fields', () => new DateJSON(1), () => new DateJSON(1), true],
  ['a toJSON giving a PlainDate: different fields', () => new DateJSON(1), () => new DateJSON(2), false],
  ['Map with number keys / string keys', () => new Map([[2, 'a'], [10, 'b']]), () => new Map([['2', 'a'], ['10', 'b']]), false],
  ['Map with number keys, reversed', () => new Map([[10, 'b'], [2, 'a']]), () => new Map([[2, 'a'], [10, 'b']]), true],
  ['null-prototype / plain record holding a PlainDate', () => Object.assign(Object.create(null), { d: date(1) }), () => ({ d: date(1) }), false],
  ['null-prototype records holding a PlainDate', () => Object.assign(Object.create(null), { d: date(1) }), () => Object.assign(Object.create(null), { d: date(1) }), true],
  ['records with a plain-object prototype / null prototype, holding a PlainDate', () => Object.assign(Object.create({}), { d: date(1) }), () => Object.assign(Object.create(null), { d: date(1) }), false],
  ['an array whose own iterator hides its items', () => iterating([1], [2]), () => [2], false],
  ['a typed array whose own iterator hides its items', () => iteratingBytes([1], [2]), () => new Uint8Array([2]), false],
  ['Maps holding Blobs, read by their own iterator', () => iteratingMap([['visible', 1]]), () => iteratingMap([['visible', 1]]), true],
  ['two FormData holding the same File', () => formData(), () => formData(), false],
  ['an array whose own iterator hides its items, beside a PlainDate', () => [iterating([1], [2]), date(1)], () => [[2], date(1)], false],
  // No structural form
  ['two empty Blobs', () => new Blob([]), () => new Blob([]), false],
  ['two WeakMaps', () => new WeakMap(), () => new WeakMap(), false],
  ['two elements', () => document.createElement('div'), () => document.createElement('div'), false],
  ['same element, wrapped', () => [element], () => [element], true],
]

describe('isEqual equivalence', () => {
  it.each(pairs)('%s', (_, makeA, makeB, expected) => {
    expect(isEqual(makeA(), makeB())).toBe(expected)
    expect(isEqual(makeB(), makeA())).toBe(expected)
  })
})

// Selection and label lookups key object values by `serializeValue` (Listbox,
// Select and Combobox without `by`): equal values must share a key, and a
// value must keep its key from one call to the next.
describe('serializeValue keys', () => {
  it.each(pairs)('%s', (_, makeA, makeB, expected) => {
    const a = makeA()
    const b = makeB()
    expect(serializeValue(a)).toBe(serializeValue(a))
    if (a === b || (typeof a === 'number' && typeof b === 'number'))
      return
    expect(serializeValue(a) === serializeValue(b)).toBe(expected)
  })
})
