// @vitest-environment jsdom
/* eslint-disable vue/one-component-per-file */
import {describe, expect, it, vi} from "vitest"
import {defineComponent, h} from "vue"
import {mount} from "@vue/test-utils"

vi.mock("@/composables/useHttp", () => ({default: () => ({$http: {}})}))
vi.mock("@/stores/message.ts", () => ({
  useMessageStore: () => ({addError: vi.fn(), addSuccess: vi.fn()}),
}))

import AppServerValidationForm from "@/components/AppServerValidationForm.vue"
import {FormInvalidError} from "@/utils/FormInvalidError"

/**
 * When a form's errors appear.
 *
 * The default used to be `eager`, which made Vuetify paint every required
 * field red the moment a form or dialog appeared. It is now `invalid-input`:
 * no error until the field loses focus or the form is submitted, and a
 * corrected field clears while the user is still typing. Vuetify owns that
 * behavior; this spec pins the value the wrapper hands to `v-form`, so a
 * change back to `eager` fails the suite.
 */

/** Stands in for Vuetify's v-form and records the validate-on it receives. */
const VFormStub = defineComponent({
  name: "VFormStub",
  props: {validateOn: {type: String, default: undefined}},
  setup(props, {slots}) {
    return () => h("form", {"data-validate-on": props.validateOn}, slots.default?.())
  },
})

function mountForm(props: Record<string, unknown> = {}) {
  return mount(AppServerValidationForm, {
    props: {endpoint: "/items", data: {}, ...props},
    global: {stubs: {"v-form": VFormStub, VForm: VFormStub}},
  })
}

describe("AppServerValidationForm validate-on", () => {
  it("defaults to invalid-input, so nothing is red when a form first appears", () => {
    expect(mountForm().find("form").attributes("data-validate-on")).toBe("invalid-input")
  })

  it("passes an explicit value through", () => {
    expect(mountForm({validateOn: "submit"}).find("form").attributes("data-validate-on")).toBe("submit")
  })
})

/**
 * Stands in for a v-form whose rules fail: validate() reports invalid, and two
 * fields render in Vuetify's error state, as they would after validation.
 */
const InvalidFormStub = defineComponent({
  name: "InvalidFormStub",
  setup(_, {slots, expose}) {
    expose({validate: async () => ({valid: false, errors: []})})

    return () => h("form", [
      h("div", {class: "v-input v-input--error"}, [h("input", {id: "first-error"})]),
      h("div", {class: "v-input v-input--error"}, [h("input", {id: "second-error"})]),
      slots.default?.(),
    ])
  },
})

describe("AppServerValidationForm failed submit", () => {
  it("moves focus to the first field showing an error and scrolls it into view", async () => {
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView

    const wrapper = mount(AppServerValidationForm, {
      props: {endpoint: "/items", data: {}},
      global: {stubs: {"v-form": InvalidFormStub, VForm: InvalidFormStub}},
      attachTo: document.body,
    })

    const failed = (wrapper.vm as unknown as {submit: () => Promise<void>}).submit()
    await expect(failed).rejects.toThrow("Form is invalid")
    // Its own class, so AppErrorBoundary lets it pass instead of swapping the page.
    await expect(failed).rejects.toBeInstanceOf(FormInvalidError)
    expect(document.activeElement?.id).toBe("first-error")
    // Vuetify sets no aria-invalid. The form adds it to every field showing an error.
    expect(document.getElementById("first-error")?.getAttribute("aria-invalid")).toBe("true")
    expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({block: "center"}))
    wrapper.unmount()
  })
})
