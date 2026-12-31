// @vitest-environment jsdom
import {describe, expect, it, vi} from "vitest"
import {nextTick} from "vue"
import {mount} from "@vue/test-utils"

vi.mock("@/components/fields/AppNumberInput.vue", async () => {
  const {defineComponent, h} = await import("vue")
  return {default: defineComponent({
    props: {modelValue: {type: [Number, String], default: null}, decimals: {type: Number, default: 2}},
    emits: ["update:modelValue"],
    setup: (props, {attrs}) => () => h("div", [h("input", {value: props.modelValue, "data-decimals": props.decimals}), attrs.messages as string]),
  })}
})

import AppNumberInput from "@/components/fields/AppNumberInput.vue"
import FormNumberInput from "../components/FormNumberInput.vue"

describe("FormNumberInput", () => {
  it("passes on numbers and not the text typed on the way to them", async () => {
    const wrapper = mount(FormNumberInput, {props: {modelValue: null, decimals: 2}})
    const kernel = wrapper.findComponent(AppNumberInput).vm

    // What the kernel's input emits for the keys 1 . 2 and then a cleared box.
    for (const value of ["1", 1, "1.", "1.2", 1.2, "", null]) kernel.$emit("update:modelValue", value)

    expect(wrapper.emitted("update:modelValue")).toEqual([[1], [1.2], [null]])
  })

  it("hands everything else to the kernel's input", () => {
    const wrapper = mount(FormNumberInput, {props: {modelValue: 4.5, decimals: 1}})
    expect(wrapper.find("input").attributes("data-decimals")).toBe("1")
    expect(wrapper.find("input").element.value).toBe("4.5")
  })

  it("says that a whole-number field left the decimal point out, until it is used again", async () => {
    const type = (wrapper: ReturnType<typeof mount>, data: string) =>
      wrapper.find("input").element.dispatchEvent(new InputEvent("beforeinput", {data, bubbles: true}))
    const whole = mount(FormNumberInput, {props: {modelValue: 1, decimals: 0}})

    type(whole, "1")
    await nextTick()
    expect(whole.text()).toBe("")

    type(whole, ".")
    await nextTick()
    expect(whole.text()).toBe("Whole numbers only. The decimal point was left out.")

    whole.findComponent(AppNumberInput).vm.$emit("focus")
    await nextTick()
    expect(whole.text()).toBe("")

    const tenths = mount(FormNumberInput, {props: {modelValue: 1, decimals: 1}})
    type(tenths, ".")
    await nextTick()
    expect(tenths.text()).toBe("")
  })
})
