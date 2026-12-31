// @vitest-environment jsdom
import {beforeEach, describe, expect, it, vi} from "vitest"
import {flushPromises, mount} from "@vue/test-utils"

vi.mock("vuetify/components/VAlert", async () => (await import("./vuetify-stubs")).VAlert)
vi.mock("vuetify/components/VBtn", async () => (await import("./vuetify-stubs")).VBtn)
vi.mock("vuetify/components/VBtnToggle", async () => (await import("./vuetify-stubs")).VBtnToggle)
vi.mock("vuetify/components/VCard", async () => (await import("./vuetify-stubs")).VCard)
vi.mock("vuetify/components/VChip", async () => (await import("./vuetify-stubs")).VChip)
vi.mock("vuetify/components/VDivider", async () => (await import("./vuetify-stubs")).VDivider)
vi.mock("vuetify/components/VGrid", async () => (await import("./vuetify-stubs")).VGrid)
vi.mock("vuetify/components/VList", async () => (await import("./vuetify-stubs")).VList)
vi.mock("vuetify/components/VSelect", async () => (await import("./vuetify-stubs")).VSelect)

import AppChecklistPanel from "@modules/Checklists/resources/ts/components/AppChecklistPanel.vue"

/** What the panel offers, and what it sends when a line is answered. */
const line = (over: Record<string, unknown> = {}) => ({
  id: 9, label: "Tires", help: null, status: "pending", note: null, file_id: null,
  requires_evidence: false, is_required: true, ...over,
})
const checklist = (responses: unknown[], status = "open") =>
  ({id: 4, name: "Pre-delivery inspection", status, signed_by: null, responses})

const http = {get: vi.fn(), post: vi.fn(), patch: vi.fn()}
const error = vi.fn((status: number) => status > 204)

async function mountPanel(canWrite: boolean, responses = [line()], props: Record<string, unknown> = {}) {
  http.get.mockImplementation(async (url: string) => url === "/checklists"
    ? {status: 200, data: {data: [checklist(responses)], canWrite}}
    : {status: 200, data: {data: [{id: 1, name: "Site visit"}]}})

  const panel = mount(AppChecklistPanel, {
    props: {subjectType: "item", subjectId: 1, ...props},
    global: {mocks: {$http: http, $error: error, $vuetify: {display: {xs: false}}}},
    // isVisible() needs the element in the document.
    attachTo: document.body,
  })
  await flushPromises()

  return panel
}

type Panel = Awaited<ReturnType<typeof mountPanel>>
const button = (panel: Panel, text: string) => panel.findAll("button").find(b => b.text() === text)
const toggle = (panel: Panel) => panel.getComponent({name: "VBtnToggle"})

beforeEach(() => {
  vi.clearAllMocks()
  document.body.innerHTML = ""
})

describe("AppChecklistPanel", () => {
  it("offers the controls to somebody the server says may write", async () => {
    const panel = await mountPanel(true)

    expect(button(panel, "Start")).toBeDefined()
    expect(button(panel, "Complete")).toBeDefined()
    expect(button(panel, "Pass")!.isVisible()).toBe(true)
  })

  it("shows the answers without any controls to somebody who may only read", async () => {
    const panel = await mountPanel(false, [line({status: "fail"})])

    expect(button(panel, "Start")).toBeUndefined()
    expect(button(panel, "Complete")).toBeUndefined()
    expect(button(panel, "Pass")!.isVisible()).toBe(false)
    expect(panel.findAll("[data-v=VChip]").find(c => c.text() === "Fail")!.isVisible()).toBe(true)
    expect(http.get).not.toHaveBeenCalledWith("/checklist-templates")
  })

  it("stays read-only when the host page asks for it", async () => {
    const panel = await mountPanel(true, [line()], {readonly: true})

    expect(button(panel, "Start")).toBeUndefined()
    expect(button(panel, "Pass")!.isVisible()).toBe(false)
  })

  it("says so when the checklists cannot be loaded", async () => {
    http.get.mockResolvedValue({status: 403, data: {message: "This action is unauthorized."}})
    const panel = mount(AppChecklistPanel, {
      props: {subjectType: "item", subjectId: 1},
      global: {mocks: {$http: http, $error: error, $vuetify: {display: {xs: false}}}},
    })
    await flushPromises()

    expect(panel.text()).toContain("The checklists could not be loaded.")
    expect(panel.text()).not.toContain("No checklists have been started")
  })

  it("sends the answer alone, so a photo saved meanwhile survives", async () => {
    const panel = await mountPanel(true)
    http.patch.mockResolvedValue({
      status: 200, data: {data: checklist([line({status: "pass", file_id: 7})]), outstanding: []},
    })

    toggle(panel).vm.$emit("update:modelValue", "pass")
    await flushPromises()

    expect(http.patch).toHaveBeenCalledExactlyOnceWith("/checklists/4/responses/9", {status: "pass"})
    expect(toggle(panel).props("modelValue")).toBe("pass")
  })

  it("lists what is missing under its own checklist only", async () => {
    http.get.mockImplementation(async (url: string) => ({status: 200, data: url === "/checklists"
      ? {data: [checklist([line()]), {...checklist([line({id: 20})], "complete"), id: 5}], canWrite: true}
      : {data: []}}))
    const panel = mount(AppChecklistPanel, {
      props: {subjectType: "item", subjectId: 1},
      global: {mocks: {$http: http, $error: error, $vuetify: {display: {xs: false}}}},
    })
    await flushPromises()
    http.post.mockResolvedValue({status: 422, data: {outstanding: ["Tires has not been answered."]}})

    await button(panel, "Complete")!.trigger("click")
    await flushPromises()

    expect(panel.findAll("[data-v=VAlert]").map(a => a.text())).toEqual(["Tires has not been answered."])
  })

  it("does not show an answer the server refused", async () => {
    const panel = await mountPanel(true, [line({status: "fail"})])
    http.patch.mockResolvedValue({status: 403, data: {message: "This action is unauthorized."}})

    toggle(panel).vm.$emit("update:modelValue", "pass")
    await flushPromises()

    expect(error).toHaveBeenLastCalledWith(403, "This action is unauthorized.")
    expect(toggle(panel).props("modelValue")).toBe("fail")
  })
})
