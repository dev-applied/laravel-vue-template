import RouteDesigner from "@/router/RouteDesigner"
import Authentication from "@/middleware/Authentication"
import Authorization from "@/middleware/Authorization.ts"
import ForceTypes from "@/middleware/ForceTypes"

export const ROUTES = {
  FORMS: "forms.index",
  FORM_CREATE: "forms.create",
  FORM_EDIT: "forms.edit",
  FORM_RESPONSES: "forms.responses",
  FORM_FILL: "forms.fill",
}

// Filling a form in is deliberately outside the auth pipeline: a public form
// has to work for someone with no account. The endpoint still refuses a
// non-public form to a signed-out visitor.
//
// No ForceTypes here: a slug is text even when it looks like a number, and
// "007" turned into 7 asks for another form.
RouteDesigner.group('', function () {
  RouteDesigner.route(
    "/forms/:slug",
    () => import("@modules/FormBuilder/resources/ts/pages/FormFillPage.vue"),
    ROUTES.FORM_FILL
  ).title("Complete form")
})
  .layout("Empty")
  .props()

RouteDesigner.group('', function () {
  RouteDesigner.route(
    "/admin/forms",
    () => import("@modules/FormBuilder/resources/ts/pages/FormsPage.vue"),
    ROUTES.FORMS
  )
  RouteDesigner.route(
    "/admin/forms/new",
    () => import("@modules/FormBuilder/resources/ts/pages/FormEditPage.vue"),
    ROUTES.FORM_CREATE
  ).title("New form")
  RouteDesigner.route(
    "/admin/forms/:id/edit",
    () => import("@modules/FormBuilder/resources/ts/pages/FormEditPage.vue"),
    ROUTES.FORM_EDIT
  ).title("Edit form")
  RouteDesigner.route(
    "/admin/forms/:id/responses",
    () => import("@modules/FormBuilder/resources/ts/pages/FormResponsesPage.vue"),
    ROUTES.FORM_RESPONSES
  ).title("Form responses")
})
  .layout("Default")
  .middleware([ForceTypes, Authentication, Authorization])
  .props()
