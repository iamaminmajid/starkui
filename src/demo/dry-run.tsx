import { useState } from "react"

import { ApprovalBar, type ApprovalStatus } from "@/registry/default/components/approval-bar"
import { DryRun } from "@/registry/default/components/dry-run"
import { reviewDryRun, type DryRunCase, type DryRunCheck, type DryRunEffect, type DryRunStep } from "@/registry/default/lib/dry-run"
import { cn } from "@/lib/utils"

type Order = "cancel-first" | "refund-first"

type DryRunState = { order: Order; cases: DryRunCase[]; checks: DryRunCheck[]; status: ApprovalStatus }

const startDryRun: DryRunState = {
  order: "cancel-first",
  cases: [
    { id: "card", label: "Paid by card", detail: "One plan, 12 days left" },
    { id: "expired", label: "Expired card", detail: "One plan, 20 days left" },
    { id: "two", label: "Two plans", detail: "One of them is still used" },
  ],
  checks: [],
  status: "waiting",
}

const copy = "Copy of your customers from 24 December"

// Made-up results. A real app runs the action against its own test systems.
const plans: Record<string, { email: string; name: string; canceled: DryRunEffect[]; refund: string; refused?: string }> = {
  card: {
    email: "test-card@example.com",
    name: "Ada",
    canceled: [{ type: "change", label: "Starter plan", before: "Active", after: "Canceled" }],
    refund: "€4.80",
  },
  expired: {
    email: "test-expired@example.com",
    name: "Ben",
    canceled: [{ type: "change", label: "Starter plan", before: "Active", after: "Canceled" }],
    refund: "€8.00",
    refused: "The card expired in October, so the refund was refused.",
  },
  two: {
    email: "test-two@example.com",
    name: "Cleo",
    canceled: [
      { type: "change", label: "Starter plan", before: "Active", after: "Canceled" },
      { type: "change", label: "Team plan", before: "Active", after: "Canceled" },
    ],
    refund: "€31.50",
  },
}

function stepsFor(caseId: string, order: Order): DryRunStep[] {
  const plan = plans[caseId]!
  const cancel: DryRunStep = { id: "cancel", label: "Cancel the subscription", status: "worked", standIn: copy, effects: plan.canceled }
  const refund: DryRunStep = {
    id: "refund",
    label: "Refund the unused days",
    standIn: "Test mode of the payment provider",
    differences: ["Test mode makes up the bank’s answer. A real bank can still refuse."],
    ...(plan.refused
      ? { status: "failed", reason: plan.refused, effects: [] }
      : { status: "worked", effects: [{ type: "change", label: "Refund", before: null, after: plan.refund, permanent: true }] }),
  }
  return [
    {
      id: "find",
      label: "Find the account",
      status: "worked",
      standIn: copy,
      effects: [],
      differences: ["Customers who came back after 24 December still look inactive in the copy."],
    },
    ...(order === "cancel-first" ? [cancel, refund] : [refund, cancel]),
    {
      id: "email",
      label: "Email the customer",
      status: "worked",
      standIn: "Caught before sending",
      effects: [
        {
          type: "message",
          to: plan.email,
          subject: "We closed your account",
          text: `Hi ${plan.name},\n\nYou haven’t used your account for a year, so we closed it. We refunded ${plan.refund} for the unused days.\n\nThe support team`,
        },
      ],
    },
    { id: "newsletter", label: "Remove from the newsletter", status: "not-tried", reason: "The newsletter tool has no test mode." },
  ]
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function DryRunDemo({ className }: { className?: string }) {
  const [state, setState] = useState(startDryRun)
  const { order, cases, checks, status } = state
  const review = reviewDryRun(cases, checks, order)
  const locked = status !== "waiting"

  const run = async (caseId: string) => {
    const steps = stepsFor(caseId, order)
    const runId = crypto.randomUUID()
    const failedAt = steps.findIndex((step) => step.status === "failed")
    const last = failedAt === -1 ? steps.length : failedAt + 1
    for (let done = 0; done <= last; done++) {
      const shown = steps.map((step, index): DryRunStep =>
        index < done ? step : { id: step.id, label: step.label, status: index === done && done < last ? "running" : "waiting" }
      )
      setState((all) => ({
        ...all,
        cases: all.cases.map((entry) => (entry.id === caseId ? { ...entry, run: { id: runId, version: order, steps: shown } } : entry)),
      }))
      if (done < last) await wait(650)
    }
  }

  const warnings = [
    review.outdated.length > 0 && `The action changed after ${review.outdated.length === 1 ? "1 run" : `${review.outdated.length} runs`}.`,
    review.stopped.length > 0 && `It would not finish for ${review.stopped.map((entry) => `“${entry.label}”`).join(" and ")}.`,
    review.notTried.length > 0 && `${review.notTried.length} of ${cases.length} cases not tried.`,
    review.openGaps.length > 0 && `${review.openGaps.length} possible ${review.openGaps.length === 1 ? "difference" : "differences"} not checked.`,
  ].filter(Boolean)

  return (
    <div className={cn("relative space-y-3", className)}>
      <fieldset disabled={locked || review.running.length > 0} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-1 text-[0.8125rem]">
        <legend className="sr-only">Order of the steps</legend>
        <span className="text-muted-foreground">The agent should</span>
        <div className="flex rounded-lg bg-muted p-0.5">
          {(["cancel-first", "refund-first"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={order === value}
              onClick={() => setState((all) => ({ ...all, order: value }))}
              className={cn(
                "h-7 rounded-md px-2.5 font-medium text-muted-foreground transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                order === value && "bg-background text-foreground shadow-xs"
              )}
            >
              {value === "cancel-first" ? "Cancel first" : "Refund first"}
            </button>
          ))}
        </div>
      </fieldset>
      <DryRun
        title="Close 14 inactive accounts"
        description="For real: 14 customers. Here: 3 made-up ones."
        cases={cases}
        version={order}
        checks={checks}
        onRun={run}
        onCheckedChange={async (gap, checked) => {
          await wait(400)
          setState((all) => {
            const others = all.checks.filter((check) => check.key !== gap.key || check.version !== order)
            return { ...all, checks: checked ? [...others, { key: gap.key, version: order, by: "you" }] : others }
          })
        }}
        locked={locked}
      />
      <ApprovalBar
        title="Close 14 accounts for real"
        description="Refunds and emails can’t be undone."
        warning={warnings.length > 0 ? warnings.join(" ") : undefined}
        approveLabel="Close accounts"
        runningTitle="Closing 14 accounts"
        doneTitle="14 accounts closed"
        rejectedText="No account was closed."
        disabled={review.running.length > 0 || review.outdated.length > 0 || review.notTried.length > 0}
        onApprove={() => wait(1200)}
        onReject={() => {}}
        onStatusChange={(next) => setState((all) => ({ ...all, status: next }))}
      />
    </div>
  )
}
