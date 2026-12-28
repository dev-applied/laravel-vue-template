import type {NavEntry} from "@/navigation"

// The side menu entry for this module (see resources/ts/navigation.ts). The
// route name is a literal: importing ./routes here would register the routes
// from inside the layout import, ahead of the router. An older kernel does not
// read this file, so it is safe to ship before the kernel change.
const nav: NavEntry[] = [
  {title: "Support tickets", icon: "support_agent", route: "support.tickets", order: 40, ability: "manage-support"},
]

export default nav
