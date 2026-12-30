// @vitest-environment jsdom
/* eslint-disable vue/one-component-per-file */
import {beforeEach, describe, expect, it, vi} from "vitest"
import {flushPromises, mount} from "@vue/test-utils"

// The template plugin turns <v-alert> into an import of the real component,
// which pulls in .css files Node cannot read. These stand-ins draw their slots.
const {box, http} = vi.hoisted(() => ({
  box: (name: string) => async () => {
    const {defineComponent, h} = await import("vue")
    return {[name]: defineComponent({name, setup: (_, {slots}) => () => h("div", {"data-is": name}, slots.default?.())})}
  },
  http: {get: vi.fn(), post: vi.fn()},
}))
vi.mock("vuetify/components/VAlert", box("VAlert"))
vi.mock("vuetify/components/VBtn", box("VBtn"))
vi.mock("vuetify/components/VForm", box("VForm"))
vi.mock("vuetify/components/VIcon", box("VIcon"))
vi.mock("vuetify/components/VSkeletonLoader", box("VSkeletonLoader"))
vi.mock("@modules/FormBuilder/resources/ts/components/AppFormField.vue", async () => {
  const {defineComponent, h} = await import("vue")
  return {default: defineComponent({
    props: {field: {type: Object, required: true}, errorMessages: {type: Array, default: () => []}},
    setup: (props) => () => h("label", {class: "field"}, [props.field.label, ...props.errorMessages].join(" | ")),
  })}
})

const toast = vi.hoisted(() => vi.fn())
vi.mock("@/composables/useHttp", () => ({
  default: () => ({
    $http: http,
    $error: (status: number, message: string, _errors: unknown, notify = true) => {
      if (status > 204 && notify) toast(message)
      return status > 204
    },
  }),
}))

import AppRenderedForm from "../components/AppRenderedForm.vue"

const form = {
  name: "Intake", slug: "intake", description: null, successMessage: null,
  schema: [{key: "full_name", label: "Full name", type: "text", required: true}],
}

async function open() {
  const wrapper = mount(AppRenderedForm, {props: {slug: "intake"}})
  await flushPromises()
  return wrapper
}

describe("AppRenderedForm", () => {
  beforeEach(() => vi.resetAllMocks())

  it("says the form is not available instead of leaving an empty card", async () => {
    http.get.mockRejectedValue({status: 404, data: {message: "That form is not available."}})
    const wrapper = await open()

    expect(wrapper.text()).toContain("This form is not available")
    expect(wrapper.text()).toContain("sign in and try again")
    expect(toast).not.toHaveBeenCalled()
  })

  it("gives the reason and a way to retry when loading fails for another reason", async () => {
    http.get.mockRejectedValue({status: 429, data: {message: "Too Many Attempts."}})
    const wrapper = await open()

    expect(wrapper.text()).toContain("Too Many Attempts.")
    expect(wrapper.text()).toContain("Try again")
  })

  it("shows the success message in the card once sent", async () => {
    http.get.mockResolvedValue({status: 200, data: form})
    http.post.mockResolvedValue({status: 201, data: {message: "Thank you, we have it.", id: 1}})
    const wrapper = await open()
    expect(wrapper.text()).toContain("Full name")

    await (wrapper.vm as unknown as {send: () => Promise<void>}).send()
    await flushPromises()

    expect(wrapper.text()).toBe("Thank you, we have it.")
    expect(wrapper.emitted("submitted")).toHaveLength(1)
  })

  it("puts each problem under its own field, and clears it once that answer changes", async () => {
    http.get.mockResolvedValue({status: 200, data: form})
    http.post.mockRejectedValue({status: 422, data: {message: "x", errors: {"answers.full_name": ["Full name is required."]}}})
    const wrapper = await open()

    await (wrapper.vm as unknown as {send: () => Promise<void>}).send()
    await flushPromises()
    expect(wrapper.find(".field").text()).toContain("Full name is required.")
    expect(toast).not.toHaveBeenCalled()

    ;(wrapper.vm as unknown as {setAnswer: (key: string, value: string) => void}).setAnswer("full_name", "Jane")
    await flushPromises()
    expect(wrapper.find(".field").text()).toBe("Full name")
  })
})
