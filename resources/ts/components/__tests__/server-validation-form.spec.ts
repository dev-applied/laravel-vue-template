// @vitest-environment jsdom
/* eslint-disable vue/one-component-per-file */
import {describe, expect, it, vi} from "vitest"
import {defineComponent, h, nextTick, reactive} from "vue"
import {flushPromises, mount} from "@vue/test-utils"

// vi.hoisted, because vi.mock runs before any other line of this file.
const http = vi.hoisted(() => ({post: async (): Promise<unknown> => ({status: 200, data: {}})}))
vi.mock("@/composables/useHttp", () => ({default: () => ({$http: http})}))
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
    expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({block: "center"}))
    wrapper.unmount()
  })
})

/** A v-form whose rules pass, so submit() goes on to the request. */
const ValidFormStub = defineComponent({
  name: "ValidFormStub",
  setup(_, {slots, expose}) {
    expose({validate: async () => ({valid: true, errors: []})})
    return () => h("form", slots.default?.())
  },
})

/**
 * Laravel puts a cross-field error on one field: required_with lands on the
 * link even when the user fixes it by clearing the label. Errors used to clear
 * only when their own field changed, so the link stayed red after the fix.
 */
describe("AppServerValidationForm server errors", () => {
  const submitWith422 = async (errorGroups?: string[][]) => {
    http.post = async () => ({status: 422, data: {message: "Invalid", errors: {action_url: ["Link required"]}}})
    const data = reactive({action_label: "Read more", action_url: ""})
    const wrapper = mount(AppServerValidationForm, {
      props: {endpoint: "/announcements", data, ...(errorGroups ? {errorGroups} : {})},
      slots: {default: ({getErrors}: {getErrors: (f: string) => string[]}) => h("span", {id: "link-error"}, getErrors("action_url").join())},
      global: {stubs: {"v-form": ValidFormStub, VForm: ValidFormStub}},
    })
    await (wrapper.vm as unknown as {submit: () => Promise<void>}).submit()
    await flushPromises()
    return {wrapper, data}
  }

  it("clears an error when its own field changes", async () => {
    const {wrapper, data} = await submitWith422()
    expect(wrapper.find("#link-error").text()).toBe("Link required")

    data.action_url = "h"
    await nextTick()
    expect(wrapper.find("#link-error").text()).toBe("")
  })

  it("clears an error when a field grouped with it changes", async () => {
    const {wrapper, data} = await submitWith422([["action_label", "action_url"]])

    data.action_label = ""
    await nextTick()
    expect(wrapper.find("#link-error").text()).toBe("")
  })

  it("keeps an error when an unrelated field changes", async () => {
    const {wrapper, data} = await submitWith422()

    data.action_label = ""
    await nextTick()
    expect(wrapper.find("#link-error").text()).toBe("Link required")
  })
})
