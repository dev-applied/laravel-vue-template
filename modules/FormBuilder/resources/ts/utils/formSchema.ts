import type {
  ChoiceValue, FieldType, FormField, FormFieldOption,
} from "@modules/FormBuilder/resources/ts/composables/useForm"

/*
 * A form's fields while somebody is editing them, and the way to and from the
 * definition the API stores. Pure functions, so the rules that would be costly
 * to get wrong (a key or stored value that changes under answers already
 * collected) are tested without mounting a page.
 */

export interface EditorChoice {
  uid:   string
  label: string
  /** What an answer stores, as text. Empty until the author types one or it is saved. */
  value: string
  /** The same as it was loaded, which may be a number or true. Sent back as such unless `value` was edited. */
  stored?: ChoiceValue
}

export interface EditorField {
  /** Identifies the row on screen. Never sent. The list position cannot do it: reordering would hand one row's inputs to another. */
  uid:         string
  /** Empty on a new field: the server makes one from the label. */
  key:         string
  label:       string
  type:        FieldType
  required:    boolean
  help:        string
  placeholder: string
  /** Text when what was typed is not a number. The server says so. */
  min:         number | string | null
  max:         number | string | null
  /** Null on a number field saved before the setting existed, and left that way until the author picks one. */
  decimals:    number | null
  choices:     EditorChoice[]
}

export const FIELD_TYPES: {value: FieldType, title: string, icon: string}[] = [
  {value: "text",        title: "Short text",              icon: "short_text"},
  {value: "textarea",    title: "Long text",               icon: "notes"},
  {value: "email",       title: "Email address",           icon: "alternate_email"},
  {value: "number",      title: "Number",                  icon: "pin"},
  {value: "date",        title: "Date",                    icon: "event"},
  {value: "select",      title: "Dropdown, pick one",      icon: "arrow_drop_down_circle"},
  {value: "multiselect", title: "Dropdown, pick several",  icon: "checklist"},
  {value: "radio",       title: "Buttons, pick one",       icon: "radio_button_checked"},
  {value: "checkbox",    title: "Checkbox, yes or no",     icon: "check_box"},
]

const CHOICE_TYPES: FieldType[] = ["select", "multiselect", "radio"]
// The only inputs AppFormField draws a placeholder in.
const PLACEHOLDER_TYPES: FieldType[] = ["text", "textarea", "email"]

export const hasChoices = (type: FieldType): boolean => CHOICE_TYPES.includes(type)
export const hasPlaceholder = (type: FieldType): boolean => PLACEHOLDER_TYPES.includes(type)

let lastUid = 0
const uid = (): string => `row${++lastUid}`

const isBlank = (value: string | null | undefined): boolean => !value || value.trim() === ""

export const blankChoice = (): EditorChoice => ({uid: uid(), label: "", value: ""})

export const blankField = (): EditorField => ({
  uid: uid(), key: "", label: "", type: "text", required: false,
  help: "", placeholder: "", min: null, max: null, decimals: 0, choices: [blankChoice()],
})

/** A seeder can store anything here, and one number where text belongs stopped the whole page from drawing. */
const text = (value: unknown): string => value === null || value === undefined ? "" : String(value)

export function fieldsFromSchema(schema: FormField[] | null | undefined): EditorField[] {
  return (schema ?? []).map((field) => ({
    uid:         uid(),
    key:         text(field.key),
    label:       text(field.label),
    type:        field.type ?? "text",
    required:    !!field.required,
    help:        text(field.help),
    placeholder: text(field.placeholder),
    min:         field.min ?? null,
    max:         field.max ?? null,
    decimals:    field.type === "number" ? field.decimals ?? null : 0,
    choices:     hasChoices(field.type) && field.options?.length
      ? field.options.map((o) => ({uid: uid(), label: text(o.label), value: text(o.value), stored: o.value}))
      : [blankChoice()],
  }))
}

/** "Yes, weekly" to "yes_weekly", the same shape the server gives field keys. */
function slug(label: string): string {
  return label
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "")
}

/**
 * The choices as the API stores them. A choice that already has a stored value
 * keeps it whatever happens to its label. The rest get one from their label,
 * steering clear of every value in the list, including ones further down.
 */
export function optionsFromChoices(choices: EditorChoice[]): FormFieldOption[] {
  const taken = new Set(choices.map((c) => c.value.trim()).filter(Boolean))

  return choices.map((choice) => {
    const label = choice.label.trim()
    const typed = choice.value.trim()
    if (choice.stored !== undefined && choice.value === text(choice.stored)) return {value: choice.stored, label}
    // A blank row is sent, not dropped, so the server's answer about the third
    // choice is about the third row on screen.
    if (typed || !label) return {value: typed, label}

    const base = slug(label) || "choice"
    let value = base
    for (let n = 2; taken.has(value); n++) value = `${base}_${n}`
    taken.add(value)

    return {value, label}
  })
}

export function schemaFromFields(fields: EditorField[]): Partial<FormField>[] {
  return fields.map((field) => ({
    ...(isBlank(field.key) ? {} : {key: field.key.trim()}),
    label:    field.label.trim(),
    type:     field.type,
    required: field.required,
    ...(isBlank(field.help) ? {} : {help: field.help.trim()}),
    // Only what this type uses. The editor keeps the rest, so switching the
    // type and back loses nothing.
    ...(hasPlaceholder(field.type) && !isBlank(field.placeholder) ? {placeholder: field.placeholder.trim()} : {}),
    ...(hasChoices(field.type) ? {options: optionsFromChoices(field.choices)} : {}),
    ...(field.type === "number" && field.min !== null ? {min: field.min} : {}),
    ...(field.type === "number" && field.max !== null ? {max: field.max} : {}),
    ...(field.type === "number" && field.decimals !== null ? {decimals: field.decimals} : {}),
  }))
}

/** The fields as AppFormField draws them, before they are fit to save. */
export function previewSchema(fields: EditorField[]): FormField[] {
  return (schemaFromFields(fields) as FormField[]).map((field, i) => ({
    ...field,
    key:   fields[i].uid,
    label: field.label || "Untitled field",
    ...(field.options ? {options: field.options.filter((o) => o.label)} : {}),
  }))
}

/** A new list with one item moved. A move past either end changes nothing. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = [...list]
  if (to < 0 || to >= list.length) return next
  next.splice(to, 0, ...next.splice(from, 1))

  return next
}

export function addChoice(choices: EditorChoice[], after = choices.length - 1): EditorChoice[] {
  return [...choices.slice(0, after + 1), blankChoice(), ...choices.slice(after + 1)]
}

/** Removing the only field leaves a blank one: a form with none cannot be saved, and there was nothing to put that error on. */
export function removeField(fields: EditorField[], index: number): EditorField[] {
  return fields.length === 1 ? [blankField()] : fields.filter((_, i) => i !== index)
}

/** Removing the only choice empties it: a choice field always has a row to type in, and to show its error on. */
export function removeChoice(choices: EditorChoice[], index: number): EditorChoice[] {
  return choices.length === 1 ? [blankChoice()] : choices.filter((_, i) => i !== index)
}

export type ErrorBag = Record<string, string | string[]>

/** The errors under `schema.<index>.`, keyed by the rest of their path. */
export function fieldErrors(bag: ErrorBag, index: number): Record<string, string[]> {
  const prefix = `schema.${index}.`

  return Object.fromEntries(
    Object.entries(bag)
      .filter(([path]) => path.startsWith(prefix))
      .map(([path, messages]) => [path.slice(prefix.length), ([] as string[]).concat(messages)]),
  )
}

/**
 * Errors that an edit somewhere else can fix. A reused key is reported on the
 * second field but may be fixed on the first, and an error still showing stops
 * the next Save, so editing either has to clear it.
 */
export function errorGroups(fields: EditorField[]): string[][] {
  return [
    fields.map((_, i) => `schema.${i}.key`),
    ...fields.flatMap((field, i) => [
      [`schema.${i}.min`, `schema.${i}.max`],
      field.choices.map((_, c) => `schema.${i}.options.${c}.value`),
    ]),
  ]
}

/** Which fields the server found something wrong with, by position. */
export function brokenFields(bag: ErrorBag): number[] {
  const found = Object.keys(bag).map((path) => /^schema\.(\d+)\./.exec(path)?.[1]).filter((i) => i !== undefined)

  return [...new Set(found.map(Number))]
}
