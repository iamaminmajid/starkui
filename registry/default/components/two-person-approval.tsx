"use client"

import * as React from "react"
import { ArrowRight, Ban, Check, ChevronDown, CircleHelp, Clock, LoaderCircle, TriangleAlert } from "lucide-react"

import { ApprovalBar, type ApprovalStatus } from "@/registry/default/components/approval-bar"
import {
  agentChecked,
  checkOf,
  possibleApprovers,
  requestVersion,
  reviewApprovals,
  uncheckedPoints,
  whyCannotApprove,
  wrongPoints,
  type ApprovalPoint,
  type Person,
  type PersonDecision,
  type PointCheck,
  type PointChecks,
  type TwoPersonRequest,
} from "@/registry/default/lib/two-person-approval"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

const small =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color,opacity] active:scale-97 aria-disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
const quiet = "text-muted-foreground hover:bg-muted hover:text-foreground"
const field =
  "w-full rounded-lg border bg-background px-3 py-2 text-base/5 placeholder:text-muted-foreground read-only:opacity-60 focus-visible:outline-2 focus-visible:outline-ring md:text-[0.8125rem]/5"

const things = (amount: number) => `${amount} ${amount === 1 ? "thing" : "things"}`

function formatTime(at: string | Date) {
  const date = new Date(at)
  if (Number.isNaN(date.getTime())) return "time not recorded"
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(date)
}

const listNames = (people: Person[]) => new Intl.ListFormat("en", { type: "disjunction" }).format(people.map(({ name }) => name))

const initials = (name: string) => {
  const words = name.trim().split(/\s+/)
  return [words[0], words.length > 1 ? words.at(-1) : ""].map((word) => [...(word ?? "")][0] ?? "").join("").toUpperCase()
}

type SeatProps = {
  place: string
  /** Leave it out while nobody is here yet. */
  person?: Person
  you?: boolean
  text: React.ReactNode
  state: "approved" | "rejected" | "yours" | "empty"
}

/** One of the two places. The request only goes ahead when both are taken. */
function Seat({ place, person, you, text, state }: SeatProps) {
  return (
    <li data-state={state} className="flex min-w-0 items-center gap-3 px-4 py-3.5 @lg:px-5">
      <span
        aria-hidden
        className={cn(
          "relative grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold",
          state === "approved" || state === "rejected" ? "bg-muted inset-ring inset-ring-border" : "border border-dashed text-muted-foreground",
          state === "yours" && "border-attention text-attention"
        )}
      >
        {person ? initials(person.name) : place === "First" ? "1" : "2"}
        {(state === "approved" || state === "rejected") && (
          <span className="absolute -right-1 -bottom-1 grid size-4 animate-agent-in place-items-center rounded-full border bg-card motion-reduce:animate-none">
            {state === "approved" ? <Check className="size-2.5 stroke-3 text-success" /> : <Ban className="size-2.5 stroke-3" />}
          </span>
        )}
      </span>
      <div className="min-w-0">
        <div className="wrap-anywhere">
          <span className="sr-only">{place} person: </span>
          <span className={cn("font-medium", !person && "text-muted-foreground")}>{person ? (you ? "You" : person.name) : `${place} person`}</span>
        </div>
        <div className={cn("text-[0.8125rem]/5", state === "yours" ? "text-attention" : "text-muted-foreground")}>{text}</div>
      </div>
    </li>
  )
}

/** The passage the agent read, or why it could not check. */
function Source({ point, unsettled }: { point: ApprovalPoint; unsettled: boolean }) {
  const id = React.useId()
  const [open, setOpen] = React.useState(false)
  const { source } = point
  const tag = cn(
    "inline-flex min-h-6 items-center gap-1 rounded-md px-2 text-xs font-medium",
    unsettled ? "bg-attention-soft text-attention" : "bg-muted text-muted-foreground inset-ring inset-ring-border"
  )
  const label = agentChecked(point) ? source?.title : "Agent could not check"

  if (!source?.excerpt) return <span className={tag}>{label}</span>
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className={cn(tag, "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring")}
      >
        {label}
        <ChevronDown aria-hidden className={cn("size-3 transition-transform duration-250 motion-reduce:transition-none", open && "rotate-180")} />
      </button>
      <div
        id={id}
        inert={!open}
        className={cn(
          "order-2 grid basis-full transition-[grid-template-rows] duration-400 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="mt-1 rounded-lg bg-muted px-3 py-2 text-[0.8125rem]/5 wrap-anywhere text-muted-foreground">
            <span className="font-medium text-foreground">
              {source.title}
              {source.meta && `, ${source.meta}`}
            </span>
            <br />
            {source.excerpt}
          </div>
        </div>
      </div>
    </>
  )
}

/** What another person said about a point. */
function Finding({ name, check }: { name: string; check: PointCheck }) {
  const wrong = check.result === "wrong"
  return (
    <div className="flex gap-2 text-[0.8125rem]/5">
      <span aria-hidden className="flex h-5 items-center [&_svg]:size-3.5 [&_svg]:stroke-2">
        {wrong ? <TriangleAlert className="text-attention" /> : <Check className="text-success" />}
      </span>
      <p className="min-w-0 wrap-anywhere">
        <span className="font-medium">
          {name} {wrong ? "found a problem" : "checked this"}
        </span>
        {check.note?.trim() ? <span className="text-muted-foreground">: {check.note}</span> : <span className="text-muted-foreground">, but didn’t say {wrong ? "what" : "how"}</span>}
      </p>
    </div>
  )
}

type PointRowProps = {
  point: ApprovalPoint
  meId: string
  decisions: PersonDecision[]
  mine?: PointCheck
  /** Leave it out when this person can't check anything. */
  onMineChange?: (check: PointCheck | undefined) => void
  locked: boolean
}

function PointRow({ point, meId, decisions, mine, onMineChange, locked }: PointRowProps) {
  const row = React.useRef<HTMLLIElement>(null)
  const found = decisions.flatMap((decision) => {
    const check = checkOf(decision, point)
    return check ? [{ name: decision.person.id === meId ? "You" : decision.person.name, id: decision.person.id, check }] : []
  })
  const unsettled = !agentChecked(point) && mine?.result !== "right" && !found.some(({ check }) => check.result === "right")

  const change = (next: PointCheck | undefined) => {
    // The pressed button disappears, so keep the keyboard in this row.
    row.current?.focus()
    onMineChange?.(next)
  }

  return (
    <li ref={row} tabIndex={-1} data-unsettled={unsettled || undefined} className="space-y-2 py-3.5 outline-none">
      <p className="text-pretty wrap-anywhere">{point.text}</p>
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1">
        <Source point={point} unsettled={unsettled} />
        {onMineChange && !mine && (
          <div className="order-1 ml-auto flex">
            <button
              type="button"
              aria-disabled={locked}
              aria-label={`Something is wrong: ${point.text}`}
              onClick={() => !locked && change({ result: "wrong" })}
              className={cn(small, quiet)}
            >
              Something’s wrong
            </button>
            <button
              type="button"
              aria-disabled={locked}
              aria-label={`I checked this: ${point.text}`}
              onClick={() => !locked && change({ result: "right" })}
              className={cn(small, "border bg-background shadow-xs hover:bg-muted")}
            >
              I checked this
            </button>
          </div>
        )}
      </div>
      {found.map(({ id, name, check }) => (
        <Finding key={id} name={name} check={check} />
      ))}
      {onMineChange && mine && (
        <div className="animate-agent-in motion-reduce:animate-none">
          <div className="flex items-center gap-2 text-[0.8125rem]/5 font-medium">
            <span aria-hidden className="[&_svg]:size-3.5 [&_svg]:stroke-2">
              {mine.result === "right" ? <Check className="text-success" /> : <TriangleAlert className="text-attention" />}
            </span>
            {mine.result === "right" ? "You checked this" : "You found a problem"}
            <button
              type="button"
              aria-disabled={locked}
              aria-label={`Undo: ${point.text}`}
              onClick={() => !locked && change(undefined)}
              className={cn(small, quiet, "ml-auto")}
            >
              Undo
            </button>
          </div>
          <input
            type="text"
            aria-label={`${mine.result === "right" ? "How you checked" : "What is wrong"}: ${point.text}`}
            placeholder={mine.result === "right" ? "How did you check?" : "What is wrong?"}
            value={mine.note ?? ""}
            readOnly={locked}
            onChange={(event) => onMineChange({ ...mine, note: event.target.value })}
            className={cn(field, "mt-1")}
          />
        </div>
      )}
    </li>
  )
}

function Panel({ icon, title, text, children }: { icon: React.ReactNode; title: string; text?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div role="status" className="flex animate-agent-rise flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border bg-card p-3.5 pl-4.5 text-sm shadow-lift motion-reduce:animate-none">
      <span aria-hidden className="[&_svg]:size-4.5 [&_svg]:stroke-2">
        {icon}
      </span>
      <div className="min-w-0 flex-1 basis-48">
        <div className="text-base/6 font-semibold tracking-tight">{title}</div>
        {text && <div className="text-[0.8125rem]/5 text-pretty wrap-anywhere text-muted-foreground">{text}</div>}
      </div>
      {children}
    </div>
  )
}

export type TwoPersonAnswer = Pick<PersonDecision, "version" | "checks" | "note"> & {
  /** Whether this was the first or the second approval, as this person saw it. */
  place: "first" | "second"
}

export type TwoPersonApprovalProps = Omit<React.ComponentProps<"div">, "children"> & {
  request: TwoPersonRequest
  /** Who is looking at this. Take it from your server's login. */
  me: Person
  approvals: PersonDecision[]
  rejection?: PersonDecision
  /** What happened after the second approval. Without it, the screen says that nobody knows yet. */
  result?: { status: "running" | "done" | "failed" | "unconfirmed"; text?: string }
  /** Store the approval. After the second one, also carry out the action. Return a promise, then pass the new approvals. */
  onApprove: (answer: TwoPersonAnswer) => void | Promise<unknown>
  onReject: (answer: TwoPersonAnswer) => void | Promise<unknown>
  /** Lets the first person take their approval back until the second one approves. Leave it out to hide the button. */
  onWithdraw?: () => void | Promise<unknown>
  /** Seconds to stop the action after the second approval. The first one starts nothing, so it has no countdown. */
  undoSeconds?: number
}

/** A risky action that needs two people. The second one sees what the first one checked, and what they didn't. */
export function TwoPersonApproval(props: TwoPersonApprovalProps) {
  // What a person marked only counts for the request they saw, so a changed request starts clean.
  return <Review key={JSON.stringify([requestVersion(props.request), props.me.id])} {...props} />
}

function Review({ request, me, approvals, rejection, result, onApprove, onReject, onWithdraw, undoSeconds = 6, className, ...props }: TwoPersonApprovalProps) {
  const titleId = React.useId()
  const noteId = React.useId()
  const [checks, setChecks] = React.useState<PointChecks>({})
  const [note, setNote] = React.useState("")
  const [tries, setTries] = React.useState(0)
  const [rejectFailed, setRejectFailed] = React.useState(false)
  const [withdrawing, setWithdrawing] = React.useState<"idle" | "saving" | "failed">("idle")

  const version = requestVersion(request)
  const { stage, counted, outdated } = reviewApprovals(request, approvals)
  const first = counted[0]
  const blocked = whyCannotApprove(request, approvals, me)
  const closed = rejection !== undefined || stage === "approved"
  const canAct = !closed && !blocked
  const place = stage === "first" ? "first" : "second"

  // If the first approval is taken back or replaced during the countdown, a new bar takes over and nothing runs.
  const barKey = JSON.stringify([stage, first?.person.id, first?.at, tries])
  const [bar, setBar] = React.useState<{ key: string; status: ApprovalStatus }>()
  const status = bar?.key === barKey ? bar.status : "waiting"
  const locked = status !== "waiting"

  const others = rejection ? [...counted, rejection] : counted
  const unchecked = uncheckedPoints(request, [...others.map((decision) => decision.checks), ...(canAct ? [checks] : [])])
  const wrong = wrongPoints(request, checks)
  const next = possibleApprovers(request, approvals)?.filter((person) => person.id !== me.id)
  const mine = first?.person.id === me.id

  const answer = (): TwoPersonAnswer => ({ version, checks, note: note.trim() || undefined, place })

  const reject = async () => {
    setRejectFailed(false)
    try {
      await onReject(answer())
    } catch {
      setRejectFailed(true)
      setTries((count) => count + 1)
    }
  }

  const withdraw = async () => {
    setWithdrawing("saving")
    try {
      await onWithdraw?.()
      setWithdrawing("idle")
    } catch {
      setWithdrawing("failed")
    }
  }

  // The order only depends on what was known before, so nothing jumps while this person marks things.
  const settledBefore = (point: ApprovalPoint) => (first ? checkOf(first, point)?.result === "right" : agentChecked(point))
  const firstName = mine ? "You" : first?.person.name
  const groups = [
    { title: first ? `${firstName} did not check` : "The agent could not check", points: request.points.filter((point) => !settledBefore(point)) },
    { title: first ? `${firstName} checked` : "The agent read this", points: request.points.filter(settledBefore) },
  ].filter((group) => group.points.length > 0)

  const checkedCount = (decision: PersonDecision) => request.points.filter((point) => checkOf(decision, point)).length
  const seat = (index: 0 | 1) => {
    const name = index === 0 ? "First" : "Second"
    const decision = counted[index]
    if (decision)
      return (
        <Seat
          place={name}
          person={decision.person}
          you={decision.person.id === me.id}
          text={
            <>
              Approved {formatTime(decision.at)}
              {request.points.length > 0 && (
                <span className="block">
                  Checked {checkedCount(decision)} of {request.points.length}
                </span>
              )}
            </>
          }
          state="approved"
        />
      )
    if (index !== counted.length) return <Seat place={name} text={rejection ? "Not asked" : "After the first person"} state="empty" />
    if (rejection)
      return (
        <Seat place={name} person={rejection.person} you={rejection.person.id === me.id} text={`Rejected ${formatTime(rejection.at)}`} state="rejected" />
      )
    return canAct ? <Seat place={name} person={me} you text="Your turn" state="yours" /> : <Seat place={name} text="Waiting" state="empty" />
  }

  const quote = (decision: PersonDecision) =>
    decision.note?.trim() && (
      <figure key={decision.person.id} className="border-t px-4 py-3.5 @lg:px-5">
        <figcaption className="text-xs font-medium text-muted-foreground">Note from {decision.person.id === me.id ? "you" : decision.person.name}</figcaption>
        <blockquote className="mt-0.5 wrap-anywhere whitespace-pre-wrap">{decision.note}</blockquote>
      </figure>
    )

  return (
    <div data-slot="two-person-approval" data-stage={rejection ? "rejected" : stage} className={cn("@container space-y-3 text-sm", className)} {...props}>
      <section aria-labelledby={titleId} className="rounded-2xl border bg-card text-card-foreground shadow-xs">
        <header className="px-4 pt-4 pb-4 @lg:px-5">
          <h2 id={titleId} className="text-lg/6 font-semibold tracking-tight text-balance wrap-anywhere">
            {request.title}
          </h2>
          <p className="mt-1 text-[0.8125rem]/5 text-pretty text-muted-foreground">
            {request.reason} Two people have to approve.
            {request.requestedBy && ` Asked for by ${request.requestedBy.id === me.id ? "you" : request.requestedBy.name}.`}
          </p>
        </header>

        <ol aria-label="Approvals" className="grid divide-y border-y bg-muted/50 @lg:grid-cols-2 @lg:divide-x @lg:divide-y-0">
          {seat(0)}
          {seat(1)}
        </ol>

        {outdated.length > 0 && !closed && (
          <p className="flex gap-2.5 border-b bg-attention-soft px-4 py-3 text-[0.8125rem]/5 text-foreground [&>svg]:text-attention @lg:px-5">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75]" />
            <span>
              The request changed after {new Intl.ListFormat("en").format(outdated.map(({ person }) => (person.id === me.id ? "you" : person.name)))} approved it. That
              approval no longer counts.
            </span>
          </p>
        )}

        {request.details.length > 0 && (
          <dl className="px-4 py-2.5 @lg:px-5">
            {request.details.map(({ label, value, before }) => (
              <div key={label} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 py-1">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="flex min-w-0 flex-wrap items-center gap-x-2 wrap-anywhere">
                  {before !== undefined && (
                    <>
                      <del className="text-muted-foreground decoration-muted-foreground/60">
                        <span className="sr-only">Before: </span>
                        {before || "Empty"}
                      </del>
                      <ArrowRight aria-hidden className="size-3.5 shrink-0 stroke-[1.75] text-muted-foreground" />
                    </>
                  )}
                  <span className="font-medium">{value || "Empty"}</span>
                </dd>
              </div>
            ))}
          </dl>
        )}

        {counted.map(quote)}
        {rejection && quote(rejection)}

        {request.points.length === 0 && (
          <p className={cn("border-t px-4 py-3.5 @lg:px-5", flagged)}>The agent did not say what this is based on.</p>
        )}
        {groups.map(({ title, points }) => (
          <section key={title} aria-label={title} className="border-t px-4 pt-3.5 @lg:px-5">
            <h3 className="text-[0.8125rem] font-semibold">{title}</h3>
            <ul className="divide-y">
              {points.map((point) => (
                <PointRow
                  key={point.id}
                  point={point}
                  meId={me.id}
                  decisions={others}
                  mine={canAct && Object.hasOwn(checks, point.id) ? checks[point.id] : undefined}
                  onMineChange={
                    canAct
                      ? (check) =>
                          setChecks(({ [point.id]: _, ...rest }) => (check ? { ...rest, [point.id]: check } : rest))
                      : undefined
                  }
                  locked={locked}
                />
              ))}
            </ul>
          </section>
        ))}

        {canAct && (
          <div className="border-t px-4 py-3.5 @lg:px-5">
            <label htmlFor={noteId} className="text-xs font-medium text-muted-foreground">
              {first ? `Note for ${first.person.name}` : "Note for the second person"} (optional)
            </label>
            <textarea id={noteId} rows={2} value={note} readOnly={locked} onChange={(event) => setNote(event.target.value)} className={cn(field, "mt-1.5 block resize-none field-sizing-content")} />
          </div>
        )}
      </section>

      {canAct ? (
        <>
          {rejectFailed && (
            <p role="alert" className={cn("px-4.5 text-[0.8125rem]/5", flagged)}>
              Your rejection was not saved. Try again.
            </p>
          )}
          <ApprovalBar
            key={barKey}
            title={first ? request.title : "Approve as the first person"}
            description={
              <>
                {first ? `${first.person.name} approved first. You are the last to look at this.` : "Nothing happens until a second person approves too."}
                {first && request.undoable !== true && (
                  <span className="block">{request.undoable === false ? "Can’t be undone." : "Not known if it can be undone."}</span>
                )}
              </>
            }
            warning={
              wrong.length > 0
                ? `You found ${wrong.length === 1 ? "a problem" : `${wrong.length} problems`}, so you can only reject this.`
                : unchecked.length > 0
                  ? `${things(unchecked.length)} ${unchecked.length === 1 ? "was" : "were"} not checked by anyone${first ? `, also not by ${first.person.name}` : ""}.`
                  : undefined
            }
            approveLabel={first ? request.approveLabel : "Approve"}
            runningTitle={first ? undefined : "Saving your approval"}
            doneTitle={first ? undefined : "Approved as the first person"}
            rejectedText="Nothing was carried out."
            undoSeconds={first ? undoSeconds : 0}
            disabled={wrong.length > 0}
            onApprove={() => onApprove(answer())}
            onReject={() => void reject()}
            onStatusChange={(next) => setBar({ key: barKey, status: next })}
          />
        </>
      ) : rejection ? (
        <Panel
          icon={<Ban className="text-muted-foreground" />}
          title={`Rejected by ${rejection.person.id === me.id ? "you" : rejection.person.name}`}
          text="Nothing was carried out."
        />
      ) : stage === "approved" ? (
        <Outcome result={result} unchecked={unchecked.length} />
      ) : (
        <Panel
          icon={<Clock className="text-muted-foreground" />}
          title={`Waiting for ${first ? "a second person" : "two people"}`}
          text={
            <>
              {blocked}
              {next && <span className="block">{next.length > 0 ? `${listNames(next)} can approve it.` : "Nobody else is allowed to approve this."}</span>}
              {withdrawing === "failed" && <span className={cn("block", flagged)}>Not taken back. Your approval still counts. Try again.</span>}
            </>
          }
        >
          {mine && onWithdraw && (
            <button type="button" aria-disabled={withdrawing === "saving"} onClick={() => withdrawing !== "saving" && void withdraw()} className={cn(small, quiet, "ml-auto")}>
              {withdrawing === "saving" && <LoaderCircle aria-hidden className="size-3.5 animate-spin" />}
              Take back my approval
            </button>
          )}
        </Panel>
      )}
    </div>
  )
}

function Outcome({ result, unchecked }: { result: TwoPersonApprovalProps["result"]; unchecked: number }) {
  const left = unchecked > 0 && <span className="block text-attention">{things(unchecked)} still not checked by anyone.</span>
  if (result?.status === "running") return <Panel icon={<LoaderCircle className="animate-spin text-muted-foreground" />} title="Approved by two people" text={<>In progress. {left}</>} />
  if (result?.status === "done")
    return (
      <Panel icon={<Check className={unchecked > 0 ? "text-muted-foreground" : "text-success"} />} title="Approved by two people and done" text={<>{result.text} {left}</>} />
    )
  if (result?.status === "failed") return <Panel icon={<TriangleAlert className="text-attention" />} title="Approved, but it didn’t work" text={<>{result.text} {left}</>} />
  return (
    <Panel
      icon={<CircleHelp className="text-attention" />}
      title="Approved by two people"
      text={<><span className="text-attention">Not confirmed that it was carried out.</span> {result?.text} {left}</>}
    />
  )
}
