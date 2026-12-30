"use client"

import * as React from "react"
import { CircleHelp, LoaderCircle, Lock, Undo2 } from "lucide-react"

import {
  byNewest,
  byUrgency,
  canUndo,
  endOf,
  formatLeft,
  shareLeft,
  undoState,
  type DateValue,
  type LoggedAction,
  type UndoState,
} from "@/registry/default/lib/undo-log"
import { cn } from "@/lib/utils"

const button =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium transition-[transform,background-color,opacity] active:scale-97 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-3.5"

const minute = 60_000

type Group = "open" | "check" | "closed" | "undone"

const groupOf: Record<UndoState, Group> = {
  open: "open",
  unknown: "check",
  unconfirmed: "check",
  ended: "closed",
  never: "closed",
  undone: "undone",
}

const groups: { id: Group; title: string }[] = [
  { id: "open", title: "Can still be undone" },
  { id: "check", title: "Check these yourself" },
  { id: "closed", title: "Can’t be undone" },
  { id: "undone", title: "Undone" },
]

/** What happened to an undo that was started here, until the app passes back the new actions. */
type Attempt = { status: "running" | "undone" | "failed" } | { status: "refused"; reason: string }

/** Return this from `onUndo` when it was certainly not undone, for example because it was too late. */
export type UndoRefusal = { refused: string }

/** The current time, ticking every second while something is about to end. */
function useNow(serverTime: DateValue | undefined, actions: LoggedAction[]) {
  const given = serverTime === undefined ? NaN : new Date(serverTime).getTime()
  const [offset, setOffset] = React.useState(() => (Number.isNaN(given) ? 0 : given - Date.now()))
  const [now, setNow] = React.useState(() => Date.now() + offset)

  React.useEffect(() => {
    setOffset(Number.isNaN(given) ? 0 : given - Date.now())
  }, [given])

  const ticking = actions.some((action) => {
    const end = endOf(action)
    return end !== null && end > now && end - now < 60 * minute
  })

  React.useEffect(() => {
    const update = () => setNow(Date.now() + offset)
    update()
    const timer = setInterval(update, ticking ? 1000 : minute / 2)
    return () => clearInterval(timer)
  }, [offset, ticking])

  return { now, readNow: () => Date.now() + offset }
}

function formatMoment(date: DateValue, now: number, timeZone?: string) {
  const value = new Date(date)
  if (Number.isNaN(value.getTime())) return "time not recorded"
  const day = new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short" })
  const time = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" }).format(value)
  return day.format(value) === day.format(now) ? time : `${day.format(value)}, ${time}`
}

function TimeLeft({ action, now, timeZone }: { action: LoggedAction; now: number; timeZone?: string }) {
  if (action.undo.can !== "yes") return null
  const { limit } = action.undo
  const end = endOf(action)
  if (end === null) {
    return (
      <div className="text-[0.8125rem]/5">
        <div className={cn(!limit && "text-muted-foreground")}>{limit ?? "No time limit"}</div>
        {limit && <div className="text-xs/5 text-attention">Exact time not known</div>}
      </div>
    )
  }

  const left = end - now
  const share = shareLeft(action, now)
  return (
    <div className="text-[0.8125rem]/5 tabular-nums">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-medium">{formatLeft(left)} left</span>
        <span className="text-xs text-muted-foreground">until {formatMoment(end, now, timeZone)}</span>
      </div>
      {share !== null && (
        <div aria-hidden className="mt-1.5 h-0.75 overflow-hidden rounded-full bg-foreground/10">
          <div
            className={cn(
              "h-full origin-left rounded-full transition-transform duration-1000 ease-linear motion-reduce:transition-none",
              left < 5 * minute ? "bg-foreground" : "bg-muted-foreground/70"
            )}
            style={{ transform: `scaleX(${share})` }}
          />
        </div>
      )}
    </div>
  )
}

/** Why an action is not in the list of things that can be undone. */
function Outcome({ action, state, now, timeZone }: { action: LoggedAction; state: UndoState; now: number; timeZone?: string }) {
  const { undo, undone, instead } = action
  const reason = undo.can === "yes" ? undefined : undo.reason
  if (state === "undone") {
    return (
      <p className="text-muted-foreground">
        Undone{undone?.by && ` by ${undone.by}`}
        {undone && `, ${formatMoment(undone.at, now, timeZone)}`}
      </p>
    )
  }
  if (state === "unconfirmed") {
    return <p className="text-foreground"><span className="font-medium text-attention">Not confirmed.</span> It may or may not have been undone. Look it up before you try again.</p>
  }
  if (state === "unknown") {
    return <p className="text-foreground"><span className="font-medium text-attention">Not known</span> if it can be undone. {reason} {instead}</p>
  }
  if (state === "ended") {
    return (
      <p className="text-muted-foreground">
        The time to undo ended: {formatMoment(endOf(action)!, now, timeZone)}. {instead}
      </p>
    )
  }
  return state === "never" ? (
    <p className="text-muted-foreground">
      {reason ?? "The reason was not recorded."} {instead}
    </p>
  ) : null
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-x-3 @md:grid-cols-[6.5rem_minmax(0,1fr)]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

type PanelProps = {
  action: LoggedAction
  attempt?: Attempt
  /** False once the time ran out while this was open. */
  possible: boolean
  onConfirm: () => void
  onClose: () => void
  ref: React.Ref<HTMLDivElement>
}

/** What undoing does and doesn't do, shown before it happens. */
function Panel({ action, attempt, possible, onConfirm, onClose, ref }: PanelProps) {
  const { restores, stays } = action
  const status = attempt?.status
  const done = status === "undone" || (action.undone && action.undone.confirmed !== false)
  const running = status === "running"
  const refused = attempt?.status === "refused" ? attempt.reason : null
  const over = !done && !running && (refused !== null || !possible)

  return (
    <div
      ref={ref}
      role="group"
      tabIndex={-1}
      aria-label={`Undo: ${action.label}`}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || running) return
        event.stopPropagation()
        onClose()
      }}
      className="mt-3 animate-agent-in rounded-xl border bg-card p-3.5 text-[0.8125rem]/5 text-card-foreground shadow-lift outline-none motion-reduce:animate-none"
    >
      {/* Once it can't happen any more, this would read as if it did. */}
      {!over && (
        <dl className="space-y-2">
          <Fact label="Goes back">{restores ?? <span className="text-attention">Not recorded. Check afterwards.</span>}</Fact>
          <Fact label="Stays">
            {!stays ? (
              <span className="text-foreground"><span className="font-medium text-attention">Not known.</span> The agent did not record what else this changed.</span>
            ) : stays.length === 0 ? (
              "Nothing else was changed."
            ) : (
              <ul className="space-y-1">
                {stays.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </Fact>
        </dl>
      )}
      <div className={cn("flex min-h-8 flex-wrap items-center justify-end gap-2", !over && "mt-3 border-t pt-3")}>
        <div className="mr-auto flex min-w-0 items-center gap-2">
          {running && <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin text-muted-foreground" />}
          {done && (
            <svg aria-hidden viewBox="0 0 24 24" className="size-4.5 shrink-0 fill-none stroke-success stroke-[2.5]">
              <path
                d="m5 12.5 4.5 4.5L19 7"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={24}
                className="animate-agent-check motion-reduce:animate-none"
              />
            </svg>
          )}
          <span className={cn(status === "failed" && !done && "text-attention", (done || over) && "font-medium")}>
            {done
              ? "Undone"
              : running
                ? "Undoing"
                : refused !== null
                  ? `Not undone. ${refused}`
                  : status === "failed"
                    ? "Not confirmed. It may have worked, so check before you try again."
                    : !possible && "The time ran out. Nothing was undone."}
            {over && action.instead && <span className="block font-normal text-muted-foreground">{action.instead}</span>}
          </span>
        </div>
        {!running && !done && (
          <button type="button" className={cn(button, "hover:bg-muted")} onClick={onClose}>
            {over || status === "failed" ? "Close" : "Keep it"}
          </button>
        )}
        {!running && !done && !over && (
          <button type="button" className={cn(button, "bg-primary text-primary-foreground shadow-xs hover:opacity-90")} onClick={onConfirm}>
            {status === "failed" ? "Try again" : "Undo this"}
          </button>
        )}
      </div>
    </div>
  )
}

export type UndoLogProps = Omit<React.ComponentProps<"div">, "children"> & {
  actions: LoggedAction[]
  /**
   * Undo it on your server, then pass the action back with `undone`. Return `{ refused: "why" }` if it was
   * certainly not undone. If it rejects, the log says that nobody knows. Leave it out to make the log read-only.
   */
  onUndo?: (action: LoggedAction) => void | UndoRefusal | Promise<void | UndoRefusal>
  /** The time on your server when it sent the actions, so a wrong clock on the device doesn't show wrong limits. */
  serverTime?: DateValue
  /** Such as "Europe/Berlin". Defaults to the time zone of the person looking. */
  timeZone?: string
}

/** What an agent did, what a person can still undo one by one, and how long that is possible. */
export function UndoLog({ actions, onUndo, serverTime, timeZone, className, ...props }: UndoLogProps) {
  const baseId = React.useId()
  const root = React.useRef<HTMLDivElement>(null)
  const panel = React.useRef<HTMLDivElement>(null)
  const { now, readNow } = useNow(serverTime, actions)
  const [openId, setOpenId] = React.useState<string | null>(null)
  const [attempts, setAttempts] = React.useState<Record<string, Attempt>>({})
  const [message, setMessage] = React.useState("")
  /** The row that gets the focus once its panel is gone. It may be in another group by then. */
  const returnTo = React.useRef<string | null>(null)
  const closing = React.useRef<ReturnType<typeof setTimeout>>(undefined)
  React.useEffect(() => () => clearTimeout(closing.current), [])

  const rows = actions.map((original) => {
    const attempt = attempts[original.id]
    // Without news from the app, what happened here counts.
    const action: LoggedAction =
      original.undone || !attempt || attempt.status === "running"
        ? original
        : attempt.status === "refused"
          ? { ...original, undo: { can: "no", reason: attempt.reason } }
          : { ...original, undone: { at: now, confirmed: attempt.status === "undone" } }
    const state = undoState(action, now)
    const possible = canUndo(action, now)
    // A row stays where it is while someone is looking at it, even if its time runs out.
    const held = openId === action.id || attempt?.status === "running"
    const heldGroup: Group = original.undone?.confirmed === false ? "check" : "open"
    return { original, action, attempt, state, possible, group: held ? heldGroup : groupOf[state] }
  })

  const open = rows.filter((row) => row.state === "open").map((row) => row.action)
  const nextEnd = open.map(endOf).filter((end) => end !== null).sort((a, b) => a - b)[0]

  React.useEffect(() => {
    if (openId) panel.current?.focus({ preventScroll: true })
  }, [openId])

  React.useLayoutEffect(() => {
    const id = returnTo.current
    if (openId || !id) return
    returnTo.current = null
    const row = [...(root.current?.querySelectorAll<HTMLElement>("[data-action]") ?? [])].find((item) => item.dataset.action === id)
    ;(row?.querySelector<HTMLElement>("[data-undo]") ?? row)?.focus({ preventScroll: true })
  }, [openId])

  const openRow = openId ? rows.find((row) => row.action.id === openId) : undefined
  const ranOut = openRow?.state === "ended"
  React.useEffect(() => {
    if (!ranOut) return
    // The button to undo just disappeared. Keep the focus next to it.
    if (document.activeElement === document.body) panel.current?.focus({ preventScroll: true })
    setMessage("The time ran out. Nothing was undone.")
  }, [ranOut])

  // Closing can come from a timer, after the person already opened another row.
  const latestOpenId = React.useRef(openId)
  React.useLayoutEffect(() => {
    latestOpenId.current = openId
  })
  const close = (id: string) => {
    if (latestOpenId.current !== id) return
    if (panel.current?.contains(document.activeElement)) returnTo.current = id
    setOpenId(null)
  }

  const undo = async (action: LoggedAction) => {
    const set = (attempt: Attempt) => setAttempts((all) => ({ ...all, [action.id]: attempt }))
    const original = actions.find((item) => item.id === action.id)
    if (!original || !onUndo || attempts[action.id]?.status === "running") return
    // The screen can be up to a second behind.
    if (!canUndo(original, readNow())) return
    panel.current?.focus({ preventScroll: true })
    set({ status: "running" })
    setMessage(`Undoing: ${action.label}`)
    try {
      const result = await onUndo(original)
      if (result && "refused" in result) {
        set({ status: "refused", reason: result.refused })
        setMessage(`Not undone: ${action.label}. ${result.refused}`)
        return
      }
      set({ status: "undone" })
      setMessage(`Undone: ${action.label}`)
      // Long enough to see that it worked, before the row moves to the others that were undone.
      clearTimeout(closing.current)
      closing.current = setTimeout(() => close(action.id), 1600)
    } catch {
      set({ status: "failed" })
      setMessage(`Not confirmed: ${action.label}. Check before you try again.`)
    }
  }

  return (
    <div ref={root} data-slot="undo-log" className={cn("@container relative text-sm", className)} {...props}>
      {actions.length === 0 ? (
        <p className="border-y px-3 py-10 text-muted-foreground">The agent has not changed anything yet.</p>
      ) : (
        <p className="mb-6 px-3 text-[0.8125rem]/5 text-muted-foreground tabular-nums">
          <span className="font-medium text-foreground">
            {open.length} of {actions.length} {actions.length === 1 ? "action" : "actions"} can still be undone.
          </span>{" "}
          {nextEnd !== undefined && `The next one ends in ${formatLeft(nextEnd - now)}.`}
        </p>
      )}

      <div className="space-y-7">
        {groups.map(({ id: group, title }) => {
          // Sorted by what the app passed in, so a row doesn't jump because of what was tried here.
          const items = rows
            .filter((row) => row.group === group)
            .sort((a, b) => (group === "open" ? byUrgency : byNewest)(a.original, b.original))
          if (items.length === 0) return null
          return (
            <section key={group} aria-labelledby={`${baseId}-${group}`}>
              <h3 id={`${baseId}-${group}`} className="border-b px-3 pb-2 text-[0.8125rem] font-medium text-muted-foreground">
                {title}
              </h3>
              <ul className="divide-y">
                {items.map(({ action, attempt, state, possible }) => {
                  const expanded = action.id === openId
                  const running = attempt?.status === "running"
                  return (
                    <li
                      key={action.id}
                      data-slot="undo-log-item"
                      data-action={action.id}
                      data-state={state}
                      tabIndex={-1}
                      className="animate-agent-in px-3 py-3.5 outline-none focus-visible:outline-2 focus-visible:outline-ring motion-reduce:animate-none"
                    >
                      <div className="flex flex-wrap items-start gap-x-5 gap-y-2.5">
                        <div className="flex min-w-0 flex-1 basis-full gap-3 @xl:basis-0">
                          <span
                            aria-hidden
                            className={cn(
                              "flex h-5 items-center text-muted-foreground [&_svg]:size-4 [&_svg]:stroke-[1.75]",
                              group === "check" && "text-attention"
                            )}
                          >
                            {group === "check" ? <CircleHelp /> : group === "closed" ? <Lock /> : <Undo2 />}
                          </span>
                          <div className="min-w-0 text-[0.8125rem]/5 text-pretty">
                            <div className={cn("text-sm/5 font-medium", state === "undone" && "text-muted-foreground")}>{action.label}</div>
                            <div className="text-xs/5 text-muted-foreground tabular-nums">
                              {formatMoment(action.at, now, timeZone)}
                              {action.run && (
                                <>
                                  {" · "}
                                  {action.run.href ? (
                                    <a
                                      href={action.run.href}
                                      className="rounded-sm underline decoration-muted-foreground/50 underline-offset-3 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                                    >
                                      {action.run.title}
                                    </a>
                                  ) : (
                                    action.run.title
                                  )}
                                </>
                              )}
                            </div>
                            {!expanded && !running && <Outcome action={action} state={state} now={now} timeZone={timeZone} />}
                            {action.doubt && state !== "undone" && (
                              <p className="mt-1 text-foreground">
                                <span className="font-medium text-attention">Not checked:</span> {action.doubt}
                              </p>
                            )}
                          </div>
                        </div>
                        {(state === "open" || running || (possible && onUndo)) && (
                          <div className="flex min-w-0 flex-1 items-center justify-between gap-4 pl-7 @xl:flex-none @xl:pl-0">
                            {state === "open" && (
                              <div className="w-48 min-w-0">
                                <TimeLeft action={action} now={now} timeZone={timeZone} />
                              </div>
                            )}
                            {onUndo && (
                              <button
                                type="button"
                                data-undo
                                aria-expanded={expanded}
                                aria-label={`Undo: ${action.label}`}
                                onClick={() => {
                                  setMessage("")
                                  if (expanded) close(action.id)
                                  else setOpenId(action.id)
                                }}
                                className={cn(button, "border bg-background shadow-xs hover:bg-muted", expanded && "bg-muted shadow-none")}
                              >
                                {running && <LoaderCircle aria-hidden className="animate-spin" />}
                                Undo
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      {expanded && (
                        <div className="@xl:pl-7">
                          <Panel
                            ref={panel}
                            action={action}
                            attempt={attempt}
                            possible={possible}
                            onConfirm={() => void undo(action)}
                            onClose={() => close(action.id)}
                          />
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </div>
      <div role="status" className="sr-only">
        {message}
      </div>
    </div>
  )
}
