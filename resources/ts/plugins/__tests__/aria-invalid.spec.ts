// @vitest-environment jsdom
import {afterEach, describe, expect, it} from "vitest"
import {observeAriaInvalid} from "@/plugins/ariaInvalid"

// Microtask turn so the MutationObserver callback runs.
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

// Vuetify-shaped fields: v-input--error sits on the .v-input wrapper while the
// field shows an error, and Vuetify never sets aria-invalid itself.
const field = (id: string, tag = "input", error = false) => {
  const wrapper = document.createElement("div")
  wrapper.className = error ? "v-input v-input--error" : "v-input"
  const control = document.createElement(tag)
  control.id = id
  wrapper.appendChild(control)
  return wrapper
}

const aria = (id: string) => document.getElementById(id)?.getAttribute("aria-invalid") ?? null

let stop: () => void = () => {}
afterEach(() => {
  stop()
  document.body.innerHTML = ""
})

describe("observeAriaInvalid", () => {
  it("marks a field invalid while it shows an error and clears it after", async () => {
    const name = field("name")
    document.body.append(name, field("notes", "textarea"))
    stop = observeAriaInvalid(document.body)
    expect(aria("name")).toBeNull()

    name.classList.add("v-input--error")
    await flush()
    expect(aria("name")).toBe("true")
    expect(aria("notes")).toBeNull()

    name.classList.remove("v-input--error")
    await flush()
    expect(aria("name")).toBeNull()
  })

  it("marks a field that already shows an error when watching starts", () => {
    document.body.append(field("email", "input", true))
    stop = observeAriaInvalid(document.body)
    expect(aria("email")).toBe("true")
  })

  it("covers a field added later, such as one inside a dialog that opens", async () => {
    stop = observeAriaInvalid(document.body)
    const overlay = document.createElement("div")
    overlay.append(field("title", "input", true))
    document.body.append(overlay)
    await flush()
    expect(aria("title")).toBe("true")
  })

  it("covers an input replaced inside a wrapper that shows an error", async () => {
    const wrapper = field("old", "input", true)
    document.body.append(wrapper)
    stop = observeAriaInvalid(document.body)

    const replacement = document.createElement("input")
    replacement.id = "new"
    wrapper.replaceChildren(replacement)
    await flush()
    expect(aria("new")).toBe("true")
  })
})
