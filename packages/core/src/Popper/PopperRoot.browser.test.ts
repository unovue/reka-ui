import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { h } from 'vue'
import PopperAnchor from './PopperAnchor.vue'
import PopperContent from './PopperContent.vue'
import PopperRoot from './PopperRoot.vue'

const POLL = { timeout: 5000 }
const contentStyle = 'box-sizing: border-box; width: 60px; height: 30px'

const rect = (testId: string) => document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!.getBoundingClientRect()

/** Wait until the content is positioned (the wrapper leaves its offscreen starting transform). */
async function waitForPlaced() {
  await expect.poll(() => {
    const wrapper = document.querySelector<HTMLElement>('[data-reka-popper-content-wrapper]')
    return !!wrapper && !wrapper.style.transform.includes('-200%')
  }, POLL).toBe(true)
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('public PopperRoot', () => {
  it('positions the content against its PopperAnchor', async () => {
    mount(() => h(PopperRoot, null, () => [
      h(PopperAnchor, { 'data-testid': 'anchor', 'style': 'position: fixed; top: 100px; left: 100px; width: 80px; height: 20px' }, () => 'Anchor'),
      h(PopperContent, { 'data-testid': 'content', 'side': 'bottom', 'sideOffset': 4, 'style': contentStyle }, () => 'Content'),
    ]), { attachTo: document.body })
    await waitForPlaced()

    await expect.poll(() => Math.round(rect('content').top - rect('anchor').bottom), POLL).toBe(4)
    expect(Math.round(rect('content').left + 30)).toBe(Math.round(rect('anchor').left + 40))
  })

  it('positions the content against its `reference` while no PopperAnchor registers one', async () => {
    const reference = document.createElement('div')
    reference.dataset.testid = 'reference'
    reference.setAttribute('style', 'position: fixed; top: 300px; left: 240px; width: 100px; height: 20px')
    document.body.append(reference)

    mount(() => h(PopperRoot, { reference }, () => [
      h(PopperContent, { 'data-testid': 'content', 'side': 'bottom', 'sideOffset': 4, 'style': contentStyle }, () => 'Content'),
    ]), { attachTo: document.body })
    await waitForPlaced()

    await expect.poll(() => Math.round(rect('content').top - rect('reference').bottom), POLL).toBe(4)
    expect(Math.round(rect('content').left + 30)).toBe(Math.round(rect('reference').left + 50))
  })
})
