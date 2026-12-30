"use client"

import * as React from "react"
import { diffWords } from "diff"
import { Check, ChevronRight, LoaderCircle, Minus, PencilLine, RotateCcw, TriangleAlert, X } from "lucide-react"

import {
  followFact,
  isUnchecked,
  planRerun,
  reviewTrail,
  type FactPass,
  type PassState,
  type Rerun,
  type Trail,
  type TrailFact,
} from "@/registry/default/lib/context-trail"
import { cn } from "@/lib/utils"

export type ContextTrailProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  title?: string
  trail: Trail
  /**
   * Called when the person says a loss is fine, or takes that back. Store who it was in `fact.accepted[agentId]`.
   * Leave it out to hide the button.
   */
  onAcceptedChange?: (factId: string, agentId: string, accepted: boolean) => void
  /**
   * Lets the person give lost facts back. Start the agents in `rerun.agentIds` again and pass a new `trail`.
   * Return a promise to show progress. Leave it out to hide the buttons.
   */
  onRunAgain?: (rerun: Rerun) => void | Promise<unknown>
}

const button =
  "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium transition-[transform,background-color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-3.5 [&_svg]:stroke-[1.75]"

const count = (value: number, one: string, many = `${one}s`) => `${value} ${value === 1 ? one : many}`

const listNames = (names: string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`

function Fold({ id, open, children }: { id: string; open: boolean; children: React.ReactNode }) {
  return (
    <div
      id={id}
      inert={!open}
      className={cn(
        "grid transition-[grid-template-rows] duration-400 ease-out motion-reduce:transition-none",
        open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
      )}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  )
}

const chevron = (open: boolean) => (
  <ChevronRight
    aria-hidden
    className={cn(
      "mt-0.5 size-4 shrink-0 stroke-[1.75] text-muted-foreground transition-transform duration-250 motion-reduce:transition-none",
      open && "rotate-90"
    )}
  />
)

const markIcons: Partial<Record<PassState, React.ReactNode>> = {
  changed: <PencilLine />,
  "doubt-lost": <TriangleAlert />,
  lost: <X />,
  "left-out": <Minus />,
  unknown: <span className="text-[0.6875rem] leading-none font-semibold">?</span>,
}

/** One line per fact. It runs through every agent that got it and stops where it was lost. */
function Track({ passes }: { passes: FactPass[] }) {
  return passes.map((pass, index) => {
    const { state } = pass
    const icon = pass.isNew || state === "left-out" ? markIcons[state] : undefined
    const hasLine = state !== "before" && state !== "found" && state !== "gone" && index > 0
    const broken = state === "lost" || state === "left-out" || state === "unknown"
    const pending = state === "waiting"

    return (
      <span key={pass.agentId} data-slot="context-trail-mark" data-state={state} className="relative flex h-5 items-center justify-center">
        {hasLine && (
          <span
            className={cn(
              "absolute top-1/2 right-1/2 w-full origin-left -translate-y-1/2 border-t transition-[scale] duration-600 ease-out motion-reduce:transition-none",
              broken ? "border-dashed border-muted-foreground/50" : "border-muted-foreground/60",
              pending && "scale-x-0"
            )}
          />
        )}
        {icon ? (
          <span
            className={cn(
              "z-1 grid size-5 animate-agent-in place-items-center rounded-full ring-3 ring-card motion-reduce:animate-none [&_svg]:size-3 [&_svg]:stroke-2",
              pass.open ? "bg-attention-soft text-attention" : "bg-muted text-muted-foreground inset-ring inset-ring-border"
            )}
          >
            {icon}
          </span>
        ) : (
          state !== "before" &&
          state !== "gone" && (
            <span
              className={cn(
                "z-1 size-2 rounded-full ring-3 ring-card transition-colors motion-reduce:transition-none",
                pending ? "size-1.5 bg-border" : pass.open ? "bg-attention" : state === "found" ? "bg-foreground" : "bg-muted-foreground"
              )}
            />
          )
        )}
      </span>
    )
  })
}

function Changed({ from, to }: { from: string; to: string }) {
  return diffWords(from, to).map((part, index) =>
    part.added ? (
      <ins key={index} className="rounded-sm bg-foreground/9 box-decoration-clone px-0.5 py-0.5 no-underline">
        {part.value}
      </ins>
    ) : part.removed ? (
      <del key={index} className="text-muted-foreground">
        {part.value}
      </del>
    ) : (
      <React.Fragment key={index}>{part.value}</React.Fragment>
    )
  )
}

/** Follows every fact from agent to agent, and shows where one was lost, changed or passed on without its doubt. */
export function ContextTrail({
  title = "What got passed on",
  trail,
  onAcceptedChange,
  onRunAgain,
  className,
  ...props
}: ContextTrailProps) {
  const baseId = React.useId()
  const [openIds, setOpenIds] = React.useState<string[]>([])
  const [picked, setPicked] = React.useState<string[]>([])
  const [busy, setBusy] = React.useState(false)
  const [failed, setFailed] = React.useState(false)

  const { agents, facts } = trail
  const review = reviewTrail(trail)
  const nameOf = (id: string) => agents.find((agent) => agent.id === id)?.name ?? id
  const lastAgent = agents.at(-1)
  const working = agents.find((agent) => agent.status === "working")
  const stopped = agents.find((agent) => agent.status === "failed")
  const lostIds = [...new Set(review.open.map((problem) => problem.factId))]
  const canRerun = onRunAgain !== undefined && review.finished
  const rerun = canRerun ? planRerun(trail, picked) : null
  const givenIds = rerun?.give.map((item) => item.factId) ?? []
  const hasMessages = agents.some((agent) => agent.message !== undefined)

  const toggle = (id: string) => setOpenIds((ids) => (ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]))

  const runAgain = async () => {
    if (!rerun) return
    setBusy(true)
    setFailed(false)
    try {
      await onRunAgain?.(rerun)
      setPicked([])
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  const columns = { gridTemplateColumns: `repeat(${agents.length}, minmax(0, 1fr))` }
  const trackWidth = { "--track": `min(${agents.length * 5}rem, 55%)` } as React.CSSProperties
  const line = "grid grid-cols-1 gap-y-2.5 @xl:grid-cols-[minmax(0,1fr)_var(--track)] @xl:gap-x-3"

  const problemText = (pass: FactPass) => {
    const name = nameOf(pass.agentId)
    if (pass.state === "lost") return `Never reached ${name}`
    if (pass.state === "changed") return `Changed on the way to ${name}`
    if (pass.state === "doubt-lost") return `Reached ${name} without the doubt`
    return `Not known if ${name} got it`
  }

  const caption = (fact: TrailFact, passes: FactPass[]) => {
    const problem = passes.find((pass) => pass.isNew && pass.open)
    if (problem) return <span className="font-medium text-attention">{problemText(problem)}</span>
    const fine = passes.find((pass) => pass.isNew)
    if (fine) return `${problemText(fine)}. ${fact.accepted?.[fine.agentId]} said that’s fine`
    const left = passes.findIndex((pass) => pass.state === "left-out")
    if (left > 0) return `${agents[left - 1]!.name} left it out and said why`
    if (passes.at(-1)?.state === "waiting") {
      const reached = passes.findLast((pass) => pass.text !== undefined)
      return reached ? `With ${nameOf(reached.agentId)} now` : ""
    }
    const given = passes.find((pass) => pass.givenBy)
    return given ? `Given again by ${given.givenBy}` : `Reached ${lastAgent?.name}`
  }

  const passText = (fact: TrailFact, pass: FactPass) => {
    const alert = pass.open ? "font-medium text-attention" : "text-muted-foreground"
    const doubtGone = isUnchecked(fact) && !pass.unchecked
    switch (pass.state) {
      case "found":
        return (
          <>
            {fact.text}
            <span className="block text-muted-foreground">
              {fact.source ? [fact.source.title, fact.source.meta].filter(Boolean).join(", ") : <span className="text-attention">No source</span>}
            </span>
            {fact.unchecked && <span className="block text-foreground"><span className="font-medium text-attention">Not checked:</span> {fact.unchecked}</span>}
          </>
        )
      case "kept":
        return (
          <span className="text-muted-foreground">
            Same words{isUnchecked(fact) && ", with the doubt"}
            {pass.givenBy && `. Given again by ${pass.givenBy}`}
          </span>
        )
      case "reworded":
        return (
          <>
            {pass.text}
            <span className="block text-muted-foreground">Same meaning, says {pass.sameMeaning}</span>
          </>
        )
      case "changed":
        return pass.isNew ? (
          <>
            <Changed from={fact.text} to={pass.text!} />
            {doubtGone && <span className={cn("block", alert)}>And nobody said it was not checked</span>}
          </>
        ) : (
          <span className={alert}>Still the changed words</span>
        )
      case "doubt-lost":
        return <span className={alert}>{pass.isNew ? "Told as if it were certain" : "Still told as certain"}</span>
      case "lost":
        return <span className={alert}>Didn’t get it</span>
      case "left-out":
        return <span className="text-muted-foreground">Left out on purpose: {pass.leftOut}</span>
      case "unknown":
        return <span className={alert}>Not recorded</span>
      case "gone":
        return <span className="text-muted-foreground">Didn’t get it either</span>
      default:
        return <span className="text-muted-foreground">Not started</span>
    }
  }

  const renderFact = (fact: TrailFact) => {
    const passes = followFact(fact, agents)
    const open = openIds.includes(fact.id)
    const problem = passes.find((pass) => pass.isNew && pass.open)
    // Going back undoes the newest decision first.
    const accepted = passes.findLast((pass) => pass.isNew && !pass.open)
    const isGiven = givenIds.includes(fact.id)
    const detailId = `${baseId}-${fact.id}`

    return (
      <li key={fact.id} data-slot="context-trail-fact" data-open-problem={problem !== undefined} className="animate-agent-in motion-reduce:animate-none">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={detailId}
          onClick={() => toggle(fact.id)}
          className="flex w-full items-start gap-2 px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          {chevron(open)}
          <span className={cn(line, "min-w-0 flex-1")}>
            <span className="min-w-0">
              <span className="block font-medium text-pretty wrap-anywhere">{fact.text}</span>
              <span className="block text-[0.8125rem]/5 text-muted-foreground">
                {caption(fact, passes)}
                {!problem && isUnchecked(fact) && (
                  <>
                    . <span className="font-medium text-attention">Not checked</span>
                  </>
                )}
                {isGiven && <span>. Will be given again</span>}
              </span>
            </span>
            <span aria-hidden className="isolate grid" style={columns}>
              <Track passes={passes} />
            </span>
          </span>
        </button>
        <Fold id={detailId} open={open}>
          <div className="space-y-3 pr-4 pb-4 pl-10 text-[0.8125rem]/5">
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 rounded-lg bg-muted px-3 py-2.5">
              {passes
                .filter((pass) => pass.state !== "before")
                .map((pass) => (
                  <React.Fragment key={pass.agentId}>
                    <dt className="font-medium">{nameOf(pass.agentId)}</dt>
                    <dd className="wrap-anywhere">{passText(fact, pass)}</dd>
                  </React.Fragment>
                ))}
            </dl>
            {fact.effect && (
              <p>
                <span className="font-medium">What it led to:</span> {fact.effect}
              </p>
            )}
            {((problem && (canRerun || onAcceptedChange)) || (accepted && onAcceptedChange)) && (
              <div className="flex flex-wrap gap-2">
                {problem && canRerun && (
                  <button
                    type="button"
                    aria-pressed={isGiven}
                    disabled={busy}
                    onClick={() => setPicked((ids) => (isGiven ? ids.filter((id) => id !== fact.id) : [...ids, fact.id]))}
                    className={cn(button, "border", isGiven ? "bg-foreground/6" : "hover:bg-muted")}
                  >
                    {isGiven && <Check aria-hidden />}
                    Give to {nameOf(problem.agentId)} again
                  </button>
                )}
                {problem && onAcceptedChange && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setPicked((ids) => ids.filter((id) => id !== fact.id))
                      onAcceptedChange(fact.id, problem.agentId, true)
                    }}
                    className={cn(button, "text-muted-foreground hover:bg-muted hover:text-foreground")}
                  >
                    That’s fine
                  </button>
                )}
                {!problem && accepted && onAcceptedChange && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onAcceptedChange(fact.id, accepted.agentId, false)}
                    className={cn(button, "border hover:bg-muted")}
                  >
                    Not fine after all
                  </button>
                )}
              </div>
            )}
          </div>
        </Fold>
      </li>
    )
  }

  return (
    <section
      aria-labelledby={`${baseId}-title`}
      data-slot="context-trail"
      data-finished={review.finished}
      className={cn("@container overflow-hidden rounded-2xl border bg-card text-sm text-card-foreground shadow-xs", className)}
      {...props}
    >
      <header className="flex min-h-13 flex-wrap items-center gap-x-3 gap-y-1.5 border-b px-4 py-2">
        <div className="mr-auto min-w-0">
          <h2 id={`${baseId}-title`} className="font-semibold">
            {title}
          </h2>
          <div role="status" className="text-xs/4.5 text-muted-foreground tabular-nums">
            {working
              ? `${working.name} is working`
              : stopped
                ? `${stopped.name} stopped before it was done`
                : review.finished && facts.length > 0
                  ? `${lastAgent?.name} got ${review.arrived} of ${count(facts.length, "fact")} complete`
                  : "Not finished"}
          </div>
        </div>
        {lostIds.length > 0 && (
          <span className="rounded-md bg-attention-soft px-2 py-1 text-xs font-medium text-attention tabular-nums">
            {count(lostIds.length, "needs", "need")} a look
          </span>
        )}
      </header>

      <div className="border-b py-2 pr-4 pl-10" style={trackWidth}>
        <div className={line}>
          <span className="hidden @xl:block" />
          <ol aria-label="Agents, in order" className="grid text-center text-xs/4.5 font-medium text-muted-foreground" style={columns}>
            {agents.map((agent) => (
              <li key={agent.id} className={cn("min-w-0 px-0.5", agent.status === "failed" && "text-attention")}>
                <span
                  className={cn(
                    "block truncate",
                    agent.status === "working" &&
                      "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"
                  )}
                  title={agent.name}
                >
                  {agent.name}
                </span>
                {agent.status === "failed" && <span className="sr-only"> (stopped)</span>}
              </li>
            ))}
          </ol>
        </div>
      </div>

      {facts.length === 0 ? (
        <p className="px-4 py-3 text-muted-foreground">{review.finished ? "No facts were recorded." : "No facts yet."}</p>
      ) : (
        <ul className="divide-y" style={trackWidth}>
          {facts.map(renderFact)}
        </ul>
      )}

      {hasMessages && (
        <div className="border-t">
          <h3 className="px-4 pt-3 pb-1 text-[0.8125rem] font-medium text-muted-foreground">Full messages</h3>
          <ul className="pb-2">
            {agents.slice(1).map((agent, index) => {
              const id = `message-${agent.id}`
              const open = openIds.includes(id)
              const label = `${agents[index]!.name} to ${agent.name}`
              if (agent.message === undefined) {
                const missing = agent.status === "done" || agent.status === "failed"
                return (
                  <li key={agent.id} className="py-1.5 pr-4 pl-10 text-[0.8125rem]/5 text-muted-foreground">
                    {label}: <span className={cn(missing && "font-medium text-attention")}>{missing ? "not recorded" : "not sent yet"}</span>
                  </li>
                )
              }
              return (
                <li key={agent.id}>
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={`${baseId}-${id}`}
                    onClick={() => toggle(id)}
                    className="flex w-full items-start gap-2 px-4 py-1.5 text-left text-[0.8125rem]/5 font-medium transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                  >
                    {chevron(open)}
                    {label}
                  </button>
                  <Fold id={`${baseId}-${id}`} open={open}>
                    <p className="mt-1 mr-4 mb-2 ml-10 rounded-lg bg-muted px-3 py-2.5 text-[0.8125rem]/5 whitespace-pre-wrap wrap-anywhere">
                      {agent.message}
                    </p>
                  </Fold>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {canRerun && lostIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t bg-muted/50 px-4 py-3" data-slot="context-trail-rerun">
          <div role="status" className="min-w-0 flex-1 basis-60 text-[0.8125rem]/5 text-muted-foreground">
            {failed ? (
              <span className="font-medium text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden">No confirmation. The agents may have started, so check before you try again.</span>
            ) : rerun ? (
              <>
                <span className="font-medium text-foreground">
                  {listNames(rerun.agentIds.map(nameOf))} {rerun.agentIds.length === 1 ? "runs" : "run"} again with{" "}
                  {count(rerun.give.length, "fact")}.
                </span>{" "}
                What they already sent or changed stays.
              </>
            ) : (
              "Give an agent what it missed, and the work from there on is done again."
            )}
          </div>
          <div className="flex gap-2">
            {givenIds.length < lostIds.length && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setPicked(lostIds)}
                className={cn(button, rerun ? "hover:bg-foreground/6" : "border bg-card hover:bg-muted")}
              >
                Pick {lostIds.length === 1 ? "it" : `all ${lostIds.length}`}
              </button>
            )}
            {rerun && (
              <button
                type="button"
                disabled={busy}
                onClick={runAgain}
                className={cn(button, "bg-primary text-primary-foreground shadow-xs hover:opacity-90")}
              >
                {busy ? <LoaderCircle aria-hidden className="animate-spin" /> : <RotateCcw aria-hidden />}
                Run again
              </button>
            )}
          </div>
        </div>
      )}

      <p className="border-t px-4 py-2.5 text-xs/4.5 text-muted-foreground">
        Shows only facts an agent wrote down. What the first agent missed is not here.
      </p>
    </section>
  )
}
