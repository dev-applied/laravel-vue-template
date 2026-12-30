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

/** Answers to questions since taken off the form, which have no column. */
export function removedAnswers(response: FormResponse, fields: FormField[]): ResponseAnswer[] {
  return response.answers.filter((answer) => answer.display !== null && !fields.some((field) => field.key === answer.key))
}
