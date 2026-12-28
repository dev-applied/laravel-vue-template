import type {NavEntry} from "@/navigation"

// The side menu entry for this module (see resources/ts/navigation.ts). The
// route name is a literal: importing ./routes here would register the routes
// from inside the layout import, ahead of the router. An older kernel does not
// read this file, so it is safe to ship before the kernel change.
const nav: NavEntry[] = [
  {title: "Roles", icon: "admin_panel_settings", route: "roles.index", order: 82},
]

export default nav
