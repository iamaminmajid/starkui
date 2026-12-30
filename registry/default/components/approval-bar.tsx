"use client"

import * as React from "react"
import { LoaderCircle, TriangleAlert } from "lucide-react"

import { cn } from "@/lib/utils"

export type ApprovalStatus = "waiting" | "countdown" | "running" | "done" | "failed" | "rejected"

export type ApprovalBarProps = Omit<React.ComponentProps<"div">, "title" | "children"> & {
  /** What will happen, such as "Refund €84.00". */
  title: string
  description?: React.ReactNode
  /** Something the person should check first. */
  warning?: React.ReactNode
  /** Name the action, such as "Refund", rather than "Approve". */
  approveLabel: string
  runningTitle?: string
  doneTitle?: string
  /** Shown after rejecting. Change it if the agent already did something before asking. */
  rejectedText?: string
  /**
   * Runs once the countdown ends. Return a promise to show progress; if it rejects, the person can try again.
   * It never runs if the bar is stopped or removed from the page during the countdown.
   */
  onApprove: () => void | Promise<unknown>
  /** Adds the Reject button. Leave it out only if saying no makes no sense here. */
  onReject?: () => void
  /** Seconds to stop the action after approving. Use 0 to run it right away. */
  undoSeconds?: number
  /** Blocks approving, for example while something required is empty. Rejecting stays possible. */
  disabled?: boolean
  /** Lets ⌘ Enter or Ctrl Enter approve. Turn it on for only one bar per page. */
  shortcut?: boolean
  /** Status to start with, for example when showing a run that was already handled. */
  defaultStatus?: "waiting" | "done" | "rejected"
  onStatusChange?: (status: ApprovalStatus) => void
}

const button =
  "inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-[transform,background-color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"

const noSubscription = () => () => {}

function useIsMac() {
  return React.useSyncExternalStore(
    noSubscription,
    () => /mac|iphone|ipad/i.test(navigator.platform),
    () => false
  )
}

export function ApprovalBar({
  title,
  description,
  warning,
  approveLabel,
  runningTitle = `${title}: in progress`,
  doneTitle = `${title}: done`,
  rejectedText = "Nothing was changed.",
  onApprove,
  onReject,
  undoSeconds = 6,
  disabled = false,
  shortcut = false,
  defaultStatus = "waiting",
  onStatusChange,
  className,
  ...props
}: ApprovalBarProps) {
  const [status, setStatus] = React.useState<ApprovalStatus>(defaultStatus)
  const [secondsLeft, setSecondsLeft] = React.useState(undoSeconds)
  const root = React.useRef<HTMLDivElement>(null)
  const isMac = useIsMac()

  const change = (next: ApprovalStatus) => {
    // The pressed button is about to disappear. Keep focus here, but not on a button,
    // so a held Enter key can't trigger the next one by accident.
    if (root.current?.contains(document.activeElement)) root.current.focus()
    setStatus(next)
    onStatusChange?.(next)
  }

  const run = async () => {
    change("running")
    try {
      await onApprove()
      change("done")
    } catch {
      change("failed")
    }
  }

  const approve = () => {
    if (undoSeconds <= 0) return void run()
    setSecondsLeft(undoSeconds)
    change("countdown")
  }

  const latest = React.useRef({ run, approve })
  React.useLayoutEffect(() => {
    latest.current = { run, approve }
  })

  React.useEffect(() => {
    if (status !== "countdown") return
    const endsAt = Date.now() + undoSeconds * 1000
    const tick = setInterval(() => {
      setSecondsLeft(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)))
    }, 250)
    const end = setTimeout(() => void latest.current.run(), undoSeconds * 1000)
    return () => {
      clearInterval(tick)
      clearTimeout(end)
    }
  }, [status, undoSeconds])

  React.useEffect(() => {
    if (!shortcut || disabled || status !== "waiting") return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey) || event.repeat) return
      const target = event.target as HTMLElement | null
      if (target?.closest?.("input, textarea, select, [contenteditable]")) return
      event.preventDefault()
      latest.current.approve()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [shortcut, disabled, status])

  const view: Record<ApprovalStatus, { title: string; text: React.ReactNode }> = {
    waiting: { title, text: description },
    countdown: { title, text: `Starts in ${secondsLeft} ${secondsLeft === 1 ? "second" : "seconds"}` },
    running: { title: runningTitle, text: "This can no longer be stopped." },
    done: { title: doneTitle, text: "Approved by you" },
    failed: { title: "That didn’t work", text: `${title} was not confirmed. Check before you try again.` },
    rejected: { title: "Rejected", text: rejectedText },
  }

  return (
    <div
      ref={root}
      role="group"
      aria-label={title}
      tabIndex={-1}
      data-slot="approval-bar"
      data-status={status}
      className={cn(
        "relative animate-agent-rise rounded-2xl border bg-card p-3.5 pl-4.5 text-sm text-card-foreground shadow-lift outline-none motion-reduce:animate-none",
        className
      )}
      {...props}
    >
      {status === "countdown" && (
        <svg aria-hidden className="pointer-events-none absolute -inset-px size-[calc(100%+2px)]">
          <rect
            x="0.75"
            y="0.75"
            rx="15.25"
            pathLength={100}
            strokeDasharray={100}
            className="h-[calc(100%-1.5px)] w-[calc(100%-1.5px)] animate-agent-countdown fill-none stroke-attention stroke-[1.5]"
            style={{ animationDuration: `${undoSeconds}s` }}
          />
        </svg>
      )}
      {warning && status === "waiting" && (
        <div className="mb-3 flex gap-2 border-b pb-3 text-[0.8125rem]/5 text-foreground [&>svg]:text-attention">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75]" />
          <div>{warning}</div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {(status === "countdown" || status === "running") && (
          <LoaderCircle aria-hidden className="mr-1 size-4 animate-spin text-muted-foreground" />
        )}
        {status === "done" && (
          <svg aria-hidden viewBox="0 0 24 24" className="mr-1 size-5 fill-none stroke-success stroke-[2.5]">
            <path
              d="m5 12.5 4.5 4.5L19 7"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={24}
              className="animate-agent-check motion-reduce:animate-none"
            />
          </svg>
        )}
        {status === "failed" && <TriangleAlert aria-hidden className="mr-1 size-4 text-attention" />}
        <div className="mr-auto min-w-0">
          <div className="text-base/6 font-semibold tracking-tight">{view[status].title}</div>
          {view[status].text && (
            <div className="text-[0.8125rem]/5 text-muted-foreground tabular-nums">{view[status].text}</div>
          )}
        </div>
        {status === "waiting" && (
          // One group, so the buttons never end up on separate lines.
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {onReject && (
              <button
                type="button"
                className={cn(button, "hover:bg-muted")}
                onClick={() => {
                  change("rejected")
                  onReject()
                }}
              >
                Reject
              </button>
            )}
            <button
              type="button"
              disabled={disabled}
              className={cn(button, "bg-primary text-primary-foreground shadow-xs hover:opacity-90")}
              aria-keyshortcuts={shortcut ? "Meta+Enter Control+Enter" : undefined}
              onClick={approve}
            >
              {approveLabel}
              {shortcut && (
                <kbd aria-hidden className="font-sans text-xs opacity-60 max-md:hidden">
                  {isMac ? "⌘↵" : "Ctrl ↵"}
                </kbd>
              )}
            </button>
          </div>
        )}
        {status === "countdown" && (
          <button type="button" className={cn(button, "hover:bg-muted")} onClick={() => change("waiting")}>
            Stop
          </button>
        )}
        {status === "failed" && (
          <button type="button" className={cn(button, "hover:bg-muted")} onClick={() => change("waiting")}>
            Back
          </button>
        )}
      </div>
      <div role="status" className="sr-only">
        {status === "countdown" ? `Starts in ${undoSeconds} seconds. You can stop it.` : status !== "waiting" && view[status].title}
      </div>
    </div>
  )
}
