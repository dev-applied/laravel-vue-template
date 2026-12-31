import {describe, expect, it} from "vitest"
import {answerTo, askedAs, questionsThatFit, questionWidth, removedAnswers, splitAnswers, type FormResponse} from "../utils/formResponses"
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

  it("separates the questions the form still asks from the rest, answered or not", () => {
    const {current, removed} = splitAnswers(response, [field("full_name", "Full name")])
    expect(current.map(a => a.key)).toEqual(["full_name"])
    expect(removed.map(a => a.key)).toEqual(["size", "note"])
  })
})

describe("how many questions get a column", () => {
  const texts = (count: number): FormField[] => Array.from({length: count}, (_, i) => field(`q${i}`, `Q${i}`))
  const email: FormField = {key: "email", label: "Email", type: "email"}

  it("takes as many as fit beside the date and the button", () => {
    // 1440 wide with the side menu open leaves 1152 for the table.
    expect(questionsThatFit(1152, texts(9))).toBe(5)
    expect(questionsThatFit(802, texts(9))).toBe(3)
  })

  it("counts an email question as wider, so that an address stays on one line", () => {
    expect(questionWidth(email)).toBeGreaterThan(questionWidth(texts(1)[0]))
    expect(questionsThatFit(1152, [texts(1)[0], email, ...texts(7)])).toBe(4)
    expect(questionsThatFit(1152, [...texts(5), email])).toBe(5)
  })

  it("never leaves a column out that has room, or the table without one", () => {
    expect(questionsThatFit(1152, texts(3))).toBe(3)
    expect(questionsThatFit(0, texts(9))).toBe(1)
    expect(questionsThatFit(0, [email])).toBe(1)
    expect(questionsThatFit(1152, [])).toBe(0)
  })
})
