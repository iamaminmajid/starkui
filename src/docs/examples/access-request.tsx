// docs: settings | Access request
import { useState } from "react"

import { AccessRequest } from "@/registry/default/components/access-request"
import {
  createGrant,
  type AccessGrant,
  type AccessRequest as AccessRequestData,
  type AccessUse,
} from "@/registry/default/lib/access-request"

const request: AccessRequestData = {
  id: "payments-emil",
  title: "Open Emil’s payment records",
  agent: "Support",
  minutes: 60,
  parts: [
    { id: "payments", label: "See his payments", kind: "read", unchecked: "if this opens only Emil’s payments." },
    { id: "cancel", label: "Cancel a second charge", kind: "change", optional: true },
  ],
}

export default function Example() {
  const [grant, setGrant] = useState<AccessGrant | null>(null)
  const [denied, setDenied] = useState(false)
  const [uses, setUses] = useState<AccessUse[]>([])

  return (
    <AccessRequest
      request={request}
      reason="I need to see if the second charge is real."
      ifDenied="I ask finance to look."
      grant={grant}
      denied={denied}
      uses={uses}
      // All three belong on your server. It also has to close the access when the time is up.
      onAllow={(choice) => {
        setGrant(createGrant(request, choice, Date.now(), "Lea Brandt"))
        setUses([{ id: "1", at: Date.now(), label: "Opened the payments from December", partId: "payments" }])
      }}
      onDeny={() => setDenied(true)}
      onTakeBack={() => setGrant((now) => now && { ...now, ended: { at: Date.now(), reason: "person", by: "Lea Brandt" } })}
    />
  )
}
