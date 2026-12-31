// @vitest-environment jsdom
/* eslint-disable vue/one-component-per-file */
import {describe, expect, it, vi} from "vitest"
import {mount} from "@vue/test-utils"

vi.mock("@/components/AppDialog.vue", async () => {
  const {defineComponent, h} = await import("vue")
  return {default: defineComponent({emits: ["after-enter"], setup: (_, {slots}) => () => h("div", slots.body?.())})}
})
vi.mock("vuetify/components/VCard", async () => {
  const {defineComponent, h} = await import("vue")
  return {VCardText: defineComponent({setup: (_, {slots}) => () => h("div", slots.default?.())})}
})

import AppDialog from "@/components/AppDialog.vue"
import FormResponseDialog from "../components/FormResponseDialog.vue"
import type {FormResponse} from "../utils/formResponses"

const response: FormResponse = {
  id: 1, user: null, createdAt: "2027-01-15T20:00:00+00:00",
  answers: [
    {key: "age", label: "Age", type: "number", value: 42, display: "42"},
    {key: "full_name", label: "Full name", type: "text", value: "Jane", display: "Jane"},
  ],
}
const draw = (keys: string[], showRemoved = false) => mount(FormResponseDialog, {props: {
  modelValue: true, response, showRemoved, fields: keys.map((key) => ({key, label: key, type: "text" as const})),
}})

describe("FormResponseDialog", () => {
  it("puts answers to removed fields last, under a heading that says so", () => {
    expect(draw(["full_name"]).text()).toMatch(/Full name\s*Jane\s*Fields since removed from the form\s*Age\s*42$/)
  })

  it("has no such heading when the form still asks everything", () => {
    expect(draw(["full_name", "age"]).text()).not.toContain("removed")
  })

  it("starts at them when it was opened to show them", async () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll

    draw(["full_name"]).findComponent(AppDialog).vm.$emit("after-enter")
    expect(scroll).not.toHaveBeenCalled()

    draw(["full_name"], true).findComponent(AppDialog).vm.$emit("after-enter")
    expect(scroll).toHaveBeenCalledOnce()
  })
})
