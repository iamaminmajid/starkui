"use client"

import * as React from "react"
import { createPortal } from "react-dom"
import { Ban, Bot, Check, ChevronDown, CircleHelp, Copy, Link2, LoaderCircle, Printer, TriangleAlert } from "lucide-react"

import {
  canonicalReceipt,
  checkSeal,
  decisionText,
  detailsTitle,
  formatMoment,
  openEvidence,
  outcomeText,
  receiptGaps,
  receiptToText,
  sealText,
  wasChecked,
  type DecisionReceipt as Receipt,
  type LaterCheck,
  type ReceiptEvidence,
  type SealState,
} from "@/registry/default/lib/decision-receipt"
import { cn } from "@/lib/utils"

const button =
  "inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[0.8125rem] font-medium text-muted-foreground transition-[transform,background-color,color] hover:bg-muted hover:text-foreground active:scale-97 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-4 [&_svg]:stroke-[1.75]"

const small = "text-[0.8125rem]/5 text-muted-foreground"

// Paper is white, also when the screen is dark. The same colors as the light theme.
const paper = {
  colorScheme: "light",
  "--background": "#ffffff",
  "--foreground": "#151517",
  "--card": "#ffffff",
  "--card-foreground": "#151517",
  "--muted": "#f5f5f6",
  "--muted-foreground": "#55555c",
  "--border": "rgb(0 0 0 / 0.2)",
  "--attention": "#0067db",
  "--attention-soft": "#e8f2ff",
  "--success": "#0f7a4a",
} as React.CSSProperties

/** Compares the receipt with its fingerprint. Starts again when either of them changes. */
function useSeal(receipt: Receipt, fingerprint?: string): SealState {
  const key = `${fingerprint ?? ""} ${canonicalReceipt(receipt)}`
  const [result, setResult] = React.useState<{ key: string; state: SealState }>()
  const latest = React.useRef(receipt)
  React.useLayoutEffect(() => {
    latest.current = receipt
  })

  React.useEffect(() => {
    let stale = false
    void checkSeal(latest.current, fingerprint).then((state) => {
      if (!stale) setResult({ key, state })
    })
    return () => {
      stale = true
    }
  }, [key, fingerprint])

  if (!fingerprint?.trim()) return "none"
  return result?.key === key ? result.state : "checking"
}

function Section({ title, note, order, children }: { title: string; note?: React.ReactNode; order: number; children: React.ReactNode }) {
  const id = React.useId()
  return (
    <section
      aria-labelledby={id}
      className="animate-agent-in motion-reduce:animate-none print:animate-none"
      style={{ animationDelay: `${order * 90}ms` }}
    >
      <div className="flex items-baseline justify-between gap-3 border-b pb-2 text-[0.8125rem]">
        <h3 id={id} className="font-medium text-muted-foreground">
          {title}
        </h3>
        {note}
      </div>
      {children}
    </section>
  )
}

function Fact({ label, unknown, children }: { label: string; unknown?: boolean; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 py-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("wrap-anywhere", unknown && "text-attention")}>{children}</dd>
    </div>
  )
}

type EvidenceProps = { item: ReceiptEvidence; checks: LaterCheck[]; timeZone?: string; print: boolean }

function Evidence({ item, checks, timeZone, print }: EvidenceProps) {
  const id = React.useId()
  const [pressed, setPressed] = React.useState(false)
  const open = pressed || print
  const checked = wasChecked(item)
  const settled = checks.length > 0
  const { source } = item
  const label = checked ? source?.title : settled ? "Not checked then" : "Not checked"
  const tag = cn(
    "inline-flex min-h-5.5 items-center gap-1 rounded-md px-2 text-xs font-medium",
    checked || settled ? "bg-muted text-muted-foreground inset-ring inset-ring-border" : "bg-attention-soft text-attention"
  )

  return (
    <li className="break-inside-avoid py-3 print:py-2">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5">
        <div className="min-w-0 flex-1 basis-64">
          {item.text}
          {item.opened !== undefined && <div className={small}>{item.opened ? "Opened before deciding" : "Shown, but not opened before deciding"}</div>}
        </div>
        {source?.excerpt && !print ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setPressed(!pressed)}
            className={cn(tag, "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring")}
          >
            {label}
            <ChevronDown
              aria-hidden
              className={cn("size-3 transition-transform duration-250 motion-reduce:transition-none", open && "rotate-180")}
            />
          </button>
        ) : (
          <span className={tag}>{label}</span>
        )}
      </div>
      {source?.excerpt && (
        <div
          id={id}
          inert={!open}
          className={cn(
            "grid transition-[grid-template-rows] duration-400 ease-out motion-reduce:transition-none",
            open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
          )}
        >
          <div className="min-h-0 overflow-hidden">
            <div className={cn(small, "mt-2 rounded-lg bg-muted px-3 py-2 wrap-anywhere")}>
              <span className="font-medium text-foreground">
                {source.title}
                {source.meta && `, ${source.meta}`}
              </span>
              <br />
              {source.excerpt}
            </div>
          </div>
        </div>
      )}
      {checks.map((check) => (
        <Later key={check.id} check={check} timeZone={timeZone} className="mt-2 border-l-2 pl-3" />
      ))}
    </li>
  )
}

function Later({ check, timeZone, className }: { check: LaterCheck; timeZone?: string; className?: string }) {
  return (
    <div className={className}>
      {check.text}
      <div className={small}>
        Found out later by {check.by}, {formatMoment(check.at, timeZone) ?? "time not recorded"}
      </div>
    </div>
  )
}

function Unknown({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex gap-3 py-3 text-foreground [&>svg]:text-attention">
      <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75]" />
      {children}
    </p>
  )
}

function Seal({ state, fingerprint, print }: { state: SealState; fingerprint?: string; print: boolean }) {
  const fine = state === "intact" || state === "checking"
  const hash = fingerprint?.trim()
  return (
    <footer data-slot="decision-receipt-seal" data-state={state} className="flex break-inside-avoid gap-3 rounded-b-2xl border-t bg-muted px-4 py-3.5 text-[0.8125rem]/5 @lg:px-6 print:rounded-none">
      <span aria-hidden className="mt-0.5">
        {state === "checking" ? (
          <LoaderCircle className="size-4 animate-spin text-muted-foreground" />
        ) : state === "intact" ? (
          <svg viewBox="0 0 24 24" className="size-4 fill-none stroke-success stroke-[2.5]">
            <path
              d="m5 12.5 4.5 4.5L19 7"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={24}
              className="animate-agent-check motion-reduce:animate-none print:animate-none"
            />
          </svg>
        ) : (
          <TriangleAlert className="size-4 stroke-[1.75] text-attention" />
        )}
      </span>
      <div className="min-w-0">
        <div role="status" className={cn("font-medium", !fine && "text-attention")}>
          {sealText[state]}
        </div>
        {hash && (
          <div className="font-mono text-xs/5 break-all text-muted-foreground" title={hash}>
            <span className="sr-only">Fingerprint: </span>
            {print ? hash : `${hash.slice(0, 24)}${hash.length > 24 ? "…" : ""}`}
          </div>
        )}
      </div>
    </footer>
  )
}

type SheetProps = Omit<React.ComponentProps<"article">, "children"> & {
  receipt: Receipt
  later: LaterCheck[]
  fingerprint?: string
  seal: SealState
  timeZone?: string
  actions?: React.ReactNode
  print?: boolean
}

function Sheet({ receipt, later, fingerprint, seal, timeZone, actions, print = false, className, ...props }: SheetProps) {
  const titleId = React.useId()
  const { approval, evidence, details = [], outcome } = receipt
  const rejected = outcome === "rejected"
  // "No approval recorded" already says the first gap.
  const gaps = receiptGaps(receipt, later).length - (approval ? 0 : 1)
  const uncheckedCount = openEvidence(receipt, later).length
  const other = later.filter((check) => !evidence?.some((item) => item.id === check.evidenceId))
  const when = approval?.type === "person" ? formatMoment(approval.at, timeZone) : null

  return (
    <article
      data-slot="decision-receipt"
      aria-labelledby={titleId}
      className={cn("@container relative rounded-2xl border bg-card text-sm text-card-foreground shadow-lift print:rounded-none print:border-0 print:shadow-none", className)}
      {...props}
    >
      {seal === "changed" && (
        <div className="flex gap-3 rounded-t-2xl border-b bg-attention-soft px-4 py-3 text-foreground [&>svg]:text-attention @lg:px-6">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75]" />
          <p>
            <span className="font-medium text-attention">Don’t rely on this receipt.</span> Something in it was changed after it was recorded.
          </p>
        </div>
      )}
      <header className="border-b border-dashed px-4 pt-3 pb-5 @lg:px-6">
        <div className="mb-2 flex min-h-8 items-center justify-between gap-3">
          <div className="min-w-0 truncate text-xs text-muted-foreground">Receipt {receipt.id}</div>
          {actions}
        </div>
        <h2 id={titleId} className="text-xl/7 font-semibold tracking-tight text-balance">
          {receipt.title}
        </h2>
        <div className="mt-1.5 flex gap-2">
          <span aria-hidden className="flex h-5 items-center [&_svg]:size-4 [&_svg]:stroke-2">
            {!approval ? (
              <CircleHelp className="text-attention" />
            ) : rejected ? (
              <Ban className="text-muted-foreground" />
            ) : approval.type === "person" ? (
              <Check className={seal === "changed" ? "text-muted-foreground" : "text-success"} />
            ) : (
              <Bot className="text-muted-foreground" />
            )}
          </span>
          <p>
            <span className={cn("font-medium", !approval && "text-attention")}>{decisionText(receipt)}</span>
            {gaps > 0 && (
              <span className="text-attention">
                , {gaps} {!approval && "more "}
                {gaps === 1 ? "thing" : "things"} not checked or recorded
              </span>
            )}
          </p>
        </div>
      </header>

      <div className="space-y-7 px-4 py-5 @lg:px-6 print:space-y-5 print:py-3">
        <dl className="animate-agent-in motion-reduce:animate-none print:animate-none">
          {approval?.type === "person" && (
            <Fact label="Decided" unknown={!when}>
              {when ?? "Time not recorded"}
            </Fact>
          )}
          {approval?.type === "rule" && <Fact label="Rule">{approval.rule}</Fact>}
          {approval?.type === "none" && <Fact label="Why not">{approval.reason}</Fact>}
          <Fact label="Agent">{receipt.agent}</Fact>
          {receipt.reason && <Fact label="Why it asked">{receipt.reason}</Fact>}
          {receipt.note && <Fact label="Their note">“{receipt.note}”</Fact>}
          <Fact label="Result" unknown={outcome === "unconfirmed"}>
            <span className="font-medium">{outcomeText[outcome]}.</span> {receipt.result}
          </Fact>
        </dl>

        {details.length > 0 && (
          <Section title={detailsTitle(receipt)} order={1}>
            <dl className="divide-y">
              {details.map(({ label, value, proposed }) => (
                <div key={label} className="flex items-baseline justify-between gap-6 py-2.5 print:py-1.5">
                  <dt className="shrink-0 text-muted-foreground">{label}</dt>
                  <dd className="min-w-0 text-right wrap-anywhere">
                    <span className="font-medium">{value}</span>
                    {proposed !== undefined && <div className={small}>The agent proposed {proposed}</div>}
                  </dd>
                </div>
              ))}
            </dl>
          </Section>
        )}

        <Section
          title="Evidence at the time"
          order={2}
          note={uncheckedCount > 0 && <span className="shrink-0 text-attention">{uncheckedCount} not checked</span>}
        >
          {!evidence ? (
            <Unknown>No evidence was recorded, so nobody can tell what this decision was based on.</Unknown>
          ) : evidence.length === 0 ? (
            <Unknown>The agent showed no evidence for this.</Unknown>
          ) : (
            <ul className="divide-y">
              {evidence.map((item) => (
                <Evidence
                  key={item.id}
                  item={item}
                  checks={later.filter((check) => check.evidenceId === item.id)}
                  timeZone={timeZone}
                  print={print}
                />
              ))}
            </ul>
          )}
        </Section>

        {other.length > 0 && (
          <Section title="Found out later" order={3}>
            <ul className="divide-y">
              {other.map((check) => (
                <li key={check.id} className="py-3">
                  <Later check={check} timeZone={timeZone} />
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>
      <Seal state={seal} fingerprint={fingerprint} print={print} />
    </article>
  )
}

export type DecisionReceiptProps = Omit<React.ComponentProps<"article">, "children"> & {
  receipt: Receipt
  /** What people found out after the decision. Shown apart, because it was not known at the time. */
  later?: LaterCheck[]
  /** From `fingerprintReceipt()`, made when the decision was recorded. The screen compares the receipt with it. */
  fingerprint?: string
  /** Address of this receipt. Adds a button to copy it. Your server must check who may open it. */
  link?: string
  /** Such as "Europe/Berlin". Defaults to the time zone of the person looking. */
  timeZone?: string
}

/** A record to share: what was approved, by whom, on what evidence, and what nobody had checked. */
export function DecisionReceipt({ receipt, later = [], fingerprint, link, timeZone, ...props }: DecisionReceiptProps) {
  const seal = useSeal(receipt, fingerprint)
  const [copied, setCopied] = React.useState<{ what: "link" | "text"; worked: boolean } | null>(null)
  const [printing, setPrinting] = React.useState(false)

  React.useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(null), 2500)
    return () => clearTimeout(timer)
  }, [copied])

  React.useEffect(() => {
    if (!printing) return
    const done = () => setPrinting(false)
    window.addEventListener("afterprint", done)
    window.print()
    return () => window.removeEventListener("afterprint", done)
  }, [printing])

  const copy = async (what: "link" | "text", text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied({ what, worked: true })
    } catch {
      setCopied({ what, worked: false })
    }
  }

  // On a phone only the icon shows, so the receipt number keeps its place.
  const copyLabel = (what: "link" | "text", label: string) =>
    copied?.what !== what ? <span className="@max-md:sr-only">{label}</span> : copied.worked ? "Copied" : "Couldn’t copy"
  const copyIcon = (what: "link" | "text", icon: React.ReactNode) => (copied?.what === what && copied.worked ? <Check aria-hidden /> : icon)
  const sheet = { receipt, later, fingerprint, seal, timeZone }

  return (
    <>
      <Sheet
        {...sheet}
        actions={
          <div className="-mr-2 flex shrink-0 items-center">
            {link && (
              <button type="button" title="Copy link" className={button} onClick={() => copy("link", link)}>
                {copyIcon("link", <Link2 aria-hidden />)}
                {copyLabel("link", "Copy link")}
              </button>
            )}
            <button
              type="button"
              title="Copy text"
              className={button}
              onClick={() => copy("text", receiptToText(receipt, { later, fingerprint, seal, timeZone }))}
            >
              {copyIcon("text", <Copy aria-hidden />)}
              {copyLabel("text", "Copy text")}
            </button>
            <button type="button" aria-label="Print or save as PDF" title="Print or save as PDF" className={button} onClick={() => setPrinting(true)}>
              <Printer aria-hidden />
            </button>
            <span role="status" className="sr-only">
              {copied && (copied.worked ? "Copied" : "Could not copy")}
            </span>
          </div>
        }
        {...props}
      />
      {/* A second copy just for paper: only the receipt, with every passage open. */}
      {printing &&
        createPortal(
          <div data-receipt-paper className="hidden print:block" style={paper}>
            <style>{"@media print { body > :not([data-receipt-paper]) { display: none !important } html, body { background: #fff !important; color-scheme: light !important } }"}</style>
            <Sheet {...sheet} print />
          </div>,
          document.body
        )}
    </>
  )
}
