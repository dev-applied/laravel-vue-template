import {beforeAll, describe, expect, it} from "vitest"
import {calendarDateToLocal} from "../calendarDate"

describe("calendarDateToLocal", () => {
  // Central time, where the date picker highlighted the day before.
  beforeAll(() => {
    process.env.TZ = "America/Chicago"
  })

  it("keeps the calendar day in a time zone behind UTC", () => {
    const date = calendarDateToLocal("2027-01-19")!

    expect([date.getFullYear(), date.getMonth() + 1, date.getDate()]).toEqual([2027, 1, 19])
  })

  it("reproduces the old bug: new Date() on a plain date is the day before here", () => {
    expect(new Date("2027-01-19").getDate()).toBe(18)
  })

  it("ignores a time part, so a UTC midnight timestamp is still that day", () => {
    expect(calendarDateToLocal("2027-01-19T00:00:00+00:00")!.getDate()).toBe(19)
  })

  it("leaves an empty or unreadable value empty", () => {
    expect(calendarDateToLocal("")).toBeNull()
    expect(calendarDateToLocal(null)).toBeNull()
    expect(calendarDateToLocal("01/19/2027")).toBeNull()
  })
})
