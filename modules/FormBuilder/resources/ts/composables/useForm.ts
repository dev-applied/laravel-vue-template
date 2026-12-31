import {computed, ref, shallowRef} from "vue"
import useHttp from "@/composables/useHttp"
import {numberProblem} from "@modules/FormBuilder/resources/ts/utils/formNumbers"

export type FieldType =
  'text' | 'textarea' | 'email' | 'number' | 'date' |
  'select' | 'multiselect' | 'radio' | 'checkbox'

/** What a choice stores. The editor makes text; the API and seeders may store a number or true and false. */
export type ChoiceValue = string | number | boolean

export type FormAnswer = ChoiceValue | ChoiceValue[] | null

export interface FormFieldOption {
  value: ChoiceValue
  label: string
}

export interface FormField {
  key:          string
  label:        string
  type:         FieldType
  required?:    boolean
  help?:        string | null
  placeholder?: string | null
  options?:     FormFieldOption[] | null
  /** Text only in the editor's preview, while what is typed there is not a number yet. */
  min?:         number | string | null
  max?:         number | string | null
  /** Decimal places a number may have. Missing on forms saved before the setting existed. */
  decimals?:    number | null
}

/** Why a form did not load. `missing` covers a draft too: the server answers both the same. */
export interface FormLoadFailure {
  reason:   'missing' | 'closed' | 'sign_in' | 'error'
  message:  string
  /** When it closed, for `closed`. */
  closedAt: string | null
}

export interface RenderedForm {
  name:            string
  slug:            string
  description?:    string | null
  schema:          FormField[]
  successMessage?: string | null
}

/** A field's answer before anyone has touched it. */
export function blankAnswer(field: FormField): FormAnswer {
  if (field.type === 'checkbox') return false
  if (field.type === 'multiselect') return []
  return null
}

/**
 * Loads a form definition and submits it.
 *
 * The definition always comes from the server — the client never tells the
 * server what the form contained, because that would let anyone drop the
 * `required` off a field or invent one.
 */
export default function useForm(slug: string) {
  const {$http, $error} = useHttp()
  // Encoded, because it comes from the address bar: "../../users" in a crafted
  // link would send a signed-in visitor's request to another endpoint.
  const endpoint = `/forms/${encodeURIComponent(slug)}`

  const form      = shallowRef<RenderedForm | null>(null)
  // Not `unknown`: it is assignable to nothing, so binding an answer into any
  // field component was a type error. This is what a rendered field can hold.
  const answers   = ref<Record<string, FormAnswer>>({})
  const loading   = ref(false)
  const submitting = ref(false)
  const submitted = ref(false)
  const message   = ref<string | null>(null)
  const failure   = ref<FormLoadFailure | null>(null)
  // Keyed `answers.<key>`, the way the server names them.
  const errors    = ref<Record<string, string[]>>({})

  const fields = computed<FormField[]>(() => form.value?.schema ?? [])

  async function load(): Promise<void> {
    loading.value = true
    failure.value = null

    const response = await $http.get(`${endpoint}/render`).catch((e: any) => e)

    loading.value = false
    // Kept for the card to show. As a toast alone it left an empty card behind.
    if ($error(response.status, response.data?.message, false, false)) {
      failure.value = {
        reason:   response.data?.reason ?? "error",
        message:  response.data?.message ?? "",
        closedAt: response.data?.closedAt ?? null,
      }
      return
    }

    form.value = response.data

    const blank: Record<string, FormAnswer> = {}
    for (const field of response.data.schema) blank[field.key] = blankAnswer(field)
    answers.value = blank
  }

  /** A number the form will not take is not sent. Everything else is the server's to judge. */
  function numberErrors(): Record<string, string[]> {
    const found: Record<string, string[]> = {}
    for (const field of fields.value) {
      const problem = numberProblem(field, answers.value[field.key])
      if (problem) found[`answers.${field.key}`] = [problem]
    }

    return found
  }

  async function submit(): Promise<boolean> {
    errors.value = numberErrors()
    if (Object.keys(errors.value).length) return false

    submitting.value = true

    const response = await $http
      .post(`${endpoint}/submit`, {answers: answers.value})
      .catch((e: any) => e)

    submitting.value = false
    // Each message goes under its own field. As toasts they covered the form,
    // one per field, and stayed up over the thank-you message after a retry.
    if (response.status === 422 && response.data?.errors) {
      errors.value = response.data.errors
      return false
    }
    if ($error(response.status, response.data?.message, response.data?.errors)) return false

    submitted.value = true
    message.value = response.data.message

    return true
  }

  function setAnswer(key: string, value: FormAnswer): void {
    answers.value[key] = value
    delete errors.value[`answers.${key}`]
  }

  return {form, fields, answers, errors, failure, loading, submitting, submitted, message, load, setAnswer, submit}
}
