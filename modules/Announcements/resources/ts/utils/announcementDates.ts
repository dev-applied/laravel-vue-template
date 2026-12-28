import dayjs from "@/utils/dayjs"

/*
 * The dialog's date fields hold a calendar date ("2027-01-15"). Sent as-is, the
 * server stored it as midnight UTC, which is 6 pm the day before in Central
 * time, so an announcement set to start Jan 15 went live on Jan 14 and the
 * list said so. These turn the author's date into the instant that day starts
 * (or ends) in their own time zone, and back.
 */

/** "2027-01-15" (or any date) as the moment that day starts, local time, in ISO. */
export function startOfLocalDay(date: string | null | undefined): string | null {
  return date ? dayjs(date).startOf("day").toISOString() : null
}

/** "2027-01-19" as the last moment of that day, local time, so it runs all day. */
export function endOfLocalDay(date: string | null | undefined): string | null {
  return date ? dayjs(date).endOf("day").toISOString() : null
}

/** A stored instant as the local calendar date the date field shows. */
export function toLocalDate(iso: string | null | undefined): string | null {
  return iso ? dayjs(iso).format("YYYY-MM-DD") : null
}
