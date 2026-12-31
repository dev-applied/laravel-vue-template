// @vitest-environment jsdom
/* eslint-disable vue/one-component-per-file */
import {beforeEach, describe, expect, it, vi} from "vitest"
import {nextTick} from "vue"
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

// The link VBtn's stand-in does not draw: what it was asked to open.
const routeTo = vi.fn((name: string, params: object, query: object) => ({name, params, query}))

async function open(slug = "intake") {
  const wrapper = mount(AppRenderedForm, {props: {slug}, global: {mocks: {
    $routeTo: routeTo, ROUTES: {LOGIN: "login"}, $route: {fullPath: "/forms/intake"},
  }}})
  await flushPromises()
  return wrapper
}

describe("AppRenderedForm", () => {
  beforeEach(() => vi.clearAllMocks())

  it.each([
    [{reason: "missing"}, "There is no form at this address."],
    // Midnight UTC is still the 15th in Chicago, which is when it closed there.
    [{reason: "closed", closedAt: "2027-01-16T05:59:59+00:00"}, "This form closed on January 15, 2027."],
    [{reason: "sign_in"}, "Sign in to open this form."],
  ])("says why there is no form: %o", async (data, sentence) => {
    process.env.TZ = "America/Chicago"
    http.get.mockRejectedValue({status: 404, data: {message: "x", ...data}})
    const wrapper = await open()

    expect(wrapper.text()).toContain("This form is not available")
    expect(wrapper.text()).toContain(sentence)
    expect(toast).not.toHaveBeenCalled()
  })

  it("offers a sign-in that comes back to the form, and only where that helps", async () => {
    http.get.mockRejectedValue({status: 404, data: {message: "x", reason: "sign_in"}})
    expect((await open()).find("[data-is=VBtn]").text()).toBe("Sign in")
    expect(routeTo).toHaveBeenCalledWith("login", {}, {to: "/forms/intake"})

    http.get.mockRejectedValue({status: 404, data: {message: "x", reason: "missing"}})
    expect((await open()).find("[data-is=VBtn]").exists()).toBe(false)
  })

  it("keeps an address with slashes in it inside the forms endpoint", async () => {
    http.get.mockResolvedValue({status: 200, data: form})
    http.post.mockResolvedValue({status: 201, data: {message: "Thanks", id: 1}})
    const wrapper = await open("../../users?x=")
    await (wrapper.vm as unknown as {send: () => Promise<void>}).send()

    expect(http.get).toHaveBeenCalledWith("/forms/..%2F..%2Fusers%3Fx%3D/render")
    expect(http.post.mock.calls[0][0]).toBe("/forms/..%2F..%2Fusers%3Fx%3D/submit")
  })

  it("hands the form to the page once it has loaded, for the tab's title", async () => {
    http.get.mockResolvedValue({status: 200, data: form})
    expect((await open()).emitted("loaded")).toEqual([[form]])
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
    http.post.mockRejectedValue({status: 422, data: {message: "x", errors: {"answers.full_name": ["This question is required."]}}})
    const wrapper = await open()

    await (wrapper.vm as unknown as {send: () => Promise<void>}).send()
    await flushPromises()
    expect(wrapper.find(".field").text()).toContain("This question is required.")
    expect(toast).not.toHaveBeenCalled()

    ;(wrapper.vm as unknown as {setAnswer: (key: string, value: string) => void}).setAnswer("full_name", "Jane")
    await flushPromises()
    expect(wrapper.find(".field").text()).toBe("Full name")
  })

  // AppDateInput checks its date when it is left, and Enter sends without
  // leaving. For one that does not exist it empties the answer, keeps what was
  // typed on screen, and shows an error of its own.
  it("does not send while a field says that what was typed in it is wrong", async () => {
    http.get.mockResolvedValue({status: 200, data: form})
    http.post.mockResolvedValue({status: 201, data: {message: "Thanks", id: 1}})
    const wrapper = await open()
    document.body.append(wrapper.element)
    const {send} = wrapper.vm as unknown as {send: () => Promise<void>}

    const date = wrapper.find(".field").element as HTMLElement
    date.innerHTML = "<input>"
    const input = date.querySelector("input")!
    input.addEventListener("blur", async () => {
      await nextTick()
      date.classList.toggle("v-input--error", input.value === "02/30/2027")
    })

    input.value = "02/30/2027"
    input.focus()
    await send()
    expect(http.post).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(input)

    input.value = "02/28/2027"
    await send()
    expect(http.post).toHaveBeenCalledOnce()
  })
})
