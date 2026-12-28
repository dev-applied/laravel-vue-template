import {describe, expect, it} from "vitest"
import type {Router} from "vue-router"
import {navEntries, visibleNavItems} from "@/navigation"

type Meta = {permissions_all?: string[], permissions_any?: string[], roles?: string[]}

const routerWith = (routes: Record<string, Meta>) => ({
  hasRoute: (name: string) => name in routes,
  resolve: ({name}: {name: string}) => ({meta: routes[name] ?? {}}),
}) as unknown as Router

const authWith = (permissions: string[] = [], roles: string[] = []) => ({
  user: {roles: roles.map(name => ({name}))},
  hasAllPermissions: (p: string[] | string[][]) => p.flat().every(x => permissions.includes(x)),
  hasAnyPermissions: (p: string[] | string[][]) => p.flat().some(x => permissions.includes(x)),
})

const titles = (router: Router, auth = authWith()) => visibleNavItems(router, auth).map(i => i.title)

describe("side menu", () => {
  it("lists the kernel screens, Dashboard first", () => {
    expect(navEntries().slice(0, 2).map(e => e.title)).toEqual(["Dashboard", "Items"])
  })

  it("drops an entry whose route is not registered", () => {
    expect(titles(routerWith({"dashboard": {}}))).toEqual(["Dashboard"])
  })

  it("drops an entry the route's permission rules would refuse", () => {
    const router = routerWith({"dashboard": {}, "items.list": {permissions_any: ["items.view"]}})

    expect(titles(router)).toEqual(["Dashboard"])
    expect(titles(router, authWith(["items.view"]))).toEqual(["Dashboard", "Items"])
  })

  it("drops an entry gated on a role the user does not hold", () => {
    const router = routerWith({"dashboard": {}, "items.list": {roles: ["admin"]}})

    expect(titles(router)).toEqual(["Dashboard"])
    expect(titles(router, authWith([], ["admin"]))).toEqual(["Dashboard", "Items"])
  })

  it("links each entry by route name", () => {
    expect(visibleNavItems(routerWith({"items.list": {}}), authWith())[0].to).toEqual({name: "items.list"})
  })

  it("shows a gated module entry only when the user passes its gate", async () => {
    // Users' nav.ts names the manage-users gate. Its route is registered here,
    // so only the gate decides.
    const router = routerWith({"users.index": {}})

    expect(titles(router)).toEqual([])
    expect(visibleNavItems(router, authWith(), {"manage-users": false}).map(i => i.title)).toEqual([])
    expect(visibleNavItems(router, authWith(), {"manage-users": true}).map(i => i.title)).toEqual(["Users"])
  })
})
