import dayjs from "@/utils/dayjs"

/*
 * The form page's date field holds a calendar date ("2027-01-15"). Sent as-is,
 * the server stores midnight UTC, which is 6 pm the day before in Central time,
 * so a form closed a day early. These turn the author's date into the instant
 * that day ends in their own time zone, and back.
 */

/** A stored instant as the local calendar date the date field shows. */
export function toLocalDate(iso: string | null | undefined): string | null {
  return iso ? dayjs(iso).format("YYYY-MM-DD") : null
}

/**
 * The instant to send for the date in the field. A date that still matches
 * `saved` sends `saved` itself: a form set to close at 2 pm through the API
 * keeps its 2 pm when somebody edits the name.
 */
export function closingInstant(date: string | null | undefined, saved: string | null | undefined): string | null {
  if (!date) return null
  if (saved && toLocalDate(saved) === date) return saved

  return dayjs(date).endOf("day").toISOString()
}
