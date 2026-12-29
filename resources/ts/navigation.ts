import type {Router} from "vue-router"
import {KERNEL_ROUTES} from "@/router/kernel-routes"
import type {NavItem} from "@/layouts/AdminLayout.vue"

/**
 * One entry in the side menu of every signed-in screen.
 *
 * `route` is a route NAME. Entries for routes that are not registered (a module
 * page that is not installed) are dropped, and so are entries whose route the
 * signed-in user would be refused by the Authorization middleware, so the menu
 * never offers a screen that bounces.
 */
export interface NavEntry {
  title: string
  /** Material Icons ligature (`group`, `campaign`), never an MDI name. */
  icon:  string
  route: string
  /** Lower sorts first. Kernel entries use 0 to 10; modules use 20 and up. */
  order?: number
  /**
   * The server gate the screen's endpoints check (`manage-invitations`). The
   * entry shows only when GET /abilities says the user passes it. Without
   * this the menu offered gated screens to everyone and they opened onto 403s.
   */
  ability?: string
}

const kernelEntries: NavEntry[] = [
  {title: "Dashboard", icon: "dashboard", route: KERNEL_ROUTES.DASHBOARD, order: 0},
  // The literal, not ROUTES from router/paths: importing that file here would
  // register every route from inside the layout import, ahead of the router.
  {title: "Items", icon: "list", route: "items.list", order: 10},
]

// A module adds entries with modules/<Name>/resources/ts/nav.ts, default
// exporting NavEntry[]. Build-time glob, the same idiom as routes.ts and
// plugin.ts: adding or removing a module needs no edit here. A module's nav.ts
// names its routes as string literals for the reason given above.
const moduleNav = import.meta.glob<{default?: NavEntry[]}>("/modules/*/resources/ts/nav.ts", {eager: true})

export function navEntries(): NavEntry[] {
  const fromModules = Object.values(moduleNav).flatMap(m => m.default ?? [])

  return [...kernelEntries, ...fromModules].sort(
    (a, b) => (a.order ?? 50) - (b.order ?? 50) || a.title.localeCompare(b.title),
  )
}

interface PermissionChecker {
  user: {roles?: {name: string}[] | null} | null
  hasAllPermissions: (permissions: string[] | string[][]) => boolean
  hasAnyPermissions: (permissions: string[] | string[][]) => boolean
}

/**
 * The entries this user can open, in the shape AdminLayout's nav-items takes.
 * `abilities` is GET /abilities. Until it loads (null), gated entries stay
 * hidden rather than flash in and out.
 */
export function visibleNavItems(
  router: Router,
  auth: PermissionChecker,
  abilities: Record<string, boolean> | null = null,
): NavItem[] {
  return navEntries()
    .filter(entry => router.hasRoute(entry.route))
    .filter(entry => !entry.ability || abilities?.[entry.ability] === true)
    .filter((entry) => {
      // Same three checks as middleware/Authorization.ts.
      const meta = router.resolve({name: entry.route}).meta
      const all = (meta.permissions_all ?? []) as string[]
      const any = (meta.permissions_any ?? []) as string[]
      const roles = (meta.roles ?? []) as string[]
      const userRoles = auth.user?.roles ?? []

      if (all.length && !auth.hasAllPermissions(all)) return false
      if (any.length && !auth.hasAnyPermissions(any)) return false
      if (roles.length && !userRoles.some(role => roles.includes(role.name))) return false

      return true
    })
    .map(entry => ({title: entry.title, icon: entry.icon, to: {name: entry.route}}))
}
