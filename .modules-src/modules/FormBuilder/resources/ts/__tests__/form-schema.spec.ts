import {describe, expect, it} from "vitest"
import {
  addChoice, blankField, brokenFields, errorGroups, fieldErrors, fieldsFromSchema, moveItem, previewSchema, removeChoice, removeField,
  schemaFromFields, type EditorField,
} from "../utils/formSchema"
import type {FormField} from "../composables/useForm"

const allTypes: FormField[] = [
  {key: "full_name", label: "Full name", type: "text", required: true, help: "As on your ID", placeholder: "Jane Doe"},
  {key: "about", label: "About", type: "textarea", required: false},
  {key: "email", label: "Email", type: "email", required: true},
  {key: "age", label: "Age", type: "number", required: false, min: 0, max: 99, decimals: 2},
  {key: "start", label: "Start", type: "date", required: false},
  {key: "size", label: "Size", type: "select", required: false, options: [{value: "s", label: "Small"}]},
  {key: "days", label: "Days", type: "multiselect", required: false, options: [{value: "mon", label: "Monday"}]},
  {key: "shift", label: "Shift", type: "radio", required: false, options: [{value: "am", label: "Morning"}]},
  {key: "agree", label: "I agree", type: "checkbox", required: true},
]

const field = (over: Partial<EditorField> = {}): EditorField => ({...blankField(), ...over})
const choices = (...labels: string[]) => labels.map((label, i) => ({uid: `c${i}`, label, value: ""}))

describe("form schema editing", () => {
  it("sends back exactly what it loaded when nothing was edited", () => {
    expect(schemaFromFields(fieldsFromSchema(allTypes))).toEqual(allTypes)
  })

  it("keeps a minimum of zero", () => {
    expect(schemaFromFields([field({label: "Age", type: "number", min: 0, max: null})])[0]).toMatchObject({min: 0})
    expect(schemaFromFields([field({label: "Age", type: "number", min: 0, max: null})])[0]).not.toHaveProperty("max")
  })

  it("sends a choice's stored number or true back as it was, until its value is edited", () => {
    const options = [{value: 5, label: "Five"}, {value: true, label: "Yes"}, {value: false, label: "No"}, {value: 2.5, label: "Half"}]
    const [pick] = fieldsFromSchema([{key: "pick", label: "Pick", type: "select", required: false, options}])
    pick.choices[0].label = "Exactly five"
    pick.choices[3].value = "2.75"

    expect(schemaFromFields([pick])[0].options).toEqual([
      {value: 5, label: "Exactly five"}, {value: true, label: "Yes"}, {value: false, label: "No"}, {value: "2.75", label: "Half"},
    ])
  })

  it("starts a new field on whole numbers", () => {
    expect(schemaFromFields([field({label: "Age", type: "number"})])[0]).toMatchObject({decimals: 0})
  })

  it("does not set decimal places on a number field saved without them", () => {
    const old: FormField = {key: "hours", label: "Hours", type: "number", required: false}
    const [hours] = fieldsFromSchema([old])
    expect(schemaFromFields([hours])).toEqual([old])

    hours.decimals = 1
    expect(schemaFromFields([hours])[0]).toMatchObject({decimals: 1})
  })

  it("treats a saved text field turned into a number as new", () => {
    const [name] = fieldsFromSchema([{key: "name", label: "Name", type: "text"}])
    name.type = "number"
    expect(schemaFromFields([name])[0]).toMatchObject({decimals: 0})
  })

  it("opens a seeded definition that holds something other than text", () => {
    const seeded = [
      {key: 7, label: 2027, type: "text", help: 5, placeholder: true, options: "abc"},
      {key: "age", label: "Age", type: "select", options: [{value: 18, label: 18}]},
    ] as unknown as FormField[]

    expect(schemaFromFields(fieldsFromSchema(seeded))).toEqual([
      {key: "7", label: "2027", type: "text", required: false, help: "5", placeholder: "true"},
      {key: "age", label: "Age", type: "select", required: false, options: [{value: 18, label: "18"}]},
    ])
  })

  it("leaves the key out of a new field, so the server makes one from the label", () => {
    expect(schemaFromFields([field({label: "Email"})])[0]).not.toHaveProperty("key")
  })

  it("keeps a saved key when the label changes, so old answers stay in the same column", () => {
    const [saved] = fieldsFromSchema([{key: "full_name", label: "Full name", type: "text"}])
    expect(schemaFromFields([{...saved, label: "Legal name"}])[0]).toMatchObject({key: "full_name", label: "Legal name"})
  })

  it("keeps a saved choice's stored value when its label changes", () => {
    const [size] = fieldsFromSchema([allTypes[5]])
    size.choices[0].label = "Extra small"
    expect(schemaFromFields([size])[0].options).toEqual([{value: "s", label: "Extra small"}])
  })

  it("makes a stored value from each new choice's label", () => {
    const [saved] = schemaFromFields([field({label: "Often", type: "radio", choices: choices("Yes, weekly", "Café", "日本")})])
    expect(saved.options).toEqual([
      {value: "yes_weekly", label: "Yes, weekly"},
      {value: "cafe", label: "Café"},
      {value: "choice", label: "日本"},
    ])
  })

  it("never gives two choices the same generated value, or one already in use further down", () => {
    const list = choices("Other", "Other", "Something")
    list[2].value = "other"
    const [saved] = schemaFromFields([field({label: "Pick", type: "select", choices: list})])
    expect(saved.options?.map(o => o.value)).toEqual(["other_2", "other_3", "other"])
  })

  it("sends a blank choice rather than dropping it, so the server's error lands on that row", () => {
    const [saved] = schemaFromFields([field({label: "Pick", type: "select", choices: choices("A", " ")})])
    expect(saved.options).toEqual([{value: "a", label: "A"}, {value: "", label: ""}])
  })

  it("sends only what the chosen type uses, and still has the rest if the type is switched back", () => {
    const edited = field({
      label: "Q", type: "checkbox", placeholder: "typed earlier", min: 1, max: 2, choices: choices("A"),
    })
    expect(schemaFromFields([edited])[0]).toEqual({label: "Q", type: "checkbox", required: false})

    edited.type = "select"
    expect(schemaFromFields([edited])[0].options).toEqual([{value: "a", label: "A"}])
  })

  it("moves an item and leaves the original list alone", () => {
    const list = ["a", "b", "c"]
    expect(moveItem(list, 2, 0)).toEqual(["c", "a", "b"])
    expect(moveItem(list, 0, 1)).toEqual(["b", "a", "c"])
    expect(list).toEqual(["a", "b", "c"])
  })

  it("ignores a move past either end", () => {
    expect(moveItem(["a", "b"], 0, -1)).toEqual(["a", "b"])
    expect(moveItem(["a", "b"], 1, 2)).toEqual(["a", "b"])
  })

  it("adds a choice after the one being typed in", () => {
    expect(addChoice(choices("A", "B"), 0).map(c => c.label)).toEqual(["A", "", "B"])
    expect(addChoice(choices("A", "B")).map(c => c.label)).toEqual(["A", "B", ""])
  })

  it("empties the last choice instead of removing it, so there is always a row to type in", () => {
    expect(removeChoice(choices("A", "B"), 0).map(c => c.label)).toEqual(["B"])
    expect(removeChoice(choices("A"), 0).map(c => c.label)).toEqual([""])
  })

  it("leaves one blank field when the last one is removed", () => {
    const [name, email] = [field({label: "Name"}), field({label: "Email"})]
    expect(removeField([name, email], 0)).toEqual([email])

    const left = removeField([name], 0)
    expect(left.map(f => f.label)).toEqual([""])
    // A new row, not the old one emptied: its uid is what the page opens.
    expect(left[0].uid).not.toBe(name.uid)
  })

  it("previews every field, with a stand-in where the author has not typed yet", () => {
    const fields = [field({label: ""}), field({label: "Pick", type: "radio", choices: choices("A", "")})]
    const preview = previewSchema(fields)

    expect(preview.map(f => f.label)).toEqual(["Untitled field", "Pick"])
    expect(preview.map(f => f.key)).toEqual(fields.map(f => f.uid))
    // A choice with no label yet is not something a person could pick.
    expect(preview[1].options).toEqual([{value: "a", label: "A"}])
  })
})

describe("server errors on fields", () => {
  const bag = {
    name:                        ["The name field is required."],
    schema:                      ["A form needs at least one field."],
    "schema.1.label":            ["Field 2 needs a label."],
    "schema.1.options.0.label":  ["Choice 1 of field 2 needs a label."],
    "schema.10.label":           ["Field 11 needs a label."],
  }

  it("picks out one field's errors by what they are about", () => {
    expect(fieldErrors(bag, 1)).toEqual({
      label:             ["Field 2 needs a label."],
      "options.0.label": ["Choice 1 of field 2 needs a label."],
    })
  })

  it("does not read field 11's error as field 2's", () => {
    expect(fieldErrors({"schema.10.label": ["x"]}, 1)).toEqual({})
  })

  it("lists the fields to open, once each", () => {
    expect(brokenFields(bag)).toEqual([1, 10])
    expect(brokenFields({name: ["x"], schema: ["y"]})).toEqual([])
  })

  it("groups the errors that one edit elsewhere can fix", () => {
    const groups = errorGroups([
      field({type: "number"}),
      field({type: "select", choices: choices("A", "B")}),
    ])
    // A reused key can be fixed on either field, a range on either end, a
    // repeated stored value on either choice.
    expect(groups).toContainEqual(["schema.0.key", "schema.1.key"])
    expect(groups).toContainEqual(["schema.0.min", "schema.0.max"])
    expect(groups).toContainEqual(["schema.1.options.0.value", "schema.1.options.1.value"])
  })
})
