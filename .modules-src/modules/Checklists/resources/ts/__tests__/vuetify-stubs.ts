import {h, type VNode} from "vue"

/**
 * Plain elements for the Vuetify components the checklist panel uses. Node
 * cannot load the real ones, which import CSS.
 */
type Slots = Record<string, (() => VNode[]) | undefined>

const box = (tag: string, props: string[] = [], emits: string[] = []) => (name: string) => ({
  name, props, emits,
  setup: (_: unknown, {slots}: {slots: Slots}) => () => h(tag, {"data-v": name}, slots.default?.()),
})

const make = (kind: (name: string) => object, ...names: string[]) =>
  Object.fromEntries(names.map(name => [name, kind(name)]))

export const VAlert = make(box("div"), "VAlert")
export const VBtn = make(box("button"), "VBtn")
export const VBtnToggle = make(box("div", ["modelValue"], ["update:modelValue"]), "VBtnToggle")
export const VCard = make(box("div"), "VCard", "VCardTitle", "VCardText")
export const VChip = make(box("span"), "VChip")
export const VDivider = make(box("hr"), "VDivider")
export const VGrid = make(box("div"), "VSpacer")
export const VList = make(box("div"), "VList", "VListItem", "VListItemTitle", "VListItemSubtitle")
export const VSelect = make(box("select", ["items", "modelValue"], ["update:modelValue"]), "VSelect")
