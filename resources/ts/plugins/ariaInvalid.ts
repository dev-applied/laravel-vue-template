import {type App} from "vue"

const FIELD_SELECTOR = 'input:not([type="hidden"]), textarea, select'

/**
 * Sets `aria-invalid="true"` on a Vuetify field while it shows an error, and
 * removes it once the error clears.
 *
 * Vuetify 4.0.7 links an error message to its input with `aria-describedby`,
 * but sets no `aria-invalid` on text fields, selects, or textareas. Without it
 * a screen reader reads the message text and nothing else marks the field as
 * wrong. Vuetify puts `v-input--error` on a field's `.v-input` wrapper exactly
 * while the field shows an error, so this follows that class.
 *
 * Installed once for the whole app rather than inside AppServerValidationForm,
 * so a plain v-form (login, set password, booking, FormBuilder) is covered too,
 * and no module has to import a kernel file an older kernel would not have.
 */
const syncWrapper = (wrapper: Element) => {
  const invalid = wrapper.classList.contains("v-input--error")
  wrapper.querySelectorAll<HTMLElement>(FIELD_SELECTOR).forEach((field) => {
    // A nested field belongs to its own wrapper.
    if (field.closest(".v-input") !== wrapper) {
      return
    }
    if (invalid) {
      field.setAttribute("aria-invalid", "true")
    } else if (field.getAttribute("aria-invalid") === "true") {
      field.removeAttribute("aria-invalid")
    }
  })
}

const syncTree = (node: Element) => {
  if (node.matches(".v-input")) {
    syncWrapper(node)
  }
  node.querySelectorAll(".v-input").forEach(syncWrapper)
  // An input added inside an existing wrapper.
  const wrapper = node.parentElement?.closest(".v-input")
  if (wrapper) {
    syncWrapper(wrapper)
  }
}

/** Starts watching `root`. Returns a function that stops it. */
export function observeAriaInvalid(root: Element): () => void {
  if (typeof MutationObserver === "undefined") {
    return () => {}
  }

  syncTree(root)

  // Only class changes and added nodes, and only the wrappers they touch, so a
  // busy page does not rescan every field. Setting aria-invalid is an attribute
  // other than class, so it does not trigger the observer again.
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "attributes") {
        const target = record.target as Element
        if (target.classList?.contains("v-input")) {
          syncWrapper(target)
        }
        continue
      }
      record.addedNodes.forEach((node) => {
        if (node instanceof Element) {
          syncTree(node)
        }
      })
    }
  })
  observer.observe(root, {subtree: true, childList: true, attributes: true, attributeFilter: ["class"]})

  return () => observer.disconnect()
}

export default {
  // Watches document.body, not the app root: dialogs and menus render into
  // Vuetify's overlay container, which sits outside #app.
  install(_app: App) {
    if (typeof document !== "undefined" && document.body) {
      observeAriaInvalid(document.body)
    }
  },
}
