import {describe, expect, it, vi} from "vitest"

vi.mock("@/plugins/axios", () => ({$http: {}}))
vi.mock("@/plugins/errorHandler", () => ({default: vi.fn()}))

import {useRemoteSearch} from "../useRemoteSearch"

const httpReturning = (body: unknown) => {
  const get = vi.fn(async () => ({data: body}))
  return {get, http: {get} as never}
}

describe("useRemoteSearch paging", () => {
  // The kernel `users` lookup returns {data: [...]} with no page numbers. They
  // were read as undefined, the next page was NaN, the list never finished,
  // and an open dropdown kept requesting more.
  it("treats a plain list as one complete page", async () => {
    const {get, http} = httpReturning({data: [{id: 1, full_name: "Ann"}, {id: 2, full_name: "Bo"}]})
    const search = useRemoteSearch({endpoint: "users", itemsPerPage: 10, axios: http})

    await search.reload()
    expect(search.items.value).toHaveLength(2)
    expect(search.pagination.finished.value).toBe(true)

    await search.loadNextPage()
    expect(get).toHaveBeenCalledTimes(1)
  })

  it("still pages through a Laravel paginator", async () => {
    const {get, http} = httpReturning({data: [{id: 1}], current_page: 1, last_page: 2, total: 2, per_page: 1})
    const search = useRemoteSearch({endpoint: "items", itemsPerPage: 1, axios: http})

    await search.reload()
    expect(search.pagination.finished.value).toBe(false)

    get.mockResolvedValueOnce({data: {data: [{id: 2}], current_page: 2, last_page: 2, total: 2, per_page: 1}})
    await search.loadNextPage()
    expect(get).toHaveBeenLastCalledWith("items", expect.objectContaining({params: expect.objectContaining({page: 2})}))
    expect(search.items.value.map(i => i.id)).toEqual([1, 2])
    expect(search.pagination.finished.value).toBe(true)
  })
})
