// docs: approving | Questions
import { AgentQuestion } from "@/registry/default/components/agent-question"

/** Stands in for sending the answer to your agent. */
const send = () => new Promise((resolve) => setTimeout(resolve, 900))

export default function Example() {
  return (
    <AgentQuestion
      question="How should the present get to Graz?"
      reason="On time costs extra, and I have no rule for that."
      options={[
        {
          id: "new",
          label: "Send a second parcel",
          outcome: "Arrives 30 December. Costs us €6.90.",
          steps: [{ label: "Send a new set to Graz" }, { label: "Refund the shipping", asksFirst: true }],
          unchecked: "if the first parcel can still be stopped.",
          suggestedBecause: "it is the only way to be there in time.",
        },
        { id: "redirect", label: "Redirect the parcel", outcome: "Arrives 4 January. Free." },
      ]}
      untilAnswered="Until you answer, the parcel keeps going to Vienna."
      onAnswer={send}
    />
  )
}
