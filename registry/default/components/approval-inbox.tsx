"use client"

import * as React from "react"
import { ChevronDown, X } from "lucide-react"

import { ApprovalBar, type ApprovalStatus } from "@/registry/default/components/approval-bar"
import {
  describeDeadline,
  requestVersion,
  sortRequests,
  urgencyOf,
  whyAlone,
  type ApprovalRequest,
  type ApprovalRisk,
} from "@/registry/default/lib/approval-inbox"
import { cn } from "@/lib/utils"

const riskText: Record<ApprovalRisk, string> = { low: "Low risk", medium: "Medium risk", high: "High risk" }
const riskBars: Record<ApprovalRisk, number> = { low: 1, medium: 2, high: 3 }

function Risk({ risk }: { risk: ApprovalRisk }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5", risk === "high" && "font-medium text-foreground")}>
      <span aria-hidden className="flex items-end gap-0.5">
        {[1, 2, 3].map((bar) => (
          <span
            key={bar}
            style={{ height: 2 + bar * 2.5 }}
            className={cn("w-0.75 rounded-[1px]", bar <= riskBars[risk] ? "bg-foreground" : "bg-foreground/20")}
          />
        ))}
      </span>
      {riskText[risk]}
    </span>
  )
}

/** The current time, updated every 15 seconds. Stands still while paused. */
function useNow(paused: boolean) {
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => {
    if (paused) return
    const timer = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(timer)
  }, [paused])
  return now
}

type Busy = { status: "countdown" | "running"; version: string }
type Handled = { request: ApprovalRequest; outcome: "approved" | "rejected" }

type SingleApprovalProps = {
  request: ApprovalRequest
  onApprove: () => void | Promise<unknown>
  onReject?: () => void
  onStatus: (status: ApprovalStatus) => void
  onRemoved: () => void
}

function SingleApproval({ request, onApprove, onReject, onStatus, onRemoved }: SingleApprovalProps) {
  const removed = React.useRef(onRemoved)
  React.useLayoutEffect(() => {
    removed.current = onRemoved
  })
  // Removing the bar cancels its countdown, so the row must not stay busy.
  React.useEffect(() => () => removed.current(), [])

  const unchecked = request.unchecked ?? ["The agent did not say what it checked."]
  return (
    <ApprovalBar
      title={request.title}
      description={request.undoable === true ? "Can be undone." : "Can’t be undone."}
      warning={
        unchecked.length > 0 ? (
          <>
            <span className="font-medium">Not checked</span>
            <ul>
              {unchecked.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </>
        ) : undefined
      }
      approveLabel={request.approveLabel ?? "Approve"}
      onApprove={onApprove}
      onReject={onReject}
      onStatusChange={onStatus}
      className="animate-none shadow-xs"
    />
  )
}

export type ApprovalInboxProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** Everything that waits for a person, in any order. Take a request out once it is handled. */
  requests: ApprovalRequest[]
  /**
   * Runs once for each approved request, after the countdown. If the promise rejects, the request stays
   * and is marked as not confirmed.
   */
  onApprove: (request: ApprovalRequest) => void | Promise<unknown>
  onReject?: (request: ApprovalRequest) => void
  /** Adds a link to the full run, on requests with a runId. */
  onOpenRun?: (request: ApprovalRequest) => void
  /** Extra content for an open request, such as the draft or the sources. */
  renderDetails?: (request: ApprovalRequest) => React.ReactNode
}

/** Everything that waits for a person. Only requests that pass whyAlone() can be approved together. */
export function ApprovalInbox({
  requests,
  onApprove,
  onReject,
  onOpenRun,
  renderDetails,
  className,
  ...props
}: ApprovalInboxProps) {
  const baseId = React.useId()
  const root = React.useRef<HTMLDivElement>(null)
  const [open, setOpen] = React.useState<string[]>([])
  const [picked, setPicked] = React.useState<string[]>([])
  const [busy, setBusy] = React.useState<Record<string, Busy>>({})
  const [batch, setBatch] = React.useState<ApprovalRequest[] | null>(null)
  const [handled, setHandled] = React.useState<Handled[]>([])
  const [unconfirmed, setUnconfirmed] = React.useState<string[]>([])
  const [result, setResult] = React.useState<{ text: string; attention: boolean } | null>(null)

  const handledIds = new Set(handled.map((entry) => entry.request.id))
  const waiting = requests.filter((request) => !handledIds.has(request.id))
  // A request must not change groups while it is being approved, because moving it would cancel the approval.
  const now = useNow(batch !== null || waiting.some((request) => busy[request.id]))
  const isSafe = (request: ApprovalRequest) => whyAlone(request, now) === null && !unconfirmed.includes(request.id)

  const sorted = sortRequests(waiting, now)
  const alone = sorted.filter((request) => !isSafe(request))
  const safe = sorted.filter(isSafe)
  const free = safe.filter((request) => !busy[request.id])
  const selected = free.filter((request) => picked.includes(request.id))
  const inBatch = (id: string) => batch?.some((request) => request.id === id) ?? false

  const latest = React.useRef({ requests, handledIds })
  React.useLayoutEffect(() => {
    latest.current = { requests, handledIds }
  })

  const clearBusy = (id: string) => setBusy(({ [id]: _, ...rest }) => rest)

  // For when the focused part is about to leave the page. Without this, keyboard users start over at the top.
  const keepFocus = () => {
    if (root.current?.contains(document.activeElement)) root.current.focus({ preventScroll: true })
  }

  const finish = (done: ApprovalRequest[], outcome: Handled["outcome"]) => {
    const ids = done.map((request) => request.id)
    keepFocus()
    setHandled((all) => [...done.map((request) => ({ request, outcome })), ...all.filter((entry) => !ids.includes(entry.request.id))])
    setPicked((all) => all.filter((id) => !ids.includes(id)))
    setOpen((all) => all.filter((id) => !ids.includes(id)))
    setUnconfirmed((all) => all.filter((id) => !ids.includes(id)))
  }

  const onSingleStatus = (request: ApprovalRequest, status: ApprovalStatus) => {
    if (status === "countdown" || status === "running") {
      // The app may take the request out before the promise is done.
      if (status === "running") keepFocus()
      setResult(null)
      setPicked((all) => all.filter((id) => id !== request.id))
      setBusy((all) => ({ ...all, [request.id]: { status, version: requestVersion(request) } }))
      return
    }
    clearBusy(request.id)
    if (status === "failed") setUnconfirmed((all) => [...new Set([...all, request.id])])
    if (status === "done") {
      finish([request], "approved")
      setResult({ text: `${request.title}: approved.`, attention: false })
    }
    if (status === "rejected") {
      finish([request], "rejected")
      setResult({ text: `${request.title}: rejected.`, attention: false })
    }
  }

  const runBatch = async () => {
    const time = Date.now()
    // Requests can change during the countdown. Only approve what the person saw.
    const ready = (batch ?? []).filter((request) => {
      const current = latest.current.requests.find((entry) => entry.id === request.id)
      return (
        current !== undefined &&
        !latest.current.handledIds.has(request.id) &&
        requestVersion(current) === requestVersion(request) &&
        whyAlone(current, time) === null
      )
    })
    const results = await Promise.allSettled(ready.map(async (request) => onApprove(request)))
    const approved = ready.filter((_, index) => results[index]!.status === "fulfilled")
    const failed = ready.filter((_, index) => results[index]!.status === "rejected")
    const changed = (batch?.length ?? 0) - ready.length

    finish(approved, "approved")
    setPicked([])
    setUnconfirmed((all) => [...new Set([...all, ...failed.map((request) => request.id)])])
    setResult({
      text: [
        approved.length > 0 ? `${approved.length} approved.` : "Nothing was approved.",
        failed.length > 0 && `${failed.length} not confirmed. Check before you try again.`,
        changed > 0 && `${changed} changed in the meantime and ${changed === 1 ? "was" : "were"} left out.`,
      ]
        .filter(Boolean)
        .join(" "),
      attention: failed.length + changed > 0,
    })
  }

  const row = (request: ApprovalRequest) => {
    const { id } = request
    const single = busy[id]
    const expanded = open.includes(id) && !inBatch(id)
    const deadline = describeDeadline(request, now)
    const urgency = urgencyOf(request, now)
    const pressing = urgency === "overdue" || urgency === "unknown"
    const canPick = isSafe(request)
    const unchecked = request.unchecked?.length ?? 1

    return (
      <li key={id} data-slot="approval-inbox-item" className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2 py-1.5">
        <span className="flex h-9 items-center justify-center">
          {canPick ? (
            <label className="-mx-1.5 grid h-9 w-8 shrink-0 cursor-pointer place-items-center">
              <input
                type="checkbox"
                aria-label={`Select: ${request.title}`}
                checked={batch ? inBatch(id) : selected.some((entry) => entry.id === id)}
                disabled={batch !== null || single !== undefined}
                onChange={(event) => {
                  setResult(null)
                  setPicked((all) => (event.target.checked ? [...all, id] : all.filter((entry) => entry !== id)))
                }}
                className="size-4 cursor-pointer accent-primary disabled:cursor-default dark:scheme-dark"
              />
            </label>
          ) : (
            <span aria-hidden className="size-2 rounded-full bg-attention" />
          )}
        </span>
        <div className="min-w-0">
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={expanded ? `${baseId}-${id}` : undefined}
            // Closing would remove the approval bar and cancel its countdown.
            disabled={single !== undefined || inBatch(id)}
            onClick={() => setOpen((all) => (expanded ? all.filter((entry) => entry !== id) : [...all, id]))}
            className="group flex w-full items-start gap-3 rounded-lg px-2 py-2 text-left transition-colors enabled:hover:bg-foreground/4 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-x-4 gap-y-1 @xl:flex-row @xl:items-start">
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{request.title}</span>
                {request.detail && <span className="block text-[0.8125rem]/5 text-muted-foreground">{request.detail}</span>}
              </span>
              <span className="flex shrink-0 flex-wrap items-center gap-x-3 text-xs/5 text-muted-foreground">
                {unconfirmed.includes(id) && <span className="font-medium text-attention">Not confirmed</span>}
                {unchecked > 0 && <span className="font-medium text-attention">{unchecked} not checked</span>}
                <Risk risk={request.risk} />
                {deadline && (
                  <span className={cn("@xl:min-w-24 @xl:text-right", urgency === "soon" && "font-medium text-foreground", pressing && "font-medium text-attention")}>
                    {deadline}
                  </span>
                )}
                {!deadline && <span className="@xl:min-w-24 @xl:text-right">No deadline</span>}
              </span>
            </span>
            <ChevronDown
              aria-hidden
              className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-aria-expanded:rotate-180 motion-reduce:transition-none"
            />
          </button>
          {expanded && (
            <div id={`${baseId}-${id}`} className="animate-agent-in space-y-3 pt-1 pb-3 @max-xl:-ml-7 @xl:px-2 motion-reduce:animate-none">
              {(request.reason || request.ifMissed || (onOpenRun && request.runId)) && (
                <div className="space-y-0.5 text-[0.8125rem]/5 text-muted-foreground @max-xl:pl-9">
                  {request.reason && <p>{request.reason}</p>}
                  {request.ifMissed && (
                    <p>
                      <span className="font-medium text-foreground">If nobody answers:</span> {request.ifMissed}
                    </p>
                  )}
                  {onOpenRun && request.runId && (
                    <button
                      type="button"
                      onClick={() => onOpenRun(request)}
                      disabled={single !== undefined}
                      className="font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current disabled:opacity-50"
                    >
                      See what the agent did
                    </button>
                  )}
                </div>
              )}
              {renderDetails?.(request)}
              <SingleApproval
                // If the request changes, start over, so nobody approves something they did not see.
                // Once it is running, that is too late.
                key={single?.status === "running" ? single.version : requestVersion(request)}
                request={request}
                onApprove={() => onApprove(request)}
                onReject={onReject && (() => onReject(request))}
                onStatus={(status) => onSingleStatus(request, status)}
                onRemoved={() => clearBusy(id)}
              />
            </div>
          )}
        </div>
      </li>
    )
  }

  const heading = "text-[0.8125rem] font-medium text-muted-foreground"

  return (
    <div
      ref={root}
      tabIndex={-1}
      data-slot="approval-inbox"
      className={cn("@container relative space-y-8 text-sm outline-none", className)}
      {...props}
    >
      <div role="status" className={cn("text-[0.8125rem]/5", !result && "sr-only", result?.attention && "text-attention")}>
        {result?.text}
      </div>

      {waiting.length === 0 && (
        <div className="py-10 text-center">
          <div className="font-medium">Nothing is waiting for you</div>
          <div className="text-[0.8125rem]/5 text-muted-foreground">New requests show up here.</div>
        </div>
      )}

      {alone.length > 0 && (
        <section aria-labelledby={`${baseId}-alone`}>
          <h2 id={`${baseId}-alone`} className={cn(heading, "border-b pb-2")}>
            Look at each one <span className="tabular-nums">({alone.length})</span>
          </h2>
          <ul className="divide-y">{alone.map(row)}</ul>
        </section>
      )}

      {safe.length > 0 && (
        <section aria-labelledby={`${baseId}-safe`}>
          <div className="border-b pb-2">
            <div className="flex items-center gap-4">
              <h2 id={`${baseId}-safe`} className={cn(heading, "mr-auto")}>
                Safe to approve together <span className="tabular-nums">({safe.length})</span>
              </h2>
              <button
                type="button"
                disabled={batch !== null || free.length === 0}
                onClick={() => {
                  setResult(null)
                  setPicked(selected.length === free.length ? [] : free.map((request) => request.id))
                }}
                className="rounded-md text-[0.8125rem] font-medium hover:underline hover:underline-offset-3 disabled:opacity-50"
              >
                {free.length > 0 && selected.length === free.length ? "Select none" : "Select all"}
              </button>
            </div>
            <p className="text-xs/5 text-muted-foreground">Low risk, can be undone, and the agent checked everything.</p>
          </div>
          <ul className="divide-y">{safe.map(row)}</ul>
        </section>
      )}

      {(batch !== null || selected.length > 0) && (
        <div className="sticky bottom-2 z-10">
          <ApprovalBar
            title={`Approve ${(batch ?? selected).length} safe ${(batch ?? selected).length === 1 ? "request" : "requests"}`}
            description="All of them can be undone."
            approveLabel={`Approve ${(batch ?? selected).length}`}
            onApprove={runBatch}
            onStatusChange={(status) => {
              if (status === "countdown") {
                setResult(null)
                setBatch(selected)
              } else if (status !== "running") {
                setBatch(null)
              }
            }}
          />
        </div>
      )}

      {handled.length > 0 && (
        <section aria-labelledby={`${baseId}-handled`}>
          <h2 id={`${baseId}-handled`} className={cn(heading, "border-b pb-2")}>
            Handled just now
          </h2>
          <ul className="divide-y">
            {handled.map(({ request, outcome }) => (
              <li key={request.id} className="flex animate-agent-in items-center gap-2 py-2.5 motion-reduce:animate-none">
                <span aria-hidden className="grid w-5 shrink-0 place-items-center">
                  {outcome === "approved" ? (
                    <svg viewBox="0 0 24 24" className="size-4 fill-none stroke-success stroke-[2.5]">
                      <path
                        d="m5 12.5 4.5 4.5L19 7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeDasharray={24}
                        className="animate-agent-check motion-reduce:animate-none"
                      />
                    </svg>
                  ) : (
                    <X className="size-4 text-muted-foreground" />
                  )}
                </span>
                <span className="min-w-0 flex-1 truncate px-2 text-muted-foreground">{request.title}</span>
                <span className="shrink-0 pr-2 text-xs text-muted-foreground">
                  {outcome === "approved" ? "Approved by you" : "Rejected by you"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
