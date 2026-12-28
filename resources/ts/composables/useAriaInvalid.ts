import {type MaybeRefOrGetter, onBeforeUnmount, onMounted, toValue} from "vue"

const FIELD_SELECTOR = 'input:not([type="hidden"]), textarea, select'

/**
 * Sets `aria-invalid="true"` on every field inside `root` that shows an error,
 * and removes it once the error clears.
 *
 * Vuetify 4.0.7 links an error message to its input with `aria-describedby`,
 * but sets no `aria-invalid` on text fields, selects, or textareas. Without it
 * a screen reader reads the message text and nothing else marks the field as
 * wrong. Vuetify puts `v-input--error` on a field's wrapper exactly while it
 * shows an error, so this follows that class.
 *
 * `root` is an element, or a component instance whose `$el` is one.
 */
export default function useAriaInvalid(root: MaybeRefOrGetter<Element | {$el?: unknown} | null | undefined>) {
  let observer: MutationObserver | null = null

  const element = (): Element | null => {
    const value = toValue(root)
    if (value instanceof Element) {
      return value
    }
    const el = (value as {$el?: unknown} | null | undefined)?.$el
    return el instanceof Element ? el : null
  }

  const sync = () => {
    const el = element()
    if (!el) {
      return
    }
    el.querySelectorAll<HTMLElement>(FIELD_SELECTOR).forEach((field) => {
      if (field.closest('.v-input')?.classList.contains('v-input--error')) {
        field.setAttribute('aria-invalid', 'true')
      } else if (field.getAttribute('aria-invalid') === 'true') {
        field.removeAttribute('aria-invalid')
      }
    })
  }

  onMounted(() => {
    const el = element()
    if (!el || typeof MutationObserver === 'undefined') {
      return
    }
    sync()
    // Watches class changes only. Setting aria-invalid does not trigger it.
    observer = new MutationObserver(sync)
    observer.observe(el, {subtree: true, childList: true, attributes: true, attributeFilter: ['class']})
  })

  onBeforeUnmount(() => {
    observer?.disconnect()
    observer = null
  })

  return {sync}
}
