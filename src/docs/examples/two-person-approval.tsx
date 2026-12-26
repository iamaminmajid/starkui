// docs: approving | Two-person approval
import { useState } from "react"

import { TwoPersonApproval } from "@/registry/default/components/two-person-approval"
import { requestVersion, type PersonDecision, type TwoPersonRequest } from "@/registry/default/lib/two-person-approval"

const request: TwoPersonRequest = {
  id: "pay-1187",
  title: "Pay €18,400.00 to Nordfracht",
  approveLabel: "Pay",
  reason: "The bank account is new.",
  undoable: false,
  details: [
    { label: "Amount", value: "€18,400.00" },
    { label: "Account", before: "DE•• 4410", value: "LT•• 7302" },
  ],
  points: [
    { id: "unpaid", text: "It was not paid before.", source: { title: "Payments", excerpt: "No payment found." } },
    { id: "account", text: "The account is theirs.", source: { title: "Email", excerpt: "Only named here.", checked: false } },
  ],
  requestedBy: { id: "priya", name: "Priya Nair" },
  approvers: [
    { id: "lea", name: "Lea Brandt" },
    { id: "jonas", name: "Jonas Keller" },
  ],
}

const me = { id: "lea", name: "Lea Brandt" }

const first: PersonDecision = {
  person: { id: "jonas", name: "Jonas Keller" },
  at: new Date(Date.now() - 25 * 60 * 1000),
  version: requestVersion(request),
  checks: { unpaid: { result: "right" } },
}

export default function Example() {
  const [approvals, setApprovals] = useState([first])
  const [rejection, setRejection] = useState<PersonDecision>()
  const [paid, setPaid] = useState(false)

  return (
    <TwoPersonApproval
      me={me}
      request={request}
      approvals={approvals}
      rejection={rejection}
      result={paid ? { status: "done", text: "The bank accepted it." } : undefined}
      // On a real server, the person and the time come from the login and the server's clock.
      onApprove={(answer) => {
        setApprovals([...approvals, { ...answer, person: me, at: new Date() }])
        setPaid(true)
      }}
      onReject={(answer) => setRejection({ ...answer, person: me, at: new Date() })}
    />
  )
}
