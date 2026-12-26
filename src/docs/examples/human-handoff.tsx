// docs: approving | Handoff to a person
import { HumanHandoff } from "@/registry/default/components/human-handoff"

/** Stands in for a request to your server. */
const save = () => new Promise((resolve) => setTimeout(resolve, 700))

export default function Example() {
  return (
    <HumanHandoff
      handoff={{
        title: "Find the missing refund",
        reason: "I stopped because the bank only answers a named contact.",
        open: [{ id: "where", question: "Where is the money now?", who: "Priya in finance" }],
        changes: [{ id: "reply", label: "Told Tomas we are looking into it" }],
        known: [
          { id: "sent", text: "We sent €129.00.", source: { title: "Payments", excerpt: "Status: sent." } },
          { id: "account", text: "The account number is right.", source: { title: "Email", excerpt: "Tomas says so.", checked: false } },
        ],
        tried: [{ id: "bank", label: "Asked the bank", result: "They refused.", outcome: "failed" }],
      }}
      onTakeOver={save}
      onGiveBack={save}
      onSolved={save}
    />
  )
}
