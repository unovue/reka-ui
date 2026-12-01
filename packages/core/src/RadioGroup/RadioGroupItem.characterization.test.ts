import { fireEvent } from '@testing-library/vue'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, nextTick, ref, watch } from 'vue'
import { RadioGroupItem, RadioGroupRoot } from '.'

// Pins what a RadioGroupItem renders and how it behaves from the outside: the
// element, the attribute precedence, the listener order, the template ref, the
// slot props, scoped styles and the label lookup. The component tree under the
// item is free to change; none of this may.

function normalize(html: string) {
  return html.replace(/reka-[\w-]*?-?v-\d+(-\d+)?/g, 'reka-id').replace(/v-\d+(-\d+)?/g, 'v-id')
}

let wrapper: ReturnType<typeof mount> | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
})

async function flush() {
  for (let i = 0; i < 3; i++)
    await nextTick()
}

async function render(template: string, setup: () => Record<string, unknown> = () => ({}), extra: Record<string, unknown> = {}) {
  wrapper = mount(defineComponent({
    components: { RadioGroupRoot, RadioGroupItem },
    setup,
    template,
    ...extra,
  }), { attachTo: document.body })
  await flush()
  return wrapper
}

describe('radioGroupItem characterization', () => {
  describe('dom', () => {
    it('renders consumer class, data, aria-label and id', async () => {
      const w = await render(`<RadioGroupRoot default-value="b">
        <RadioGroupItem value="a" class="c-a" data-x="1" aria-label="A" id="item-a" />
        <RadioGroupItem value="b" aria-label="B" />
        <RadioGroupItem value="c" aria-label="C" disabled />
      </RadioGroupRoot>`)
      expect(normalize(w.html())).toMatchInlineSnapshot(`
        "<div tabindex="0" dir="ltr" style="outline: none;" role="radiogroup" aria-required="false"><button id="item-a" type="button" aria-label="A" data-state="unchecked" role="radio" aria-checked="false" data-reka-collection-item="" tabindex="-1" class="c-a" data-x="1" value="a"></button>
          <!--v-if--><button type="button" aria-label="B" data-state="checked" role="radio" aria-checked="true" data-reka-collection-item="" tabindex="-1" data-active="" value="b"></button>
          <!--v-if--><button type="button" aria-label="C" data-state="unchecked" data-disabled="" role="radio" aria-checked="false" disabled="" data-reka-collection-item="" tabindex="-1" value="c"></button>
          <!--v-if-->
          <!--v-if-->
        </div>"
      `)
    })

    it('renders `as`', async () => {
      const w = await render(`<RadioGroupRoot>
        <RadioGroupItem v-for="v in ['a', 'b', 'c']" :key="v" :value="v" as="div" />
      </RadioGroupRoot>`)
      expect(normalize(w.html())).toMatchInlineSnapshot(`
        "<div tabindex="0" dir="ltr" style="outline: none;" role="radiogroup" aria-required="false">
          <div data-state="unchecked" role="radio" aria-checked="false" data-reka-collection-item="" tabindex="-1" value="a"></div>
          <!--v-if-->
          <div data-state="unchecked" role="radio" aria-checked="false" data-reka-collection-item="" tabindex="-1" value="b"></div>
          <!--v-if-->
          <div data-state="unchecked" role="radio" aria-checked="false" data-reka-collection-item="" tabindex="-1" value="c"></div>
          <!--v-if-->
          <!--v-if-->
        </div>"
      `)
    })

    it('renders `asChild`', async () => {
      const w = await render(`<RadioGroupRoot default-value="a">
        <RadioGroupItem v-for="v in ['a', 'b', 'c']" :key="v" :value="v" as-child><span class="child">{{ v }}</span></RadioGroupItem>
      </RadioGroupRoot>`)
      expect(normalize(w.html())).toMatchInlineSnapshot(`
        "<div tabindex="0" dir="ltr" style="outline: none;" role="radiogroup" aria-required="false"><span type="button" data-state="checked" role="radio" aria-checked="true" data-reka-collection-item="" tabindex="-1" data-active="" class="child" value="a">a</span>
          <!--v-if--><span type="button" data-state="unchecked" role="radio" aria-checked="false" data-reka-collection-item="" tabindex="-1" class="child" value="b">b</span>
          <!--v-if--><span type="button" data-state="unchecked" role="radio" aria-checked="false" data-reka-collection-item="" tabindex="-1" class="child" value="c">c</span>
          <!--v-if-->
          <!--v-if-->
        </div>"
      `)
    })

    it('renders hidden inputs in a form', async () => {
      const w = await render(`<form><RadioGroupRoot name="group" default-value="a" required>
        <RadioGroupItem v-for="v in ['a', 'b', 'c']" :key="v" :value="v" name="item" />
      </RadioGroupRoot></form>`)
      expect(normalize(w.html())).toMatchInlineSnapshot(`
        "<form>
          <div tabindex="0" dir="ltr" style="outline: none;" role="radiogroup" aria-required="true"><button type="button" data-state="checked" role="radio" aria-checked="true" required="" name="item" data-reka-collection-item="" tabindex="-1" data-active="" value="a"></button><!-- We render single input if it's required --><input aria-hidden="true" data-hidden="" tabindex="-1" aria-label="item" style="position: absolute; border: 0px; width: 1px; height: 1px; padding: 0px; margin: -1px; overflow: hidden; clip: rect(0px, 0px, 0px, 0px); clip-path: inset(50%); white-space: nowrap; word-wrap: normal; top: -1px; left: -1px;" name="item" checked="" required="" type="radio" value="a"><button type="button" data-state="unchecked" role="radio" aria-checked="false" required="" name="item" data-reka-collection-item="" tabindex="-1" value="b"></button><!-- We render single input if it's required --><input aria-hidden="true" data-hidden="" tabindex="-1" aria-label="item" style="position: absolute; border: 0px; width: 1px; height: 1px; padding: 0px; margin: -1px; overflow: hidden; clip: rect(0px, 0px, 0px, 0px); clip-path: inset(50%); white-space: nowrap; word-wrap: normal; top: -1px; left: -1px;" name="item" required="" type="radio" value="b"><button type="button" data-state="unchecked" role="radio" aria-checked="false" required="" name="item" data-reka-collection-item="" tabindex="-1" value="c"></button><!-- We render single input if it's required --><input aria-hidden="true" data-hidden="" tabindex="-1" aria-label="item" style="position: absolute; border: 0px; width: 1px; height: 1px; padding: 0px; margin: -1px; overflow: hidden; clip: rect(0px, 0px, 0px, 0px); clip-path: inset(50%); white-space: nowrap; word-wrap: normal; top: -1px; left: -1px;" name="item" required="" type="radio" value="c"><!-- We render single input if it's required --><input aria-hidden="true" data-hidden="" tabindex="-1" aria-label="group" style="position: absolute; border: 0px; width: 1px; height: 1px; padding: 0px; margin: -1px; overflow: hidden; clip: rect(0px, 0px, 0px, 0px); clip-path: inset(50%); white-space: nowrap; word-wrap: normal; top: -1px; left: -1px;" name="group" required="" value="a"></div>
        </form>"
      `)
    })

    it('renders no hidden inputs outside a form', async () => {
      const w = await render(`<RadioGroupRoot name="group" default-value="a">
        <RadioGroupItem v-for="v in ['a', 'b', 'c']" :key="v" :value="v" name="item" />
      </RadioGroupRoot>`)
      expect(normalize(w.html())).toMatchInlineSnapshot(`
        "<div tabindex="0" dir="ltr" style="outline: none;" role="radiogroup" aria-required="false"><button type="button" data-state="checked" role="radio" aria-checked="true" name="item" data-reka-collection-item="" tabindex="-1" data-active="" value="a"></button>
          <!--v-if--><button type="button" data-state="unchecked" role="radio" aria-checked="false" name="item" data-reka-collection-item="" tabindex="-1" value="b"></button>
          <!--v-if--><button type="button" data-state="unchecked" role="radio" aria-checked="false" name="item" data-reka-collection-item="" tabindex="-1" value="c"></button>
          <!--v-if-->
          <!--v-if-->
        </div>"
      `)
    })
  })

  it('lets consumer attrs win, or not, as before', async () => {
    const w = await render(`<RadioGroupRoot default-value="a">
      <RadioGroupItem value="a" data-state="x" role="x" aria-checked="x" tabindex="5" type="submit" checked="x" />
      <RadioGroupItem value="b" />
    </RadioGroupRoot>`)
    expect(normalize(w.findAll('button')[0].element.outerHTML)).toMatchInlineSnapshot(`"<button type="submit" data-state="x" role="x" aria-checked="x" data-reka-collection-item="" tabindex="5" data-active="" value="a"></button>"`)
  })

  it('runs consumer listeners, the model update and `select` in order', async () => {
    const log: string[] = []
    const w = await render(`<RadioGroupRoot v-model="model">
      <RadioGroupItem v-for="v in ['a', 'b', 'c']" :key="v" :value="v" @click="onClick(v, $event)" @keydown="onKeydown(v, $event)" @select="onSelect(v, $event)" />
    </RadioGroupRoot>`, () => {
      const model = ref<string>()
      watch(model, v => log.push(`model:${v}`), { flush: 'sync' })
      return {
        model,
        onClick: (v: string, e: MouseEvent) => log.push(`click:${v}:${e.defaultPrevented}`),
        onKeydown: (v: string, e: KeyboardEvent) => log.push(`keydown:${v}:${e.key}:${e.defaultPrevented}`),
        onSelect: (v: string, e: CustomEvent) => log.push(`select:${v}:${e.detail.value}`),
      }
    })
    const buttons = w.findAll('button').map(b => b.element as HTMLElement)
    await fireEvent.click(buttons[0])
    log.push('--')
    buttons[0].focus()
    await fireEvent.keyDown(buttons[0], { key: 'ArrowDown' })
    await flush()
    await new Promise(resolve => setTimeout(resolve))
    await flush()
    await fireEvent.keyUp(buttons[0], { key: 'ArrowDown' })
    await flush()
    log.push('--')
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    buttons[1].dispatchEvent(enter)
    log.push(`enter-prevented:${enter.defaultPrevented}`)
    expect(log).toMatchInlineSnapshot(`
      [
        "click:a:false",
        "select:a:a",
        "model:a",
        "--",
        "keydown:a:ArrowDown:false",
        "click:b:false",
        "select:b:b",
        "model:b",
        "--",
        "keydown:b:Enter:false",
        "enter-prevented:true",
      ]
    `)
  })

  it('lets a consumer click handler that prevents default stop nothing, or something, as before', async () => {
    const log: string[] = []
    const w = await render(`<RadioGroupRoot v-model="model">
      <RadioGroupItem value="a" @click="onClick" @select="log.push('select')" />
    </RadioGroupRoot>`, () => {
      const model = ref<string>()
      watch(model, v => log.push(`model:${v}`), { flush: 'sync' })
      return { model, log, onClick: (e: MouseEvent) => {
        e.preventDefault()
        log.push('click')
      } }
    })
    await fireEvent.click(w.find('button').element)
    expect(log).toMatchInlineSnapshot(`
      [
        "click",
        "select",
        "model:a",
      ]
    `)
  })

  it('a `select` handler that prevents default blocks the check', async () => {
    const log: string[] = []
    const w = await render(`<RadioGroupRoot v-model="model">
      <RadioGroupItem value="a" @select="(e) => { e.preventDefault(); log.push('select') }" />
    </RadioGroupRoot>`, () => {
      const model = ref<string>()
      watch(model, v => log.push(`model:${v}`), { flush: 'sync' })
      return { model, log }
    })
    await fireEvent.click(w.find('button').element)
    expect(log).toMatchInlineSnapshot(`
      [
        "select",
      ]
    `)
  })

  it('gives the template ref', async () => {
    const itemRef = ref<any>()
    await render(`<RadioGroupRoot><RadioGroupItem ref="itemRef" value="a" /></RadioGroupRoot>`, () => ({ itemRef }))
    const r = itemRef.value
    expect({
      type: typeof r,
      isElement: r instanceof Element,
      tagName: r instanceof Element ? r.tagName : r?.$el?.tagName,
      elIsButton: r?.$el === document.querySelector('button'),
    }).toMatchInlineSnapshot(`
      {
        "elIsButton": true,
        "isElement": false,
        "tagName": "BUTTON",
        "type": "object",
      }
    `)
  })

  it('passes slot props', async () => {
    const seen: Record<string, unknown>[] = []
    await render(`<RadioGroupRoot default-value="a" required>
      <RadioGroupItem value="a" v-slot="slotProps">{{ record(slotProps) }}</RadioGroupItem>
      <RadioGroupItem value="b" disabled v-slot="slotProps">{{ record(slotProps) }}</RadioGroupItem>
    </RadioGroupRoot>`, () => ({ record: (p: Record<string, unknown>) => {
      seen.push({ ...p })
      return ''
    } }))
    expect(seen.slice(0, 2)).toMatchInlineSnapshot(`
      [
        {
          "checked": true,
          "disabled": false,
          "required": true,
        },
        {
          "checked": false,
          "disabled": true,
          "required": true,
        },
      ]
    `)
  })

  it('forwards the parent scope id to the element and the hidden input', async () => {
    const w = await render(`<form><RadioGroupRoot default-value="a">
      <RadioGroupItem value="a" name="item" />
    </RadioGroupRoot></form>`, () => ({}), { __scopeId: 'data-v-scoped' })
    const button = w.find('button').element
    const input = w.find('input[type=radio]').element
    expect([button.hasAttribute('data-v-scoped'), input.hasAttribute('data-v-scoped')]).toMatchInlineSnapshot(`
      [
        true,
        false,
      ]
    `)
  })

  it('reads its aria-label from a `<label for>`', async () => {
    const w = await render(`<div><RadioGroupRoot>
      <RadioGroupItem id="r1" value="a" />
    </RadioGroupRoot><label for="r1">Hello</label></div>`)
    expect(w.find('button').attributes('aria-label')).toMatchInlineSnapshot(`undefined`)
  })

  it('calls consumer `update:checked` / `beforeUpdate:checked` listeners', async () => {
    const log: string[] = []
    const w = await render(`<RadioGroupRoot v-model="model">
      <RadioGroupItem value="a" @update:checked="(v, d) => log.push('update:' + v + ':' + d?.reason + ':' + (d?.event?.type))" @before-update:checked="(v, d) => log.push('before:' + v + ':' + d?.reason)" />
      <RadioGroupItem value="b" @before-update:checked="(v, d) => { log.push('before-cancel:' + v); d.cancel() }" />
    </RadioGroupRoot>`, () => {
      const model = ref<string>()
      watch(model, v => log.push(`model:${v}`), { flush: 'sync' })
      return { model, log }
    })
    const buttons = w.findAll('button').map(b => b.element as HTMLElement)
    await fireEvent.click(buttons[0])
    log.push('--')
    await fireEvent.click(buttons[0])
    log.push('--')
    await fireEvent.click(buttons[1])
    expect(log).toMatchInlineSnapshot(`
      [
        "before:true:item-press",
        "update:true:item-press:click",
        "model:a",
        "--",
        "--",
        "before-cancel:true",
      ]
    `)
    // Neither listener lands on the element as an attribute.
    expect(normalize(buttons[0].outerHTML)).toMatchInlineSnapshot(`"<button type="button" data-state="checked" role="radio" aria-checked="true" data-reka-collection-item="" tabindex="-1" value="a" data-active=""></button>"`)
  })

  it('runs a `.once` `update:checked` listener after the group change', async () => {
    const log: string[] = []
    const w = await render(`<RadioGroupRoot v-model="model">
      <RadioGroupItem value="a" @update:checked.once="() => log.push('once:' + JSON.stringify(model))" />
    </RadioGroupRoot>`, () => {
      const model = ref<any>(undefined)
      return { model, log }
    })
    await fireEvent.click(w.find('button').element)
    expect(log).toEqual([`once:${JSON.stringify('a')}`])
  })

  it('hands a throwing listener to the app error handler and still changes the group', async () => {
    const log: string[] = []
    const errors: string[] = []
    wrapper = mount(defineComponent({
      components: { RadioGroupRoot, RadioGroupItem },
      setup: () => {
        const model = ref<any>(undefined)
        watch(model, v => log.push(`model:${JSON.stringify(v)}`), { flush: 'sync' })
        return { model, boom: () => {
          throw new Error('boom')
        } }
      },
      template: `<RadioGroupRoot v-model="model"><RadioGroupItem value="a" @update:checked="boom" /></RadioGroupRoot>`,
    }), { attachTo: document.body, global: { config: { errorHandler: (err: unknown) => {
      errors.push((err as Error).message)
    } } } })
    await flush()
    await fireEvent.click(wrapper.find('button').element)
    expect([...errors, ...log]).toEqual(['boom', `model:${JSON.stringify('a')}`])
  })
})
