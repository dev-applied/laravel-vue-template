// @vitest-environment jsdom
import {beforeEach, describe, expect, it, vi} from "vitest"
import {flushPromises, mount} from "@vue/test-utils"
import {createMemoryHistory, createRouter, RouterView} from "vue-router"

// The real components pull in .css files Node cannot read. See rendered-form.spec.ts.
const {box, http} = vi.hoisted(() => ({
  box: (...names: string[]) => async () => {
    const {defineComponent, h} = await import("vue")
    return Object.fromEntries(names.map((name) => [name, defineComponent({
      name, setup: (_, {slots}) => () => h("div", slots.default?.()),
    })]))
  },
  http: {get: vi.fn()},
}))
vi.mock("vuetify/components/VAlert", box("VAlert"))
vi.mock("vuetify/components/VBtn", box("VBtn"))
vi.mock("vuetify/components/VCard", box("VCard"))
vi.mock("vuetify/components/VForm", box("VForm"))
vi.mock("vuetify/components/VGrid", box("VContainer"))
vi.mock("vuetify/components/VIcon", box("VIcon"))
vi.mock("vuetify/components/VSkeletonLoader", box("VSkeletonLoader"))
vi.mock("@modules/FormBuilder/resources/ts/components/AppFormField.vue", box("default"))
vi.mock("@/composables/useHttp", () => ({default: () => ({$http: http, $error: () => false})}))
// Only the admin routes use these two, and they load the whole app.
vi.mock("@/middleware/Authentication", () => ({default: class {}}))
vi.mock("@/middleware/Authorization.ts", () => ({default: class {}}))

import Pipeline from "@/middleware/Pipeline"
import RouteDesigner from "@/router/RouteDesigner"
import {ROUTES} from "../routes"

const routes = RouteDesigner.compile()

// The module's own route, run through the app's own middleware pipeline.
async function visit(path: string) {
  const router = createRouter({history: createMemoryHistory(), routes})
  const pipeline = new Pipeline()
  router.beforeEach(pipeline.handle.bind(pipeline))
  await router.push(path)
  mount(RouterView, {global: {plugins: [router]}})
  await flushPromises()
  return router
}

describe("/forms/:slug", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    http.get.mockResolvedValue({status: 200, data: {name: "007", slug: "007", schema: []}})
  })

  // Each is a slug a form name can produce, and each reads as something else
  // once it is turned into a number or a boolean.
  it.each(["007", "2027", "1e3", "0x10", "true"])("asks for the form at %s by the address as it was typed", async (slug) => {
    const router = await visit(`/forms/${slug}`)

    expect(router.currentRoute.value.name).toBe(ROUTES.FORM_FILL)
    expect(router.currentRoute.value.params.slug).toBe(slug)
    expect(http.get).toHaveBeenCalledWith(`/forms/${slug}/render`)
  })
})
