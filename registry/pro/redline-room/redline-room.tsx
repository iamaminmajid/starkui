"use client"

import * as React from "react"
import { ArrowRight, Check, Plus, TriangleAlert } from "lucide-react"

import {
  numberAfter,
  problemsOf,
  readRoom,
  rippleOf,
  sawNow,
  whyRefused,
  type ClauseLink,
  type Hit,
  type Move,
  type Problem,
  type ReadClause,
  type ReadRoom,
  type Room,
  type RoomAction,
  type Saw,
} from "@/registry/pro/redline-room/contract"
import { focusRing, Fork, Mark, Marked, Redline } from "@/registry/pro/redline-room/parts"
import { RoomMap } from "@/registry/pro/redline-room/room-map"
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

export type RedlineRoomProps = Omit<React.ComponentProps<"section">, "children" | "title"> & {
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
}

const button = cn(
  "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,opacity,color] active:scale-97 disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none pointer-coarse:h-10",
  focusRing
)
const mainButton = cn(button, "bg-primary text-primary-foreground hover:opacity-90")
const plainButton = cn(button, "border bg-card hover:bg-muted")
const quietButton = cn(button, "text-muted-foreground hover:bg-foreground/6 hover:text-foreground")
const small = "text-[0.8125rem]/5"
const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"

const wideFrom = 920
const views = { sides: "Both sides", changes: "Tracked changes", now: "What counts now" }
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

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`
const makeId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`
const timeFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
const showTime = (at?: string) => (at && !Number.isNaN(Date.parse(at)) ? timeFormat.format(new Date(at)) : null)

function linkReason(link: ClauseLink) {
  if (link.kind === "number") return `Says “${link.words}”`
  if (link.kind === "term") return `Uses “${link.relies}”`
  return link.noticed!.because
}

const Label = ({ children }: { children: React.ReactNode }) => <h4 className="text-xs font-medium text-muted-foreground">{children}</h4>

const Doubt = ({ children }: { children: React.ReactNode }) => (
  <p className={cn(small, "text-pretty text-foreground")}>
    <span className="font-medium text-attention">Not checked:</span> {children}
  </p>
)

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
export function RedlineRoom({ room, you, activity = [], onAction, className, ...props }: RedlineRoomProps) {
  const read = React.useMemo(() => readRoom(room, you), [room, you])
  const { clauses, byId, theirSide, yourSide } = read
  const members = React.useMemo(() => new Map(room.members.map((member) => [member.id, member])), [room.members])
  const root = React.useRef<HTMLElement>(null)
  const headingId = React.useId()

  const [wide, setWide] = React.useState(false)
  const [view, setView] = React.useState<View>("sides")
  const [picked, setPicked] = React.useState<string | null>(() => clauses.find((item) => item.state === "yours")?.clause.id ?? clauses[0]?.clause.id ?? null)
  const [editing, setEditing] = React.useState<Editing | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [failed, setFailed] = React.useState<{ clauseId: string; text: string } | null>(null)
  /** A new object each time, so picking the same clause again scrolls back to it. */
  const [jump, setJump] = React.useState<{ id: string } | null>(null)

  React.useLayoutEffect(() => {
    const element = root.current
    if (!element) return
    const update = () => setWide(element.clientWidth >= wideFrom)
    update()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  React.useEffect(() => {
    if (!jump) return
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    const clause = [...(root.current?.querySelectorAll<HTMLElement>("[data-clause]") ?? [])].find((element) => element.dataset.clause === jump.id)
    clause?.scrollIntoView?.({ block: "start", behavior: calm ? "auto" : "smooth" })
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
    return item.why === "draft" ? "Draft to send" : "Needs you"
  }

  const select = (id: string) => {
    if (editing && editing.clauseId !== id) return
    setPicked(id)
    setFailed(null)
    setJump({ id })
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

  const clauseButton = (id: string, reason: React.ReactNode, tail?: React.ReactNode, key: string = id) => {
    const item = byId.get(id)
    return (
      item && (
        <li key={key}>
          <button type="button" onClick={() => select(id)} className={cn(small, "-mx-1.5 flex w-[calc(100%+0.75rem)] gap-2 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-foreground/5", focusRing)}>
            <span className="w-6 shrink-0 font-semibold tabular-nums">{item.clause.number}</span>
            <span className="min-w-0">
              <span className="font-medium">{item.clause.title}</span>
              <span className="block text-pretty text-muted-foreground">{reason}</span>
            </span>
          </button>
          {tail}
        </li>
      )
    )
  }

  const linkCheck = (links: ClauseLink[], clauseId: string) =>
    links
      .filter((link) => link.noticed && !link.noticed.check)
      .map(({ noticed }) => (
        <div key={noticed!.id} className="mb-1 ml-8 space-y-1">
          <Doubt>{nameOf(noticed!.by)} noticed this link. No person has looked at it.</Doubt>
          {canAct && (
            <div className="flex gap-1">
              <button type="button" disabled={busy} className={plainButton} onClick={() => void act({ type: "link", linkId: noticed!.id, by: you, right: true }, clauseId)}>
                That’s right
              </button>
              <button type="button" disabled={busy} className={quietButton} onClick={() => void act({ type: "link", linkId: noticed!.id, by: you, right: false }, clauseId)}>
                Not linked
              </button>
            </div>
          )}
        </div>
      ))

  const consequences = (list: Hit[], clauseId: string) => {
    const near = list.filter((hit) => hit.depth === 1)
    const far = list.filter((hit) => hit.depth > 1)
    if (near.length === 0) return <p className={cn(small, "text-muted-foreground")}>No linked clause hangs on these words.</p>
    return (
      <div className="space-y-1.5" data-slot="redline-room-ripple">
        <p className={cn(small, "font-medium text-attention")}>If this is agreed, {plural(near.length, "clause needs", "clauses need")} another look</p>
        <ul>{near.map((hit) => clauseButton(hit.id, hit.links.map(linkReason).join(". "), linkCheck(hit.links, clauseId)))}</ul>
        {far.length > 0 && (
          <p className={cn(small, "text-pretty text-muted-foreground")}>
            {far.length === 1 ? "Clause" : "Clauses"} {far.map((hit) => byId.get(hit.id)!.clause.number).join(", ")} may have to follow, because {far.length === 1 ? "it hangs" : "they hang"} on those.
          </p>
        )}
      </div>
    )
  }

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
          className="block field-sizing-content min-h-20 w-full scroll-mt-56 scroll-mb-40 resize-none rounded-lg border bg-background px-3 py-2 text-base/7 outline-none focus-visible:border-foreground"
        />
        {typed && item && (
          <div className="space-y-1">
            <Label>{empty ? "This takes the clause out" : "Tracked against what counts now"}</Label>
            <p className="text-sm/6 text-pretty">
              <Redline before={item.current} after={form.text.trim()} />
            </p>
          </div>
        )}
        <Problems problems={problems} read={read} />
        <input
          aria-label={`Reason for ${theirSide.name}`}
          placeholder={`Reason, ${theirSide.name} can read it`}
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
            Keep as a draft
          </button>
          <button type="button" disabled={busy} className={quietButton} onClick={() => setEditing(null)}>
            Cancel
          </button>
        </div>
      </form>
    )
  }

  /** Where a side stands, and whether a person or only an agent said so. */
  const stand = (item: ReadClause, own: boolean) => {
    const position = own ? item.yours : item.theirs
    const side = own ? yourSide : theirSide
    const changed = own ? item.changed.yours : item.changed.theirs
    return (
      <li className={cn(small, "flex gap-2")}>
        <span className="mt-1.25">{position ? markOf(position.by) : <Mark kind="person" yours={false} className="opacity-40" />}</span>
        <span className="min-w-0">
          <span className="font-medium">{side.name}</span>
          <span className={cn("block text-pretty", position && !position.person && flagged)}>
            {!position
              ? "Has not answered yet"
              : !position.person
                ? `Only ${own && position.by === you ? "you" : nameOf(position.by)} said this. No person has agreed.`
                : changed.length
                  ? `${nameOf(position.by)} said yes before clause ${changed.map((link) => byId.get(link.to)!.clause.number).join(", ")} changed`
                  : `${nameOf(position.by)} ${position.by === you ? "stand" : "stands"} behind ${item.state === "agreed" ? "it" : own ? "your wording" : "their wording"}`}
          </span>
        </span>
      </li>
    )
  }

  const panel = (item: ReadClause) => {
    const { clause, yours, theirs, drafts, changed, why, state } = item
    const draft = drafts.at(-1)
    const lastTheirs = item.history.findLast((entry) => members.get(entry.by)?.side === theirSide.id)
    const remarks = (room.remarks ?? []).filter((remark) => remark.clauseId === clause.id && remark.about === theirs?.text && members.get(remark.by)?.side === yourSide.id)
    const leansOn = [...new Map(read.links.filter((link) => link.from === clause.id).map((link) => [link.to, link])).values()]
    const needs = [...new Map(read.links.filter((link) => link.to === clause.id).map((link) => [link.from, link])).values()]
    const changedHere = changed.yours.length ? [...new Map(changed.yours.map((link) => [link.to, link])).values()] : []
    const problems = candidate !== null && !editing ? problemsOf(read, clause.id, candidate) : []

    return (
      <div className="space-y-5" data-slot="redline-room-panel">
        {/* On a phone the clause itself is right above. */}
        {wide && (
          <div>
            <h3 className="text-base font-semibold tracking-tight">
              <span className="mr-1.5 tabular-nums text-muted-foreground">{clause.number}</span>
              {clause.title}
            </h3>
            <p className={cn(small, state === "yours" ? "font-medium text-attention" : "text-muted-foreground")}>{stateText(item)}</p>
          </div>
        )}

        {!editing && changedHere.length > 0 && (
          <div className="space-y-2">
            <Label>What changed since your side said yes</Label>
            {changedHere.map((link) => (
              <p key={link.to} className={cn(small, "text-pretty")}>
                <span className="font-medium">Clause {byId.get(link.to)!.clause.number}: </span>
                <Redline before={read.textAt(link.to, yours!.index)} after={byId.get(link.to)!.current} />
                <span className="mt-0.5 block text-muted-foreground">{linkReason(link)}</span>
              </p>
            ))}
            {linkCheck(changed.yours, clause.id)}
          </div>
        )}

        {!editing && state === "yours" && why !== "changed" && lastTheirs?.reason && lastTheirs.text === theirs?.text && (
          <div className="space-y-1">
            <Label>{nameOf(lastTheirs.by)} says</Label>
            <p className={cn(small, "text-pretty")}>{lastTheirs.reason}</p>
          </div>
        )}

        {!editing &&
          remarks.map((remark) => (
            <div key={remark.id} className="space-y-1">
              <Label>{nameOf(remark.by)}, only for your side</Label>
              <p className={cn(small, "text-pretty")}>{remark.text}</p>
              {remark.doubt && <Doubt>{remark.doubt}</Doubt>}
            </div>
          ))}

        {!editing && draft && (
          <div className="animate-agent-in space-y-2 rounded-xl border bg-card p-3 shadow-lift motion-reduce:animate-none">
            <Label>Draft by {draft.by === you ? "you" : nameOf(draft.by)}, only your side sees it</Label>
            <p className="text-sm/6 text-pretty">{draft.text ? <Redline before={item.current} after={draft.text} /> : "Take this clause out."}</p>
            {draft.reason && <p className={cn(small, "text-pretty text-muted-foreground")}>{draft.reason}</p>}
            {draft.doubt && <Doubt>{draft.doubt}</Doubt>}
            {canAct && (
              <div className="flex flex-wrap gap-1.5">
                <button type="button" disabled={busy} className={mainButton} onClick={() => move(clause.id, "propose", draft.text, { from: draft.id, reason: draft.reason })}>
                  Send to {theirSide.name}
                </button>
                <button type="button" disabled={busy} className={plainButton} onClick={() => edit(item, draft.text, draft)}>
                  Edit
                </button>
                <button type="button" disabled={busy} className={quietButton} onClick={() => move(clause.id, "drop", "", { from: draft.id })}>
                  Throw away
                </button>
              </div>
            )}
          </div>
        )}

        {!editing && canAct && (
          <div className="flex flex-wrap gap-1.5">
            {theirs && theirs.text !== yours?.text && (
              <button type="button" disabled={busy} className={draft ? plainButton : mainButton} onClick={() => move(clause.id, "agree", theirs.text)}>
                {theirs.text ? "Accept their wording" : "Take it out"}
              </button>
            )}
            {yours && theirs?.text === yours.text && (!yours.person || changed.yours.length > 0) && (
              <button type="button" disabled={busy} className={draft ? plainButton : mainButton} onClick={() => move(clause.id, "agree", yours.text)}>
                <Check aria-hidden className="size-4" />
                {yours.person ? "Still fine" : "Agree"}
              </button>
            )}
            <button type="button" disabled={busy} className={plainButton} onClick={() => edit(item, (yours ?? theirs)?.text ?? item.current)}>
              {state === "agreed" ? "Reopen with a change" : "Change the wording"}
            </button>
            {state === "yours" && why === "apart" && yours && (
              <button type="button" disabled={busy} className={quietButton} onClick={() => move(clause.id, "propose", yours.text)}>
                Keep ours
              </button>
            )}
          </div>
        )}
        {!editing && failure(clause.id)}

        {candidate !== null && (!editing || typed) && consequences(hits, clause.id)}
        {!editing && <Problems problems={problems} read={read} />}

        <div className="space-y-2">
          <Label>Who stands behind what</Label>
          <ul className="space-y-1.5">
            {stand(item, false)}
            {stand(item, true)}
          </ul>
        </div>

        {candidate === null && needs.length > 0 && (
          <div className="space-y-1">
            <Label>Hangs on this clause</Label>
            <ul>{needs.map((link) => clauseButton(link.from, linkReason(link), linkCheck([link], clause.id)))}</ul>
          </div>
        )}
        {!editing && leansOn.length > 0 && (
          <div className="space-y-1">
            <Label>This clause hangs on</Label>
            <ul>{leansOn.map((link) => clauseButton(link.to, linkReason(link), hitById.has(link.to) || changed.yours.includes(link) ? null : linkCheck([link], clause.id)))}</ul>
          </div>
        )}

        {!editing && (item.history.length > 0 || clause.by !== undefined) && (
          <div className="space-y-2">
            <Label>What happened</Label>
            <ol className="space-y-1.5">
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
                      <span className="font-medium">{nameOf(entry.by)}</span> {did}
                    </span>
                    <time dateTime={entry.at} className="shrink-0 text-xs/5 text-muted-foreground">
                      {showTime(entry.at)}
                    </time>
                  </li>
                )
              })}
              {clause.by !== undefined && (
                <li className={cn(small, "flex gap-2")}>
                  <span className="mt-1.25">{markOf(clause.by)}</span>
                  <span>
                    <span className="font-medium">{nameOf(clause.by)}</span> wrote the first wording
                  </span>
                </li>
              )}
            </ol>
          </div>
        )}

        {!editing && canAct && (
          <button type="button" className={cn(quietButton, "-ml-2.5")} onClick={() => addAfter(item)}>
            <Plus aria-hidden className="size-4" />
            Add a clause after {clause.number}
          </button>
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
    return only ? <Marked text={only} words={words} /> : none("Taken out. The number stays, so the other clauses keep theirs.")
  }

  const inPanel = editing?.insert ? null : current
  const working = new Map(activity.map((item) => [item.clauseId, { yours: members.get(item.by)?.side === yourSide.id }]))

  return (
    <section ref={root} data-slot="redline-room" aria-labelledby={headingId} className={cn("text-foreground", className)} {...props}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 id={headingId} className="text-xl font-semibold tracking-tight text-balance sm:text-2xl">
            {room.title}
          </h2>
          <ul className={cn(small, "mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground")} aria-label="Who takes part">
            {room.members.map((member) => (
              <li key={member.id} className="flex items-center gap-1.5">
                {markOf(member.id)}
                {nameOf(member.id)}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex items-center gap-3">
          <p className={cn(small, "text-muted-foreground")} aria-live="polite">
            {counts.agreed === clauses.length ? (
              <span className="font-medium text-success">Both sides agreed to all {clauses.length} clauses</span>
            ) : (
              `${counts.agreed} of ${clauses.length} agreed${counts.theirs ? `, ${counts.theirs} with ${theirSide.name}` : ""}`
            )}
          </p>
          {waiting.length > 0 && (
            <button type="button" disabled={editing !== null} onClick={next} className={cn(button, "bg-primary text-primary-foreground hover:opacity-90")}>
              <span aria-hidden className="size-1.5 rounded-full bg-attention" />
              {waiting.length} {waiting.length === 1 ? "needs" : "need"} you
              <ArrowRight aria-hidden className="size-4" />
            </button>
          )}
        </div>
      </div>

      <div className="sticky top-(--sticky-top,0px) z-20 -mx-2 mt-4 border-b bg-sidebar px-2 pt-2 pb-1">
        <RoomMap read={read} selected={selected} hits={hits} wave={wave} working={working} onSelect={select} stateText={stateText} />
        <p className="pb-1 text-xs text-muted-foreground md:hidden">Upper half: {theirSide.name}. Lower half: you.</p>
      </div>

      <div className={cn("mt-5", wide && "grid grid-cols-[minmax(0,1fr)_20rem] items-start gap-8")}>
        <div className="min-w-0">
          <div role="group" aria-label="How to show the wording" className="mb-3 inline-flex rounded-lg bg-foreground/6 p-0.5">
            {(Object.keys(views) as View[]).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={view === id}
                onClick={() => setView(id)}
                className={cn(small, "h-7 rounded-md px-2.5 font-medium transition-colors pointer-coarse:h-9", view === id ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground", focusRing)}
              >
                {views[id]}
              </button>
            ))}
          </div>
          <ol className="rounded-2xl border bg-card py-2 shadow-lift">
            {clauses.map((item) => {
              const { clause, state } = item
              const id = clause.id
              const hit = hitById.get(id)
              const isSelected = id === selected
              const active = activity.filter((entry) => entry.clauseId === id)
              const words = hit ? hit.links.flatMap((link) => link.words ?? []) : isSelected ? item.changed.yours.flatMap((link) => link.words ?? []) : []
              const delay = hit ? { transitionDelay: `${hit.depth * 420 - 80}ms` } : undefined
              return (
                <React.Fragment key={id}>
                  <li
                    data-clause={id}
                    data-hit={hit?.depth}
                    className={cn(
                      "relative scroll-mt-52 px-4 py-4 transition-[opacity,background-color] duration-300 motion-reduce:transition-none sm:px-7",
                      typed && hits.length > 0 && !hit && id !== target && "opacity-45",
                      isSelected && !editing?.insert && "bg-foreground/3"
                    )}
                    style={delay}
                  >
                    <span
                      aria-hidden
                      style={delay}
                      className={cn("absolute inset-y-3 left-0 w-1 origin-top rounded-r-full transition-transform duration-300 motion-reduce:transition-none", hit ? (hit.depth === 1 ? "bg-attention" : "bg-attention/40") : "scale-y-0 bg-attention")}
                    />
                    <div className="flex items-baseline gap-x-3">
                      <span className="w-5 shrink-0 text-sm font-semibold tabular-nums text-muted-foreground sm:w-6">{clause.number}</span>
                      <h3 className="mr-auto min-w-0 text-[0.9375rem] font-semibold">
                        <button type="button" onClick={() => select(id)} aria-expanded={wide ? undefined : isSelected} className={cn("rounded text-left after:absolute after:inset-x-0 after:top-0 after:h-12", focusRing)}>
                          {clause.title}
                        </button>
                      </h3>
                      <span className={cn("flex shrink-0 items-center gap-1 text-xs", state === "yours" ? "font-medium text-attention" : "text-muted-foreground")}>
                        {state === "agreed" && <Check aria-hidden className="size-3.5" />}
                        {stateText(item)}
                      </span>
                    </div>
                    <div className="mt-1.5 sm:pl-9">
                      {active.map((entry) => (
                        <p key={entry.by} role="status" className={cn(small, "mb-1.5 flex items-center gap-1.5")}>
                          {markOf(entry.by)}
                          <span className={shine}>
                            {nameOf(entry.by)}: {entry.doing}
                          </span>
                        </p>
                      ))}
                      {editing?.clauseId === id ? editor(editing) : <div className="text-[0.9375rem]/7 text-pretty wrap-break-word">{wording(item, words)}</div>}
                      {!wide && isSelected && inPanel && <div className="mt-4 rounded-xl bg-muted p-4 dark:bg-foreground/5">{panel(item)}</div>}
                    </div>
                  </li>
                  {editing?.insert?.after === id && (
                    <li className="animate-agent-in px-4 py-4 motion-reduce:animate-none sm:px-7">
                      <p className="mb-2 text-sm font-semibold text-muted-foreground">{editing.insert.number}</p>
                      <div className="sm:pl-9">{editor(editing)}</div>
                    </li>
                  )}
                </React.Fragment>
              )
            })}
          </ol>
          <p className={cn(small, "mt-4 max-w-prose text-pretty text-muted-foreground")}>
            Links come from clause numbers, defined words and what {room.members.find((member) => member.side === yourSide.id && member.kind === "agent")?.name ?? "agents"} noticed. If clauses are tied together in another way, nothing lights up here.
          </p>
        </div>
        {wide && inPanel && (
          <aside aria-label={`Clause ${inPanel.clause.number}`} className="sticky top-[calc(var(--sticky-top,0px)+11.5rem)] mt-10 max-h-[calc(100dvh-var(--sticky-top,0px)-16.5rem)] overflow-x-hidden overflow-y-auto overscroll-contain px-2 pb-4 [scrollbar-width:thin]">
            <div key={inPanel.clause.id} className="animate-agent-in motion-reduce:animate-none">
              {panel(inPanel)}
            </div>
          </aside>
        )}
      </div>
    </section>
  )
}
