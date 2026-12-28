// @vitest-environment jsdom
import {describe, expect, it} from "vitest"
import {defineComponent, h, ref} from "vue"
import {flushPromises, mount} from "@vue/test-utils"
import useAriaInvalid from "@/composables/useAriaInvalid"

// Two Vuetify-shaped fields. Vuetify puts v-input--error on the wrapper while
// a field shows an error and never sets aria-invalid itself.
const Form = defineComponent({
  props: {nameError: {type: Boolean, default: false}},
  setup(props) {
    const root = ref<HTMLElement | null>(null)
    useAriaInvalid(root)
    return () => h("form", {ref: root}, [
      h("div", {class: ["v-input", {"v-input--error": props.nameError}]}, [h("input", {id: "name"})]),
      h("div", {class: "v-input"}, [h("textarea", {id: "notes"})]),
    ])
  },
})

const aria = (wrapper: ReturnType<typeof mount>, id: string) =>
  wrapper.find(`#${id}`).attributes("aria-invalid")

describe("useAriaInvalid", () => {
  it("marks a field invalid while it shows an error and clears it after", async () => {
    const wrapper = mount(Form)
    expect(aria(wrapper, "name")).toBeUndefined()

    await wrapper.setProps({nameError: true})
    await flushPromises()
    expect(aria(wrapper, "name")).toBe("true")
    expect(aria(wrapper, "notes")).toBeUndefined()

    await wrapper.setProps({nameError: false})
    await flushPromises()
    expect(aria(wrapper, "name")).toBeUndefined()
  })

  it("marks a field that already shows an error when the form mounts", () => {
    const wrapper = mount(Form, {props: {nameError: true}})
    expect(aria(wrapper, "name")).toBe("true")
  })
})
