import { fireEvent } from '@testing-library/vue'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, nextTick, ref, watch } from 'vue'
import { ToggleGroupItem, ToggleGroupRoot } from '.'

// Pins what a ToggleGroupItem renders and how it behaves from the outside: the
// element, the attribute precedence, the listener order, the template ref, the
// slot props and scoped styles. The component tree under the item is free to
// change; none of this may.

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
    components: { ToggleGroupRoot, ToggleGroupItem },
    setup,
    template,
    ...extra,
  }), { attachTo: document.body })
  await flush()
  return wrapper
}

describe('toggleGroupItem characterization', () => {
  describe('dom', () => {
    it('renders consumer class, data, aria-label and id', async () => {
      const w = await render(`<ToggleGroupRoot type="single" default-value="b">
        <ToggleGroupItem value="a" class="c-a" data-x="1" aria-label="A" id="item-a" />
        <ToggleGroupItem value="b" aria-label="B" />
        <ToggleGroupItem value="c" aria-label="C" disabled />
      </ToggleGroupRoot>`)
      expect(normalize(w.html())).toMatchInlineSnapshot(`
        "<div tabindex="0" dir="ltr" style="outline: none;" role="group"><button type="button" data-state="unchecked" aria-pressed="false" class="c-a" data-x="1" aria-label="A" id="item-a" data-reka-collection-item="" tabindex="-1" value="a"></button>
          <!--v-if--><button type="button" data-state="checked" aria-pressed="true" aria-label="B" data-reka-collection-item="" tabindex="-1" data-active="" value="b"></button>
          <!--v-if--><button type="button" data-state="unchecked" data-disabled="" aria-pressed="false" disabled="" aria-label="C" data-reka-collection-item="" tabindex="-1" value="c"></button>
          <!--v-if-->
          <!--v-if-->
        </div>"
      `)
    })

    it('renders `as`', async () => {
      const w = await render(`<ToggleGroupRoot type="multiple">
        <ToggleGroupItem v-for="v in ['a', 'b', 'c']" :key="v" :value="v" as="div" />
      </ToggleGroupRoot>`)
      expect(normalize(w.html())).toMatchInlineSnapshot(`
        "<div tabindex="0" dir="ltr" style="outline: none;" role="group">
          <div data-state="unchecked" aria-pressed="false" data-reka-collection-item="" tabindex="-1" value="a"></div>
          <!--v-if-->
          <div data-state="unchecked" aria-pressed="false" data-reka-collection-item="" tabindex="-1" value="b"></div>
          <!--v-if-->
          <div data-state="unchecked" aria-pressed="false" data-reka-collection-item="" tabindex="-1" value="c"></div>
          <!--v-if-->
          <!--v-if-->
        </div>"
      `)
    })

    it('renders `asChild`', async () => {
      const w = await render(`<ToggleGroupRoot type="single" default-value="a">
        <ToggleGroupItem v-for="v in ['a', 'b', 'c']" :key="v" :value="v" as-child><span class="child">{{ v }}</span></ToggleGroupItem>
      </ToggleGroupRoot>`)
      expect(normalize(w.html())).toMatchInlineSnapshot(`
        "<div tabindex="0" dir="ltr" style="outline: none;" role="group"><span type="button" data-state="checked" aria-pressed="true" data-reka-collection-item="" tabindex="-1" data-active="" class="child" value="a">a</span>
          <!--v-if--><span type="button" data-state="unchecked" aria-pressed="false" data-reka-collection-item="" tabindex="-1" class="child" value="b">b</span>
          <!--v-if--><span type="button" data-state="unchecked" aria-pressed="false" data-reka-collection-item="" tabindex="-1" class="child" value="c">c</span>
          <!--v-if-->
          <!--v-if-->
        </div>"
      `)
    })

    it('renders without roving focus', async () => {
      const w = await render(`<ToggleGroupRoot type="single" :roving-focus="false" disabled>
        <ToggleGroupItem v-for="v in ['a', 'b', 'c']" :key="v" :value="v" />
      </ToggleGroupRoot>`)
      expect(normalize(w.html())).toMatchInlineSnapshot(`
        "<div dir="ltr" role="group"><button type="button" data-state="unchecked" data-disabled="" aria-pressed="false" disabled="" value="a"></button>
          <!--v-if--><button type="button" data-state="unchecked" data-disabled="" aria-pressed="false" disabled="" value="b"></button>
          <!--v-if--><button type="button" data-state="unchecked" data-disabled="" aria-pressed="false" disabled="" value="c"></button>
          <!--v-if-->
          <!--v-if-->
        </div>"
      `)
    })

    it('renders the group hidden input in a form, and none per item', async () => {
      const w = await render(`<form><ToggleGroupRoot type="multiple" name="group" :default-value="['a']">
        <ToggleGroupItem v-for="v in ['a', 'b', 'c']" :key="v" :value="v" />
      </ToggleGroupRoot></form>`)
      expect(normalize(w.html())).toMatchInlineSnapshot(`
        "<form>
          <div tabindex="0" dir="ltr" style="outline: none;" role="group"><button type="button" data-state="checked" aria-pressed="true" data-reka-collection-item="" tabindex="-1" data-active="" value="a"></button>
            <!--v-if--><button type="button" data-state="unchecked" aria-pressed="false" data-reka-collection-item="" tabindex="-1" value="b"></button>
            <!--v-if--><button type="button" data-state="unchecked" aria-pressed="false" data-reka-collection-item="" tabindex="-1" value="c"></button>
            <!--v-if-->
            <!-- We render single input if it's required --><input aria-hidden="true" data-hidden="" tabindex="-1" aria-label="group[0]" style="position: absolute; border: 0px; width: 1px; height: 1px; padding: 0px; margin: -1px; overflow: hidden; clip: rect(0px, 0px, 0px, 0px); clip-path: inset(50%); white-space: nowrap; word-wrap: normal; top: -1px; left: -1px;" name="group[0]" value="a">
          </div>
        </form>"
      `)
    })

    it('renders no hidden input outside a form', async () => {
      const w = await render(`<ToggleGroupRoot type="multiple" name="group" :default-value="['a']">
        <ToggleGroupItem v-for="v in ['a', 'b', 'c']" :key="v" :value="v" />
      </ToggleGroupRoot>`)
      expect(normalize(w.html())).toMatchInlineSnapshot(`
        "<div tabindex="0" dir="ltr" style="outline: none;" role="group"><button type="button" data-state="checked" aria-pressed="true" data-reka-collection-item="" tabindex="-1" data-active="" value="a"></button>
          <!--v-if--><button type="button" data-state="unchecked" aria-pressed="false" data-reka-collection-item="" tabindex="-1" value="b"></button>
          <!--v-if--><button type="button" data-state="unchecked" aria-pressed="false" data-reka-collection-item="" tabindex="-1" value="c"></button>
          <!--v-if-->
          <!--v-if-->
        </div>"
      `)
    })
  })

  it('lets consumer attrs win, or not, as before', async () => {
    const w = await render(`<ToggleGroupRoot type="single" default-value="a">
      <ToggleGroupItem value="a" data-state="x" role="x" aria-pressed="x" tabindex="5" type="submit" name="n" required default-value="x" />
      <ToggleGroupItem value="b" />
    </ToggleGroupRoot>`)
    expect(normalize(w.findAll('button')[0].element.outerHTML)).toMatchInlineSnapshot(`"<button type="submit" data-state="x" aria-pressed="x" role="x" tabindex="-1" data-reka-collection-item="" data-active="" value="a"></button>"`)
  })

  it('runs consumer listeners and the model update in order', async () => {
    const log: string[] = []
    const w = await render(`<ToggleGroupRoot type="single" v-model="model">
      <ToggleGroupItem v-for="v in ['a', 'b', 'c']" :key="v" :value="v" @click="onClick(v, $event)" @keydown="onKeydown(v, $event)" />
    </ToggleGroupRoot>`, () => {
      const model = ref<string>()
      watch(model, v => log.push(`model:${v}`), { flush: 'sync' })
      return {
        model,
        onClick: (v: string, e: MouseEvent) => log.push(`click:${v}:${e.defaultPrevented}:${(e.currentTarget as HTMLElement).getAttribute('aria-pressed')}`),
        onKeydown: (v: string, e: KeyboardEvent) => log.push(`keydown:${v}:${e.key}:${e.defaultPrevented}`),
      }
    })
    const buttons = w.findAll('button').map(b => b.element as HTMLElement)
    await fireEvent.click(buttons[0])
    log.push('--')
    buttons[0].focus()
    await fireEvent.keyDown(buttons[0], { key: 'ArrowRight' })
    await flush()
    log.push(`focused:${buttons.indexOf(document.activeElement as HTMLElement)}`)
    log.push('--')
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    buttons[1].dispatchEvent(enter)
    log.push(`enter-prevented:${enter.defaultPrevented}`)
    await fireEvent.click(buttons[0])
    expect(log).toMatchInlineSnapshot(`
      [
        "click:a:false:false",
        "model:a",
        "--",
        "keydown:a:ArrowRight:false",
        "focused:1",
        "--",
        "keydown:b:Enter:false",
        "enter-prevented:false",
        "click:a:false:true",
        "model:undefined",
      ]
    `)
  })

  it('lets a consumer click handler that prevents default stop nothing, or something, as before', async () => {
    const log: string[] = []
    const w = await render(`<ToggleGroupRoot type="single" v-model="model">
      <ToggleGroupItem value="a" @click="onClick" />
    </ToggleGroupRoot>`, () => {
      const model = ref<string>()
      watch(model, v => log.push(`model:${v}`), { flush: 'sync' })
      return { model, onClick: (e: MouseEvent) => {
        e.preventDefault()
        log.push('click')
      } }
    })
    await fireEvent.click(w.find('button').element)
    expect(log).toMatchInlineSnapshot(`
      [
        "click",
        "model:a",
      ]
    `)
  })

  it('gives the template ref', async () => {
    const itemRef = ref<any>()
    await render(`<ToggleGroupRoot type="single"><ToggleGroupItem ref="itemRef" value="a" /></ToggleGroupRoot>`, () => ({ itemRef }))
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
    await render(`<ToggleGroupRoot type="single" default-value="a">
      <ToggleGroupItem value="a" v-slot="slotProps">{{ record(slotProps) }}</ToggleGroupItem>
      <ToggleGroupItem value="b" disabled v-slot="slotProps">{{ record(slotProps) }}</ToggleGroupItem>
    </ToggleGroupRoot>`, () => ({ record: (p: Record<string, unknown>) => {
      seen.push({ ...p })
      return ''
    } }))
    expect(seen.slice(0, 2)).toMatchInlineSnapshot(`
      [
        {
          "disabled": false,
          "modelValue": true,
          "pressed": true,
          "state": "checked",
        },
        {
          "disabled": true,
          "modelValue": false,
          "pressed": false,
          "state": "unchecked",
        },
      ]
    `)
  })

  it('forwards the parent scope id to the element', async () => {
    const w = await render(`<form><ToggleGroupRoot type="single" name="g" default-value="a">
      <ToggleGroupItem value="a" />
    </ToggleGroupRoot></form>`, () => ({}), { __scopeId: 'data-v-scoped' })
    expect(normalize(w.html())).toMatchInlineSnapshot(`
      "<form data-v-scoped="">
        <div data-v-scoped="" tabindex="0" dir="ltr" style="outline: none;" role="group"><button type="button" data-state="checked" aria-pressed="true" data-reka-collection-item="" tabindex="-1" data-active="" data-v-scoped="" value="a"></button>
          <!--v-if-->
          <!-- We render single input if it's required --><input aria-hidden="true" data-hidden="" tabindex="-1" aria-label="g" style="position: absolute; border: 0px; width: 1px; height: 1px; padding: 0px; margin: -1px; overflow: hidden; clip: rect(0px, 0px, 0px, 0px); clip-path: inset(50%); white-space: nowrap; word-wrap: normal; top: -1px; left: -1px;" name="g" value="a">
        </div>
      </form>"
    `)
  })

  it('calls consumer `update:modelValue` / `beforeUpdate:modelValue` listeners', async () => {
    const log: string[] = []
    const w = await render(`<ToggleGroupRoot type="multiple" v-model="model">
      <ToggleGroupItem value="a" @update:model-value="(v, d) => log.push('update:' + v + ':' + d?.reason + ':' + (d?.event?.type))" @before-update:model-value="(v, d) => log.push('before:' + v + ':' + d?.reason)" />
      <ToggleGroupItem value="b" @before-update:model-value="(v, d) => { log.push('before-cancel:' + v); d.cancel() }" />
    </ToggleGroupRoot>`, () => {
      const model = ref<string[]>([])
      watch(model, v => log.push(`model:${JSON.stringify(v)}`), { flush: 'sync' })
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
        "before:true:trigger-press",
        "update:true:trigger-press:click",
        "model:["a"]",
        "--",
        "before:false:trigger-press",
        "update:false:trigger-press:click",
        "model:[]",
        "--",
        "before-cancel:true",
      ]
    `)
    expect(normalize(buttons[0].outerHTML)).toMatchInlineSnapshot(`"<button type="button" data-state="unchecked" aria-pressed="false" data-reka-collection-item="" tabindex="-1" value="a"></button>"`)
  })

  it('runs a `.once` `update:model-value` listener after the group change', async () => {
    const log: string[] = []
    const w = await render(`<ToggleGroupRoot type="single" v-model="model">
      <ToggleGroupItem value="a" @update:model-value.once="() => log.push('once:' + JSON.stringify(model))" />
    </ToggleGroupRoot>`, () => {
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
      components: { ToggleGroupRoot, ToggleGroupItem },
      setup: () => {
        const model = ref<any>(undefined)
        watch(model, v => log.push(`model:${JSON.stringify(v)}`), { flush: 'sync' })
        return { model, boom: () => {
          throw new Error('boom')
        } }
      },
      template: `<ToggleGroupRoot type="single" v-model="model"><ToggleGroupItem value="a" @update:model-value="boom" /></ToggleGroupRoot>`,
    }), { attachTo: document.body, global: { config: { errorHandler: (err: unknown) => {
      errors.push((err as Error).message)
    } } } })
    await flush()
    await fireEvent.click(wrapper.find('button').element)
    expect([...errors, ...log]).toEqual(['boom', `model:${JSON.stringify('a')}`])
  })
})
