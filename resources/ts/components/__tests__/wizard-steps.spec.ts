// @vitest-environment jsdom
import {describe, expect, it, vi} from "vitest"
import {mount} from "@vue/test-utils"

// Stand-ins for the Vuetify pieces the auto-import pulls in (the real ones load
// .css files Node cannot read). The stepper stub records the props it gets, so
// the test can see whether Vuetify would draw its own buttons.
// vi.hoisted: vi.mock factories run before the file's own top-level code.
const {stepperProps} = vi.hoisted(() => ({stepperProps: [] as Record<string, unknown>[]}))
vi.mock("vuetify/components/VStepper", async () => {
  const {defineComponent, h} = await import("vue")
  return {
    VStepper: defineComponent({
      props: {items: {type: Array, default: () => []}, hideActions: Boolean, modelValue: {type: Number, default: 1}, altLabels: Boolean, flat: Boolean, mobileBreakpoint: {type: [String, Number], default: undefined}},
      setup(props) {
        return () => {
          stepperProps.push({...props})
          return h("ol", {class: "stepper"}, (props.items as string[]).map(title => h("li", title)))
        }
      },
    }),
  }
})
vi.mock("vuetify/components/VCard", async () => {
  const {defineComponent, h} = await import("vue")
  const wrap = (tag: string) => defineComponent((_, {slots}) => () => h(tag, slots.default?.()))
  return {VCard: wrap("section"), VCardText: wrap("div"), VCardActions: wrap("footer")}
})
vi.mock("vuetify/components/VDivider", async () => {
  const {defineComponent, h} = await import("vue")
  return {VDivider: defineComponent(() => () => h("hr"))}
})
vi.mock("vuetify/components/VBtn", async () => {
  const {defineComponent, h} = await import("vue")
  return {
    VBtn: defineComponent({
      props: {disabled: Boolean},
      setup(props, {slots, attrs}) {
        return () => h("button", {...attrs, disabled: props.disabled}, slots.default?.())
      },
    }),
  }
})
vi.mock("vuetify/components/VGrid", async () => {
  const {defineComponent, h} = await import("vue")
  return {VSpacer: defineComponent(() => () => h("span"))}
})

import AppWizardSteps from "@/components/AppWizardSteps.vue"

const steps = (fileValid: boolean) => [
  {title: "File", valid: fileValid},
  {title: "Map columns", valid: false},
  {title: "Preview", valid: false},
  {title: "Import"},
]

describe("AppWizardSteps", () => {
  it("tells Vuetify's stepper not to draw its own Previous/Next buttons", () => {
    // That row ignores `valid`: it let the import wizard reach Preview with no
    // file chosen, and doubled the buttons this component draws.
    stepperProps.length = 0
    mount(AppWizardSteps, {props: {steps: steps(false), modelValue: 1}})

    expect(stepperProps.at(-1)?.hideActions).toBe(true)
  })

  it("shows step numbers only on a phone, and names the current step above its content", () => {
    // Four titles ran into each other at 390px wide ("FileMap columns").
    stepperProps.length = 0
    const wrapper = mount(AppWizardSteps, {props: {steps: steps(true), modelValue: 2}})

    expect(stepperProps.at(-1)?.mobileBreakpoint).toBe("sm")
    const title = wrapper.find(".app-wizard__phone-title")
    expect(title.text()).toBe("Map columns")
    // Shown only under 600px: d-sm-none hides it from the sm breakpoint up.
    expect(title.classes()).toContain("d-sm-none")
  })

  it("keeps Next disabled until the current step is valid", () => {
    const blocked = mount(AppWizardSteps, {props: {steps: steps(false), modelValue: 1}})
    const next = blocked.findAll("button").find(b => b.text() === "Next")
    expect(next?.attributes("disabled")).toBeDefined()

    const open = mount(AppWizardSteps, {props: {steps: steps(true), modelValue: 1}})
    expect(open.findAll("button").find(b => b.text() === "Next")?.attributes("disabled")).toBeUndefined()
  })

  it("marks no step with a warning before the user reaches it", () => {
    const wrapper = mount(AppWizardSteps, {props: {steps: steps(false), modelValue: 1}})

    expect(wrapper.find(".stepper").text()).not.toContain("⚠")
  })

  it("marks an earlier step that is no longer valid", () => {
    // The user went back and cleared the file, then forward again.
    const wrapper = mount(AppWizardSteps, {props: {steps: steps(false), modelValue: 3}})

    expect(wrapper.findAll("li")[0].text()).toBe("⚠ File")
    expect(wrapper.findAll("li")[2].text()).toBe("Preview")
  })
})
