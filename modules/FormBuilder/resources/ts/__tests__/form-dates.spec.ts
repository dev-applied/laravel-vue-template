import {beforeAll, describe, expect, it} from "vitest"
import {closingInstant, toLocalDate} from "../utils/formDates"

describe("form closing date", () => {
  // Central time: a date sent as-is is midnight UTC, which is 6 pm the day
  // before here, so the form closed a day early.
  beforeAll(() => {
    process.env.TZ = "America/Chicago"
  })

  it("keeps the form open through the end of the chosen day", () => {
    expect(closingInstant("2027-01-15", null)).toBe("2027-01-16T05:59:59.999Z")
  })

  it("shows a saved closing time as the day the author picked", () => {
    expect(toLocalDate("2027-01-16T05:59:59.000000Z")).toBe("2027-01-15")
  })

  it("does not move a closing time the author did not touch", () => {
    // Set to 2 pm through the API. Saving a new name must not make it midnight.
    const saved = "2027-01-15T20:00:00.000000Z"
    expect(closingInstant(toLocalDate(saved), saved)).toBe(saved)
    expect(closingInstant("2027-01-16", saved)).toBe("2027-01-17T05:59:59.999Z")
  })

  it("leaves an empty date empty", () => {
    expect(closingInstant("", "2027-01-15T20:00:00.000000Z")).toBeNull()
    expect(closingInstant(null, null)).toBeNull()
    expect(toLocalDate(null)).toBeNull()
  })
})
