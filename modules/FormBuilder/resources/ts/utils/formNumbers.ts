import type {FormAnswer, FormField} from "@modules/FormBuilder/resources/ts/composables/useForm"

/** Two when nothing is set, which is what every number field took before there was a setting. */
export const decimalPlaces = (field: Pick<FormField, "decimals">): number => field.decimals ?? 2

/**
 * The number somebody typed, or their own text when it is not one. Never a
 * guess: dropping the parts that do not fit is how 1.5 became 15.
 */
export function readNumber(text: string): number | string | null {
  const typed = text.trim()
  if (!typed) return null

  const plain = /^-?\d{1,3}(,\d{3})+(\.\d*)?$/.test(typed)
    ? typed.split(",").join("")
    // The decimal key of a phone set to French or German types a comma.
    : typed.replace(/^(-?\d*),(\d{1,2})$/, "$1.$2")

  return /^-?(\d+\.?\d*|\.\d+)$/.test(plain) ? Number(plain) : typed
}

// The preview reads limits that are still being typed, and a seeder may have
// stored one as text.
function limit(value: FormField["min"]): number | null {
  const number = readNumber(String(value ?? ""))

  return typeof number === "number" ? number : null
}

/** The numbers a question takes, for under its box. Null when it takes any. */
export function rangeNote(field: FormField): string | null {
  const min = limit(field.min)
  const max = limit(field.max)
  if (min !== null && max !== null) return `From ${min} to ${max}.`
  if (min !== null) return `${min} or more.`

  return max !== null ? `${max} or less.` : null
}

/** Null when the answer has no more decimal places than the question takes. */
export function decimalsProblem(field: FormField, answer: FormAnswer): string | null {
  const places = decimalPlaces(field)
  if (typeof answer !== "number" || Number(answer.toFixed(places)) === answer) return null
  if (places === 0) return "Whole numbers only."

  return `Use ${places} decimal ${places === 1 ? "place" : "places"} at most.`
}

/**
 * What is wrong with the answer to a number question, or null. The server
 * checks the same and says it in the same words: FieldType::messagesFor().
 */
export function numberProblem(field: FormField, answer: FormAnswer): string | null {
  if (field.type !== "number" || answer === null) return null
  if (typeof answer !== "number") return "Enter a number."

  const decimals = decimalsProblem(field, answer)
  if (decimals) return decimals
  // Past this a number no longer holds every digit that was typed.
  if (Math.abs(answer) > Number.MAX_SAFE_INTEGER) return "Enter a shorter number."

  const min = limit(field.min)
  const max = limit(field.max)
  if ((min === null || answer >= min) && (max === null || answer <= max)) return null
  if (min !== null && max !== null) return `Enter a number from ${min} to ${max}.`

  return min !== null ? `Enter a number of ${min} or more.` : `Enter a number of ${max} or less.`
}
