"use client"

import * as React from "react"
import { Check, ChevronRight, LoaderCircle, TriangleAlert } from "lucide-react"

import { cn } from "@/lib/utils"

export type AgentStep = {
  id: string
  label: string
  /** Shown once the step has finished, such as "#20871" or "no answer after 3 tries". */
  detail?: string
  status: "running" | "done" | "failed"
  seconds?: number
}

export type AgentStepsProps = Omit<React.ComponentProps<"div">, "children"> & {
  steps: AgentStep[]
  /** True while the agent is still working. The list opens while true and folds when it turns false. */
  working: boolean
  workingLabel?: string
  /** Text for the folded line. Defaults to "Worked for 80 seconds", from the step times. */
  doneLabel?: string
  /** Keeps the list folded or open until the person changes it. Left out: open while working. */
  defaultOpen?: boolean
}

function summary(steps: AgentStep[]) {
  const total = Math.round(steps.reduce((sum, step) => sum + (step.seconds ?? 0), 0))
  if (total === 0) return `${steps.length} ${steps.length === 1 ? "step" : "steps"}`
  if (total < 120) return `Worked for ${total} ${total === 1 ? "second" : "seconds"}`
  return `Worked for ${Math.round(total / 60)} minutes`
}

const icons = {
  running: <LoaderCircle className="animate-spin" />,
  done: <Check />,
  failed: <TriangleAlert />,
}

export function AgentSteps({
  steps,
  working,
  workingLabel = "Working",
  doneLabel,
  defaultOpen,
  className,
  ...props
}: AgentStepsProps) {
  const listId = React.useId()
  // The person's own choice wins until the agent starts or stops working.
  const [choice, setChoice] = React.useState<boolean | null>(null)
  const [wasWorking, setWasWorking] = React.useState(working)
  if (wasWorking !== working) {
    setWasWorking(working)
    setChoice(null)
  }
  const open = choice ?? defaultOpen ?? working
  const failed = steps.filter((step) => step.status === "failed").length

  return (
    <div data-slot="agent-steps" className={cn("text-sm", className)} {...props}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setChoice(!open)}
        className="flex items-start gap-2 rounded-md text-left font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <ChevronRight
          aria-hidden
          className={cn("mt-0.5 size-4 shrink-0 transition-transform duration-250 motion-reduce:transition-none", open && "rotate-90")}
        />
        {working ? (
          <span className="animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none">
            {workingLabel}
          </span>
        ) : (
          <span>
            {doneLabel ?? summary(steps)}
            {failed > 0 && (
              <>
                , <span className="text-attention">{failed} {failed === 1 ? "step" : "steps"} failed</span>
              </>
            )}
          </span>
        )}
      </button>
      <div
        id={listId}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows] duration-400 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        )}
      >
        <ol className="min-h-0 overflow-hidden">
          {steps.map((step) => (
            <li
              key={step.id}
              className={cn(
                "relative grid animate-agent-in grid-cols-[1rem_1fr_auto] items-start gap-3 py-1.5 first:mt-2 motion-reduce:animate-none",
                "not-first:before:absolute not-first:before:-top-1.5 not-first:before:left-[7.5px] not-first:before:h-3 not-first:before:border-l not-first:before:border-border",
                step.status === "failed" && "text-attention"
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "mt-0.5 [&_svg]:size-4 [&_svg]:stroke-[1.75]",
                  step.status !== "failed" && "text-muted-foreground"
                )}
              >
                {icons[step.status]}
              </span>
              <span>
                {step.label}
                {step.status === "failed" && <span className="sr-only"> (failed)</span>}
                {step.detail && step.status !== "running" && (
                  <span className={cn("ml-1.5", step.status !== "failed" && "text-muted-foreground")}>
                    {step.detail}
                  </span>
                )}
              </span>
              {step.seconds !== undefined && step.status !== "running" && (
                <span className="text-xs/5 text-muted-foreground tabular-nums">{Math.round(step.seconds)}s</span>
              )}
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
