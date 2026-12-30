"use client"

import * as React from "react"
import { ArrowRight, Check, ChevronDown, CircleHelp, LoaderCircle, TriangleAlert, X } from "lucide-react"

import {
  describeEffect,
  hiddenText,
  hideSecrets,
  isEmptyValue,
  needsCheck,
  openQuestions,
  readableKey,
  type ToolCallData,
  type ToolCallStatus,
  type ToolChange,
} from "@/registry/default/lib/tool-call"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

const statuses: Record<ToolCallStatus, { label: string; icon: React.ReactNode; className: string }> = {
  running: { label: "Running", icon: <LoaderCircle className="animate-spin" />, className: "text-muted-foreground" },
  done: { label: "Done", icon: <Check />, className: "text-success" },
  // Failing is not blue. Blue only marks what a person still has to check.
  failed: { label: "Failed", icon: <X />, className: "text-foreground" },
  unanswered: { label: "No answer", icon: <CircleHelp />, className: "text-foreground" },
}

const small =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color,opacity] active:scale-97 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"

const maxLines = 12
const maxCharacters = 900
const maxFields = 8

function formatSeconds(seconds: number) {
  if (seconds < 1) return "<1s"
  if (seconds < 120) return `${Math.round(seconds)}s`
  return `${Math.round(seconds / 60)} min`
}

function More({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cn(small, "-ml-2.5 text-muted-foreground hover:bg-muted hover:text-foreground")}>
      {children}
    </button>
  )
}

/** Long text starts short, and always says how much is left out. */
function LongText({ text, code }: { text: string; code?: boolean }) {
  const [all, setAll] = React.useState(false)
  const lines = text.split("\n")
  const short = lines.slice(0, maxLines).join("\n").slice(0, maxCharacters)
  const cut = !all && short.length < text.length

  return (
    <>
      <div className={cn("wrap-anywhere whitespace-pre-wrap", code && "rounded-lg bg-foreground/4 px-3 py-2 font-mono text-xs/5")}>
        {cut ? `${short}…` : text}
      </div>
      {cut && (
        <More onClick={() => setAll(true)}>
          Show all {lines.length > maxLines ? `${lines.length} lines` : `${text.length.toLocaleString("en")} characters`}
        </More>
      )}
    </>
  )
}

function Value({ value }: { value: unknown }) {
  if (value === hiddenText) return <span className="text-muted-foreground">{hiddenText}</span>
  if (value === undefined || isEmptyValue(value)) return <span className="text-muted-foreground">Empty</span>
  if (typeof value === "string") return <LongText text={value} />
  if (typeof value === "boolean") return value ? "Yes" : "No"
  if (typeof value !== "object") return String(value)
  return <LongText code text={JSON.stringify(value, null, 2)} />
}

function Data({ value, exact, labels }: { value: unknown; exact: boolean; labels?: Record<string, string> }) {
  const [all, setAll] = React.useState(false)

  if (exact) return <LongText code text={typeof value === "string" ? value : (JSON.stringify(value, null, 2) ?? String(value))} />
  if (typeof value === "string") return <LongText code text={value} />
  if (typeof value !== "object" || value === null || Array.isArray(value)) return <Value value={value} />

  const fields = Object.entries(value)
  return (
    <>
      <dl>
        {(all ? fields : fields.slice(0, maxFields)).map(([key, entry]) => (
          <div key={key} className="grid gap-x-3 py-0.5 @md:grid-cols-[8rem_minmax(0,1fr)]">
            <dt className="wrap-anywhere text-muted-foreground">{(labels && Object.hasOwn(labels, key) && labels[key]) || readableKey(key)}</dt>
            <dd className="min-w-0 wrap-anywhere">
              <Value value={entry} />
            </dd>
          </div>
        ))}
      </dl>
      {!all && fields.length > maxFields && <More onClick={() => setAll(true)}>Show all {fields.length} fields</More>}
    </>
  )
}

function Change({ change }: { change: ToolChange }) {
  const { label, before, after } = change
  return (
    <li className="grid gap-x-3 py-0.5 @md:grid-cols-[8rem_minmax(0,1fr)]">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex min-w-0 flex-wrap items-center gap-x-2 wrap-anywhere">
        {before !== null && (
          <>
            {before === undefined ? (
              <span className="text-muted-foreground">Earlier value not recorded</span>
            ) : (
              <del className="text-muted-foreground decoration-muted-foreground/60">
                <span className="sr-only">Before: </span>
                {before || "Empty"}
              </del>
            )}
            <ArrowRight aria-hidden className="size-3.5 shrink-0 stroke-[1.75] text-muted-foreground" />
          </>
        )}
        {after === null ? (
          <span className="font-medium">Removed</span>
        ) : (
          <ins className="font-medium no-underline">
            <span className="sr-only">{before === null ? "New: " : "After: "}</span>
            {after || "Empty"}
          </ins>
        )}
        {before === null && after !== null && <span className="text-muted-foreground">New</span>}
      </span>
    </li>
  )
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="border-t py-3">
      <h4 className="mb-1.5 text-xs font-medium text-muted-foreground">{title}</h4>
      {children}
    </section>
  )
}

export type ToolCallProps = Omit<React.ComponentProps<"div">, "children"> & {
  call: ToolCallData
  defaultOpen?: boolean
  /** Readable names for what was sent and what came back, such as { amount: "Amount in cents" }. */
  labels?: Record<string, string>
  /** More names to hide. Passwords, tokens and keys are always hidden. */
  hiddenKeys?: string[]
  /** Called when a person marks the open questions as checked, or takes that back. Store it, then pass the new call. */
  onCheckedChange?: (checked: boolean) => void | Promise<unknown>
}

/** One tool the agent used: what it sent, what came back, and whether it changed anything. */
export function ToolCall({ call, defaultOpen = false, labels, hiddenKeys, onCheckedChange, className, ...props }: ToolCallProps) {
  const id = React.useId()
  const [open, setOpen] = React.useState(defaultOpen)
  const [exact, setExact] = React.useState(false)
  const [saving, setSaving] = React.useState<"idle" | "saving" | "failed">("idle")

  const { effect } = call
  const status = statuses[call.status]
  const running = call.status === "running"
  const questions = openQuestions(call)
  const attention = needsCheck(call)
  const input = React.useMemo(() => hideSecrets(call.input, hiddenKeys), [call.input, hiddenKeys])
  const output = React.useMemo(() => hideSecrets(call.output, hiddenKeys), [call.output, hiddenKeys])
  const hasData = [input, output].some((value) => typeof value === "object" && !isEmptyValue(value))

  const check = async () => {
    setSaving("saving")
    try {
      await onCheckedChange?.(!call.checkedBy)
      setSaving("idle")
    } catch {
      setSaving("failed")
    }
  }

  return (
    <div
      data-slot="tool-call"
      data-status={call.status}
      data-needs-check={attention || undefined}
      className={cn(
        "@container relative animate-agent-in rounded-xl border bg-card text-sm text-card-foreground transition-shadow duration-200 motion-reduce:animate-none motion-reduce:transition-none",
        open ? "shadow-lift" : "shadow-xs",
        className
      )}
      {...props}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className={cn(
          "grid w-full grid-cols-[1rem_minmax(0,1fr)_1rem] items-start gap-x-3 rounded-xl px-3.5 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring @lg:grid-cols-[1rem_minmax(0,1fr)_auto_1rem]",
          !open && "hover:bg-muted/60"
        )}
      >
        <span aria-hidden className={cn("flex h-5 items-center [&_svg]:size-4 [&_svg]:stroke-2", attention ? "text-attention" : status.className)}>
          {attention && call.status === "done" ? <TriangleAlert /> : status.icon}
        </span>
        <span className="min-w-0">
          <span
            className={cn(
              "block w-fit max-w-full font-medium",
              !open && "truncate",
              running &&
                "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"
            )}
          >
            {call.title}
          </span>
          <span className="block text-xs/5 wrap-anywhere text-muted-foreground">
            <span className={cn(call.status === "failed" && "font-medium text-foreground")}>{status.label}</span>
            {" · "}
            <span className="font-mono">{call.tool}</span>
            {call.seconds !== undefined && !running && ` · ${formatSeconds(call.seconds)}`}
          </span>
          <span className={cn("block text-xs/5 @lg:hidden", !effect && attention ? "text-attention" : "text-muted-foreground")}>
            {describeEffect(call)}
          </span>
          {attention && !open && (
            <span className={cn("block text-xs/5 text-pretty", flagged)}>
              {questions[0]}
              {questions.length > 1 && ` And ${questions.length - 1} more.`}
            </span>
          )}
          {questions.length > 0 && call.checkedBy && !open && (
            <span className="block text-xs/5 text-muted-foreground">Checked by {call.checkedBy}</span>
          )}
        </span>
        <span
          className={cn(
            "text-[0.8125rem]/5 @max-lg:hidden",
            !effect && attention ? "text-attention" : effect?.type === "changed" && !running ? "font-medium" : "text-muted-foreground"
          )}
        >
          {describeEffect(call)}
        </span>
        <span aria-hidden className="flex h-5 items-center text-muted-foreground">
          <ChevronDown className={cn("size-4 transition-transform duration-250 motion-reduce:transition-none", open && "rotate-180")} />
        </span>
      </button>

      <div
        id={id}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows] duration-400 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="px-3.5 pb-1 text-[0.8125rem]/5 @lg:pl-10.5">
            {questions.length > 0 && (
              <section aria-label="Not checked" className="flex flex-wrap items-start gap-x-4 gap-y-2 border-t py-3">
                <div className="min-w-0 flex-1 basis-56">
                  <ul className={cn("space-y-1 text-pretty", !attention && "text-muted-foreground")}>
                    {questions.map((question) => (
                      <li key={question} className={cn(attention && flagged)}>{question}</li>
                    ))}
                  </ul>
                  <div role="status" className={saving === "failed" ? "text-attention" : "font-medium"}>
                    {saving === "failed" ? "Not saved. Try again." : call.checkedBy && `Checked by ${call.checkedBy}`}
                  </div>
                </div>
                {onCheckedChange && (
                  <button
                    type="button"
                    // Not `disabled`: that would drop keyboard focus while saving.
                    aria-disabled={saving === "saving"}
                    aria-label={call.checkedBy ? `Undo check: ${call.title}` : `Mark as checked: ${call.title}`}
                    onClick={() => saving !== "saving" && void check()}
                    className={cn(
                      small,
                      "aria-disabled:opacity-50",
                      call.checkedBy ? "text-muted-foreground hover:bg-muted hover:text-foreground" : "border bg-background shadow-xs hover:bg-muted"
                    )}
                  >
                    {saving === "saving" && <LoaderCircle aria-hidden className="size-3.5 animate-spin" />}
                    {call.checkedBy ? "Undo" : "Mark as checked"}
                  </button>
                )}
              </section>
            )}

            <Part title="Changed">
              {running && (effect?.type === "read" ? "Nothing. This tool only reads." : "Not known until it finishes.")}
              {!running && !effect && "Not known"}
              {!running && effect?.type === "read" && "Nothing. This tool only reads."}
              {!running && effect?.type === "none" && `Nothing. ${effect.reason}`}
              {!running && effect?.type === "changed" && (
                <>
                  {effect.changes.length === 0 && "Something, but not what exactly."}
                  <ul>
                    {effect.changes.map((change, index) => (
                      <Change key={index} change={change} />
                    ))}
                  </ul>
                  {(effect.confirmed || effect.note) && (
                    <p className="mt-1 text-pretty text-muted-foreground">
                      {effect.confirmed && `Checked by the agent: ${effect.confirmed}`} {effect.note}
                    </p>
                  )}
                </>
              )}
            </Part>

            <Part title="Sent">
              {input === undefined ? "Not recorded" : isEmptyValue(input) ? "Nothing" : <Data value={input} exact={exact} labels={labels} />}
            </Part>

            <Part title="Came back">
              {call.error && <LongText code text={call.error} />}
              {output !== undefined && (isEmptyValue(output) ? "An empty answer" : <Data value={output} exact={exact} labels={labels} />)}
              {output === undefined &&
                !call.error &&
                { running: "Waiting for an answer", done: "Not recorded", failed: "No error message was recorded", unanswered: "Nothing" }[call.status]}
            </Part>

            {hasData && (
              <div className="border-t py-1.5">
                <button
                  type="button"
                  onClick={() => setExact(!exact)}
                  className={cn(small, "-ml-2.5 text-muted-foreground hover:bg-muted hover:text-foreground")}
                >
                  {exact ? "Show readable data" : "Show exact data"}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      <div role="status" className="sr-only">
        {`${call.title}: ${status.label}`}
      </div>
    </div>
  )
}
