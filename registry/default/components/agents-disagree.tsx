"use client"

import * as React from "react"
import { Check, ChevronDown, FileText, TriangleAlert } from "lucide-react"

import type { Source } from "@/registry/default/components/sources"
import {
  compare,
  evidenceOf,
  givenAnswers,
  openDifferences,
  pointsWithoutSource,
  settlementOf,
  silentAgents,
  type AnsweringAgent,
  type ComparedPoint,
  type PointAnswer,
  type Settlement,
  type Settlements,
} from "@/registry/default/lib/agent-answers"
import { cn } from "@/lib/utils"

export type AgentsDisagreeProps = Omit<React.ComponentProps<"section">, "children"> & {
  /** The question every agent got. */
  question: string
  agents: AnsweringAgent[]
  /** What the answers were compared on. Differences are always shown first. */
  points: ComparedPoint[]
  /** Every passage the agents used. */
  sources: Source[]
  /** What the person decided so far, by point id. */
  settlements: Settlements
  onSettlementsChange: (settlements: Settlements) => void
  /** Lets the person write an answer that no agent gave. */
  allowOwnAnswer?: boolean
  /** Stops changes, for example once something was done with the answers. */
  locked?: boolean
}

const button =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium transition-[transform,background-color,color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
const outlined = "border bg-background shadow-xs hover:bg-muted dark:bg-foreground/5 dark:hover:bg-foreground/10"
const quiet = "text-muted-foreground hover:bg-muted hover:text-foreground dark:hover:bg-foreground/5"
const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"

const listNames = new Intl.ListFormat("en-GB", { type: "conjunction" })
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`

function Fold({ open, id, children }: { open: boolean; id?: string; children: React.ReactNode }) {
  return (
    <div
      id={id}
      inert={!open}
      className={cn(
        "grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none",
        open ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0"
      )}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  )
}

function Warning({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex gap-1.5 text-foreground [&>svg]:text-attention">
      <TriangleAlert aria-hidden className="mt-[3px] size-3.5 shrink-0 stroke-[1.75]" />
      <span className="min-w-0">{children}</span>
    </p>
  )
}

type EvidenceProps = {
  answer: PointAnswer
  sources: Source[]
  nameOf: (agentId: string) => string
  /** The row above already says that there is no source at all. */
  saidNoSource?: boolean
}

/** The passages behind one answer, and what is missing. */
function Evidence({ answer, sources, nameOf, saidNoSource = false }: EvidenceProps) {
  const wordsId = React.useId()
  const [showWords, setShowWords] = React.useState(false)
  const { checked, unchecked, withoutSource } = evidenceOf(answer, sources)
  const count = answer.positions.length
  const words = answer.positions.filter((position) => position.words)

  return (
    <div className="space-y-2 text-[0.8125rem]/5">
      {[...checked, ...unchecked].map((source) => {
        const missing = source.checked === false
        const users = answer.positions.filter((position) => position.sourceIds?.includes(source.id))
        return (
          <div key={source.id} className="rounded-lg bg-muted px-3 py-2 dark:bg-foreground/5">
            <div className="flex items-start gap-2">
              <span
                aria-hidden
                className={cn("mt-[3px] shrink-0 [&_svg]:size-3.5 [&_svg]:stroke-[1.75]", missing ? "text-attention" : "text-muted-foreground")}
              >
                {missing ? <TriangleAlert /> : (source.icon ?? <FileText />)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap gap-x-2">
                  <span className="font-medium">
                    {missing && <span className="text-attention">Not checked: </span>}
                    {source.title}
                  </span>
                  {source.meta && <span className="text-muted-foreground">{source.meta}</span>}
                </div>
                <div className="text-muted-foreground [&_strong]:font-medium [&_strong]:text-foreground">{source.excerpt}</div>
                {users.length < count && (
                  <div className="text-xs/5 text-muted-foreground">Used by {listNames.format(users.map((user) => nameOf(user.agentId)))}</div>
                )}
              </div>
            </div>
          </div>
        )
      })}
      {count > 1 && checked.length === 1 && withoutSource.length === 0 && (
        <p className="text-muted-foreground">
          {count === 2 ? "Both" : `All ${count}`} used the same passage, so it counts once.
        </p>
      )}
      {withoutSource.length > 0 && !(saidNoSource && withoutSource.length === count) && (
        <Warning>
          {withoutSource.length === count ? "No checked source for this answer." : `${listNames.format(withoutSource.map(nameOf))} gave no checked source.`}
        </Warning>
      )}
      {words.length > 0 && (
        <div>
          <button
            type="button"
            aria-expanded={showWords}
            aria-controls={wordsId}
            onClick={() => setShowWords(!showWords)}
            className="flex items-center gap-1 rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            In their own words
            <ChevronDown
              aria-hidden
              className={cn("size-3.5 transition-transform duration-250 motion-reduce:transition-none", showWords && "rotate-180")}
            />
          </button>
          <Fold open={showWords} id={wordsId}>
            <dl className="space-y-1.5 pt-1.5">
              {words.map((position) => (
                <div key={position.agentId}>
                  <dt className="font-medium">{nameOf(position.agentId)}</dt>
                  <dd className="text-pretty text-muted-foreground">{position.words}</dd>
                </div>
              ))}
            </dl>
          </Fold>
        </div>
      )}
    </div>
  )
}

/** One branch of the fork. The line turns dark for the answer the person picked. */
function Branch({ state, children }: { state: "open" | "picked" | "passed"; children: React.ReactNode }) {
  return (
    <li
      data-state={state}
      className={cn(
        "relative animate-agent-in pt-3 pl-6.5 motion-reduce:animate-none",
        "before:absolute before:top-0 before:left-1 before:h-7 before:w-3.5 before:rounded-bl-lg before:border-b before:border-l before:border-border before:transition-colors",
        "not-last:after:absolute not-last:after:inset-y-0 not-last:after:left-1 not-last:after:border-l not-last:after:border-border",
        // The line down to the picked answer passes the answers above it.
        "has-[~[data-state=picked]]:after:border-foreground",
        state === "picked" && "before:z-1 before:border-foreground"
      )}
    >
      {children}
    </li>
  )
}

type OwnAnswerProps = {
  label: string
  saved: string | null
  disabled: boolean
  locked: boolean
  onSave: (text: string) => void
  onUndo: () => void
}

function OwnAnswer({ label, saved, disabled, locked, onSave, onUndo }: OwnAnswerProps) {
  const [editing, setEditing] = React.useState(false)
  const [text, setText] = React.useState(saved ?? "")
  const target = React.useRef<HTMLElement>(null)
  const moveFocus = React.useRef(false)
  const mode = saved !== null ? "saved" : editing ? "editing" : "closed"

  // The pressed button is replaced in every step. Focus goes to what took its place.
  React.useLayoutEffect(() => {
    if (moveFocus.current) target.current?.focus()
    moveFocus.current = false
  }, [mode])

  const setTarget = (element: HTMLElement | null) => {
    target.current = element
  }
  const go = (action: () => void) => {
    moveFocus.current = true
    action()
  }

  if (mode === "saved")
    return (
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1 pt-1">
          <div className="font-semibold wrap-anywhere">{saved}</div>
          <div className="text-[0.8125rem]/5 text-muted-foreground">Your own answer</div>
        </div>
        {!locked && (
          <button
            ref={setTarget}
            type="button"
            aria-label={`Undo your answer: ${label}`}
            onClick={() =>
              go(() => {
                setText(saved ?? "")
                setEditing(true)
                onUndo()
              })
            }
            className={cn(button, quiet)}
          >
            Undo
          </button>
        )}
      </div>
    )

  if (mode === "closed")
    return (
      <button ref={setTarget} type="button" disabled={disabled} onClick={() => go(() => setEditing(true))} className={cn(button, quiet, "-ml-3")}>
        None of these
      </button>
    )

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (text.trim() && !disabled) go(() => onSave(text.trim()))
      }}
      className="flex flex-wrap gap-2"
    >
      {/* Below 16px, phones zoom in on a text field. */}
      <input
        ref={setTarget}
        aria-label={`Your answer: ${label}`}
        placeholder="Your answer"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => event.key === "Escape" && go(() => setEditing(false))}
        className="h-8 min-w-40 flex-1 rounded-lg border bg-background px-2.5 text-base outline-none placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring md:text-sm dark:bg-foreground/5"
      />
      <button type="submit" disabled={disabled || !text.trim()} className={cn(button, outlined)}>
        Use this
      </button>
      <button type="button" onClick={() => go(() => setEditing(false))} className={cn(button, quiet)}>
        Cancel
      </button>
    </form>
  )
}

type PointProps = {
  point: ComparedPoint
  agents: AnsweringAgent[]
  sources: Source[]
  nameOf: (agentId: string) => string
}

/** Agents that have nothing to say about a point, and why. */
function Silent({ point, agents }: Pick<PointProps, "point" | "agents">) {
  const silent = silentAgents(point, agents)
  if (silent.length === 0) return null
  return (
    <div className="space-y-1 text-[0.8125rem]/5">
      {silent.map(({ agent, reason }) =>
        agent.status === "working" ? (
          <p key={agent.id} className="text-muted-foreground">
            {agent.name} is still working.
          </p>
        ) : (
          <Warning key={agent.id}>
            <span className="font-medium">{agent.name} gave no answer.</span>{" "}
            {reason ?? (agent.status === "failed" ? "It did not finish." : null)}
          </Warning>
        )
      )}
    </div>
  )
}

type DifferenceProps = PointProps & {
  settlement: Settlement | null
  onSettle: (settlement: Settlement | null) => void
  allowOwnAnswer: boolean
  /** Agents are still working, so nothing can be settled yet. */
  waiting: boolean
  locked: boolean
}

function Difference({ point, agents, sources, nameOf, settlement, onSettle, allowOwnAnswer, waiting, locked }: DifferenceProps) {
  const id = React.useId()
  const own = settlement?.answerId === null

  return (
    <section aria-labelledby={id} data-settled={settlement !== null} className="border-t px-4.5 py-4">
      <h3 id={id} className="flex items-center gap-2 font-medium">
        {settlement ? (
          <Check aria-hidden className="size-3.5 shrink-0 stroke-[2.5] text-success" />
        ) : (
          <span aria-hidden className={cn("mx-1 size-1.5 shrink-0 rounded-full", waiting ? "bg-muted-foreground" : "bg-attention")} />
        )}
        {point.label}
        <span className="sr-only">{settlement ? " (settled)" : " (agents differ)"}</span>
      </h3>
      <ul className="ml-0.5">
        {givenAnswers(point).map((answer) => {
          const picked = settlement?.answerId === answer.id
          const passed = settlement !== null && !picked
          return (
            <Branch key={answer.id} state={picked ? "picked" : passed ? "passed" : "open"}>
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1 pt-1">
                  <div className={cn("wrap-anywhere transition-colors", passed ? "font-medium text-muted-foreground" : "font-semibold")}>{answer.text}</div>
                  <div className="text-[0.8125rem]/5 text-muted-foreground">
                    {listNames.format(answer.positions.map((position) => nameOf(position.agentId)))}
                    {picked && ", picked by you"}
                  </div>
                </div>
                {!passed && !locked && (
                  <button
                    type="button"
                    disabled={waiting}
                    aria-label={picked ? `Undo: ${answer.text}` : `Use this: ${answer.text}`}
                    onClick={() => onSettle(picked ? null : { answerId: answer.id, text: answer.text })}
                    className={cn(button, picked ? quiet : outlined)}
                  >
                    {picked ? "Undo" : "Use this"}
                  </button>
                )}
              </div>
              <Fold open={!passed}>
                <div className="pt-2">
                  <Evidence answer={answer} sources={sources} nameOf={nameOf} />
                </div>
              </Fold>
            </Branch>
          )
        })}
        {allowOwnAnswer && (own || (!settlement && !locked)) && (
          <Branch state={own ? "picked" : "open"}>
            <OwnAnswer
              label={point.label}
              saved={own ? settlement.text : null}
              disabled={waiting}
              locked={locked}
              onSave={(text) => onSettle({ answerId: null, text })}
              onUndo={() => onSettle(null)}
            />
          </Branch>
        )}
        {!allowOwnAnswer && own && (
          <Branch state="picked">
            <div className="pt-1 font-semibold wrap-anywhere">{settlement.text}</div>
          </Branch>
        )}
      </ul>
      <div className="mt-3 space-y-1 pl-7 empty:hidden">
        {point.possibleReason && !settlement && (
          <p className="text-[0.8125rem]/5 text-pretty text-muted-foreground">
            <span className="font-medium text-foreground">Possible reason:</span> {point.possibleReason}
          </p>
        )}
        <Silent point={point} agents={agents} />
      </div>
    </section>
  )
}

/** A point without a difference. Says what the agreement rests on, because agreeing is not proof. */
function SamePoint({ point, agents, sources, nameOf }: PointProps) {
  const id = React.useId()
  const [open, setOpen] = React.useState(false)
  const result = compare(point)
  const answer = givenAnswers(point)[0]
  const evidence = answer && evidenceOf(answer, sources)
  const count = evidence?.checked.length ?? 0
  const agreeing = answer?.positions.length ?? 0
  // Several agents on one passage look like strong agreement, so the row says it before anyone opens it.
  const sameSource = count === 1 && agreeing > 1 && evidence?.withoutSource.length === 0
  const waiting = silentAgents(point, agents).some(({ agent }) => agent.status === "working")

  return (
    <li className="animate-agent-in motion-reduce:animate-none">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-muted dark:hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-ring @lg:grid-cols-[11rem_minmax(0,1fr)_auto]"
      >
        <span className="text-muted-foreground @max-lg:col-start-1">{point.label}</span>
        <span className="@max-lg:col-start-1">
          <span className="block font-medium">{answer?.text ?? (waiting ? "No answer yet" : "No answer")}</span>
          <span className={cn("block text-[0.8125rem]/5", count === 0 && !waiting ? "text-attention" : "text-muted-foreground")}>
            {result === "single" && `Only ${nameOf(answer!.positions[0]!.agentId)} ${waiting ? "so far" : "answered"}. `}
            {result === "none" ? !waiting && "Nobody could answer this" : count === 0 ? "No checked source" : plural(count, "source")}
            {sameSource && `, the same for ${agreeing === 2 ? "both" : `all ${agreeing}`}`}
          </span>
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            "mt-0.5 size-4 text-muted-foreground transition-transform duration-250 motion-reduce:transition-none @max-lg:col-start-2 @max-lg:row-span-2 @max-lg:row-start-1",
            open && "rotate-180"
          )}
        />
      </button>
      <Fold open={open} id={id}>
        <div className="space-y-2 px-3 pt-1 pb-3 @lg:pl-[12.5rem]">
          {answer && (
            <>
              <p className="text-[0.8125rem]/5 text-muted-foreground">
                {listNames.format(answer.positions.map((position) => nameOf(position.agentId)))}
              </p>
              <Evidence answer={answer} sources={sources} nameOf={nameOf} saidNoSource />
            </>
          )}
          <Silent point={point} agents={agents} />
        </div>
      </Fold>
    </li>
  )
}

/** Several agents answered the same question. Shows where they differ and lets a person settle it. */
export function AgentsDisagree({
  question,
  agents,
  points,
  sources,
  settlements,
  onSettlementsChange,
  allowOwnAnswer = true,
  locked = false,
  className,
  ...props
}: AgentsDisagreeProps) {
  const id = React.useId()
  const nameOf = (agentId: string) => agents.find((agent) => agent.id === agentId)?.name ?? "Unknown agent"
  const waiting = agents.some((agent) => agent.status === "working")
  const differences = points.filter((point) => compare(point) === "differs")
  const same = points.filter((point) => compare(point) !== "differs")
  const open = openDifferences(points, settlements).length
  const unsourced = waiting ? 0 : pointsWithoutSource(points, settlements, sources).length

  const settle = (pointId: string, settlement: Settlement | null) => {
    const { [pointId]: _, ...rest } = settlements
    onSettlementsChange(settlement ? { ...rest, [pointId]: settlement } : rest)
  }

  const shared = { agents, sources, nameOf }

  return (
    <section
      aria-labelledby={id}
      data-slot="agents-disagree"
      data-status={waiting ? "working" : open > 0 ? "open" : "settled"}
      className={cn(
        "@container relative animate-agent-in rounded-2xl border bg-card text-sm text-card-foreground shadow-xs motion-reduce:animate-none",
        className
      )}
      {...props}
    >
      <header className="px-4.5 pt-4 pb-4">
        <div role="status" className="mb-1.5 flex flex-wrap items-center gap-x-2 text-xs/5 font-medium">
          {waiting ? (
            <span className={shine}>
              Comparing answers{differences.length > 0 && `, ${plural(differences.length, "difference")} so far`}
            </span>
          ) : open > 0 ? (
            <span className="flex items-center gap-2 text-attention">
              <span aria-hidden className="size-1.5 rounded-full bg-attention" />
              {plural(open, "difference")} {open === 1 ? "needs" : "need"} you
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-muted-foreground">
              {differences.length > 0 && <Check aria-hidden className="size-3.5 stroke-[2.5] text-success" />}
              {differences.length > 0 ? `${plural(differences.length, "difference")} settled` : "No differences found"}
            </span>
          )}
          {unsourced > 0 && (
            <span className="text-attention">
              <span aria-hidden className="mr-2 text-muted-foreground @max-lg:hidden">
                ·
              </span>
              {plural(unsourced, "answer")} without a source
            </span>
          )}
        </div>
        <h2 id={id} className="text-base/6 font-semibold tracking-tight text-pretty">
          {question}
        </h2>
        <ul aria-label="Agents" className="mt-2.5 grid gap-x-5 gap-y-1.5 text-[0.8125rem]/5 @lg:flex @lg:flex-wrap">
          {agents.map((agent) => (
            <li key={agent.id} className="@max-lg:flex @max-lg:justify-between @max-lg:gap-3">
              <div className="shrink-0 font-medium">{agent.name}</div>
              <div className={cn("text-muted-foreground @max-lg:text-right", agent.status === "failed" && "text-attention")}>
                {agent.status === "working" ? <span className={shine}>Working</span> : agent.status === "failed" ? "Did not finish" : agent.detail}
              </div>
            </li>
          ))}
        </ul>
      </header>

      {differences.map((point) => (
        <Difference
          key={point.id}
          {...shared}
          point={point}
          settlement={waiting ? null : settlementOf(point, settlements)}
          onSettle={(settlement) => settle(point.id, settlement)}
          allowOwnAnswer={allowOwnAnswer}
          waiting={waiting}
          locked={locked}
        />
      ))}

      {same.length > 0 && (
        <section aria-labelledby={`${id}-same`} className="border-t px-1.5 pt-3.5 pb-1.5">
          <h3 id={`${id}-same`} className="mb-1 px-3 text-xs font-medium text-muted-foreground">
            {waiting ? "No difference so far" : "No difference found"}
          </h3>
          <ul>
            {same.map((point) => (
              <SamePoint key={point.id} {...shared} point={point} />
            ))}
          </ul>
        </section>
      )}
    </section>
  )
}
