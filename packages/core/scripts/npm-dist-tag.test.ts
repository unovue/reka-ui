import { describe, expect, it } from 'vitest'
import { distTag } from './npm-dist-tag.mjs'

describe('distTag', () => {
  it('tags a new stable release as latest', () => {
    expect(distTag('2.12.0')).toBe('latest')
    expect(distTag('2.12.0', '2.11.0')).toBe('latest')
  })

  it('keeps v2 releases off latest once a newer major is latest', () => {
    expect(distTag('2.12.1', '3.0.0')).toBe('v2-latest')
  })

  it('tags a backport within the current major without moving latest backwards', () => {
    expect(distTag('2.11.9', '2.12.0')).toBe('backport')
    expect(distTag('2.12.9', '2.12.10')).toBe('backport')
    expect(distTag('2.12.10', '2.12.9')).toBe('latest')
    expect(distTag('3.0.0', '2.12.10')).toBe('latest')
  })

  it('keeps an older-major backport from moving the maintenance tag backwards', () => {
    expect(distTag('2.11.9', '3.0.0', '2.12.3')).toBe('backport')
    expect(distTag('2.12.2', '3.0.0', '2.12.3')).toBe('backport')
    expect(distTag('2.12.9', '3.0.0', '2.12.10')).toBe('backport')
    expect(distTag('2.12.4', '3.0.0', '2.12.3')).toBe('v2-latest')
    expect(distTag('2.13.0', '3.0.0', '2.12.3')).toBe('v2-latest')
    expect(distTag('2.12.3', '3.0.0', '2.12.3')).toBe('v2-latest')
  })

  it('creates the maintenance tag when the older major has none yet', () => {
    expect(distTag('2.11.9', '3.0.0')).toBe('v2-latest')
    expect(distTag('2.11.9', '3.0.0', '')).toBe('v2-latest')
  })

  it('ignores the maintenance tag while the major is still latest', () => {
    expect(distTag('2.12.1', '2.12.0', '2.13.0')).toBe('latest')
    expect(distTag('3.0.1', '3.0.0', '2.12.3')).toBe('latest')
  })

  it('can promote a stable release over the same prerelease core and ignores build metadata', () => {
    expect(distTag('2.12.0', '2.12.0-rc.2')).toBe('latest')
    expect(distTag('v2.11.9+build.2', 'v2.12.0-rc.2')).toBe('backport')
  })

  it('tags a prerelease with its id, never latest', () => {
    expect(distTag('2.12.0-beta.1', '2.11.0')).toBe('beta')
    expect(distTag('3.0.0-alpha.0')).toBe('alpha')
    expect(distTag('2.12.0-rc.1+build.5')).toBe('rc')
  })

  it('falls back to next for ids npm would read as a range', () => {
    expect(distTag('2.12.0-0')).toBe('next')
    expect(distTag('2.12.0-x.1')).toBe('next')
    expect(distTag('2.12.0-latest.1')).toBe('next')
  })
})
