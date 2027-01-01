"use client"

import * as React from "react"
import { Check, ChevronRight, History, Info, MessageSquareQuote, Plus, Spline, TriangleAlert, X } from "lucide-react"

import {
  numberAfter,
  problemsOf,
  readRoom,
  rippleOf,
  sawNow,
  whyRefused,
  type ClauseLink,
  type Move,
  type Problem,
  type ReadClause,
  type ReadRoom,
  type Room,
  type RoomAction,
  type Saw,
} from "@/registry/default/lib/redline-room/contract"
import { Changes, DoubtMark, focusRing, Fork, Mark, Marked, Redline } from "@/registry/default/components/redline-room/parts"
import { Arcs, Seam } from "@/registry/default/components/redline-room/seam"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export type RoomActivity = {
  /** Id of the agent. */
  by: string
  clauseId: string
  /** Such as "Reading their wording". */
  doing: string
}

export type RedlineRoomProps = Omit<React.ComponentProps<"section">, "children" | "title" | "about"> & {
  /** Take it from `roomFor` on your server, so the other side's drafts never reach the browser. */
  room: Room
  /** Id of the person who looks at it. */
  you: string
  /** What agents do right now. */
  activity?: RoomActivity[]
  /**
   * Leave it out to only show the contract. Pass it to `applyRoomAction`, best on your server.
   * Return a promise to show progress. If it rejects, nothing changes and the person can try again.
   */
  onAction?: (action: RoomAction) => void | Promise<unknown>
  /** Shown behind the small "i", under the names of everyone who takes part. */
  about?: React.ReactNode
}

const small = "text-[0.8125rem]/5"
const button = cn(
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-45 motion-reduce:transition-none pointer-coarse:h-10 [&_svg]:size-3.5 [&_svg]:stroke-[1.75]",
  focusRing
)
const mainButton = cn(button, "bg-primary text-primary-foreground hover:opacity-90")
const plainButton = cn(button, "border bg-background shadow-xs hover:bg-muted")
const quietButton = cn(button, "text-muted-foreground hover:bg-foreground/6 hover:text-foreground")
const chip = cn(button, "rounded-full border bg-card px-3 tabular-nums shadow-xs hover:bg-muted")
const surface = "rounded-2xl border bg-card shadow-lift"
const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"

const views = { sides: "Both sides", changes: "Changes", now: "Current" }
type View = keyof typeof views

type Editing = {
  clauseId: string
  text: string
  reason: string
  /** What was on the screen when the person started. */
  saw: Saw
  from?: string
  insert?: { after: string; number: string; title: string }
}

/** What is open in a clause below its buttons. */
type Detail = "links" | "doubts" | "notes" | "history"
type DoubtItem = { id: string; clauseId: string; text: string; link?: ClauseLink }

const makeId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`
const timeFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
const showTime = (at?: string) => (at && !Number.isNaN(Date.parse(at)) ? timeFormat.format(new Date(at)) : null)

function linkReason(link: ClauseLink) {
  if (link.kind === "number") return `Says “${link.words}”`
  if (link.kind === "term") return `Uses “${link.relies}”`
  return link.noticed!.because
}

function Problems({ problems, read }: { problems: Problem[]; read: ReadRoom }) {
  if (problems.length === 0) return null
  return (
    <ul className={cn(small, "space-y-1")}>
      {problems.map((problem) => {
        const clause = read.byId.get(problem.clauseId)?.clause
        const who = clause ? `Clause ${clause.number}` : "The new clause"
        return (
          <li key={`${problem.clauseId}${problem.kind === "number" ? problem.number : problem.term}`} className="flex gap-1.5">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-attention" />
            {problem.kind === "number" ? `${who} points to clause ${problem.number}, which would not be there.` : `${who} uses “${problem.term}”, and no clause would explain it.`}
          </li>
        )
      })}
    </ul>
  )
}

/** A contract between two sides and their agents. Shows whose words are whose, who said yes, and what hangs on a change. */
export function RedlineRoom({ room, you, activity = [], onAction, about, className, onKeyDown, ...props }: RedlineRoomProps) {
  const read = React.useMemo(() => readRoom(room, you), [room, you])
  const { clauses, byId, theirSide, yourSide } = read
  const members = React.useMemo(() => new Map(room.members.map((member) => [member.id, member])), [room.members])
  const list = React.useRef<HTMLOListElement>(null)
  const headingId = React.useId()

  const [view, setView] = React.useState<View>("sides")
  const [picked, setPicked] = React.useState<string | null>(() => clauses.find((item) => item.state === "yours")?.clause.id ?? clauses[0]?.clause.id ?? null)
  const [editing, setEditing] = React.useState<Editing | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [failed, setFailed] = React.useState<{ clauseId: string; text: string } | null>(null)
  /** A new object each time, so going to the same clause again scrolls back to it. */
  const [jump, setJump] = React.useState<{ id: string } | null>(null)
  const [detail, setDetail] = React.useState<Detail | null>(null)
  const [doubtsOpen, setDoubtsOpen] = React.useState(false)

  React.useEffect(() => {
    if (!jump) return
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    const clause = [...(list.current?.querySelectorAll<HTMLElement>("[data-clause]") ?? [])].find((element) => element.dataset.clause === jump.id)
    clause?.scrollIntoView?.({ block: "center", behavior: calm ? "auto" : "smooth" })
  }, [jump])

  const selected = picked !== null && byId.has(picked) ? picked : null
  const current = selected ? byId.get(selected)! : null
  const canAct = onAction !== undefined && read.you.kind === "person"

  /** The wording whose consequences are shown: what you type, your side's draft, or what is on the table. */
  const candidate = !current
    ? null
    : editing
      ? editing.text
      : (current.drafts.at(-1)?.text ?? [current.theirs, current.yours].find((position) => position && position.text !== current.current)?.text ?? null)
  const target = editing?.clauseId ?? selected
  const hits = React.useMemo(() => (target && candidate !== null ? rippleOf(read, target, candidate) : []), [read, target, candidate])
  const hitById = new Map(hits.map((hit) => [hit.id, hit]))
  const nearby = hits.filter((hit) => hit.depth === 1)
  const wave = `${target}:${hits.map((hit) => hit.id).join()}`
  const typed = editing !== null && editing.text.trim() !== (byId.get(editing.clauseId)?.current ?? "")

  const waiting = clauses.filter((item) => item.state === "yours")
  const counts = { agreed: clauses.filter((item) => item.state === "agreed").length, theirs: clauses.filter((item) => item.state === "theirs").length }

  const nameOf = (id: string) => {
    const member = members.get(id)
    if (!member) return "Someone unknown"
    return id === you ? "You" : member.name
  }
  const markOf = (id: string) => {
    const member = members.get(id)
    return member && <Mark kind={member.kind} yours={member.side === yourSide.id} />
  }

  const stateText = (item: ReadClause) => {
    if (item.state === "agreed") return item.current ? "Agreed" : "Taken out"
    if (item.state === "theirs") return item.why === "changed" ? `${theirSide.name} looks again` : `With ${theirSide.name}`
    if (item.why === "changed") return "Look again"
    return item.why === "draft" ? "Draft" : "Needs you"
  }

  const select = (id: string, open: Detail | null = null) => {
    if (editing && editing.clauseId !== id) return
    setPicked(id)
    setFailed(null)
    setDetail(open)
    setDoubtsOpen(false)
    setJump({ id })
  }
  const toggle = (id: string) => {
    if (editing) return
    setPicked(id === selected ? null : id)
    setFailed(null)
    setDetail(null)
  }
  const next = () => {
    const from = clauses.findIndex((item) => item.clause.id === selected)
    const found = clauses.slice(from + 1).find((item) => item.state === "yours") ?? waiting[0]
    if (found) select(found.clause.id)
  }

  const act = async (action: RoomAction, clauseId: string) => {
    if (!onAction || busy) return
    const refused = whyRefused(room, action)
    if (refused) return setFailed({ clauseId, text: refused })
    setFailed(null)
    setBusy(true)
    try {
      await onAction(action)
      if (action.type === "move") {
        setEditing(null)
        setPicked(clauseId)
      }
    } catch {
      setFailed({ clauseId, text: "That may not have arrived. Try again." })
    }
    setBusy(false)
  }
  const move = (clauseId: string, kind: Move["kind"], text: string, extra: Partial<Move> = {}, insert?: Editing["insert"]) =>
    void act({ type: "move", move: { id: makeId(), clauseId, by: you, kind, text, at: new Date().toISOString(), saw: insert ? undefined : sawNow(read, clauseId), ...extra }, insert }, clauseId)

  const edit = (item: ReadClause, text: string, from?: Move) => {
    setPicked(item.clause.id)
    setFailed(null)
    setDetail(null)
    setEditing({ clauseId: item.clause.id, text, reason: from?.reason ?? "", saw: sawNow(read, item.clause.id), from: from?.id })
  }
  const addAfter = (item: ReadClause) => {
    setFailed(null)
    setEditing({ clauseId: makeId(), text: "", reason: "", saw: { others: {} }, insert: { after: item.clause.id, number: numberAfter(room, item.clause.id), title: "" } })
  }

  const failure = (clauseId: string) =>
    failed?.clauseId === clauseId && (
      <p role="alert" className={cn(small, flagged)}>
        {failed.text}
      </p>
    )

  const editor = (form: Editing) => {
    const item = byId.get(form.clauseId)
    const change = (part: Partial<Editing>) => setEditing({ ...form, ...part })
    const outdated = item && form.saw.theirs !== item.theirs?.text
    const empty = !form.text.trim()
    const same = item !== undefined && form.text.trim() === item.yours?.text && form.from === undefined
    const problems = typed ? problemsOf(read, form.clauseId, form.text) : []
    const send = (kind: "propose" | "draft") => {
      if ((form.insert && (empty || !form.insert.title.trim())) || same) return
      move(form.clauseId, kind, form.text, { reason: form.reason.trim() || undefined, from: form.from, saw: form.insert ? undefined : form.saw }, form.insert)
    }
    return (
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          send("propose")
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setEditing(null)
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault()
            send("propose")
          }
        }}
      >
        {form.insert && (
          <input
            autoFocus
            aria-label="Name of the new clause"
            placeholder="Name of the new clause"
            value={form.insert.title}
            onChange={(event) => change({ insert: { ...form.insert!, title: event.target.value } })}
            className="block w-full rounded-lg border bg-background px-3 py-2 text-base font-semibold outline-none focus-visible:border-foreground"
          />
        )}
        <textarea
          autoFocus={!form.insert}
          aria-label="Your wording"
          value={form.text}
          onChange={(event) => change({ text: event.target.value })}
          className="block field-sizing-content min-h-20 w-full scroll-mt-24 scroll-mb-40 resize-none rounded-lg border bg-background px-3 py-2 text-base/7 outline-none focus-visible:border-foreground"
        />
        {typed && item && (
          <p aria-label="Your changes" className="text-sm/6 text-pretty">
            <Redline before={item.current} after={form.text.trim()} />
          </p>
        )}
        <Problems problems={problems} read={read} />
        <input
          aria-label={`Reason for ${theirSide.name}`}
          placeholder={`Why? ${theirSide.name} can read it`}
          value={form.reason}
          onChange={(event) => change({ reason: event.target.value })}
          className="block h-9 w-full rounded-lg border bg-background px-3 text-sm outline-none focus-visible:border-foreground max-md:text-base"
        />
        {outdated && failed === null && (
          <p role="status" className={cn(small, flagged)}>
            {theirSide.name} changed their wording while you were writing.
          </p>
        )}
        {failure(form.clauseId)}
        <div className="flex flex-wrap gap-1.5">
          {outdated ? (
            <button type="button" className={mainButton} onClick={() => (setFailed(null), change({ saw: sawNow(read, form.clauseId) }))}>
              I have read the new wording
            </button>
          ) : (
            <button type="submit" disabled={busy || same || (form.insert && (empty || !form.insert.title.trim()))} className={mainButton}>
              {empty && !form.insert ? `Ask ${theirSide.name} to take it out` : `Send to ${theirSide.name}`}
            </button>
          )}
          <button type="button" disabled={busy || same || outdated || (form.insert && (empty || !form.insert.title.trim()))} className={plainButton} onClick={() => send("draft")}>
            Keep as draft
          </button>
          <button type="button" disabled={busy} className={quietButton} onClick={() => setEditing(null)}>
            Cancel
          </button>
        </div>
      </form>
    )
  }

  /** What nobody verified about a clause. A link belongs to the clause that has to follow. */
  const doubtsOf = (item: ReadClause): DoubtItem[] => {
    const { clause, yours, theirs, drafts, state } = item
    const own = (id: string) => members.get(id)?.side === yourSide.id
    const said = state !== "agreed" && yours && yours.index >= 0 ? room.moves[yours.index] : undefined
    const source = said?.from ? room.moves.find((entry) => entry.id === said.from) : undefined
    const texts = [
      ...(room.remarks ?? []).filter((remark) => remark.clauseId === clause.id && remark.about === theirs?.text && own(remark.by)).map((remark) => ({ id: remark.id, text: remark.doubt })),
      ...drafts.map((draft) => ({ id: draft.id, text: draft.doubt })),
      // Sending a draft does not verify it.
      ...(said ? [{ id: said.id, text: said.doubt ?? source?.doubt }] : []),
    ]
    return [
      ...texts.flatMap(({ id, text }) => (text ? [{ id, clauseId: clause.id, text }] : [])),
      ...read.links.filter((link) => link.from === clause.id && link.noticed && !link.noticed.check).map((link) => ({ id: link.noticed!.id, clauseId: clause.id, text: link.noticed!.because, link })),
    ]
  }
  const allDoubts = clauses.flatMap(doubtsOf)

  const doubtRow = (doubt: DoubtItem, clauseId: string) => (
    <li key={doubt.id} className={cn(small, "flex gap-2")}>
      <span className="mt-0.5">
        <DoubtMark label="Not checked" />
      </span>
      <div className="min-w-0 space-y-1.5">
        <p className="text-pretty">
          {doubt.link && (
            <span className="font-medium tabular-nums">
              {byId.get(doubt.link.to)!.clause.number} → {byId.get(doubt.link.from)!.clause.number}{" "}
            </span>
          )}
          {doubt.text}
        </p>
        {doubt.link && canAct && (
          <div className="flex gap-1">
            <button type="button" disabled={busy} className={plainButton} onClick={() => void act({ type: "link", linkId: doubt.id, by: you, right: true }, clauseId)}>
              That’s right
            </button>
            <button type="button" disabled={busy} className={quietButton} onClick={() => void act({ type: "link", linkId: doubt.id, by: you, right: false }, clauseId)}>
              Not linked
            </button>
          </div>
        )}
      </div>
    </li>
  )

  const linkRow = (id: string, links: ClauseLink[], faint = false) => {
    const { clause } = byId.get(id)!
    return (
      <li key={id}>
        <button type="button" disabled={editing !== null} onClick={() => select(id)} className={cn(small, "-mx-1.5 flex w-[calc(100%+0.75rem)] items-start gap-2 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-muted", focusRing)}>
          <span className="w-5 shrink-0 font-semibold tabular-nums">{clause.number}</span>
          <span className={cn("min-w-0 flex-1", faint && "text-muted-foreground")}>
            {clause.title}
            {!faint && <span className="text-muted-foreground"> · {[...new Set(links.map(linkReason))].join(" · ")}</span>}
          </span>
          {!faint && links.some((link) => link.noticed && !link.noticed.check) && (
            <span className="mt-0.5">
              <DoubtMark label="Not checked" />
            </span>
          )}
        </button>
      </li>
    )
  }

  /** What a side says right now, as a mark and a few words. */
  const stand = (item: ReadClause, own: boolean) => {
    const position = own ? item.yours : item.theirs
    const changed = own ? item.changed.yours : item.changed.theirs
    const note = !position ? "no answer yet" : !position.person ? "no person yet" : changed.length ? "agreed before the change" : null
    return (
      <li className="flex items-center gap-1.5">
        {position ? markOf(position.by) : <Mark kind="person" yours={own} className="opacity-40" />}
        {position ? nameOf(position.by) : own ? "You" : theirSide.name}
        {note && <span className={cn(position ? flagged : "text-muted-foreground")}>{note}</span>}
      </li>
    )
  }

  const details = (item: ReadClause, kind: Detail, doubts: DoubtItem[], notes: { id: string; by: string; text: string; own: boolean }[]) => {
    const id = item.clause.id
    if (kind === "doubts") return <ul className="space-y-3">{doubts.map((doubt) => doubtRow(doubt, id))}</ul>
    if (kind === "notes") {
      return (
        <ul className="space-y-2.5">
          {notes.map((note) => (
            <li key={note.id} className={cn(small, "flex gap-2")}>
              <span className="mt-1.25">{markOf(note.by)}</span>
              <p className="min-w-0 text-pretty">
                <span className="font-medium">{nameOf(note.by)}</span>
                {note.own && <span className="text-muted-foreground"> · only your side</span>}
                <span className="block">{note.text}</span>
              </p>
            </li>
          ))}
        </ul>
      )
    }
    if (kind === "links") {
      const group = (links: ClauseLink[], end: "from" | "to") => [...new Set(links.map((link) => link[end]))].map((other) => linkRow(other, links.filter((link) => link[end] === other)))
      const needs = read.links.filter((link) => link.to === id)
      const leans = read.links.filter((link) => link.from === id)
      const far = hits.filter((hit) => hit.depth > 1)
      const heading = (text: string) => <h4 className="text-xs text-muted-foreground">{text}</h4>
      return (
        <div className="grid gap-x-8 gap-y-3 @xl:grid-cols-2">
          {candidate !== null ? (
            <div data-slot="redline-room-ripple">
              {heading(nearby.length ? "Need another look" : "No linked clause hangs on these words")}
              <ul>
                {nearby.map((hit) => linkRow(hit.id, hit.links))}
                {far.map((hit) => linkRow(hit.id, hit.links, true))}
              </ul>
            </div>
          ) : (
            needs.length > 0 && (
              <div>
                {heading("Hang on this")}
                <ul>{group(needs, "from")}</ul>
              </div>
            )
          )}
          {leans.length > 0 && (
            <div>
              {heading("This hangs on")}
              <ul>{group(leans, "to")}</ul>
            </div>
          )}
        </div>
      )
    }
    return (
      <ol className="space-y-1">
        {item.history.toReversed().map((entry) => {
          const source = entry.from ? room.moves.find((other) => other.id === entry.from) : undefined
          const did = {
            agree: "agreed",
            draft: "wrote a draft",
            drop: "threw a draft away",
            propose: source && source.by !== entry.by ? `sent a draft by ${nameOf(source.by)}${source.text === entry.text ? "" : ", changed"}` : entry.text ? "sent a wording" : "asked to take it out",
          }[entry.kind]
          return (
            <li key={entry.id} className={cn(small, "flex gap-2")}>
              <span className="mt-1.25">{markOf(entry.by)}</span>
              <span className="min-w-0 flex-1">
                {nameOf(entry.by)} <span className="text-muted-foreground">{did}</span>
              </span>
              <time dateTime={entry.at} className="shrink-0 text-xs/5 text-muted-foreground tabular-nums">
                {showTime(entry.at)}
              </time>
            </li>
          )
        })}
        {item.clause.by !== undefined && (
          <li className={cn(small, "flex gap-2")}>
            <span className="mt-1.25">{markOf(item.clause.by)}</span>
            <span>
              {nameOf(item.clause.by)} <span className="text-muted-foreground">wrote the first wording</span>
            </span>
          </li>
        )}
      </ol>
    )
  }

  /** Everything you can do with the open clause, right under its words. */
  const inside = (item: ReadClause) => {
    const { clause, yours, theirs, drafts, changed, why, state } = item
    const id = clause.id
    const draft = drafts.at(-1)
    const lastTheirs = item.history.findLast((entry) => members.get(entry.by)?.side === theirSide.id)
    const linkDoubts = nearby.flatMap((hit) => hit.links).filter((link) => link.noticed && !link.noticed.check).map((link): DoubtItem => ({ id: link.noticed!.id, clauseId: link.from, text: link.noticed!.because, link }))
    const doubts = [...new Map([...doubtsOf(item), ...linkDoubts].map((doubt) => [doubt.id, doubt])).values()]
    const notes = [
      ...(lastTheirs?.reason && lastTheirs.text === theirs?.text && state !== "agreed" ? [{ id: lastTheirs.id, by: lastTheirs.by, text: lastTheirs.reason, own: false }] : []),
      ...(room.remarks ?? []).filter((remark) => remark.clauseId === id && remark.about === theirs?.text && members.get(remark.by)?.side === yourSide.id).map((remark) => ({ id: remark.id, by: remark.by, text: remark.text, own: true })),
      ...(draft?.reason ? [{ id: draft.id, by: draft.by, text: draft.reason, own: true }] : []),
    ]
    const linked = candidate !== null ? nearby.length : new Set(read.links.filter((link) => link.to === id || link.from === id).map((link) => (link.to === id ? link.from : link.to))).size
    const problems = candidate !== null ? problemsOf(read, id, candidate) : []
    const accept = theirs && theirs.text !== yours?.text
    const confirm = yours && theirs?.text === yours.text && (!yours.person || changed.yours.length > 0)
    const changedHere = [...new Set(changed.yours.map((link) => link.to))]

    const tab = (kind: Detail, icon: React.ReactNode, text: string, label: string) => (
      <button type="button" aria-label={label} aria-expanded={detail === kind} onClick={() => setDetail(detail === kind ? null : kind)} className={cn(quietButton, "px-2 tabular-nums", detail === kind && "bg-foreground/6 text-foreground")}>
        {icon}
        {text}
      </button>
    )

    return (
      <div className="mt-3 animate-agent-in space-y-3 motion-reduce:animate-none" data-slot="redline-room-open">
        {changedHere.length > 0 && (
          <ul aria-label="What changed since your side agreed" className={cn(small, "space-y-1")}>
            {changedHere.map((other) => (
              <li key={other} className="flex gap-2">
                <span className="w-5 shrink-0 font-semibold tabular-nums">{byId.get(other)!.clause.number}</span>
                <span className="min-w-0">
                  <Changes before={read.textAt(other, yours!.index)} after={byId.get(other)!.current} />
                </span>
              </li>
            ))}
          </ul>
        )}

        {draft && (
          <div className="rounded-xl bg-muted px-3 py-2.5 dark:bg-foreground/5">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {markOf(draft.by)} {nameOf(draft.by)} · draft, only your side
            </p>
            <p className="mt-1 text-[0.9375rem]/7 text-pretty">{draft.text ? <Redline before={item.current} after={draft.text} /> : "Take this clause out."}</p>
          </div>
        )}

        <ul aria-label="Who stands behind it" className={cn(small, "flex flex-wrap gap-x-4 gap-y-1")}>
          {stand(item, false)}
          {stand(item, true)}
        </ul>
        <Problems problems={problems} read={read} />
        {failure(id)}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {canAct && (
            <div className="mr-auto flex flex-wrap items-center gap-1.5">
              {draft && (
                <button type="button" disabled={busy} className={mainButton} onClick={() => move(id, "propose", draft.text, { from: draft.id, reason: draft.reason })}>
                  Send draft
                </button>
              )}
              {accept && (
                <button type="button" disabled={busy} className={draft || state === "theirs" ? plainButton : mainButton} onClick={() => move(id, "agree", theirs.text)}>
                  {theirs.text ? "Accept theirs" : "Take it out"}
                </button>
              )}
              {confirm && (
                <button type="button" disabled={busy} className={draft ? plainButton : mainButton} onClick={() => move(id, "agree", yours.text)}>
                  <Check aria-hidden />
                  {yours.person ? "Still fine" : "Agree"}
                </button>
              )}
              <button type="button" disabled={busy} className={plainButton} onClick={() => (draft ? edit(item, draft.text, draft) : edit(item, (yours ?? theirs)?.text ?? item.current))}>
                {draft ? "Edit draft" : state === "agreed" ? "Reopen" : "Change"}
              </button>
              {draft && (
                <button type="button" disabled={busy} className={quietButton} onClick={() => move(id, "drop", "", { from: draft.id })}>
                  Throw away
                </button>
              )}
              {!draft && state === "yours" && why === "apart" && yours && (
                <button type="button" disabled={busy} className={quietButton} onClick={() => move(id, "propose", yours.text)}>
                  Keep ours
                </button>
              )}
            </div>
          )}
          <div className="-mx-2 flex flex-wrap items-center">
            {doubts.length > 0 && tab("doubts", <DoubtMark />, String(doubts.length), `${doubts.length} not checked here`)}
            {linked > 0 && tab("links", <Spline aria-hidden />, candidate !== null ? `${linked} affected` : `${linked} linked`, candidate !== null ? `${linked} ${linked === 1 ? "clause" : "clauses"} affected` : `${linked} linked`)}
            {notes.length > 0 && tab("notes", <MessageSquareQuote aria-hidden />, "Why", "Why")}
            {(item.history.length > 0 || clause.by !== undefined) && tab("history", <History aria-hidden />, String(item.history.length + (clause.by === undefined ? 0 : 1)), "What happened")}
            {canAct && (
              <button type="button" aria-label={`Add a clause after ${clause.number}`} title={`Add a clause after ${clause.number}`} className={cn(quietButton, "px-2")} onClick={() => addAfter(item)}>
                <Plus aria-hidden />
              </button>
            )}
          </div>
        </div>
        {detail && (detail !== "doubts" || doubts.length > 0) && (
          <div key={detail} className="animate-agent-in border-t pt-3 motion-reduce:animate-none">
            {details(item, detail, doubts, notes)}
          </div>
        )}
      </div>
    )
  }

  const wording = (item: ReadClause, words: string[]) => {
    const { yours, theirs, current: now } = item
    const none = (text: string) => <span className="text-muted-foreground">{text}</span>
    if (view === "now") return now ? <Marked text={now} words={words} /> : none("Nothing agreed yet.")
    if (view === "changes") {
      const moved = [theirs, yours].filter((position) => position && position.text !== now)
      const unique = [...new Map(moved.map((position) => [position!.text, position!])).values()]
      if (unique.length === 0) return now ? <Marked text={now} words={words} /> : none("Taken out.")
      return unique.map((position) => (
        <span key={position.text} className="block not-first:mt-3">
          <span className="mb-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            {markOf(position.by)}
            {nameOf(position.by)}
          </span>
          <Redline before={now} after={position.text} words={words} />
        </span>
      ))
    }
    if (yours && theirs && yours.text !== theirs.text) return <Fork theirs={theirs.text} yours={yours.text} theirName={theirSide.name} words={words} />
    // A wording that only one side brought in is shown against what counts now, or it would look settled.
    const only = (theirs ?? yours)?.text ?? now
    if (!yours !== !theirs && only !== now) return <Redline before={now} after={only} words={words} />
    return only ? <Marked text={only} words={words} /> : none("Taken out")
  }

  const done = counts.agreed === clauses.length
  const columns = "grid grid-cols-[1.75rem_1rem_minmax(0,1fr)] gap-x-2 @3xl:grid-cols-[minmax(6rem,1fr)_1.75rem_minmax(0,46rem)_minmax(0,0.5fr)] @3xl:gap-x-3"
  const row = (id: string, seam: React.ReactNode, content: React.ReactNode, extra: React.ComponentProps<"li"> & { "data-clause"?: string; "data-hit"?: number } = {}) => (
    <li key={id} {...extra} className={cn(columns, "scroll-my-28", extra.className)}>
      <span />
      {seam}
      {content}
    </li>
  )

  return (
    <section
      data-slot="redline-room"
      aria-labelledby={headingId}
      className={cn("@container relative bg-sidebar text-foreground", className)}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (event.key !== "Escape" || event.defaultPrevented || editing) return
        if (doubtsOpen) setDoubtsOpen(false)
        else if (detail) setDetail(null)
        else setPicked(null)
      }}
      {...props}
    >
      <header className="sticky top-(--sticky-top,0px) z-20 flex flex-wrap items-start justify-between gap-x-4 gap-y-2 bg-linear-to-b from-sidebar from-85% to-transparent pt-4 pb-6">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center">
            <h2 id={headingId} className="truncate text-base font-semibold">
              {room.title}
            </h2>
            <details className="relative ml-1 shrink-0" onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && event.currentTarget.removeAttribute("open")}>
              <summary aria-label="About this" className={cn("grid size-7 cursor-pointer list-none place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden", focusRing)}>
                <Info aria-hidden className="size-4 stroke-[1.75]" />
              </summary>
              <div className={cn(surface, "absolute top-8 -left-16 z-30 w-64 space-y-3 p-3 text-xs/4.5 text-muted-foreground @xl:left-0")}>
                <ul aria-label="Who takes part" className="grid gap-1 text-foreground">
                  {room.members.map((member) => (
                    <li key={member.id} className="flex items-center gap-1.5">
                      {markOf(member.id)}
                      {nameOf(member.id)}
                      <span className="text-muted-foreground">{room.sides.find((side) => side.id === member.side)?.name}</span>
                    </li>
                  ))}
                </ul>
                <p>Lines come from clause numbers, defined words and what your agents noticed. Clauses that are tied together in another way don’t light up.</p>
                {about}
              </div>
            </details>
          </div>
          <p aria-live="polite" className="text-xs/4.5 text-muted-foreground tabular-nums">
            {done ? <span className="font-medium text-success">All {clauses.length} agreed</span> : `${counts.agreed} of ${clauses.length} agreed${counts.theirs ? `, ${counts.theirs} with ${theirSide.name}` : ""}`}
          </p>
        </div>
        <div className="flex gap-2">
          {waiting.length > 0 && (
            <button type="button" disabled={editing !== null} onClick={next} className={chip}>
              <span aria-hidden className="size-2 rounded-full bg-attention" />
              {waiting.length} {waiting.length === 1 ? "needs" : "need"} you
              <ChevronRight aria-hidden className="-mr-1 text-muted-foreground" />
            </button>
          )}
          {allDoubts.length > 0 && (
            <button type="button" aria-expanded={doubtsOpen} onClick={() => setDoubtsOpen(!doubtsOpen)} className={cn(chip, doubtsOpen && "bg-muted")}>
              <DoubtMark /> {allDoubts.length} not checked
            </button>
          )}
        </div>
        {doubtsOpen && allDoubts.length > 0 && (
          <div data-slot="redline-room-unchecked" className={cn(surface, "absolute top-full right-0 z-30 max-h-[60dvh] w-80 max-w-full animate-agent-in overflow-y-auto p-2 motion-reduce:animate-none")}>
            <ul aria-label="Not checked">
              {allDoubts.map((doubt) => (
                <li key={doubt.id}>
                  <button type="button" disabled={editing !== null} onClick={() => select(doubt.clauseId, "doubts")} className={cn(small, "flex w-full gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted", focusRing)}>
                    <span className="w-5 shrink-0 font-semibold tabular-nums">{byId.get(doubt.clauseId)!.clause.number}</span>
                    <span className="min-w-0 text-pretty">{doubt.text}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </header>

      <div aria-hidden className={cn(columns, "mb-1 hidden text-xs text-muted-foreground @3xl:grid")}>
        <span className="text-right">{theirSide.name}</span>
        <span />
        <span>You</span>
      </div>
      <p aria-hidden className="mb-2 text-xs text-muted-foreground @3xl:hidden">
        Left bar {theirSide.name}, right bar you
      </p>

      <div className="relative">
        <Arcs list={list} links={read.links} hits={hits} selected={editing?.insert ? null : selected} wave={wave} />
        <ol ref={list} className="relative">
          {clauses.map((item) => {
            const { clause, state } = item
            const id = clause.id
            const hit = hitById.get(id)
            const open = id === selected && !editing?.insert
            const words = hit ? hit.links.flatMap((link) => link.words ?? []) : open ? item.changed.yours.flatMap((link) => link.words ?? []) : []
            const active = activity.filter((entry) => entry.clauseId === id)
            return (
              <React.Fragment key={id}>
                {row(
                  id,
                  <span className="relative flex py-1">
                    <span data-anchor aria-hidden className="absolute top-8 left-0" />
                    <Seam clause={item} hit={hit} className={cn("w-full", active.length > 0 && "animate-pulse motion-reduce:animate-none")} />
                  </span>,
                  <div
                    className={cn(
                      "relative my-0.5 min-w-0 rounded-2xl border border-transparent px-3 py-3.5 transition-[background-color,border-color,box-shadow,opacity] duration-300 motion-reduce:transition-none @3xl:px-5",
                      open && "z-10 border-border bg-card shadow-lift",
                      typed && hits.length > 0 && !hit && id !== target && "opacity-45"
                    )}
                  >
                    <div className="flex items-baseline gap-x-2">
                      <span className="w-6 shrink-0 text-sm font-semibold tabular-nums text-muted-foreground">{clause.number}</span>
                      <h3 className="mr-auto min-w-0 text-[0.9375rem] font-semibold">
                        <button type="button" onClick={() => toggle(id)} aria-expanded={open} className={cn("rounded text-left", !open && "after:absolute after:inset-0", focusRing)}>
                          {clause.title}
                        </button>
                      </h3>
                      <span className={cn("flex shrink-0 items-center gap-1.5 text-xs", state === "yours" ? "font-medium" : "text-muted-foreground")}>
                        {state === "yours" && <span aria-hidden className="size-1.5 rounded-full bg-attention" />}
                        {state === "agreed" ? <Check role="img" aria-label={stateText(item)} className="size-3.5" /> : stateText(item)}
                      </span>
                      {open && !editing && (
                        <button type="button" aria-label="Close" onClick={() => toggle(id)} className={cn("-my-1 -mr-1.5 grid size-7 shrink-0 place-items-center self-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground", focusRing)}>
                          <X aria-hidden className="size-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="mt-1 @xl:pl-8">
                      {active.map((entry) => (
                        <p key={entry.by} role="status" className={cn(small, "mb-1 flex items-center gap-1.5")}>
                          {markOf(entry.by)}
                          <span className={shine}>{entry.doing}</span>
                        </p>
                      ))}
                      {editing?.clauseId === id ? (
                        <>
                          {editor(editing)}
                          {typed && nearby.length > 0 && <p className={cn(small, "mt-3 tabular-nums", flagged)}>{nearby.length} affected</p>}
                        </>
                      ) : (
                        <>
                          <div className="text-[0.9375rem]/7 text-pretty wrap-break-word">{wording(item, words)}</div>
                          {open && inside(item)}
                        </>
                      )}
                    </div>
                  </div>,
                  { "data-clause": id, "data-hit": hit?.depth }
                )}
                {editing?.insert?.after === id &&
                  row(
                    "new",
                    <span className="flex py-1">
                      <span aria-hidden className="w-full rounded-[3px] border border-dashed border-foreground/40" />
                    </span>,
                    <div className={cn(surface, "my-0.5 min-w-0 animate-agent-in px-3 py-3.5 motion-reduce:animate-none @3xl:px-5")}>
                      <p className="mb-2 text-sm font-semibold text-muted-foreground tabular-nums">{editing.insert.number}</p>
                      <div className="@xl:pl-8">{editor(editing)}</div>
                    </div>
                  )}
              </React.Fragment>
            )
          })}
        </ol>
      </div>

      {/* The text fades out before it reaches the bar, so the bar never sits on words. */}
      <div className="pointer-events-none sticky bottom-0 z-20 flex justify-center bg-linear-to-t from-sidebar from-60% to-transparent pt-10 pb-3 sm:pb-4">
        <div data-slot="redline-room-bar" className={cn(surface, "pointer-events-auto flex max-w-full items-center gap-2 p-2")}>
          <ol aria-label="The whole contract" className="hidden min-w-0 items-end @xl:flex">
            {clauses.map((item) => {
              const { clause } = item
              const hit = hitById.get(clause.id)
              return (
                <li key={clause.id} className="min-w-0">
                  <button
                    type="button"
                    disabled={editing !== null}
                    aria-label={`${clause.number} ${clause.title}. ${stateText(item)}.${hit ? (hit.depth === 1 ? " Hangs on this change." : " May have to follow.") : ""}`}
                    aria-current={selected === clause.id ? "true" : undefined}
                    title={`${clause.number} ${clause.title}`}
                    onClick={() => select(clause.id)}
                    className={cn("flex w-6 max-w-full flex-col items-center gap-0.5 rounded-md px-0.5 pt-1 transition-colors hover:bg-muted", focusRing)}
                  >
                    <Seam slim clause={item} hit={hit} className="h-4.5 w-3" />
                    <span className={cn("text-[0.625rem]/3.5 tabular-nums", selected === clause.id ? "font-semibold" : "text-muted-foreground")}>{clause.number}</span>
                  </button>
                </li>
              )
            })}
          </ol>
          <span aria-hidden className="hidden h-7 border-l @xl:block" />
          <div role="group" aria-label="How to show the wording" className="flex shrink-0 gap-0.5">
            {(Object.keys(views) as View[]).map((id) => (
              <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)} className={cn(button, view === id ? "bg-foreground/8" : "text-muted-foreground hover:text-foreground")}>
                {views[id]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
