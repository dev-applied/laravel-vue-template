import dayjs from "dayjs"
import utc from "dayjs/plugin/utc"
import timezone from "dayjs/plugin/timezone"
import relativeTime from "dayjs/plugin/relativeTime"
import isSameOrAfter from "dayjs/plugin/isSameOrAfter"
import isSameOrBefore from "dayjs/plugin/isSameOrBefore"
import isBetween from "dayjs/plugin/isBetween"
import isToday from "dayjs/plugin/isToday"
import isTomorrow from "dayjs/plugin/isTomorrow"
import isYesterday from "dayjs/plugin/isYesterday"
import minMax from "dayjs/plugin/minMax"

dayjs.extend(utc)
dayjs.extend(timezone)
dayjs.extend(relativeTime)
dayjs.extend(isSameOrAfter)
dayjs.extend(isSameOrBefore)
dayjs.extend(isBetween)
dayjs.extend(isToday)
dayjs.extend(isTomorrow)
dayjs.extend(isYesterday)
dayjs.extend(minMax)

type TimeValue = string | number | undefined | null

function formatTime(value: TimeValue, format: string, local: boolean = true): string {
  if (!value) {
    return ""
  }
  let date = dayjs.utc(value)
  if (!date.isValid()) {
    return ""
  }
  if (local) {
    date = date.local()
  }
  return date.format(format)
}

// YYYY, never Y: dayjs has no "Y" token, so these printed a literal Y for the
// year in every date tooltip ("Thursday, January 14, Y 6:00 pm").
function full_human_date(time: TimeValue, local: boolean = true): string {
  return formatTime(time, "dddd, MMMM D, YYYY", local)
}

function short_human_date(time: TimeValue, local: boolean = true): string {
  return formatTime(time, "MMM D, YYYY", local)
}

function day(time: TimeValue, local: boolean = true): string {
  return formatTime(time, "dddd", local)
}

function full_date_time(time: TimeValue, local: boolean = true): string {
  return formatTime(time, "dddd, MMMM D, YYYY h:mm a", local)
}

function short_date_time(time: TimeValue, local: boolean = true): string {
  return formatTime(time, "MMM D, YYYY h:mm a", local)
}

function time(time: TimeValue, local: boolean = true): string {
  return formatTime(time, "h:mma", local)
}

function short_date_time_12(time: TimeValue, local: boolean = true): string {
  return formatTime(time, "MM/DD/YYYY h:mm a", local)
}

function short_date_time_24(time: TimeValue, local: boolean = true): string {
  return formatTime(time, "MM/DD/YYYY HH:mm", local)
}

function short_date(time: TimeValue, local: boolean = true): string {
  return formatTime(time, "MM/DD/YYYY", local)
}

function short_hour(time: TimeValue, local: boolean = true): string {
  return formatTime(time, "HH:mm", local)
}

function month_year(time: TimeValue, local: boolean = true): string {
  return formatTime(time, "MM/YYYY", local)
}

function time_ago(time: TimeValue, local: boolean = true): string {
  if (!time) {
    return ""
  }
  let date = dayjs.utc(time)
  if (!date.isValid()) {
    return ""
  }
  if (local) {
    date = date.local()
  }
  const now = dayjs()

  // Clamp ONLY sub-minute forward skew. A row stamped by a server clock a
  // little ahead of the browser should read "a few seconds ago" rather than
  // "in 43 seconds"; that is the whole legitimate case.
  //
  // The previous form was `dayjs.min(date.endOf('day'), dayjs()).fromNow()`,
  // which clamped every timestamp to now — and because endOf('day') pushes a
  // date to 23:59, that caught two whole classes rather than clock skew:
  //   - every FUTURE date (a task due in 2 days read "a few seconds ago")
  //   - every timestamp from EARLIER TODAY (3 hours ago read the same)
  // Both look plausible on a demo full of freshly-seeded rows and are wrong
  // everywhere else.
  if (date.isAfter(now) && date.diff(now, 'second') < 60) {
    return now.fromNow()
  }

  return date.fromNow()
}

function time_future(time: TimeValue, local: boolean = true): string {
  if (!time) {
    return ""
  }
  let date = dayjs.utc(time)
  if (!date.isValid()) {
    return ""
  }
  if (local) {
    date = date.local()
  }
  const start = date.clone().startOf('day')
  const end = date.clone().add(1, 'second').startOf('day')

  if (start.isSame(end)) {
    return "Today"
  }
  return dayjs.max(start).to(end)
}

function time_calculate(time: TimeValue, local: boolean = true): string {
  if (!time) {
    return ""
  }
  let date = dayjs.utc(time)
  if (!date.isValid()) {
    return ""
  }
  if (local) {
    date = date.local()
  }
  if (date.isAfter()) {
    return time_future(time, local)
  } else {
    return time_ago(time, local)
  }
}

export default dayjs

export {
  formatTime,
  full_human_date,
  short_human_date,
  day,
  full_date_time,
  short_date_time,
  time,
  short_date_time_12,
  short_date_time_24,
  short_date,
  short_hour,
  month_year,
  time_ago,
  time_future,
  time_calculate,
  dayjs
}
