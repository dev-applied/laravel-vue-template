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
// The Files components fetch for themselves. Only what they are given matters here.
vi.mock("@modules/Files/resources/ts/components/AppFileUpload.vue", () => ({__esModule: true, default: {
  name: "AppFileUpload", props: ["modelValue"], emits: ["update:modelValue"], template: "<div />",
}}))
vi.mock("@modules/Files/resources/ts/components/AppFileImage.vue", () => ({__esModule: true, default: {
  name: "AppFileImage", props: ["fileId"], template: "<img>",
}}))
vi.mock("@modules/Files/resources/ts/components/AppFileLink.vue", () => ({__esModule: true, default: {
  name: "AppFileLink", props: ["fileId"], template: "<a><slot /></a>",
}}))

import AppChecklistPanel from "@modules/Checklists/resources/ts/components/AppChecklistPanel.vue"

/** A photo is saved when its upload finishes, not with a later answer. */
const line = (over: Record<string, unknown> = {}) => ({
  id: 9, label: "Photograph the meter", help: null, status: "pending", note: null, file_id: null,
  requires_evidence: true, is_required: true, ...over,
})
const checklist = (item: unknown, status = "open") =>
  ({id: 4, name: "Site visit", status, signed_by: null, responses: [item]})

const http = {get: vi.fn(), post: vi.fn(), patch: vi.fn()}

async function mountPanel(canWrite: boolean, item = line(), status = "open") {
  http.get.mockImplementation(async (url: string) => url === "/checklists"
    ? {status: 200, data: {data: [checklist(item, status)], canWrite}}
    : {status: 200, data: {data: []}})

  const panel = mount(AppChecklistPanel, {
    props: {subjectType: "item", subjectId: 1},
    global: {mocks: {$http: http, $error: (code: number) => code > 204, $vuetify: {display: {xs: false}}}},
  })
  await flushPromises()

  return panel
}

type Panel = Awaited<ReturnType<typeof mountPanel>>

/** The photo field and the Files components load on demand, through import.meta.glob. */
const loaded = (panel: Panel, name: string) => vi.waitFor(() => panel.getComponent({name}), {timeout: 5000})

beforeEach(() => vi.clearAllMocks())

// Nothing to upload with or show unless the Files module is installed.
const filesInstalled = Object.keys(import.meta.glob("/modules/Files/module.json")).length > 0

describe.skipIf(!filesInstalled)("checklist photos", () => {
  it("saves the photo as soon as it is uploaded, and only the photo", async () => {
    const uploader = await loaded(await mountPanel(true), "AppFileUpload")
    http.patch.mockResolvedValue({status: 200, data: {data: checklist(line({file_id: 7})), outstanding: []}})

    uploader.vm.$emit("update:modelValue", 7)
    await flushPromises()

    expect(http.patch).toHaveBeenCalledExactlyOnceWith("/checklists/4/responses/9", {file_id: 7})
    expect(uploader.props("modelValue")).toBe(7)
  })

  it("goes back to the saved photo when the new one could not be saved", async () => {
    const uploader = await loaded(await mountPanel(true, line({file_id: 3})), "AppFileUpload")
    http.patch.mockResolvedValue({status: 422, data: {message: "That photo could not be found."}})

    uploader.vm.$emit("update:modelValue", 7)
    await flushPromises()

    expect(uploader.props("modelValue")).toBe(3)
  })

  it("shows the photo without an upload field to a reader and on a completed checklist", async () => {
    for (const [canWrite, status] of [[false, "open"], [true, "complete"]] as const) {
      const panel = await mountPanel(canWrite, line({file_id: 3}), status)

      expect((await loaded(panel, "AppFileImage")).props("fileId")).toBe(3)
      expect(panel.getComponent({name: "AppFileLink"}).props("fileId")).toBe(3)
      expect(panel.findComponent({name: "AppFileUpload"}).exists()).toBe(false)
    }
  })
})
