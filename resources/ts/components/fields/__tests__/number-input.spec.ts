// @vitest-environment jsdom
import {describe, expect, it, vi} from "vitest"
import {mount} from "@vue/test-utils"

// AppNumberInput imports VTextField from vuetify/components, and the real
// module pulls in .css files Node cannot read. The stub records the validate-on
// it receives. "inherit" means none, so Vuetify uses the form's.
// vi.hoisted, because vi.mock runs before any other line of this file.
const {stubModule} = vi.hoisted(() => ({
  stubModule: async () => {
    const {defineComponent, h} = await import("vue")
    return {
      VTextField: defineComponent({
        props: {validateOn: {type: String, default: undefined}},
        setup: (props) => () => h("input", {"data-validate-on": props.validateOn ?? "inherit"}),
      }),
    }
  },
}))
vi.mock("vuetify/components", stubModule)
vi.mock("vuetify/components/VTextField", stubModule)
vi.mock("vue-currency-input", async () => {
  const {ref} = await import("vue")
  return {
    CurrencyDisplay: {narrowSymbol: "narrowSymbol", hidden: "hidden"},
    useCurrencyInput: () => ({inputRef: ref(null), setOptions: vi.fn()}),
  }
})

import AppNumberInput from "@/components/fields/AppNumberInput.vue"

const validateOn = (props: Record<string, unknown> = {}) =>
  mount(AppNumberInput, {props}).find("input").attributes("data-validate-on")

describe("AppNumberInput validate-on", () => {
  // It hardcoded blur, so inside an invalid-input form a corrected number
  // stayed red until the field lost focus.
  it("sets none of its own, so the field follows its form", () => {
    expect(validateOn()).toBe("inherit")
  })

  it("passes a caller's value through", () => {
    expect(validateOn({validateOn: "submit"})).toBe("submit")
  })
})
