// @vitest-environment jsdom
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest"
import {flushPromises, mount} from "@vue/test-utils"

// vi.hoisted, because vi.mock runs before any other line of this file.
const http = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}))
const addError = vi.hoisted(() => vi.fn())
const upload = vi.hoisted(() => vi.fn())
// The real $error, down to the message bar it fills, so an empty bar shows here.
vi.mock("@/stores/message.ts", () => ({useMessageStore: () => ({addError})}))
vi.mock("@/plugins/axios", () => ({$http: http}))
vi.mock("@/plugins/authToken", () => ({getAuthToken: () => "token"}))
vi.mock("@modules/Files/resources/ts/composables/useFileUpload", () => ({default: () => upload}))

// Node cannot load the real components, which import CSS.
const stub = vi.hoisted(() => async (tag: string, own: string[] = []) => {
  const {h} = await import("vue")
  return {
    props: own,
    setup: (props: Record<string, any>, {slots}: any) =>
      () => h(tag, {"data-src": props.src}, [props.messages, slots.default?.(), slots.placeholder?.()]),
  }
})
vi.mock("vuetify/components", () => ({VForm: {}}))
vi.mock("vuetify/components/VBottomSheet", async () => ({VBottomSheet: await stub("div")}))
vi.mock("vuetify/components/VCard", async () => ({VCard: await stub("div"), VCardTitle: await stub("div"), VCardText: await stub("div")}))
vi.mock("vuetify/components/VList", async () => ({
  VList: await stub("ul"),
  VListItem: await stub("li"),
  VListItemTitle: await stub("div"),
  VListItemSubtitle: await stub("div"),
}))
vi.mock("vuetify/components/VBtn", async () => ({VBtn: await stub("button")}))
vi.mock("vuetify/components/VGrid", async () => ({VRow: await stub("div"), VCol: await stub("div"), VSpacer: await stub("div")}))
vi.mock("vuetify/components/VIcon", async () => ({VIcon: await stub("i")}))
vi.mock("vuetify/components/VImg", async () => ({VImg: await stub("figure", ["src"])}))
vi.mock("vuetify/components/VMessages", async () => ({VMessages: await stub("div", ["messages"])}))
vi.mock("vuetify/components/VProgressLinear", async () => ({VProgressLinear: await stub("div")}))
vi.mock("vuetify/directives/tooltip", () => ({Tooltip: {}, default: {}}))
vi.mock("vuetify/directives", () => ({Tooltip: {}}))
vi.mock("@modules/Files/resources/ts/components/AppLightBoxImage.vue", async () => ({default: await stub("figure")}))

import AppFileDropzone from "@modules/Files/resources/ts/components/AppFileDropzone.vue"
import AppFileUpload from "@modules/Files/resources/ts/components/AppFileUpload.vue"
import AppFileUploadBtn from "@modules/Files/resources/ts/components/AppFileUploadBtn.vue"

const CANNOT_OPEN = "A file is attached that you cannot open."
const stored = (id: number, extra = {}) => ({id, name: `file-${id}.pdf`, type: "application/pdf", size: 14, processed: true, ...extra})

/** Answers the browser's file picker, which the fields open by clicking a hidden input. */
const pickFile = (file: File) =>
  vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(function (this: HTMLInputElement) {
    Object.defineProperty(this, "files", {configurable: true, value: [file]})
    this.dispatchEvent(new Event("change"))
  })

/** File 9 belongs to somebody else. Every other id is this user's own. */
beforeEach(() => {
  http.get.mockReset().mockImplementation(async (path: string) => {
    const id = Number(path.split("/")[3])
    if (id === 9) {
      throw {status: 404, data: {message: "That record could not be found."}}
    }
    return path.startsWith("/files/meta/")
      ? {status: 200, data: {file: stored(id)}}
      : {status: 200, data: {url: `https://app.test${path}`, expires_in: 1800}}
  })
  addError.mockReset()
  upload.mockReset()
  vi.stubGlobal("URL", Object.assign(URL, {createObjectURL: () => "blob:preview"}))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("AppFileUpload", () => {
  const field = async (modelValue?: number) => {
    const wrapper = mount(AppFileUpload, {props: {modelValue, accept: "application/pdf", buttonTitle: "Contract"}})
    await flushPromises()
    return wrapper
  }

  it("shows the attached file and its size", async () => {
    const wrapper = await field(5)
    expect(wrapper.text()).toContain("File: file-5.pdf (14 KB)")
    expect(wrapper.text()).toContain("Change Contract")
    expect(wrapper.text()).not.toContain(CANNOT_OPEN)
  })

  it("says a file is attached when this user may not open it", async () => {
    const wrapper = await field(9)
    expect(wrapper.text()).toContain(CANNOT_OPEN)
    // An empty field would invite an upload over a file nobody mentioned.
    expect(wrapper.text()).toContain("Change Contract")
    expect(addError).not.toHaveBeenCalled()

    // And it goes away with the file.
    await wrapper.setProps({modelValue: 5})
    await flushPromises()
    expect(wrapper.text()).not.toContain(CANNOT_OPEN)
    expect(wrapper.text()).toContain("file-5.pdf")

    await wrapper.setProps({modelValue: undefined})
    await flushPromises()
    expect(wrapper.text()).toContain("Upload Contract")
    expect(wrapper.text()).not.toContain("File:")
  })

  it("never raises an empty error bar", async () => {
    http.get.mockRejectedValue({status: 500, data: {message: ""}})
    const wrapper = await field(5)
    expect(addError).toHaveBeenCalledWith("The attached file could not be loaded.")
    expect(wrapper.text()).toContain("The attached file could not be loaded.")
  })

  it("asks nothing about a file it has just uploaded", async () => {
    const wrapper = await field()
    const pick = pickFile(new File(["bytes"], "new.pdf"))

    http.post.mockRejectedValueOnce({status: 500, data: {message: ""}})
    await wrapper.find("button").trigger("click")
    await flushPromises()
    expect(addError).toHaveBeenCalledWith("The file could not be uploaded.")

    // The rule may let only its uploader see it, or nobody until the form is saved.
    http.post.mockResolvedValueOnce({status: 200, data: {file: stored(9)}})
    await wrapper.find("button").trigger("click")
    await flushPromises()
    expect(wrapper.text()).toContain("File: file-9.pdf (14 KB)")
    expect(wrapper.text()).not.toContain(CANNOT_OPEN)
    pick.mockRestore()
  })
})

describe("AppFileDropzone", () => {
  const dropzone = async (modelValue: number[] | number | null, multiple = true) => {
    const wrapper = mount(AppFileDropzone, {
      props: {
        modelValue,
        multiple,
        accept: ["application/pdf"],
        "onUpdate:modelValue": (value: any) => wrapper.setProps({modelValue: value}),
      },
      global: {stubs: {VBtnPrimary: true}},
    })
    await flushPromises()
    return wrapper
  }
  const drop = async (wrapper: Awaited<ReturnType<typeof dropzone>>, name = "new.pdf") => {
    await wrapper.find(".dropzone__wrapper").trigger("drop", {
      dataTransfer: {files: [new File(["bytes"], name, {type: "application/pdf"})]},
    })
    await flushPromises()
  }
  const linksAsked = () => http.get.mock.calls.map(([path]) => path).filter((path) => path.startsWith("/files/link/"))

  it("asks for a link only once the file is stored", async () => {
    let finish = (_file: object) => {}
    upload.mockReturnValue(new Promise((resolve) => finish = resolve))
    const wrapper = await dropzone(null)
    await drop(wrapper)
    expect(wrapper.findAll(".preview")).toHaveLength(1)
    expect(wrapper.find(".file-actions").exists()).toBe(false)
    expect(linksAsked()).toEqual([])

    finish(stored(12))
    await flushPromises()
    expect(wrapper.find(".file-actions").exists()).toBe(true)
    expect(linksAsked()).toEqual(["/files/link/12/original"])
    expect(wrapper.text()).toContain("14 KB")
  })

  it("does not take a stored file for a row that is still uploading", async () => {
    // Rows used a random positive id until the upload finished, and rows are
    // matched to files by id.
    vi.spyOn(Math, "random").mockReturnValue(0.5)
    vi.spyOn(Date, "now").mockReturnValue(20)
    upload.mockReturnValue(new Promise(() => {}))
    const wrapper = await dropzone(null)
    await drop(wrapper)

    // 5 is the id that produced: floor(0.5 * floor(0.5 * 20)).
    await wrapper.setProps({modelValue: [5]})
    await flushPromises()
    expect(wrapper.text()).toContain("file-5.pdf")
    vi.restoreAllMocks()
  })

  it("keeps a file this user may not open, and says so", async () => {
    const wrapper = await dropzone([5, 9, 6])
    expect(wrapper.findAll(".preview")).toHaveLength(3)
    expect(wrapper.text()).toContain(CANNOT_OPEN)
    expect(wrapper.text()).toContain("file-5.pdf")
    expect(wrapper.text()).toContain("file-6.pdf")
    expect(linksAsked()).not.toContain("/files/link/9/original")

    // Saving another change must not detach a file the user never saw.
    upload.mockResolvedValue(stored(12))
    await drop(wrapper)
    expect(wrapper.props("modelValue")).toEqual([5, 9, 6, 12])
  })

  it("never shows an empty error line", async () => {
    http.get.mockRejectedValue({status: 500, data: {message: ""}})
    const wrapper = await dropzone(5, false)
    expect(wrapper.text()).toContain("The attached file could not be loaded.")
  })
})

describe.each([
  ["one file at a time", false],
  ["several files", true],
])("AppFileUploadBtn, %s", (_, multiple) => {
  const choose = async (bytes: number, props = {}) => {
    const wrapper = mount(AppFileUploadBtn, {props: {multiple, ...props}, global: {stubs: {VBtnPrimary: true}}})
    const pick = pickFile(new File([new Uint8Array(bytes)], "scan.pdf", {type: "application/pdf"}))
    await wrapper.find("v-btn-primary-stub").trigger("click")
    pick.mockRestore()
    // Read before the upload settles, which takes the row away again.
    return wrapper
  }

  it("refuses a file over the default limit, and says what the limit is", async () => {
    const wrapper = await choose(11_000_000)
    await flushPromises()
    expect(upload).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain("scan.pdf")
    expect(wrapper.text()).toContain("11 MB")
    expect(wrapper.text()).toContain("File scan.pdf size must be less than 10 MB")
  })

  it("uploads a file under it", async () => {
    upload.mockResolvedValue(stored(12))
    const wrapper = await choose(9_000_000)
    expect(upload).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).not.toContain("must be less than")
  })

  it("counts its own limit in bytes too", async () => {
    await choose(3_000, {maxSize: 2_000})
    expect(upload).not.toHaveBeenCalled()
  })
})
