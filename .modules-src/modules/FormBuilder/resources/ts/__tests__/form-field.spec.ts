// @vitest-environment jsdom
/* eslint-disable vue/one-component-per-file */
import {describe, expect, it, vi} from "vitest"
import {mount} from "@vue/test-utils"

// The kernel's text and number inputs draw their messages with v-html. This
// stand-in does the same, so markup that arrives unescaped becomes an element.
const {htmlField, plain} = vi.hoisted(() => ({
  htmlField: async () => {
    const {defineComponent, h} = await import("vue")
    return {default: defineComponent({
      inheritAttrs: false,
      setup: (_, {attrs}) => () => h("div", {innerHTML: [attrs.hint, ...(attrs["error-messages"] as string[] ?? [])].join(" ")}),
    })}
  },
  plain: async () => {
    const {defineComponent, h} = await import("vue")
    return {default: defineComponent({setup: () => () => h("div")})}
  },
}))
vi.mock("@/components/fields/AppTextField.vue", htmlField)
vi.mock("@/components/fields/AppNumberInput.vue", htmlField)
vi.mock("@/components/fields/AppTextarea.vue", plain)
vi.mock("@/components/fields/AppSelect.vue", plain)
vi.mock("@/components/fields/AppDateInput.vue", plain)
vi.mock("vuetify/components/VCheckbox", async () => ({VCheckbox: (await plain()).default}))
vi.mock("vuetify/components/VRadioGroup", async () => ({VRadioGroup: (await plain()).default}))
vi.mock("vuetify/components/VRadio", async () => ({VRadio: (await plain()).default}))

import AppFormField from "../components/AppFormField.vue"

describe("AppFormField", () => {
  it.each(["text", "number"] as const)("shows markup in a %s field's help and errors as text", (type) => {
    const wrapper = mount(AppFormField, {props: {
      field:         {key: "a", label: "A", type, help: "<img src=x onerror=alert(1)> R&D"},
      errorMessages: ["<b>A</b> is required."],
    }})

    expect(wrapper.find("img").exists()).toBe(false)
    expect(wrapper.find("b").exists()).toBe(false)
    expect(wrapper.text()).toBe("<img src=x onerror=alert(1)> R&D <b>A</b> is required.")
  })
})
