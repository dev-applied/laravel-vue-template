// @vitest-environment jsdom
import {describe, expect, it, vi} from "vitest"
import {mount} from "@vue/test-utils"

// The real VMaskInput and the vuetify entry point pull in .css files Node
// cannot read. The stub keeps the rules it receives. useMask stays the real one.
vi.mock("vuetify", () => import("vuetify/lib/composables/mask/index.js" as string))
vi.mock("vuetify/components/VMaskInput", async () => {
  const {defineComponent, h} = await import("vue")
  return {
    VMaskInput: defineComponent({
      name: "VMaskInput",
      props: {rules: {type: Array, default: () => []}, mask: {type: String, default: undefined}},
      setup: () => () => h("input"),
    }),
  }
})

import AppMaskField from "@/components/fields/AppMaskField.vue"

type Rule = (value: unknown) => true | string

const errors = (value: unknown, attrs: Record<string, unknown> = {mask: "(###) ###-####"}) => {
  const rules = mount(AppMaskField, {attrs}).findComponent({name: "VMaskInput"}).props("rules") as Rule[]
  return rules.map(rule => rule(value)).filter(result => result !== true)
}

describe("AppMaskField incomplete values", () => {
  // Vuetify fails the field without a message, so Save was blocked by a red
  // field that did not say what was wrong.
  it("says so when the value is half typed", () => {
    expect(errors("55512")).toEqual(["Finish filling in this field"])
  })

  it("accepts a complete value, with or without the mask characters", () => {
    expect(errors("5551234567")).toEqual([])
    expect(errors("(555) 123-4567")).toEqual([])
  })

  it("leaves an empty value to the caller's own rules", () => {
    const required = (value: unknown) => !!value || "Required"
    expect(errors("", {mask: "###", rules: [required]})).toEqual(["Required"])
    expect(errors("")).toEqual([])
  })
})
