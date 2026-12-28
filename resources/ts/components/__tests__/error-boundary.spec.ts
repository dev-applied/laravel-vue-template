// @vitest-environment jsdom
import {describe, expect, it, vi, beforeEach} from "vitest"
import {defineComponent, h} from "vue"
import {flushPromises, mount} from "@vue/test-utils"

const captureException = vi.fn()
vi.mock("@sentry/vue", () => ({captureException: (...args: unknown[]) => captureException(...args)}))

// The Vuetify auto-import turns <v-alert> and <v-btn> into imports of these two
// modules, and loading the real ones pulls in a .css file Node cannot read.
vi.mock("vuetify/components/VAlert", async () => {
  const {defineComponent, h} = await import("vue")
  return {VAlert: defineComponent((_, {slots}) => () => h("div", {class: "fallback"}, [slots.title?.(), slots.default?.()]))}
})
vi.mock("vuetify/components/VBtn", async () => {
  const {defineComponent, h} = await import("vue")
  return {VBtn: defineComponent((_, {slots}) => () => h("button", slots.default?.()))}
})

import AppErrorBoundary from "@/components/AppErrorBoundary.vue"
import {FormInvalidError} from "@/utils/FormInvalidError"

// A Save button wired the way eight modules wire it: @click="submit", with
// nothing catching the rejection.
const saveButton = (error: Error) => defineComponent({
  setup() {
    const submit = async () => {
      throw error
    }
    return () => h("button", {id: "save", onClick: submit}, "Save")
  },
})

const mountWith = (error: Error) => mount(AppErrorBoundary, {
  slots: {default: () => h(saveButton(error))},
})

describe("AppErrorBoundary", () => {
  beforeEach(() => captureException.mockClear())

  it("keeps the page when a Save rejects because a form rule failed", async () => {
    const wrapper = mountWith(new FormInvalidError())

    await wrapper.find("#save").trigger("click")
    await flushPromises()

    expect(wrapper.find("#save").exists()).toBe(true)
    expect(wrapper.find(".fallback").exists()).toBe(false)
    expect(captureException).not.toHaveBeenCalled()
  })

  it("still replaces the page and reports a real error", async () => {
    const wrapper = mountWith(new Error("boom"))

    await wrapper.find("#save").trigger("click")
    await flushPromises()

    expect(wrapper.find("#save").exists()).toBe(false)
    expect(wrapper.find(".fallback").text()).toContain("Something went wrong")
    expect(captureException).toHaveBeenCalledOnce()
  })
})
