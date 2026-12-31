// @vitest-environment jsdom
/* eslint-disable vue/one-component-per-file */
import {beforeEach, describe, expect, it, vi} from "vitest"
import {flushPromises, mount} from "@vue/test-utils"

const {box, button, messages, rows} = vi.hoisted(() => ({
  box: (name: string) => async () => {
    const {defineComponent, h} = await import("vue")
    return {[name]: defineComponent({name, setup: (_, {slots}) => () => h("div", {"data-is": name}, slots.default?.())})}
  },
  button: async () => {
    const {defineComponent, h} = await import("vue")
    return {VBtn: defineComponent({setup: (_, {slots}) => () => h("button", slots.default?.())})}
  },
  messages: {addSuccess: vi.fn()},
  rows: [] as object[],
}))
vi.mock("vuetify/components/VBtn", button)
vi.mock("vuetify/components/VCard", box("VCard"))
vi.mock("vuetify/components/VGrid", box("VContainer"))
vi.mock("vuetify/components/VProgressCircular", box("VProgressCircular"))
vi.mock("@/stores/message", () => ({useMessageStore: () => messages}))
const plain = vi.hoisted(() => async () => {
  const {defineComponent, h} = await import("vue")
  return {default: defineComponent({setup: (_, {slots}) => () => h("div", slots.actions?.())})}
})
vi.mock("@/components/AppPageHeader.vue", plain)
vi.mock("@/components/AppEmptyState.vue", plain)
vi.mock("@/components/AppStatusBadge.vue", plain)
vi.mock("@/components/AppTimeAgo.vue", plain)
vi.mock("@/components/AppPaginationTable.vue", async () => {
  const {defineComponent, h} = await import("vue")
  return {default: defineComponent({
    setup: (_, {slots, expose}) => {
      expose({reload: vi.fn()})
      return () => h("table", rows.map((item) => slots["item.actions"]?.({item})))
    },
  })}
})

import FormsPage from "../pages/FormsPage.vue"

const intake = {id: 1, name: "Intake", slug: "intake", is_published: false, is_public: true, closes_at: null, submissions_count: 0}
const http = {get: vi.fn(), put: vi.fn(), delete: vi.fn()}

function open() {
  return mount(FormsPage, {global: {mocks: {
    $http: http, $error: (status: number) => status > 204, $confirm: async () => true, $routeTo: () => "/", ROUTES: {},
  }}})
}

async function click(label: string) {
  const wrapper = open()
  await flushPromises()
  await wrapper.find(`[aria-label="${label}"]`).trigger("click")
  await flushPromises()
}

describe("FormsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    rows.splice(0, rows.length, {...intake})
    http.get.mockResolvedValue({status: 200, data: {}})
  })

  it("shows that it is working until the permission check answers", async () => {
    let answer: (value: object) => void = () => {}
    http.get.mockReturnValue(new Promise((resolve) => {
      answer = resolve
    }))
    const wrapper = open()
    expect(wrapper.find("[data-is=VProgressCircular]").exists()).toBe(true)

    answer({status: 200, data: {}})
    await flushPromises()
    expect(wrapper.find("[data-is=VProgressCircular]").exists()).toBe(false)
    expect(wrapper.find("table").exists()).toBe(true)
  })

  it.each([[false, "Publish"], [true, "Unpublish"]])("says in words what the publish button does (published: %s)", async (published, word) => {
    rows.splice(0, 1, {...intake, is_published: published})
    const wrapper = open()
    await flushPromises()

    expect(wrapper.find(`[aria-label="${word} Intake"]`).text()).toBe(word)
  })

  it.each([
    [{is_published: true}, "“Intake” is published. Anyone with the link can open it."],
    [{is_published: true, is_public: false}, "“Intake” is published. People who are signed in can open it."],
    [{is_published: true, closes_at: "2020-01-01T00:00:00Z"}, "“Intake” is published, but its closing date has passed, so nobody can open it."],
    [{is_published: false}, "“Intake” is unpublished. Nobody can open it."],
  ])("confirms a change that left the form as %o", async (after, message) => {
    http.put.mockResolvedValue({status: 200, data: {...intake, ...after}})
    await click("Publish Intake")

    expect(messages.addSuccess).toHaveBeenCalledExactlyOnceWith(message)
  })

  it("confirms a delete, and says nothing went right when it did not", async () => {
    http.delete.mockResolvedValue({status: 200, data: {}})
    await click("Delete Intake")
    expect(messages.addSuccess).toHaveBeenCalledExactlyOnceWith("“Intake” was deleted.")

    messages.addSuccess.mockClear()
    http.delete.mockRejectedValue({status: 500, data: {}})
    await click("Delete Intake")
    expect(messages.addSuccess).not.toHaveBeenCalled()
  })
})
