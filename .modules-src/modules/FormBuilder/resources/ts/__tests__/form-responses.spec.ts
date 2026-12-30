import {describe, expect, it} from "vitest"
import {answerTo, askedAs, removedAnswers, type FormResponse} from "../utils/formResponses"
import type {FormField} from "../composables/useForm"

const response: FormResponse = {
  id: 1, user: null, createdAt: "2027-01-15T20:00:00+00:00",
  answers: [
    {key: "full_name", label: "Full name", type: "text", value: "Jane", display: "Jane"},
    {key: "size", label: "Size", type: "select", value: "s", display: "Small"},
    {key: "note", label: "Note", type: "text", value: null, display: null},
  ],
}
const field = (key: string, label: string): FormField => ({key, label, type: "text"})

describe("reading responses after the form changed", () => {
  it("says what was asked when the question has been reworded since", () => {
    expect(askedAs(response, field("full_name", "Legal name for the contract"))).toBe("Full name")
    expect(askedAs(response, field("full_name", "Full name"))).toBeNull()
  })

  it("has no answer to a question added later", () => {
    expect(answerTo(response, field("phone", "Phone"))).toBeUndefined()
    expect(askedAs(response, field("phone", "Phone"))).toBeNull()
  })

  it("finds the answers that have no column any more, and skips the empty ones", () => {
    expect(removedAnswers(response, [field("full_name", "Full name")]).map(a => a.key)).toEqual(["size"])
  })
})
