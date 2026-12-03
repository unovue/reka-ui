import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { ColorAreaArea, ColorAreaRoot, ColorAreaThumb } from '.'

function mountColorArea() {
  const changes: string[] = []
  const commits: string[] = []
  const Fixture = defineComponent({
    setup() {
      const value = ref('#bf40bf')
      return () => h(ColorAreaRoot, {
        'modelValue': value.value,
        'onUpdate:modelValue': (next: string) => { value.value = next },
        'onChange': (next: string) => { changes.push(next) },
        'onChangeEnd': (next: string) => { commits.push(next) },
        'colorSpace': 'hsl',
        'xChannel': 'saturation',
        'yChannel': 'lightness',
        'style': 'position: relative; display: block; margin: 40px;',
      }, () => h(ColorAreaArea, {
        'data-testid': 'area',
        'style': 'position: relative; display: block; width: 200px; height: 200px;',
      }, () => h(ColorAreaThumb, { style: 'display: block; width: 20px; height: 20px;' })))
    },
  })
  mount(Fixture, { attachTo: document.body })
  const area = document.querySelector<HTMLElement>('[data-testid="area"]')!
  const thumb = document.querySelector<HTMLElement>('[role="slider"]')!
  return { area, thumb, changes, commits }
}

describe('given a ColorArea, in a real browser', () => {
  it.each(['right', 'middle'] as const)('ignores a %s click on the area', async (button) => {
    const { area, thumb, changes, commits } = mountColorArea()
    const valueText = thumb.getAttribute('aria-valuetext')

    await userEvent.click(area, { button, position: { x: 20, y: 180 } })

    expect(thumb.getAttribute('aria-valuetext')).toBe(valueText)
    expect(changes).toEqual([])
    expect(commits).toEqual([])
  })

  it('picks the colour under a primary click', async () => {
    const { area, thumb, commits } = mountColorArea()
    const valueText = thumb.getAttribute('aria-valuetext')

    await userEvent.click(area, { position: { x: 20, y: 180 } })

    expect(thumb.getAttribute('aria-valuetext')).not.toBe(valueText)
    expect(commits).toHaveLength(1)
  })
})
