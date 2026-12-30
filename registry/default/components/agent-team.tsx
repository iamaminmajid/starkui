"use client"

import * as React from "react"
import { Check, ChevronRight, Circle, CircleDot, LoaderCircle, TriangleAlert } from "lucide-react"

import { AgentSteps } from "@/registry/default/components/agent-steps"
import { partState, reviewTeam, weakBasis, YOU, type TeamAgent, type TeamPart } from "@/registry/default/lib/agent-team"
import { cn } from "@/lib/utils"

export type AgentTeamProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  title?: string
  /** The agent that splits up the work and brings it together. */
  lead: TeamAgent<React.ReactNode>
  agents: TeamAgent<React.ReactNode>[]
  /**
   * Called when the person says they checked a part, or takes that back.
   * Add or remove a check with `by: YOU`. Leave it out to hide the button.
   */
  onCheckedChange?: (partId: string, checked: boolean) => void
}

const icons = {
  waiting: <Circle />,
  working: <LoaderCircle className="animate-spin" />,
  done: <Check />,
  failed: <TriangleAlert />,
  "needs-you": <CircleDot />,
}

const statusText = {
  waiting: "Waiting",
  working: "Working",
  done: "Finished",
  failed: "Stopped",
  "needs-you": "Needs you",
}

const small =
  "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color] active:scale-97 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-3.5 [&_svg]:stroke-[1.75]"

const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`

/** A lead agent and its helpers: what each one does now, what it handed over, and what nobody checked. */
export function AgentTeam({ title = "Team", lead, agents, onCheckedChange, className, ...props }: AgentTeamProps) {
  const baseId = React.useId()
  const root = React.useRef<HTMLElement>(null)
  const [openParts, setOpenParts] = React.useState<string[]>([])
  const lastShown = React.useRef<string | null>(null)

  const everyone = [lead, ...agents]
  const review = reviewTeam(everyone)
  const { finished } = review
  const names = new Map(everyone.map((agent) => [agent.id, agent.name]))
  const parts = new Map(everyone.flatMap((agent) => (agent.parts ?? []).map((part) => [part.id, part] as const)))
  const nameOf = (id: string) => (id === YOU ? "you" : (names.get(id) ?? id))
  const partDomId = (id: string) => `${baseId}-part-${id}`
  const agentDomId = (id: string) => `${baseId}-agent-${id}`

  const openIds = new Set([...review.unchecked, ...review.problems])
  // In the order they are on the page, so stepping through them only moves down.
  const targets = everyone.flatMap((agent) => [
    ...(review.missing.includes(agent.id) || review.needsYou.includes(agent.id) ? [agentDomId(agent.id)] : []),
    ...(agent.parts ?? []).filter((part) => openIds.has(part.id)).map((part) => partDomId(part.id)),
  ])

  const show = (domId: string) => {
    lastShown.current = domId
    const part = [...parts.keys()].find((id) => partDomId(id) === domId)
    if (part !== undefined) setOpenParts((ids) => (ids.includes(part) ? ids : [...ids, part]))
    const element = document.getElementById(domId)
    element?.focus({ preventScroll: true })
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    element?.scrollIntoView?.({ block: "center", behavior: still ? "auto" : "smooth" })
  }

  const toFix = [
    review.needsYou.length > 0 && (review.needsYou.length === 1 ? "1 needs you" : `${review.needsYou.length} need you`),
    review.problems.length > 0 && plural(review.problems.length, "problem"),
    review.missing.length > 0 && `${review.missing.length} missing`,
    review.unchecked.length > 0 && `${review.unchecked.length} not checked${finished ? "" : " yet"}`,
  ].filter(Boolean)
  // While the team works, someone may still check a part. That is not a reason to call the person.
  const urgent = finished ? toFix.length > 0 : review.needsYou.length + review.problems.length + review.missing.length > 0
  const done = everyone.filter((agent) => agent.status === "done").length

  const renderPart = (part: TeamPart<React.ReactNode>, maker: TeamAgent<React.ReactNode>) => {
    const open = openParts.includes(part.id)
    const { state, check, selfChecked } = partState(part, maker.id)
    const weak = weakBasis(part.id, everyone)
    const receiver = part.to ?? (maker.id === lead.id ? YOU : lead.id)
    const alert = state === "problem" || (state === "unchecked" && finished)
    const label =
      state === "checked"
        ? `Checked by ${nameOf(check!.by)}`
        : state === "problem"
          ? `Problem found by ${nameOf(check!.by)}`
          : finished
            ? "Nobody checked this"
            : "Not checked yet"

    return (
      <li key={part.id} className="animate-agent-in motion-reduce:animate-none">
        <div
          data-slot="agent-team-part"
          data-state={state}
          className={cn(
            "rounded-xl border bg-muted/50 transition-[background-color,box-shadow] duration-200 motion-reduce:transition-none",
            open && "bg-card shadow-lift"
          )}
        >
          <button
            id={partDomId(part.id)}
            type="button"
            aria-expanded={open}
            aria-controls={`${partDomId(part.id)}-content`}
            onClick={() => setOpenParts((ids) => (open ? ids.filter((id) => id !== part.id) : [...ids, part.id]))}
            className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span className="@container min-w-0 flex-1">
              <span className="block font-medium wrap-anywhere">{part.title}</span>
              <span className="block text-xs/5 text-muted-foreground">
                Handed to {nameOf(receiver)}
                <span aria-hidden className="@max-[17rem]:hidden"> · </span>
                <span className="sr-only">. </span>
                <span className={cn("@max-[17rem]:block", alert && "font-medium text-attention")}>{label}</span>
                {weak.length > 0 && state === "checked" && (
                  <span className={cn(finished && "font-medium text-attention")}>, but made from {plural(weak.length, "unconfirmed part")}</span>
                )}
              </span>
            </span>
            <ChevronRight
              aria-hidden
              className={cn(
                "mt-0.5 size-4 shrink-0 stroke-[1.75] text-muted-foreground transition-transform duration-250 motion-reduce:transition-none",
                open && "rotate-90"
              )}
            />
          </button>
          <div
            id={`${partDomId(part.id)}-content`}
            inert={!open}
            className={cn(
              "grid transition-[grid-template-rows] duration-400 ease-out motion-reduce:transition-none",
              open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
            )}
          >
            <div className="min-h-0 overflow-hidden">
              <div className="space-y-2.5 px-3 pt-0.5 pb-3 text-[0.8125rem]/5">
                {part.content !== undefined && <div className="wrap-anywhere">{part.content}</div>}
                <div className="space-y-1.5 border-t pt-2.5 text-muted-foreground">
                  <p>
                    <span className={cn("font-medium", alert ? "text-attention" : "text-foreground")}>{label}.</span>{" "}
                    {check?.how}
                    {selfChecked && `${maker.name} only checked its own work.`}
                  </p>
                  {weak.length > 0 && (
                    <p>
                      Made from work that is not confirmed:{" "}
                      {weak.map((id, index) => (
                        <React.Fragment key={id}>
                          {index > 0 && ", "}
                          {parts.has(id) ? (
                            <button
                              type="button"
                              onClick={() => show(partDomId(id))}
                              className="rounded-sm text-left font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current focus-visible:outline-2 focus-visible:outline-ring"
                            >
                              {parts.get(id)!.title}
                            </button>
                          ) : (
                            "a part that was never handed over"
                          )}
                        </React.Fragment>
                      ))}
                    </p>
                  )}
                </div>
                {onCheckedChange && (state !== "checked" || check?.by === YOU) && (
                  <button
                    type="button"
                    className={cn(small, "border hover:bg-muted")}
                    onClick={() => onCheckedChange(part.id, state !== "checked")}
                  >
                    {state === "checked" ? (
                      "Take back my check"
                    ) : (
                      <>
                        <Check aria-hidden /> {state === "problem" ? "I checked, it is right" : "I checked this"}
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </li>
    )
  }

  const renderAgent = (agent: TeamAgent<React.ReactNode>) => {
    const missing = review.missing.includes(agent.id)
    const alert = agent.status === "failed" || agent.status === "needs-you"
    const steps = agent.steps ?? []
    const now = agent.now ?? steps.findLast((step) => step.status === "running")?.label ?? "Working"
    const checked = everyone.flatMap((other) => (other.id === agent.id ? [] : (other.parts ?? []))).filter((part) =>
      part.checks?.some((check) => check.by === agent.id)
    ).length

    return (
      <div
        id={agentDomId(agent.id)}
        role="group"
        tabIndex={-1}
        aria-label={`${agent.name}, ${statusText[agent.status]}`}
        data-slot="agent-team-agent"
        data-status={agent.status}
        className="grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3 rounded-lg outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span
          aria-hidden
          className={cn(
            "mt-0.5 flex flex-col items-center gap-1.5 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:stroke-[1.75]",
            alert ? "text-attention" : "text-muted-foreground"
          )}
        >
          {icons[agent.status]}
          {agent.id === lead.id && agents.length > 0 && <span className="flex-1 border-l" />}
        </span>
        <div className="min-w-0">
          <div className="font-semibold">{agent.name}</div>
          <div className="text-[0.8125rem]/5 text-muted-foreground">{agent.task}</div>
          {(agent.note || agent.status === "waiting" || missing) && (
            <div className={cn("mt-1 text-[0.8125rem]/5", alert || missing ? "font-medium text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden" : "text-muted-foreground")}>
              {agent.note ?? (agent.status === "waiting" && "Has not started.")} {missing && "Nothing was handed over."}
            </div>
          )}
          {steps.length > 0 ? (
            <AgentSteps
              steps={steps}
              working={agent.status === "working"}
              workingLabel={now}
              defaultOpen={false}
              className="mt-1 -ml-1 text-[0.8125rem]/5"
            />
          ) : (
            agent.status === "working" && <div className="mt-1 text-[0.8125rem]/5 font-medium text-muted-foreground">{now}</div>
          )}
          {checked > 0 && (
            <div className="mt-1 text-[0.8125rem]/5 text-muted-foreground">Checked {plural(checked, "part")} from others</div>
          )}
          {(agent.parts?.length ?? 0) > 0 && (
            <ul aria-label={`Handed over by ${agent.name}`} className="mt-2 space-y-1.5">
              {agent.parts!.map((part) => renderPart(part, agent))}
            </ul>
          )}
        </div>
      </div>
    )
  }

  return (
    <section
      ref={root}
      aria-label={title}
      data-slot="agent-team"
      data-finished={finished}
      className={cn("relative rounded-2xl border bg-card text-sm text-card-foreground shadow-xs", className)}
      {...props}
    >
      <header className="flex min-h-13 flex-wrap items-center gap-x-3 gap-y-1.5 border-b py-2 pr-2.5 pl-4.5">
        <div className="mr-auto min-w-0">
          <div className="font-semibold">{title}</div>
          <div role="status" className="text-xs/4.5 text-muted-foreground tabular-nums">
            {done} of {plural(everyone.length, "agent")} finished, {plural(parts.size, "part")} handed over
          </div>
        </div>
        {targets.length > 0 ? (
          <button
            type="button"
            title="Show the next one"
            onClick={() => show(targets[(targets.indexOf(lastShown.current ?? "") + 1) % targets.length]!)}
            className={cn(
              small,
              "tabular-nums",
              urgent ? "bg-attention-soft text-attention" : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {toFix.join(", ")}
            <ChevronRight aria-hidden />
          </button>
        ) : (
          finished &&
          parts.size > 0 && <span className="pr-2 text-[0.8125rem] text-muted-foreground">Every part was checked</span>
        )}
      </header>
      <div className="px-4.5 py-4">
        {renderAgent(lead)}
        <ul aria-label={`Agents working for ${lead.name}`}>
          {agents.map((agent) => (
            <li
              key={agent.id}
              className={cn(
                "relative animate-agent-in pt-5 pl-7 motion-reduce:animate-none",
                // The line from the lead, with a small corner to each agent.
                "before:absolute before:top-0 before:left-[7.5px] before:h-7.5 before:w-3.5 before:rounded-bl-lg before:border-b before:border-l before:border-border",
                "not-last:after:absolute not-last:after:top-5.5 not-last:after:bottom-0 not-last:after:left-[7.5px] not-last:after:border-l not-last:after:border-border"
              )}
            >
              {renderAgent(agent)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
