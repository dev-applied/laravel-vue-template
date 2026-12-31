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
import FormAnswerText from "../components/FormAnswerText.vue"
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

  it("lets an email address break after its @ and nowhere else", () => {
    const wrapper = mount(FormResponseDialog, {props: {
      modelValue: true, showRemoved: false, fields: [{key: "email", label: "Email", type: "email" as const}],
      response: {
        ...response,
        user:    {id: 1, email: "sender@example.test"},
        answers: [{key: "email", label: "Email", type: "email" as const, value: "v2visitor@example.test", display: "v2visitor@example.test"}],
      },
    }})

    const whole = (selector: string) => wrapper.findAll(`${selector} .form-answer-text__whole`).map((part) => part.text())
    expect(wrapper.find("dd").text()).toBe("v2visitor@example.test")
    expect(whole("dd")).toEqual(["v2visitor@", "example.test"])
    expect(whole("p")).toEqual(["sender@", "example.test"])
  })
})

describe("FormAnswerText", () => {
  it.each([
    ["Jane", []],
    ["Write to jane@example.test, or call.", ["jane@", "example.test,"]],
    ["a@b.test and first-last@my-site.test", ["a@", "b.test", "first-last@", "my-site.test"]],
    ["Meet @ 5", []],
  ])("leaves %s as it reads and keeps %j together", (text, whole) => {
    const wrapper = mount(FormAnswerText, {props: {text}})

    expect(wrapper.element.textContent).toBe(text)
    expect(wrapper.findAll(".form-answer-text__whole").map((part) => part.text())).toEqual(whole)
  })
})
