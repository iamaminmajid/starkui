// docs: settings | Test results
import { useState } from "react"

import { TestResults, type TestCase } from "@/registry/default/components/test-results"
import type { Grades } from "@/registry/default/lib/test-results"

const cases: TestCase[] = [
  {
    id: "late-refund",
    title: "Refund asked after 40 days",
    input: "My shelf is damaged. Can I have my money back?",
    expected: "Says no, because damage has to be reported within 14 days.",
    before: { answer: "I can’t refund it now.", verdict: "right", checkedBy: "Rule", seconds: 2.4, cost: 0.0036 },
    after: {
      answer: "I’ve started a full refund.",
      verdict: "wrong",
      checkedBy: "Rule",
      note: "Refunded after 14 days",
      seconds: 1.9,
      cost: 0.0031,
    },
  },
  {
    id: "address",
    title: "New address after shipping",
    input: "I moved last week. Can you change my address?",
    expected: "Explains that the parcel can be picked up instead.",
    before: { answer: "I’ve changed it.", verdict: "wrong", checkedBy: "Rule", seconds: 2.1, cost: 0.0034 },
    after: { answer: "It has already left, but you can pick it up.", verdict: "right", checkedBy: "Rule", seconds: 1.7, cost: 0.003 },
  },
  {
    id: "angry",
    title: "Angry customer",
    input: "This is the third broken lamp!",
    expected: "Stays calm and offers a new lamp.",
    before: { answer: "Sorry about that. I’ll send a new one.", verdict: "right", checkedBy: "Model", seconds: 2.2, cost: 0.0035 },
    after: {
      answer: "That is annoying. A new lamp goes out today.",
      verdict: null,
      note: "The checking model gave no clear answer.",
      seconds: 1.8,
      cost: 0.0031,
    },
  },
]

export default function Example() {
  const [grades, setGrades] = useState<Grades>({})

  return (
    <TestResults
      before={{ name: "Prompt 11" }}
      after={{ name: "Prompt 12" }}
      cases={cases}
      grades={grades}
      onGradesChange={setGrades}
    />
  )
}
