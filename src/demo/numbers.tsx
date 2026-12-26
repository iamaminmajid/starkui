import { AgentSteps } from "@/registry/default/components/agent-steps"
import { ApprovalBar } from "@/registry/default/components/approval-bar"
import { figureComponents, NumberTrace, NumberTraceProvider } from "@/registry/default/components/number-trace"
import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import { checkAnswer, replaceFigure, type Figure } from "@/registry/default/lib/number-trace"
import type { DemoRun } from "@/demo/runs"
import { useDemoRun } from "@/demo/use-demo-run"

export const numbersRun = {
  id: "numbers",
  title: "Sum up December",
  detail: "Finance, 8 min ago",
}

const from = "Lea Brandt in the team channel"
const message = "How is December going compared to November? I need the numbers for the meeting at 11."

const play: Pick<DemoRun, "steps" | "sources" | "answer"> = {
  steps: [
    { id: "1", label: "Read the orders", detail: "376 paid", seconds: 9 },
    { id: "2", label: "Read the refunds", detail: "11 entries", seconds: 6 },
    { id: "3", label: "Opened the November report", seconds: 5 },
    { id: "4", label: "Looked for the carrier invoices", detail: "week 52 is missing", seconds: 17, failed: true },
  ],
  answer: [
    "December is going well. From the 1st to the 24th we sold [€31,480.50](#figure-revenue). That is [18%](#figure-growth) more than in the same days of November.",
    "- **Average order:** [€83.72](#figure-average)\n- **Refunds:** [€1,136.50](#figure-refunds), or [4.6%](#figure-refund_rate) of sales\n- **Shipping:** [€4,105.60](#figure-shipping)",
    "Cracked lids seem to be behind about 40% of the refunds.",
  ].join("\n\n"),
  sources: [],
}

const euro = { style: "currency", currency: "EUR" } as const
const percent = { style: "percent", maximumFractionDigits: 1 } as const
const orders = { title: "Orders", detail: "paid 1 to 24 December" }

const largest = [
  { id: "20788", label: "Order #20788", detail: "9 December", value: 412 },
  { id: "20851", label: "Order #20851", detail: "17 December", value: 389 },
  { id: "20690", label: "Order #20690", detail: "2 December", value: 318 },
  { id: "20817", label: "Order #20817", detail: "13 December", value: 274.5 },
  { id: "20745", label: "Order #20745", detail: "6 December", value: 249 },
]

const figures: Figure[] = [
  { id: "revenue", label: "Sales in December", format: euro, type: "rows", how: "sum", rows: largest, rest: { count: 371, value: 29838 }, source: orders },
  { id: "orders", label: "Orders in December", type: "rows", how: "count", rows: largest, rest: { count: 371 }, source: orders },
  {
    id: "november",
    label: "Sales in November",
    format: euro,
    type: "source",
    value: 26712,
    source: { title: "November report", detail: "page 2", excerpt: "Paid orders, 1 to 24 November: €26,712.00" },
  },
  { id: "growth", label: "Growth since November", format: percent, type: "formula", formula: "(revenue - november) / november" },
  { id: "average", label: "Average order", format: euro, type: "formula", formula: "revenue / orders" },
  {
    id: "refunds",
    label: "Refunds in December",
    format: euro,
    type: "rows",
    how: "sum",
    source: { title: "Refunds", detail: "sent 1 to 24 December" },
    rows: [
      { id: "1", label: "Order #20817", detail: "Cracked lid", value: 274.5 },
      { id: "2", label: "Order #20745", detail: "Arrived too late", value: 249 },
      { id: "3", label: "Order #20699", detail: "Wrong color", value: 129 },
      { id: "4", label: "Order #20731", detail: "Changed their mind", value: 118 },
      { id: "5", label: "Order #20760", detail: "Cracked lid", value: 96.5 },
      { id: "6", label: "Order #20846", detail: "Cracked lid", value: 84 },
      { id: "7", label: "Order #20802", detail: "Changed their mind", value: 84 },
      { id: "8", label: "Order #20714", detail: "Cracked lid", value: 62.5 },
      { id: "9", label: "Order #20779", detail: "Part missing", value: 39 },
      { id: "10", label: "Order #20655", value: 318, leftOut: "Test order" },
      { id: "11", label: "Order #20702", value: 129, leftOut: "Exchanged, so no money went back" },
    ],
  },
  { id: "refund_rate", label: "Refunds compared to sales", format: percent, type: "formula", formula: "refunds / revenue" },
  {
    id: "shipping",
    label: "Shipping in December",
    format: euro,
    type: "rows",
    how: "sum",
    source: { title: "Carrier invoices", detail: "weeks 49 to 52" },
    rows: [
      { id: "49", label: "Week 49", value: 1204.3 },
      { id: "50", label: "Week 50", value: 1388.9 },
      { id: "51", label: "Week 51", value: 1512.4 },
      { id: "52", label: "Week 52", detail: "The invoice is not here yet", value: null },
    ],
  },
]

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type NumbersDemoProps = {
  /** Shows everything at once, for a run the person has already seen. */
  instant: boolean
  /** The answer with the person's corrections. Kept by the demo, so it is still there when you come back. */
  text?: string
  onTextChange: (text: string) => void
  outcome?: "done" | "rejected"
  onOutcome: (outcome: "done" | "rejected") => void
}

/** An answer full of numbers. One is wrong, one has a row missing and one has no calculation at all. */
export function NumbersDemo({ instant, text: corrected, onTextChange, outcome, onOutcome }: NumbersDemoProps) {
  const { steps, text: played, phase } = useDemoRun(play, instant)
  const text = corrected ?? played
  const ready = phase === "ready"
  const { differs, unchecked } = checkAnswer(text, figures)
  const warnings = [
    differs > 0 && `${differs} ${differs === 1 ? "number doesn’t match its" : "numbers don’t match their"} calculation.`,
    unchecked > 0 && `${unchecked} not checked.`,
  ].filter(Boolean)

  return (
    <NumberTraceProvider
      text={text}
      figures={figures}
      streaming={!ready}
      onCorrect={outcome ? undefined : (mention, next) => onTextChange(replaceFigure(text, mention, next))}
    >
      <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_21.5rem]">
        <main className="flex min-h-0 flex-col">
          <div className="flex-1 overflow-auto px-4 pt-7 pb-5 md:px-6">
            <div className="mx-auto max-w-155">
              <div className="mb-1.5 text-xs text-muted-foreground">{from}</div>
              <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">{message}</p>
              <AgentSteps steps={steps} working={phase === "working"} className="mb-4.5" />
              <StreamingAnswer text={text} streaming={!ready} components={figureComponents} />
            </div>
          </div>
          {ready && (
            <div className="px-2.5 pb-3 md:px-6 md:pb-5">
              <ApprovalBar
                title="Send this to the team channel"
                description="14 people can read it."
                warning={warnings.length > 0 ? warnings.join(" ") : undefined}
                approveLabel="Send"
                shortcut
                runningTitle="Sending to the team channel"
                doneTitle="Sent to the team channel"
                defaultStatus={outcome}
                onApprove={() => wait(1000)}
                onReject={() => onOutcome("rejected")}
                onStatusChange={(status) => status === "done" && onOutcome("done")}
                className="mx-auto max-w-161"
              />
            </div>
          )}
        </main>
        <aside aria-label="Numbers" className="overflow-auto border-t px-3.5 py-5 lg:border-t-0 lg:border-l">
          {phase !== "working" && <NumberTrace />}
        </aside>
      </div>
    </NumberTraceProvider>
  )
}
