import dayjs from "@/utils/dayjs"
import type {FieldType, FormAnswer, FormField} from "@modules/FormBuilder/resources/ts/composables/useForm"

export interface ResponseAnswer {
  key:     string
  /** The question as it read when this was sent. */
  label:   string
  type:    FieldType
  value:   FormAnswer
  /** The answer in words. Null when left empty. */
  display: string | null
}

export interface FormResponse {
  id:        number
  answers:   ResponseAnswer[]
  user:      {id: number, email: string} | null
  createdAt: string
}

export const submittedAt = (response: FormResponse): string => dayjs(response.createdAt).format("MMM D, YYYY h:mm a")

export const answerTo = (response: FormResponse, field: FormField): ResponseAnswer | undefined =>
  response.answers.find((answer) => answer.key === field.key)

/**
 * The question this answer was given to, when the form words it differently
 * now. The column heading is today's wording, and on its own it would say the
 * person answered a question they never saw.
 */
export function askedAs(response: FormResponse, field: FormField): string | null {
  const answer = answerTo(response, field)

  return answer && answer.label !== field.label ? answer.label : null
}

/** The response split by whether the form still asks the question. Those it no longer asks have no column. */
export function splitAnswers(response: FormResponse, fields: FormField[]): {current: ResponseAnswer[], removed: ResponseAnswer[]} {
  const asked = new Set(fields.map((field) => field.key))

  return {
    current: response.answers.filter((answer) => asked.has(answer.key)),
    removed: response.answers.filter((answer) => !asked.has(answer.key)),
  }
}

/** What people actually answered among the questions since taken off the form. */
export const removedAnswers = (response: FormResponse, fields: FormField[]): ResponseAnswer[] =>
  splitAnswers(response, fields).removed.filter((answer) => answer.display !== null)

// The Sent column and the button at the end, in pixels.
export const SENT = 184
export const ACTION = 64

/** The room a question's column gets. For an email that is about 40 characters on a line. */
export const questionWidth = (field: FormField): number => field.type === "email" ? 320 : 176

/**
 * How many questions fit side by side in a table this wide. The rest are read
 * by opening a response: a table that scrolled sideways inside itself looked
 * complete with half its columns out of sight.
 */
export function questionsThatFit(width: number, questions: FormField[]): number {
  let room = width - SENT - ACTION
  const tooMany = questions.findIndex((field) => (room -= questionWidth(field)) < 0)

  return tooMany === -1 ? questions.length : Math.max(1, tooMany)
}
