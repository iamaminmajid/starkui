import { useEffect, useId, useRef, useState, type ReactNode } from "react"
import { Mail, Package, ScrollText } from "lucide-react"

import { ApprovalBar } from "@/registry/default/components/approval-bar"
import { DecisionReceipt } from "@/registry/default/components/decision-receipt"
import { SourceList, SourcesProvider } from "@/registry/default/components/sources"
import {
  fingerprintReceipt,
  receiptFromRun,
  type DecisionReceipt as Receipt,
  type LaterCheck,
  type ReceiptEvidence,
} from "@/registry/default/lib/decision-receipt"
import { cn } from "@/lib/utils"

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// Made-up receipts. Times count back from now, so the demo never looks old.
const ago = (days: number, time: string) => {
  const date = new Date()
  date.setDate(date.getDate() - days)
  const [hours, minutes] = time.split(":").map(Number)
  date.setHours(hours!, minutes!, 0, 0)
  return date
}

const evidence: ReceiptEvidence[] = [
  {
    id: "email",
    text: "The big lid arrived cracked, and Mira wrote one day after delivery.",
    source: { title: "Email", meta: "with 1 photo", excerpt: "“The box looked fine but the big lid is cracked right through.”" },
  },
  {
    id: "policy",
    text: "She should get the full price back.",
    source: { title: "Refund policy", meta: "Section 3", excerpt: "Damaged goods are refunded in full if reported within 14 days of delivery." },
  },
  {
    id: "warehouse",
    text: "No replacement is on its way.",
    source: { title: "Warehouse", checked: false, excerpt: "The warehouse did not answer after 3 tries." },
  },
]

const details = [
  { label: "Amount", value: "€84.00" },
  { label: "To", value: "Mira Osei, card ending 2207" },
  { label: "Order", value: "#20871" },
]

const refund: Receipt = {
  id: "R-2041",
  title: "Refund Mira Osei",
  agent: "Support",
  approval: { type: "person", name: "Lea Brandt", at: ago(2, "10:15") },
  reason: "€84 is over the limit of €50.",
  note: "Fine by me. Jonas will check the shelf tomorrow.",
  details,
  evidence: evidence.map((item) => ({ ...item, opened: item.id !== "policy" })),
  outcome: "done",
  result: "€84.00 went back to the original card.",
}

const refundLater: LaterCheck[] = [
  { id: "shelf", evidenceId: "warehouse", text: "No replacement was sent.", by: "Jonas Adeyemi", at: ago(1, "08:40") },
]

/** Made from a run in the history that has no approval on record. */
const discount = receiptFromRun(
  {
    id: "discount",
    title: "Give Priya Nair 10% off",
    agent: "Support",
    startedAt: ago(2, "10:15"),
    outcome: "done",
    result: "The discount is on the account and ends in 30 days.",
  },
  { id: "R-2038", details: [{ label: "Discount", value: "10% for 30 days" }, { label: "Customer", value: "Priya Nair" }] }
)

const invoice: Receipt = {
  id: "R-2029",
  title: "Pay the invoice from Nordlicht Packaging",
  agent: "Billing",
  approval: { type: "person", name: "Jonas Adeyemi", at: ago(9, "14:02") },
  reason: "Every payment needs a person.",
  details: [
    { label: "Amount", value: "€1,120.00", proposed: "€1,210.00" },
    { label: "To", value: "Nordlicht Packaging" },
  ],
  evidence: [
    {
      id: "invoice",
      text: "The invoice is for 400 large lids.",
      source: { title: "Invoice", meta: "No. 5512", excerpt: "400 lids, large. Total €1,120.00." },
      opened: true,
    },
    {
      id: "delivery",
      text: "All 400 lids arrived.",
      source: { title: "Delivery note", excerpt: "Received: 400. Signed in the warehouse." },
      opened: true,
    },
  ],
  outcome: "done",
  result: "Paid by bank transfer.",
}
// What somebody with access to the database could do afterwards. The fingerprint still belongs to the original.
const invoiceEdited: Receipt = { ...invoice, details: [{ label: "Amount", value: "€7,120.00" }, invoice.details![1]!] }

const examples = {
  approved: { label: "Approved" },
  missing: { label: "No approval" },
  changed: { label: "Edited later" },
  own: { label: "Make one" },
}
type Example = keyof typeof examples

function useFingerprint(receipt: Receipt) {
  const [fingerprint, setFingerprint] = useState<string>()
  useEffect(() => {
    // Without https the browser can't make one. The receipt then says that it has none.
    fingerprintReceipt(receipt).then(setFingerprint, () => {})
  }, [receipt])
  return fingerprint
}

const link = (receipt: Receipt) => `https://example.com/receipts/${receipt.id}`

const icons: Record<string, ReactNode> = { email: <Mail />, policy: <ScrollText />, warehouse: <Package /> }

/** Decide for yourself. The receipt then holds what you really opened, and when you decided. */
function MakeOne() {
  const [activeId, setActiveId] = useState<string | null>(null)
  const opened = useRef(new Set<string>())
  const [made, setMade] = useState<{ receipt: Receipt; fingerprint?: string }>()

  const record = async (outcome: "done" | "rejected", at: Date) => {
    const receipt: Receipt = {
      ...refund,
      id: "R-2042",
      approval: { type: "person", name: "you", at },
      note: undefined,
      evidence: evidence.map((item) => ({ ...item, opened: opened.current.has(item.id) })),
      outcome,
      result: outcome === "done" ? refund.result : "No money was sent.",
    }
    // In a real app, your server does this.
    setMade({ receipt, fingerprint: await fingerprintReceipt(receipt).catch(() => undefined) })
  }

  if (made) {
    return (
      <>
        <DecisionReceipt {...made} link={link(made.receipt)} className="animate-agent-rise motion-reduce:animate-none" />
        <button
          type="button"
          onClick={() => {
            opened.current.clear()
            setActiveId(null)
            setMade(undefined)
          }}
          className="mt-4 rounded-lg px-3 py-1.5 text-[0.8125rem] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          Decide again
        </button>
      </>
    )
  }

  return (
    <SourcesProvider
      activeId={activeId}
      onActiveIdChange={(id) => {
        if (id) opened.current.add(id)
        setActiveId(id)
      }}
      sources={evidence.map(({ id, source }) => ({ id, ...source!, excerpt: source!.excerpt, icon: icons[id] }))}
    >
      <p className="mb-5 max-w-prose text-sm/5.5 text-pretty">
        Mira’s lid arrived cracked, and the agent wants to refund her. Open what you want to see, then decide. The receipt keeps what you opened.
      </p>
      <SourceList className="mb-5" />
      <ApprovalBar
        title="Refund €84.00"
        description="To the original card. Can’t be undone."
        warning="Check that no replacement is on its way."
        approveLabel="Refund"
        runningTitle="Refunding €84.00"
        doneTitle="€84.00 refunded"
        undoSeconds={3}
        onApprove={async () => {
          const at = new Date(Date.now() - 3000)
          await wait(900)
          await record("done", at)
        }}
        onReject={() => void record("rejected", new Date())}
      />
    </SourcesProvider>
  )
}

export function ReceiptDemo({ className }: { className?: string }) {
  const name = useId()
  const [example, setExample] = useState<Example>("approved")
  const refundMark = useFingerprint(refund)
  const invoiceMark = useFingerprint(invoice)

  return (
    <div className={className}>
      <div role="radiogroup" aria-label="Example" className="mb-6 grid grid-cols-2 rounded-lg bg-muted p-0.5 sm:grid-cols-4">
        {(Object.keys(examples) as Example[]).map((id) => (
          <label
            key={id}
            className={cn(
              "flex h-8 cursor-pointer items-center justify-center rounded-md border border-transparent px-3 text-[0.8125rem] font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground has-focus-visible:outline-2 has-focus-visible:outline-ring",
              example === id && "border-border bg-background text-foreground shadow-xs dark:bg-foreground/12"
            )}
          >
            <input type="radio" name={name} checked={example === id} onChange={() => setExample(id)} className="sr-only" />
            {examples[id].label}
          </label>
        ))}
      </div>
      {example === "approved" && <DecisionReceipt receipt={refund} later={refundLater} fingerprint={refundMark} link={link(refund)} />}
      {example === "missing" && <DecisionReceipt receipt={discount} link={link(discount)} />}
      {example === "changed" && <DecisionReceipt receipt={invoiceEdited} fingerprint={invoiceMark} link={link(invoice)} />}
      {example === "own" && <MakeOne />}
    </div>
  )
}
