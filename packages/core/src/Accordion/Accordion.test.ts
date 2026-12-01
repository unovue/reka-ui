import type { VueWrapper } from '@vue/test-utils'
import { findByText, fireEvent } from '@testing-library/vue'
import { renderToString } from '@vue/server-renderer'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { createSSRApp, defineComponent, h, nextTick } from 'vue'
import { ConfigProvider } from '@/ConfigProvider'
import {
  AccordionContent,
  AccordionHeader,
  AccordionItem,
  AccordionRoot,
  AccordionTrigger,
} from '.'
import * as Reka from '../index'
import Accordion from './story/_Accordion.vue'

const AccordionHydrationFixture = defineComponent({
  setup() {
    const items = ['One', 'Two']
    let count = 0
    const useId = () => `nuxt-${++count}`

    return () =>
      h(ConfigProvider, { useId }, () =>
        h(
          AccordionRoot,
          { type: 'single', collapsible: true },
          () => items.map(item =>
            h(AccordionItem, { value: item }, () => [
              h(AccordionHeader, () =>
                h(AccordionTrigger, () => `Trigger ${item}`)),
              h(AccordionContent, () => `Content ${item}`),
            ]),
          ),
        ))
  },
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ssr hydration', () => {
  it('uses ConfigProvider ids when Vue app id prefixes differ', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})

    // Nuxt prerender can produce a different Vue useId app prefix than the
    // hydrating client. ConfigProvider's useId must remain the stable source.
    const serverApp = createSSRApp(AccordionHydrationFixture)
    serverApp.config.idPrefix = 'v-1'

    const container = document.createElement('div')
    container.innerHTML = await renderToString(serverApp)
    document.body.innerHTML = ''
    document.body.append(container)

    expect(container.innerHTML).toContain('id="reka-accordion-trigger-nuxt-1"')
    expect(container.innerHTML).toContain('id="reka-collapsible-content-nuxt-2"')
    const triggerId = container.querySelector('button')?.id
    const contentId = container.querySelector('[role="region"]')?.id

    const clientApp = createSSRApp(AccordionHydrationFixture)
    clientApp.config.idPrefix = 'v-0'
    clientApp.mount(container)
    await nextTick()

    expect(container.querySelector('button')?.id).toBe(triggerId)
    expect(container.querySelector('[role="region"]')?.id).toBe(contentId)

    const warnings = warn.mock.calls.flat().join('\n')
    expect(warnings).not.toContain('Hydration attribute mismatch')
    expect(error.mock.calls.flat().join('\n')).not.toContain('Hydration completed but contains mismatches')
  })
})

describe('given a single Accordion', () => {
  let wrapper: VueWrapper<InstanceType<typeof Accordion>>
  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(Accordion, { attachTo: document.body })
  })

  it('should pass axe accessibility tests', async () => {
    expect(await axe(wrapper.element)).toHaveNoViolations()
  })

  describe('when navigating by keyboard', () => {
    beforeEach(() => {
      const trigger = wrapper.find('button')
      trigger.element.focus()
    })

    describe('on `ArrowDown`', () => {
      it('should move focus to the next trigger', () => {
        fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
        const trigger = wrapper.findAll('button')[1].element
        expect(trigger).toBe(document.activeElement)
      })

      it('should move focus to the first item if at the end', () => {
        const triggers = wrapper.findAll('button').map(i => i.element)
        triggers[3].focus()
        fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
        expect(triggers[0]).toBe(document.activeElement)
      })
    })

    describe('on `ArrowUp`', () => {
      it('should move focus to the previous trigger', () => {
        const triggers = wrapper.findAll('button').map(i => i.element)
        triggers[2].focus()
        fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' })
        expect(triggers[1]).toBe(document.activeElement)
      })

      it('should move focus to the last item if at the beginning', () => {
        const triggers = wrapper.findAll('button').map(i => i.element)
        triggers[0].focus()
        fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' })
        expect(triggers[3]).toBe(document.activeElement)
      })
    })

    describe('on `Home`', () => {
      it('should move focus to the first trigger', () => {
        fireEvent.keyDown(document.activeElement!, { key: 'Home' })
        expect(wrapper.findAll('button')[0].element).toBe(document.activeElement)
      })
    })

    describe('on `End`', () => {
      it('should move focus to the last trigger', () => {
        fireEvent.keyDown(document.activeElement!, { key: 'End' })
        expect(wrapper.findAll('button')[3].element).toBe(document.activeElement)
      })
    })
  })

  describe('when clicking a trigger', () => {
    let trigger: HTMLButtonElement
    let contentOne: HTMLElement | null

    beforeEach(async () => {
      trigger = wrapper.find('button').element
      fireEvent.click(trigger)
      contentOne = await findByText(wrapper.element as HTMLElement, 'Content One')
    })

    it('should show the content', () => {
      expect(document.body.innerHTML).toContain(contentOne?.innerHTML)
    })

    it('should call update:modelValue', () => {
      expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toBe('One')
    })

    describe('then clicking the trigger again', () => {
      it('should not close the content', () => {
        fireEvent.click(trigger)
        expect(document.body.innerHTML).toContain(contentOne?.innerHTML)
      })

      it('should not call update:modelValue', () => {
        fireEvent.click(trigger)
        expect(wrapper.emitted('update:modelValue')?.length).toBe(1)
      })
    })

    describe('then clicking another trigger', () => {
      beforeEach(() => {
        const trigger = wrapper.findAll('button')[1].element
        fireEvent.click(trigger)
      })

      it('should show the new content', async () => {
        const contentTwo = await findByText(wrapper.element as HTMLElement, 'Content Two')
        expect(document.body.innerHTML).toContain(contentTwo?.innerHTML)
      })

      it('should call update:modelValue', () => {
        expect(wrapper.emitted('update:modelValue')?.[1]?.[0]).toBe('Two')
      })

      it('should hide the previous content', () => {
        expect(document.body.innerHTML).not.toContain(contentOne?.innerHTML)
      })
    })
  })
})

describe('given a multiple Accordion', () => {
  let wrapper: VueWrapper<InstanceType<typeof Accordion>>
  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(Accordion, { props: { type: 'multiple' }, attachTo: document.body })
  })

  it('should pass axe accessibility tests', async () => {
    expect(await axe(wrapper.element)).toHaveNoViolations()
  })

  describe('when navigating by keyboard', () => {
    beforeEach(() => {
      wrapper.find('button').element.focus()
    })

    describe('on `ArrowDown`', () => {
      it('should move focus to the next trigger', () => {
        fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
        expect(wrapper.findAll('button')[1].element).toBe(document.activeElement)
      })
    })

    describe('on `ArrowUp`', () => {
      it('should move focus to the previous trigger', () => {
        fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' })
        expect(wrapper.findAll('button')[3].element).toBe(document.activeElement)
      })
    })

    describe('on `Home`', () => {
      it('should move focus to the first trigger', () => {
        fireEvent.keyDown(document.activeElement!, { key: 'Home' })
        expect(wrapper.findAll('button')[0].element).toBe(document.activeElement)
      })
    })

    describe('on `End`', () => {
      it('should move focus to the last trigger', () => {
        fireEvent.keyDown(document.activeElement!, { key: 'End' })
        expect(wrapper.findAll('button')[3].element).toBe(document.activeElement)
      })
    })
  })

  describe('when clicking a trigger', () => {
    let trigger: HTMLButtonElement
    let contentOne: HTMLElement | null

    beforeEach(async () => {
      trigger = wrapper.find('button').element
      fireEvent.click(trigger)
      contentOne = await findByText(wrapper.element as HTMLElement, 'Content One')
    })

    it('should show the content', () => {
      expect(document.body.innerHTML).toContain(contentOne?.innerHTML)
    })

    it('should call update:modelValue', () => {
      expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toMatchObject(['One'])
    })

    describe('then clicking the trigger again', () => {
      beforeEach(() => {
        fireEvent.click(trigger)
      })

      it('should hide the content', () => {
        expect(document.body.innerHTML).not.toContain(contentOne?.innerHTML)
      })

      it('should call update:modelValue', () => {
        expect(wrapper.emitted('update:modelValue')?.[1]?.[0]).toMatchObject([])
      })
    })

    describe('then clicking another trigger', () => {
      beforeEach(() => {
        const trigger = wrapper.findAll('button')[1].element
        fireEvent.click(trigger)
      })

      it('should show the new content', async () => {
        const contentTwo = await findByText(wrapper.element as HTMLElement, 'Content Two')
        expect(document.body.innerHTML).toContain(contentTwo.innerHTML)
      })

      it('should call onValueChange', () => {
        expect(wrapper.emitted('update:modelValue')?.[1]?.[0]).toMatchObject(['One', 'Two'])
      })

      it('should not hide the previous content', () => {
        expect(document.body.innerHTML).toContain(contentOne?.innerHTML)
      })
    })
  })
})

// Characterization tests: lock the public DOM/event contract through the
// `useAccordion()` extraction. These exercise the real components so a surface-
// builder refactor cannot silently lose aria/id wiring, semantic data attributes,
// or consumer-listener chaining. See #2723 recipe step 1.
describe('accordion characterization contract', () => {
  const twoItemFixture = {
    components: {
      AccordionContent,
      AccordionHeader,
      AccordionItem,
      AccordionRoot,
      AccordionTrigger,
    },
    template: `
      <AccordionRoot type="single" default-value="one" orientation="horizontal">
        <AccordionItem value="one" data-testid="item-one">
          <AccordionHeader data-testid="header-one">
            <AccordionTrigger>One</AccordionTrigger>
          </AccordionHeader>
          <AccordionContent force-mount>Content one</AccordionContent>
        </AccordionItem>
        <AccordionItem value="two" data-testid="item-two">
          <AccordionHeader>
            <AccordionTrigger>Two</AccordionTrigger>
          </AccordionHeader>
          <AccordionContent force-mount>Content two</AccordionContent>
        </AccordionItem>
      </AccordionRoot>
    `,
  }

  it('wires content to its trigger while preserving stable SSR-safe ids', async () => {
    const wrapper = mount(twoItemFixture, { attachTo: document.body })
    await nextTick()

    const [trigger] = wrapper.findAll('button')
    const [content] = wrapper.findAll('[role="region"]')
    const triggerId = trigger.attributes('id')
    const contentId = content.attributes('id')

    expect(triggerId).toMatch(/^reka-accordion-trigger-/)
    expect(contentId).toMatch(/^reka-collapsible-content-/)
    expect(content.attributes('aria-labelledby')).toBe(triggerId)

    await wrapper.findAll('button')[1].trigger('click')
    await nextTick()
    expect(trigger.attributes('id')).toBe(triggerId)
    expect(content.attributes('id')).toBe(contentId)
    wrapper.unmount()
  })

  it('keeps the content style attribute, on the client and in server-rendered markup', async () => {
    const fixture = {
      components: { AccordionContent, AccordionHeader, AccordionItem, AccordionRoot, AccordionTrigger },
      template: `
        <AccordionRoot type="single" default-value="one">
          <AccordionItem value="one">
            <AccordionHeader><AccordionTrigger>One</AccordionTrigger></AccordionHeader>
            <AccordionContent>Content one</AccordionContent>
          </AccordionItem>
        </AccordionRoot>
      `,
    }
    const server = document.createElement('div')
    server.innerHTML = await renderToString(createSSRApp(fixture))
    expect(server.querySelector('[role="region"]')?.getAttribute('style')).toMatchInlineSnapshot(`"--reka-accordion-content-width:var(--reka-collapsible-content-width);--reka-accordion-content-height:var(--reka-collapsible-content-height);--reka-collapsible-content-height:0px;--reka-collapsible-content-width:0px;"`)

    const wrapper = mount(fixture, { attachTo: document.body })
    await nextTick()
    expect(wrapper.find('[role="region"]').attributes('style')).toMatchInlineSnapshot(`"--reka-accordion-content-width: var(--reka-collapsible-content-width); --reka-accordion-content-height: var(--reka-collapsible-content-height); --reka-collapsible-content-height: 0px; --reka-collapsible-content-width: 0px; transition-duration: 0s; animation-name: none;"`)
    wrapper.unmount()
  })

  it('labels content rendered before its trigger, on the client and in server-rendered markup', async () => {
    const contentFirstFixture = {
      components: {
        AccordionContent,
        AccordionHeader,
        AccordionItem,
        AccordionRoot,
        AccordionTrigger,
      },
      template: `
        <AccordionRoot type="single" default-value="one">
          <AccordionItem value="one">
            <AccordionContent>Content one</AccordionContent>
            <AccordionHeader><AccordionTrigger>One</AccordionTrigger></AccordionHeader>
          </AccordionItem>
        </AccordionRoot>
      `,
    }

    // SSR serializes once: the id has to exist before the content renders.
    const server = document.createElement('div')
    server.innerHTML = await renderToString(createSSRApp(contentFirstFixture))
    const serverTriggerId = server.querySelector('button')?.id
    expect(serverTriggerId).toMatch(/^reka-accordion-trigger-/)
    expect(server.querySelector('[role="region"]')?.getAttribute('aria-labelledby')).toBe(serverTriggerId)

    const wrapper = mount(contentFirstFixture, { attachTo: document.body })
    await nextTick()

    const trigger = wrapper.find('button')
    const content = wrapper.find('[role="region"]')
    expect(trigger.attributes('id')).toMatch(/^reka-accordion-trigger-/)
    expect(content.attributes('aria-labelledby')).toBe(trigger.attributes('id'))
    expect(trigger.attributes('aria-controls')).toBe(content.attributes('id'))
    wrapper.unmount()
  })

  it('defaults an untyped root with no model to single mode', async () => {
    const modelUpdate = vi.fn()
    const wrapper = mount({
      components: {
        AccordionContent,
        AccordionHeader,
        AccordionItem,
        AccordionRoot,
        AccordionTrigger,
      },
      setup() {
        return { modelUpdate }
      },
      template: `
        <AccordionRoot @update:model-value="modelUpdate">
          <AccordionItem value="one">
            <AccordionHeader><AccordionTrigger>One</AccordionTrigger></AccordionHeader>
            <AccordionContent>Content one</AccordionContent>
          </AccordionItem>
        </AccordionRoot>
      `,
    }, { attachTo: document.body })

    await wrapper.find('button').trigger('click')

    expect(modelUpdate).toHaveBeenCalledWith('one', expect.objectContaining({ reason: 'trigger-press' }))
    wrapper.unmount()
  })

  it('preserves item exposes when forwarding the rendered element', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const wrapper = mount({
      components: {
        AccordionItem,
        AccordionRoot,
      },
      template: `
        <AccordionRoot type="single" default-value="one" disabled>
          <AccordionItem ref="item" value="one" />
        </AccordionRoot>
      `,
    })
    const item = wrapper.vm.$refs.item as {
      open: boolean
      dataDisabled: '' | undefined
      value: string
      element: HTMLElement
      $el: HTMLElement
    }

    expect(item.open).toBe(true)
    expect(item.dataDisabled).toBe('')
    expect(item.element).toBeInstanceOf(HTMLElement)
    expect(item.$el).toBe(item.element)
    expect(warn.mock.calls.flat().join('\n')).not.toContain('expose() should be called only once')
    // #2808: props are no longer readable off a part ref (dev warns once).
    expect(item.value).toBeUndefined()
    expect(warn.mock.calls.flat().join('\n')).toContain('reading the prop `value` off a component ref')
    wrapper.unmount()
  })

  it('reflects open state and orientation across item, header, trigger, and content', async () => {
    const wrapper = mount(twoItemFixture, { attachTo: document.body })
    await nextTick()

    const item = wrapper.find('[data-testid="item-one"]')
    const header = wrapper.find('[data-testid="header-one"]')
    const trigger = wrapper.find('button')
    const content = wrapper.find('[role="region"]')

    expect({
      item: item.attributes('data-state'),
      header: header.attributes('data-state'),
      trigger: trigger.attributes('data-state'),
    }).toEqual({ item: 'open', header: 'open', trigger: 'open' })
    expect({
      item: item.attributes('data-orientation'),
      header: header.attributes('data-orientation'),
      trigger: trigger.attributes('data-orientation'),
      content: content.attributes('data-orientation'),
    }).toEqual({ item: 'horizontal', header: 'horizontal', trigger: 'horizontal', content: 'horizontal' })
    expect(trigger.attributes('aria-expanded')).toBe('true')
    wrapper.unmount()
  })

  it('propagates root disabled state without opening an item', async () => {
    const wrapper = mount({
      components: {
        AccordionContent,
        AccordionHeader,
        AccordionItem,
        AccordionRoot,
        AccordionTrigger,
      },
      template: `
        <AccordionRoot type="single" disabled>
          <AccordionItem value="one" data-testid="item">
            <AccordionHeader data-testid="header">
              <AccordionTrigger>One</AccordionTrigger>
            </AccordionHeader>
            <AccordionContent force-mount>Content one</AccordionContent>
          </AccordionItem>
        </AccordionRoot>
      `,
    }, { attachTo: document.body })
    await nextTick()

    const item = wrapper.find('[data-testid="item"]')
    const header = wrapper.find('[data-testid="header"]')
    const trigger = wrapper.find('button')
    const content = wrapper.find('[role="region"]')

    for (const part of [item, header, trigger, content])
      expect(part.attributes('data-disabled')).toBe('')
    expect(trigger.attributes('aria-disabled')).toBe('true')
    expect(trigger.attributes('disabled')).toBe('')

    await trigger.trigger('click')
    await nextTick()
    expect(trigger.attributes('aria-expanded')).toBe('false')
    expect(item.attributes('data-state')).toBe('closed')
    wrapper.unmount()
  })

  it('chains a consumer click listener with internal activation', async () => {
    const consumerClick = vi.fn()
    const modelUpdate = vi.fn()
    const wrapper = mount({
      components: {
        AccordionContent,
        AccordionHeader,
        AccordionItem,
        AccordionRoot,
        AccordionTrigger,
      },
      setup() {
        return { consumerClick, modelUpdate }
      },
      template: `
        <AccordionRoot type="single" @update:model-value="modelUpdate">
          <AccordionItem value="one">
            <AccordionHeader>
              <AccordionTrigger @click="consumerClick">One</AccordionTrigger>
            </AccordionHeader>
            <AccordionContent>Content one</AccordionContent>
          </AccordionItem>
        </AccordionRoot>
      `,
    }, { attachTo: document.body })

    const trigger = wrapper.find('button')
    await trigger.trigger('click')
    await nextTick()

    expect(consumerClick).toHaveBeenCalledTimes(1)
    expect(modelUpdate).toHaveBeenCalledWith('one', expect.objectContaining({ reason: 'trigger-press' }))
    expect(trigger.attributes('aria-expanded')).toBe('true')
    wrapper.unmount()
  })

  it('chains a consumer keydown listener with internal arrow navigation', async () => {
    const consumerKeydown = vi.fn()
    const wrapper = mount({
      components: {
        AccordionContent,
        AccordionHeader,
        AccordionItem,
        AccordionRoot,
        AccordionTrigger,
      },
      setup() {
        return { consumerKeydown }
      },
      template: `
        <AccordionRoot type="single">
          <AccordionItem value="one" @keydown="consumerKeydown">
            <AccordionHeader><AccordionTrigger>One</AccordionTrigger></AccordionHeader>
            <AccordionContent>Content one</AccordionContent>
          </AccordionItem>
          <AccordionItem value="two">
            <AccordionHeader><AccordionTrigger>Two</AccordionTrigger></AccordionHeader>
            <AccordionContent>Content two</AccordionContent>
          </AccordionItem>
        </AccordionRoot>
      `,
    }, { attachTo: document.body })

    const [first, second] = wrapper.findAll('button')
    first.element.focus()
    await first.trigger('keydown', { key: 'ArrowDown' })

    expect(consumerKeydown).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(second.element)
    wrapper.unmount()
  })
})

describe('useAccordion public API', () => {
  it('exports useAccordion from the package barrel', () => {
    expect(typeof Reka.useAccordion).toBe('function')
  })

  it('keeps Accordion surface builders internal', () => {
    expect('getAccordionItemSurface' in Reka).toBe(false)
    expect('getAccordionHeaderSurface' in Reka).toBe(false)
    expect('getAccordionTriggerSurface' in Reka).toBe(false)
    expect('getAccordionContentSurface' in Reka).toBe(false)
  })
})

describe('accordion change details through the shell', () => {
  const fixture = {
    components: { AccordionRoot, AccordionItem, AccordionHeader, AccordionTrigger, AccordionContent },
    template: `
      <AccordionRoot type="single" :unmount-on-hide="false" @before-update:model-value="before">
        <AccordionItem value="one">
          <AccordionHeader><AccordionTrigger @click="click">One</AccordionTrigger></AccordionHeader>
          <AccordionContent>Content one</AccordionContent>
        </AccordionItem>
      </AccordionRoot>
    `,
  }

  it.each([false, true])('honors beforeUpdate cancellation (%s) and chains consumer clicks', async (cancel) => {
    const click = vi.fn()
    const before = vi.fn((_, details) => {
      if (cancel)
        details.cancel()
    })
    const wrapper = mount({ ...fixture, setup: () => ({ before, click }) })
    const root = wrapper.findComponent(AccordionRoot)
    await wrapper.find('button').trigger('click')

    expect(before).toHaveBeenCalledWith('one', expect.objectContaining({ reason: 'trigger-press', event: expect.any(MouseEvent) }))
    expect(click).toHaveBeenCalledTimes(1)
    expect(wrapper.find('button').attributes('aria-expanded')).toBe(String(!cancel))
    expect(wrapper.find('[role="region"]').attributes('data-state')).toBe(cancel ? 'closed' : 'open')
    if (cancel)
      expect(root.emitted('update:modelValue')).toBeUndefined()
    else
      expect(root.emitted('update:modelValue')?.[0]).toEqual(['one', before.mock.calls[0][1]])
    wrapper.unmount()
  })

  it.each([false, true])('forwards the native beforematch event and honors cancellation (%s)', async (cancel) => {
    const before = vi.fn((_, details) => {
      if (cancel)
        details.cancel()
    })
    const wrapper = mount({ ...fixture, setup: () => ({ before, click: vi.fn() }) }, { attachTo: document.body })
    const root = wrapper.findComponent(AccordionRoot)
    const event = new Event('beforematch')
    wrapper.find('[role="region"]').element.dispatchEvent(event)
    await vi.waitFor(() => expect(before).toHaveBeenCalledTimes(1))
    await nextTick()

    expect(before).toHaveBeenCalledWith('one', expect.objectContaining({ reason: 'content-found', event }))
    expect(wrapper.find('button').attributes('aria-expanded')).toBe(String(!cancel))
    expect(Boolean(root.emitted('update:modelValue'))).toBe(!cancel)
    wrapper.unmount()
  })

  it.each([
    ['root', '<AccordionRoot type="single" disabled :unmount-on-hide="false" @before-update:model-value="before"><AccordionItem value="one">'],
    ['item', '<AccordionRoot type="single" :unmount-on-hide="false" @before-update:model-value="before"><AccordionItem value="one" disabled>'],
  ])('keeps a disabled (%s) item closed when the browser finds its hidden content', async (_, open) => {
    const before = vi.fn()
    const wrapper = mount({
      ...fixture,
      template: `${open}
          <AccordionHeader><AccordionTrigger>One</AccordionTrigger></AccordionHeader>
          <AccordionContent>Content one</AccordionContent>
        </AccordionItem>
      </AccordionRoot>`,
      setup: () => ({ before }),
    }, { attachTo: document.body })
    const root = wrapper.findComponent(AccordionRoot)
    const content = wrapper.find('[role="region"]')
    // jsdom reflects `hidden="until-found"` as a bare boolean attribute.
    expect(content.attributes('hidden')).toBeDefined()

    content.element.dispatchEvent(new Event('beforematch'))
    // The shell handles `beforematch` in an animation frame; frames run in request order.
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    await nextTick()

    expect(before).not.toHaveBeenCalled()
    expect(root.emitted('update:modelValue')).toBeUndefined()
    expect(wrapper.find('button').attributes('aria-expanded')).toBe('false')
    expect(content.attributes('hidden')).toBeDefined()
    wrapper.unmount()
  })
})

describe('given a horizontal rtl Accordion', () => {
  const rtlFixture = {
    components: { AccordionContent, AccordionHeader, AccordionItem, AccordionRoot, AccordionTrigger },
    template: `
      <AccordionRoot type="single" orientation="horizontal" dir="rtl">
        <AccordionItem v-for="value in ['one', 'two', 'three']" :key="value" :value="value">
          <AccordionHeader><AccordionTrigger>{{ value }}</AccordionTrigger></AccordionHeader>
          <AccordionContent>Content {{ value }}</AccordionContent>
        </AccordionItem>
      </AccordionRoot>
    `,
  }

  let wrapper: VueWrapper
  let triggers: HTMLElement[]
  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(rtlFixture, { attachTo: document.body })
    triggers = wrapper.findAll('button').map(button => button.element)
  })
  afterEach(() => wrapper.unmount())

  it('moves focus forward on `ArrowLeft` and back on `ArrowRight`, ignoring vertical arrows', () => {
    triggers[0].focus()
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(triggers[1])

    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(triggers[0])

    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(triggers[0])
  })

  it('loops focus past either end', () => {
    triggers[2].focus()
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(triggers[0])

    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(triggers[2])
  })
})

describe('given an untyped Accordion with no model', () => {
  it('starts from an empty array model, as in v2', () => {
    const wrapper = mount({
      components: { AccordionItem, AccordionRoot },
      template: `
        <AccordionRoot v-slot="{ modelValue }">
          <span data-testid="model">{{ JSON.stringify(modelValue) }}</span>
          <AccordionItem value="one" />
        </AccordionRoot>
      `,
    })

    expect(wrapper.find('[data-testid="model"]').text()).toBe('[]')
    wrapper.unmount()
  })
})
