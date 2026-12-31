// @vitest-environment jsdom
/* eslint-disable vue/one-component-per-file */
import {describe, expect, it, vi} from "vitest"
import {mount} from "@vue/test-utils"

// Stand-ins for the kernel's inputs. Each puts what it was given on an <input>,
// and the text and number ones draw their messages with v-html, as the real
// ones do, so markup that arrives unescaped becomes an element.
const {input, slots} = vi.hoisted(() => ({
  input: (html = false) => async () => {
    const {defineComponent, h} = await import("vue")
    return {default: defineComponent({
      inheritAttrs: false,
      setup: (_, {attrs}) => () => h("div", [
        h("input", {
          id: attrs.id, "aria-labelledby": attrs["aria-labelledby"], "aria-required": attrs["aria-required"], "data-decimals": attrs.decimals,
        }),
        html ? h("p", {innerHTML: [attrs.hint, ...(attrs["error-messages"] as string[] ?? [])].join(" ")}) : null,
      ]),
    })}
  },
  slots: (name: string) => async () => {
    const {defineComponent, h} = await import("vue")
    return {[name]: defineComponent({name, setup: (_, ctx) => () => h("div", {"data-is": name}, [ctx.slots.label?.(), ctx.slots.default?.()])})}
  },
}))
vi.mock("@/components/fields/AppTextField.vue", input(true))
vi.mock("@/components/fields/AppNumberInput.vue", input(true))
vi.mock("@/components/fields/AppTextarea.vue", input())
vi.mock("@/components/fields/AppSelect.vue", input())
vi.mock("@/components/fields/AppDateInput.vue", input())
vi.mock("vuetify/components/VCheckbox", slots("VCheckbox"))
vi.mock("vuetify/components/VRadioGroup", slots("VRadioGroup"))
vi.mock("vuetify/components/VRadio", slots("VRadio"))

import AppFormField from "../components/AppFormField.vue"
import type {FieldType, FormField} from "../composables/useForm"

const draw = (field: Partial<FormField>, errorMessages: string[] = []) =>
  mount(AppFormField, {props: {field: {key: "a", label: "A", type: "text", ...field}, errorMessages}})

const TYPED: FieldType[] = ["text", "textarea", "email", "number", "date", "select", "multiselect"]

describe("AppFormField", () => {
  it.each(["text", "number"] as const)("shows markup in a %s field's help and errors as text", (type) => {
    const wrapper = draw({type, help: "<img src=x onerror=alert(1)> R&D"}, ["<b>A</b> is required."])

    expect(wrapper.find("img").exists()).toBe(false)
    expect(wrapper.find("b").exists()).toBe(false)
    expect(wrapper.find("p").text()).toBe("<img src=x onerror=alert(1)> R&D <b>A</b> is required.")
  })

  it.each(["text", "number"] as const)("draws a %s field whose help is not text", (type) => {
    expect(draw({type, help: 5 as unknown as string}).find("p").text()).toBe("5")
  })

  // The label is an element of its own, not a prop of the input: Vuetify keeps
  // its own on one line and cut off a long question on a phone.
  it.each(TYPED)("puts the question of a %s field in a label for its input", (type) => {
    const wrapper = draw({type, label: "Anything we should know before your first day?"})
    const label = wrapper.find("label")

    expect(label.text()).toBe("Anything we should know before your first day?")
    expect(label.attributes("for")).toBe(wrapper.find("input").attributes("id"))
    expect(label.attributes("id")).toBe(wrapper.find("input").attributes("aria-labelledby"))
  })

  it("gives every field an id of its own, even two with one key", () => {
    expect(draw({}).find("input").attributes("id")).not.toBe(draw({}).find("input").attributes("id"))
  })

  it.each([...TYPED, "radio", "checkbox"] as FieldType[])("marks a required %s field, on screen and for a screen reader", (type) => {
    const announced = (required: boolean) => draw({type, required}).find("[aria-required]")

    expect(draw({type, required: true}).text()).toContain("*")
    expect(announced(true).attributes("aria-required")).toBe("true")
    expect(draw({type, required: false}).text()).not.toContain("*")
    expect(announced(false).exists()).toBe(false)
  })

  it.each([[0, "0"], [1, "1"], [2, "2"], [undefined, "2"]])("with decimals set to %s, takes %s", (decimals, shown) => {
    expect(draw({type: "number", decimals}).find("input").attributes("data-decimals")).toBe(shown)
  })
})
