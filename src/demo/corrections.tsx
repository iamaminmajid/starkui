import { CorrectionsLog } from "@/registry/default/components/corrections-log"
import type { Correction, Mistake } from "@/registry/default/lib/corrections"

const today = new Date()
/** A time on a day before today, so the demo never looks old. */
const ago = (days: number, hour = 11) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - days, hour)

const startMistakes: Mistake[] = [
  {
    id: "part-refund",
    label: "Refunds the full order when one item is broken",
    fix: { text: "Refund only the damaged item, unless the customer returns everything.", at: ago(14, 9), checkedSince: 21 },
  },
  { id: "promise", label: "Promises a date nobody confirmed" },
  {
    id: "formal",
    label: "Too formal with regular customers",
    fix: { text: "Use the first name if the customer has ordered before.", at: ago(19, 9), checkedSince: 26 },
  },
  { id: "contact", label: "Uses an old billing contact" },
]

type Entry = [
  id: string,
  days: number,
  person: string,
  run: string,
  field: string,
  before: string,
  after: string,
  mistakeId: string | null,
  extra?: Partial<Correction>,
]

const entries: Entry[] = [
  ["1", 1, "Lena", "Refund Tomas Lind", "Refund amount", "€126.00", "€42.00", "part-refund", { note: "Only one of three boxes was broken." }],
  ["2", 2, "Jonas", "Reply to Ines Calder", "Delivery date", "It will arrive on Friday.", "I will write to you when the carrier confirms a date.", "promise", { sortedBy: "agent" }],
  ["3", 4, "Lena", "Refund Priya Nair", "Refund amount", "€98.50", "€19.50", "part-refund", { sortedBy: "agent" }],
  ["4", 5, "Amara", "Invoice for Halden Logistics", "Recipient", "J. Brandt", "Anke Vogt", "contact"],
  ["5", 8, "Jonas", "Reply to Femi Adu", "Delivery date", "You will have it before the weekend.", "The carrier has not given a date yet.", "promise"],
  ["6", 8, "Jonas", "Reply to Femi Adu", "Apology", "", "Sorry about the wait.", null],
  ["7", 12, "Lena", "Refund Oskar Weil", "Refund amount", "€210.00", "€70.00", "part-refund", { workedAt: ago(15) }],
  ["8", 16, "Amara", "Reply to Noor Haddad", "Delivery date", "Your parcel arrives tomorrow.", "Your parcel left our warehouse today.", "promise"],
  ["9", 20, "Lena", "Refund Mira Osei", "Refund amount", "€84.00", "€28.00", "part-refund"],
  ["10", 22, "Jonas", "Reply to Ravi Menon", "Greeting", "Dear Mr. Menon,", "Hi Ravi,", "formal"],
  ["11", 25, "Amara", "Reply to Sofia Brandt", "Greeting", "Dear Ms. Brandt,", "Hi Sofia,", "formal"],
  ["12", 27, "Lena", "Refund Jonah Pike", "Refund amount", "€150.00", "€50.00", "part-refund"],
]

const startCorrections = entries.map(
  ([id, days, person, title, field, before, after, mistakeId, extra]): Correction => ({
    id,
    at: ago(days),
    person,
    run: { id: title, title },
    field,
    before,
    after,
    mistakeId,
    sortedBy: "person",
    ...extra,
  })
)

export const startLog = { corrections: startCorrections, mistakes: startMistakes }
export type DemoLog = typeof startLog

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type CorrectionsDemoProps = {
  log: DemoLog
  onLogChange: (change: (log: DemoLog) => DemoLog) => void
  openId?: string
  className?: string
}

export function CorrectionsDemo({ log: { corrections, mistakes }, onLogChange, openId, className }: CorrectionsDemoProps) {
  return (
    <CorrectionsLog
      corrections={corrections}
      mistakes={mistakes}
      from={ago(30, 0)}
      to={ago(0, 23)}
      periodLabel="in the last 30 days"
      coverage={{ checked: 48, total: 79 }}
      defaultOpenId={openId}
      onSort={(id, mistakeId) =>
        onLogChange((log) => ({
          ...log,
          corrections: log.corrections.map((item) => (item.id === id ? { ...item, mistakeId, sortedBy: "person" } : item)),
        }))
      }
      onSaveFix={async (id, text) => {
        await wait(700)
        onLogChange((log) => ({
          ...log,
          mistakes: log.mistakes.map((item) => (item.id === id ? { ...item, fix: { text, at: new Date(), checkedSince: 0 } } : item)),
        }))
      }}
      className={className}
    />
  )
}
