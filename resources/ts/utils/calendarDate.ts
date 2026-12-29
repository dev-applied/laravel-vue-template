/**
 * A calendar date ("2027-01-19") as midnight of that day in the browser's own
 * time zone.
 *
 * `new Date("2027-01-19")` is midnight UTC, which is 6 pm on Jan 18 in Central
 * time, so a date picker given it highlighted the day before the date in the
 * field. A date-only value has no time zone; it means that day wherever the
 * reader is. Any time part ("2027-01-19T00:00:00+00:00") is ignored for the
 * same reason.
 */
export function calendarDateToLocal(date: string | null | undefined): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date ?? "")

  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null
}
