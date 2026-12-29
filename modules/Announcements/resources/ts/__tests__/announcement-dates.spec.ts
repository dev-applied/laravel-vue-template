import {beforeAll, describe, expect, it} from "vitest"
import {endOfLocalDay, startOfLocalDay, toLocalDate} from "../utils/announcementDates"

describe("announcement dates", () => {
  // Central time, where the bug showed: a Jan 15 start read as Jan 14, 6 pm.
  beforeAll(() => {
    process.env.TZ = "America/Chicago"
  })

  it("starts at the beginning of the chosen day in the author's time zone", () => {
    expect(startOfLocalDay("2027-01-15")).toBe("2027-01-15T06:00:00.000Z")
  })

  it("ends at the last moment of the chosen day, so it runs all that day", () => {
    expect(endOfLocalDay("2027-01-19")).toBe("2027-01-20T05:59:59.999Z")
  })

  it("shows a stored start as the same calendar date the author picked", () => {
    expect(toLocalDate(startOfLocalDay("2027-01-15"))).toBe("2027-01-15")
    expect(toLocalDate(endOfLocalDay("2027-01-19"))).toBe("2027-01-19")
  })

  it("reproduces the old bug: a date stored as midnight UTC is the day before here", () => {
    expect(toLocalDate("2027-01-15T00:00:00Z")).toBe("2027-01-14")
  })

  it("leaves an empty date empty", () => {
    expect(startOfLocalDay("")).toBeNull()
    expect(endOfLocalDay(null)).toBeNull()
    expect(toLocalDate(undefined)).toBeNull()
  })
})
