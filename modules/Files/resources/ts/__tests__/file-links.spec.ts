// @vitest-environment jsdom
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest"
import {flushPromises, mount} from "@vue/test-utils"

// vi.hoisted, because vi.mock runs before any other line of this file.
const http = vi.hoisted(() => ({get: vi.fn(), download: vi.fn()}))
const session = vi.hoisted(() => ({token: "first-user" as string | null}))
const error = vi.hoisted(() => vi.fn())
vi.mock("@/plugins/axios", () => ({$http: http}))
vi.mock("@/plugins/authToken", () => ({getAuthToken: () => session.token}))
vi.mock("@/plugins/errorHandler", () => ({$error: error}))

// Node cannot load the real components, which import CSS. This v-img shows its
// src and lets a test fire load and error.
vi.mock("vuetify/components/VImg", async () => {
  const {h} = await import("vue")
  return {VImg: {
    name: "VImg",
    props: ["src"],
    emits: ["load", "error"],
    setup: (props: {src?: string}, {slots}: any) =>
      () => h("div", {class: "img", "data-src": props.src}, [slots.default?.(), slots.placeholder?.()]),
  }}
})
vi.mock("vuetify/components/VIcon", async () => {
  const {h} = await import("vue")
  return {VIcon: {name: "VIcon", setup: (_: unknown, {slots}: any) => () => h("i", slots.default?.())}}
})
vi.mock("vuetify/components/VBtn", async () => {
  const {h} = await import("vue")
  // Like the real one: an <a> once it has an href, and `icon` only shows when
  // no default slot was passed.
  return {VBtn: {
    name: "VBtn",
    props: ["href", "icon"],
    setup: (props: {href?: string, icon?: string}, {slots}: any) =>
      () => h(props.href ? "a" : "button", {href: props.href}, slots.default ? slots.default() : props.icon),
  }}
})

import AppFileImage from "@modules/Files/resources/ts/components/AppFileImage.vue"
import AppFileLink from "@modules/Files/resources/ts/components/AppFileLink.vue"
import {downloadFile, fileLink, openFile} from "@modules/Files/resources/ts/file"

const MINUTE = 60_000
let issued = 0

beforeEach(() => {
  vi.useFakeTimers()
  issued = 0
  // A new sign-in per test, which is also what empties the link cache.
  session.token = `user-${Math.random()}`
  http.get.mockReset().mockImplementation(async (path: string) => ({
    data: {url: `https://app.test${path}?signature=${++issued}`, expires_in: 1800},
  }))
  http.download.mockReset()
  error.mockReset()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("fileLink", () => {
  it("asks the server once per file and size, even when asked twice at the same moment", async () => {
    const [first, second] = await Promise.all([fileLink(5), fileLink(5)])
    expect(first).toBe(second)
    expect(await fileLink(5)).toBe(first)
    expect(http.get).toHaveBeenCalledTimes(1)
    expect(http.get).toHaveBeenCalledWith("/files/link/5/thumbnail")

    await fileLink(5, "large")
    await fileLink(6)
    expect(http.get).toHaveBeenCalledTimes(3)
  })

  it("replaces a link before it runs out", async () => {
    const first = await fileLink(5)

    vi.advanceTimersByTime(26 * MINUTE)
    expect(await fileLink(5)).toBe(first)

    vi.advanceTimersByTime(2 * MINUTE)
    expect(await fileLink(5)).not.toBe(first)
  })

  it("does not hand one user's link to the next person who signs in", async () => {
    const first = await fileLink(5)
    session.token = "somebody-else"
    expect(await fileLink(5)).not.toBe(first)
  })

  it("asks again after a refusal instead of remembering it", async () => {
    http.get.mockRejectedValueOnce({status: 500, data: {message: "Network Error"}})
    await expect(fileLink(5)).rejects.toMatchObject({status: 500})
    await expect(fileLink(5)).resolves.toContain("/files/link/5/")
  })
})

describe("downloadFile", () => {
  it("uses the authenticated route, with nothing secret in the address", () => {
    downloadFile(5, "medium")
    expect(http.download).toHaveBeenCalledWith("/files/download/5/medium")
  })

  it("saves the file that was uploaded, not its thumbnail, unless told otherwise", () => {
    downloadFile(5)
    expect(http.download).toHaveBeenCalledWith("/files/download/5/original")
  })
})

describe("AppFileImage", () => {
  const src = (image: ReturnType<typeof mount>) => image.find(".img").attributes("data-src")
  const failedIcon = (image: ReturnType<typeof mount>) => image.find("[aria-label='This image could not be loaded']")

  it("loads a signed link and follows a changed file id", async () => {
    const image = mount(AppFileImage, {props: {fileId: 5}})
    await flushPromises()
    expect(src(image)).toContain("/files/link/5/thumbnail")

    await image.setProps({fileId: 6, imageSize: "large"})
    await flushPromises()
    expect(src(image)).toContain("/files/link/6/large")
  })

  it("gets a new link when the picture fails to load, every time one runs out", async () => {
    const image = mount(AppFileImage, {props: {fileId: 5}})
    await flushPromises()

    for (let expiry = 0; expiry < 3; expiry++) {
      const before = src(image)
      image.findComponent({name: "VImg"}).vm.$emit("error")
      await flushPromises()
      expect(src(image)).not.toBe(before)
      expect(failedIcon(image).exists()).toBe(false)
      image.findComponent({name: "VImg"}).vm.$emit("load")
    }
  })

  it("stops after one new link when the file itself is broken, and says so", async () => {
    const image = mount(AppFileImage, {props: {fileId: 5}})
    await flushPromises()

    image.findComponent({name: "VImg"}).vm.$emit("error")
    await flushPromises()
    image.findComponent({name: "VImg"}).vm.$emit("error")
    await flushPromises()

    expect(http.get).toHaveBeenCalledTimes(2)
    expect(failedIcon(image).exists()).toBe(true)
  })

  it("tries again even when the new link is the same as the old one", async () => {
    // Two links issued within one second are identical, and v-img only loads
    // again when its src changes.
    http.get.mockResolvedValue({data: {url: "https://app.test/signed/5?signature=same", expires_in: 1800}})
    const image = mount(AppFileImage, {props: {fileId: 5}})
    await flushPromises()
    const first = src(image)!

    image.findComponent({name: "VImg"}).vm.$emit("error")
    await flushPromises()
    expect(http.get).toHaveBeenCalledTimes(2)
    expect(src(image)).not.toBe(first)
    // Still the address the server signed: what follows # is never sent.
    expect(src(image)!.split("#")[0]).toBe(first)
    expect(failedIcon(image).exists()).toBe(false)

    image.findComponent({name: "VImg"}).vm.$emit("error")
    await flushPromises()
    expect(failedIcon(image).exists()).toBe(true)
  })

  it("shows a broken picture, not an endless spinner, when no link is issued", async () => {
    http.get.mockRejectedValue({status: 404, data: {message: "Not Found"}})
    const image = mount(AppFileImage, {props: {fileId: 5}, slots: {placeholder: "spinner"}})
    expect(image.text()).toBe("spinner")

    await flushPromises()
    expect(failedIcon(image).exists()).toBe(true)
    expect(image.text()).not.toContain("spinner")
    // In place, not a toast: a list of refused pictures would raise one each.
    expect(error).not.toHaveBeenCalled()
  })
})

describe("AppFileLink", () => {
  const click = () => new MouseEvent("click", {bubbles: true, cancelable: true})

  it("is a plain link the browser follows while its address is good", async () => {
    const link = mount(AppFileLink, {props: {fileId: 5}, slots: {default: "contract.pdf"}})
    await flushPromises()
    expect(link.element.tagName).toBe("A")
    expect(link.text()).toBe("contract.pdf")
    expect(link.attributes("href")).toContain("/files/link/5/original")

    const event = click()
    link.element.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
    link.unmount()
  })

  it("can be a button, and keeps the button's icon", async () => {
    const link = mount(AppFileLink, {props: {fileId: 5, button: true}, attrs: {icon: "open_in_new"}})
    await flushPromises()
    expect(link.text()).toBe("open_in_new")
    expect(link.attributes("href")).toContain("/files/link/5/original")
    link.unmount()
  })

  it("swaps in a new address on a page left open past the expiry", async () => {
    const link = mount(AppFileLink, {props: {fileId: 5}})
    await flushPromises()
    const before = link.attributes("href")

    await vi.advanceTimersByTimeAsync(31 * MINUTE)
    expect(link.attributes("href")).not.toBe(before)
    link.unmount()
  })

  /** What a page left open does: the 30 second checks, and coming back to the tab. */
  async function leaveOpen(minutes: number) {
    for (let minute = 0; minute < minutes; minute++) {
      await vi.advanceTimersByTimeAsync(MINUTE)
      document.dispatchEvent(new Event("visibilitychange"))
      await flushPromises()
    }
  }

  it("asks once for a file this user may not open, however long the page stays open", async () => {
    http.get.mockRejectedValue({status: 404, data: {message: "That record could not be found."}})
    const link = mount(AppFileLink, {props: {fileId: 5}})
    await flushPromises()
    await leaveOpen(40)
    expect(http.get).toHaveBeenCalledTimes(1)

    // A click still asks, once, and says why nothing opened.
    link.element.dispatchEvent(click())
    await flushPromises()
    expect(http.get).toHaveBeenCalledTimes(2)
    expect(error).toHaveBeenCalledWith(404, "That record could not be found.", undefined)

    // Another file is another question.
    http.get.mockResolvedValue({data: {url: "https://app.test/signed/6", expires_in: 1800}})
    await link.setProps({fileId: 6})
    await flushPromises()
    expect(link.attributes("href")).toBe("https://app.test/signed/6")
    link.unmount()
  })

  it("keeps trying while the server cannot be reached", async () => {
    http.get.mockRejectedValueOnce({status: 500, data: {message: "Network Error"}})
    const link = mount(AppFileLink, {props: {fileId: 5}})
    await flushPromises()
    expect(link.attributes("href")).toBeUndefined()

    await leaveOpen(1)
    expect(link.attributes("href")).toContain("/files/link/5/original")
    link.unmount()
  })

  it("opens a new address when clicked on a stale one", async () => {
    const link = mount(AppFileLink, {props: {fileId: 5}})
    await flushPromises()
    const before = link.attributes("href")

    // A laptop waking up: the clock moved and no timer has run yet.
    vi.setSystemTime(Date.now() + 60 * MINUTE)
    const open = vi.fn((_url: string) => ({opener: {}}))
    vi.stubGlobal("open", open)

    const event = click()
    link.element.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    await flushPromises()

    // One tab, opened on the file: never an empty one that waits for it.
    expect(open).toHaveBeenCalledTimes(1)
    const opened = open.mock.calls[0][0]
    expect(opened).toContain("/files/link/5/original")
    expect(opened).not.toBe(before)
    expect(link.attributes("href")).toBe(opened)
    link.unmount()
  })
})

describe("openFile", () => {
  it("reports a refusal and opens nothing", async () => {
    http.get.mockRejectedValue({status: 404, data: {message: "Not Found"}})
    const open = vi.fn()
    vi.stubGlobal("open", open)

    await openFile(5)

    expect(open).not.toHaveBeenCalled()
    expect(error).toHaveBeenCalledWith(404, "Not Found", undefined)
  })

  it("never raises an empty message", async () => {
    http.get.mockRejectedValue({status: 404, data: {message: ""}})
    await openFile(5)
    expect(error).toHaveBeenCalledWith(404, "The file could not be opened.", undefined)
  })

  it("says so when the browser blocks the tab, and the next click needs no request", async () => {
    const open = vi.fn((): {opener: unknown} | null => null)
    vi.stubGlobal("open", open)
    await openFile(5)
    expect(error).toHaveBeenCalledWith(500, "Your browser blocked the new tab. Click again to open the file.")

    const tab = {opener: {}}
    open.mockReturnValue(tab)
    await openFile(5)
    expect(http.get).toHaveBeenCalledTimes(1)
    // The file's page gets no handle on this one.
    expect(tab.opener).toBeNull()
  })
})
