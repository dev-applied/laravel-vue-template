// @vitest-environment jsdom
/* eslint-disable vue/one-component-per-file */
import {beforeEach, describe, expect, it, vi} from "vitest"
import {flushPromises, mount} from "@vue/test-utils"

// Plain inputs in place of the kernel's, which pull in .css files Node cannot
// read. The number one keeps the library that rewrites what is typed, so a
// form drawn with it turns 1.5 into 15 here as it does in a browser.
const {box, field, http} = vi.hoisted(() => ({
  box: (...names: string[]) => async () => {
    const {defineComponent, h} = await import("vue")
    return Object.fromEntries(names.map((name) => [name, defineComponent({
      name, setup: (_, {slots}) => () => h("div", slots.default?.()),
    })]))
  },
  field: (rewrites: boolean) => async () => {
    const {defineComponent, h} = await import("vue")
    const {useCurrencyInput} = await import("vue-currency-input")
    return {default: defineComponent({
      inheritAttrs: false,
      props: {modelValue: {type: [Number, String], default: null}},
      emits: ["update:modelValue"],
      setup(props, {attrs, emit}) {
        const inputRef = rewrites
          ? useCurrencyInput({currency: "USD", currencyDisplay: "hidden" as never, precision: Number(attrs.decimals)}).inputRef
          : undefined
        return () => h("div", {class: {"v-input--error": (attrs["error-messages"] as string[] | undefined)?.length}}, [
          h("input", {
            ref: inputRef,
            value: props.modelValue,
            inputmode: attrs.inputmode,
            onInput: (event: Event) => emit("update:modelValue", (event.target as HTMLInputElement).value),
          }),
          h("p", ((attrs["error-messages"] as string[] | undefined)?.length
            ? attrs["error-messages"] : attrs.messages ?? attrs.hint) as string),
        ])
      },
    })}
  },
  http: {get: vi.fn(), post: vi.fn()},
}))
vi.mock("@/components/fields/AppTextField.vue", field(false))
vi.mock("@/components/fields/AppNumberInput.vue", field(true))
vi.mock("@/components/fields/AppTextarea.vue", box("default"))
vi.mock("@/components/fields/AppSelect.vue", box("default"))
vi.mock("@/components/fields/AppDateInput.vue", box("default"))
vi.mock("vuetify/components/VAlert", box("VAlert"))
vi.mock("vuetify/components/VBtn", box("VBtn"))
vi.mock("vuetify/components/VCheckbox", box("VCheckbox"))
vi.mock("vuetify/components/VForm", box("VForm"))
vi.mock("vuetify/components/VIcon", box("VIcon"))
vi.mock("vuetify/components/VRadio", box("VRadio"))
vi.mock("vuetify/components/VRadioGroup", box("VRadioGroup"))
vi.mock("vuetify/components/VSkeletonLoader", box("VSkeletonLoader"))
vi.mock("@/composables/useHttp", () => ({default: () => ({$http: http, $error: (status: number) => status > 204})}))

import AppRenderedForm from "../components/AppRenderedForm.vue"
import FormNumberInput from "../components/FormNumberInput.vue"
import type {FormField} from "../composables/useForm"

/** A form of one number question, with `typed` put in its box. */
async function answer(settings: Partial<FormField>, typed: string) {
  http.get.mockResolvedValue({status: 200, data: {
    name: "Guests", slug: "guests", schema: [{key: "guests", label: "Guests", type: "number", ...settings}],
  }})
  http.post.mockResolvedValue({status: 201, data: {message: "Thanks", id: 1}})
  const wrapper = mount(AppRenderedForm, {props: {slug: "guests"}})
  await flushPromises()

  const input = wrapper.find("input")
  // One key at a time: the point goes missing between two of them.
  for (let n = 1; n <= typed.length; n++) await input.setValue(input.element.value + typed[n - 1])

  return {
    box:    () => input.element.value,
    note:   () => wrapper.find("p").text(),
    leave:  () => input.trigger("focusout"),
    send:   async () => {
      await (wrapper.vm as unknown as {send: () => Promise<void>}).send()
      await flushPromises()
    },
    retype: (text: string) => input.setValue(text),
  }
}

const sent = () => http.post.mock.calls.map(([, body]) => body.answers.guests)

describe("answering a number question", () => {
  beforeEach(() => vi.clearAllMocks())

  it("never sends 1.5 as 15 when only whole numbers are taken", async () => {
    const guests = await answer({decimals: 0}, "1.5")

    expect(guests.box()).toBe("1.5")
    expect(guests.note()).toBe("Whole numbers only.")

    await guests.send()
    expect(sent()).toEqual([])
    expect(guests.box()).toBe("1.5")
    expect(guests.note()).toBe("Whole numbers only.")

    await guests.retype("2")
    expect(guests.note()).toBe("")
    await guests.send()
    expect(sent()).toEqual([2])
  })

  it.each([
    [{decimals: 1}, "4.25", "Use 1 decimal place at most."],
    [{decimals: 2}, "4.255", "Use 2 decimal places at most."],
    // Saved before the setting existed.
    [{}, "4.255", "Use 2 decimal places at most."],
    [{decimals: 0}, "two", "Enter a number."],
    [{decimals: 0}, "5 people", "Enter a number."],
    [{decimals: 0}, "-", "Enter a number."],
    [{decimals: 0}, "1e3", "Enter a number."],
    // More digits than a number can hold: it would be sent as another number.
    [{decimals: 0}, "12345678901234567890", "Enter a shorter number."],
    [{decimals: 0, min: 1, max: 12}, "42", "Enter a number from 1 to 12."],
    [{decimals: 0, min: 1}, "0", "Enter a number of 1 or more."],
    [{decimals: 0, max: 12}, "13", "Enter a number of 12 or less."],
  ])("with %o, keeps %s as typed and refuses it: %s", async (settings, typed, message) => {
    const guests = await answer(settings, typed)
    await guests.send()

    expect(guests.box()).toBe(typed)
    expect(guests.note()).toBe(message)
    expect(sent()).toEqual([])
  })

  it.each([
    [{decimals: 2}, "1.25", 1.25],
    [{decimals: 1}, ".5", 0.5],
    [{decimals: 0}, "1,000", 1000],
    [{decimals: 0}, "-3", -3],
    [{decimals: 0}, " 7 ", 7],
    // What the decimal key types on a phone set to French or German.
    [{decimals: 2}, "1,5", 1.5],
    [{decimals: 0, min: 1, max: 12}, "12", 12],
    [{decimals: 0}, "0", 0],
    [{decimals: 0}, "", null],
  ])("with %o, sends %s as %s and leaves the box alone", async (settings, typed, value) => {
    const guests = await answer(settings, typed)
    await guests.send()

    expect(guests.box()).toBe(typed)
    expect(sent()).toEqual([value])
  })

  it("does not complain about half a number until the box is left", async () => {
    const guests = await answer({decimals: 0, min: 10, max: 20, help: "Count yourself."}, "1")
    expect(guests.note()).toContain("Count yourself.")

    await guests.leave()
    expect(guests.note()).toBe("Enter a number from 10 to 20.")
  })

  it.each([
    [{min: 1, max: 12}, "From 1 to 12."],
    [{min: 0.5}, "0.5 or more."],
    [{max: 12}, "12 or less."],
    [{}, ""],
    // What the preview has while a limit is being typed in the editor.
    [{min: "-", max: null}, ""],
  ])("with %o, says before anything is typed: %s", async (settings, note) => {
    expect((await answer(settings, "")).note()).toBe(note)
  })
})

describe("FormNumberInput", () => {
  it("shows the number it is given, and a new one when that changes", async () => {
    const wrapper = mount(FormNumberInput, {props: {modelValue: 4.5, decimals: 1}})
    expect(wrapper.find("input").element.value).toBe("4.5")

    await wrapper.setProps({modelValue: null})
    expect(wrapper.find("input").element.value).toBe("")
  })

  it("asks a phone for a keypad with a decimal point only where one is taken", () => {
    const keypad = (decimals: number) =>
      mount(FormNumberInput, {props: {modelValue: null, decimals}}).find("input").attributes("inputmode")

    expect(keypad(0)).toBe("numeric")
    expect(keypad(1)).toBe("decimal")
  })
})
