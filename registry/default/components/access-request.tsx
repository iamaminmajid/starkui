"use client"

import * as React from "react"
import { Check, LoaderCircle, Minus, TriangleAlert } from "lucide-react"

import {
  accessState,
  checkUse,
  timeOptions,
  type AccessChoice,
  type AccessEnd,
  type AccessGrant,
  type AccessPart,
  type AccessRequest as AccessRequestData,
  type AccessUse,
  type DateValue,
} from "@/registry/default/lib/access-request"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

const button =
  "inline-flex h-9 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-[transform,background-color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"

const plural = (amount: number, one: string) => `${amount} ${one}${amount === 1 ? "" : "s"}`

function formatMinutes(minutes: number, short = false) {
  if (minutes % 1440 === 0) return plural(minutes / 1440, "day")
  if (minutes % 60 === 0) return plural(minutes / 60, "hour")
  return short ? `${minutes} min` : plural(minutes, "minute")
}

function formatLeft(ms: number) {
  if (ms < 60_000) return plural(Math.max(0, Math.ceil(ms / 1000)), "second")
  const minutes = Math.ceil(ms / 60_000)
  if (minutes <= 60) return `${minutes} min`
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  const rest = days > 0 ? 0 : minutes % 60
  return [days > 0 && plural(days, "day"), hours > 0 && `${hours} hr`, rest > 0 && `${rest} min`].filter(Boolean).join(" ")
}

const isDate = (value: DateValue) => !Number.isNaN(new Date(value).getTime())

function formatClock(value: DateValue, timeZone?: string) {
  if (!isDate(value)) return "unknown time"
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" }).format(new Date(value))
}

/** "at 15:40", with the day if it isn't today. */
function formatMoment(value: DateValue, now: number, timeZone?: string) {
  if (!isDate(value)) return "at an unknown time"
  const day = (date: DateValue) =>
    new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short", year: "numeric" }).format(new Date(date))
  const clock = `at ${formatClock(value, timeZone)}`
  if (day(value) === day(now)) return clock
  return `on ${new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short" }).format(new Date(value))} ${clock}`
}

/** The current time, updated while something on screen depends on it. */
function useNow(every: number | null) {
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => {
    if (every === null) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), every)
    return () => clearInterval(timer)
  }, [every])
  return now
}

function Unchecked({ children }: { children: React.ReactNode }) {
  return (
    <span className="mt-0.5 flex gap-1.5 text-foreground [&>svg]:text-attention">
      <TriangleAlert aria-hidden className="mt-[3px] size-3.5 shrink-0 stroke-[1.75]" />
      <span>
        <span className="font-medium text-attention">Not checked:</span> {children}
      </span>
    </span>
  )
}

function ChangeTag() {
  return (
    <span className="rounded-md bg-muted px-1.5 text-xs/5 text-muted-foreground inset-ring inset-ring-border">Can change data</span>
  )
}

function PartChoice({ part, picked, onChange }: { part: AccessPart; picked: boolean; onChange: (picked: boolean) => void }) {
  const id = React.useId()
  return (
    <li>
      <label className="grid cursor-pointer grid-cols-[1rem_minmax(0,1fr)] gap-x-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-muted has-focus-visible:outline-2 has-focus-visible:outline-ring in-disabled:cursor-default">
        <span className="relative mt-0.5 size-4">
          <input
            type="checkbox"
            checked={picked}
            onChange={(event) => onChange(event.target.checked)}
            aria-labelledby={`${id}-label`}
            aria-describedby={`${id}-more`}
            className="peer block size-4 cursor-[inherit] appearance-none rounded-[5px] border border-muted-foreground/60 outline-none transition-colors checked:border-primary checked:bg-primary"
          />
          <Check
            aria-hidden
            className="pointer-events-none absolute inset-0.5 size-3 scale-0 stroke-3 text-primary-foreground transition-transform duration-250 ease-spring peer-checked:scale-100 motion-reduce:transition-none"
          />
        </span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span id={`${id}-label`} className="font-medium">
            {part.label}
          </span>
          {part.kind === "change" && <ChangeTag />}
        </span>
        <span id={`${id}-more`} className="col-start-2 text-[0.8125rem]/5 text-muted-foreground">
          {part.detail && <span className="block">{part.detail}</span>}
          {part.unchecked && <Unchecked>{part.unchecked}</Unchecked>}
          {!picked && (part.without || part.optional) && (
            <span className="block animate-agent-in text-foreground motion-reduce:animate-none">
              {part.without ? `Without it: ${part.without}` : "The agent can finish without it."}
            </span>
          )}
        </span>
      </label>
    </li>
  )
}

function TimePicker({ options, value, onChange }: { options: number[]; value: number; onChange: (minutes: number) => void }) {
  const name = React.useId()
  const index = Math.max(0, options.indexOf(value))
  return (
    <div
      role="radiogroup"
      aria-label="For how long"
      className="relative grid h-9 w-full auto-cols-fr grid-flow-col rounded-lg bg-muted p-0.5 dark:bg-foreground/6 sm:w-auto sm:min-w-66"
    >
      <span
        aria-hidden
        className="absolute inset-y-0.5 left-0.5 rounded-md border bg-background shadow-xs transition-transform duration-250 ease-spring motion-reduce:transition-none dark:bg-foreground/12"
        style={{ width: `calc((100% - 4px) / ${options.length})`, transform: `translateX(${index * 100}%)` }}
      />
      {options.map((minutes) => (
        <label
          key={minutes}
          className={cn(
            "relative grid cursor-pointer place-items-center rounded-md px-2 text-[0.8125rem] font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground has-focus-visible:outline-2 has-focus-visible:outline-ring in-disabled:cursor-default",
            minutes === value && "text-foreground"
          )}
        >
          <input type="radio" name={name} checked={minutes === value} onChange={() => onChange(minutes)} className="sr-only" />
          {formatMinutes(minutes, true)}
        </label>
      ))}
    </div>
  )
}

function Scope({ parts, grant }: { parts: AccessPart[]; grant: AccessGrant }) {
  return (
    <ul className="space-y-1.5 text-[0.8125rem]/5">
      {parts.map((part) => {
        const allowed = grant.parts.includes(part.id)
        return (
          <li key={part.id} className="grid grid-cols-[1rem_minmax(0,1fr)] gap-x-2.5">
            {allowed ? (
              <Check aria-hidden className="mt-0.5 size-4 stroke-[1.75] text-muted-foreground" />
            ) : (
              <Minus aria-hidden className="mt-0.5 size-4 stroke-[1.75] text-muted-foreground" />
            )}
            <div className={cn(!allowed && "text-muted-foreground")}>
              <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                {part.label}
                {allowed ? part.kind === "change" && <ChangeTag /> : <span>(not allowed)</span>}
              </span>
              {allowed && part.unchecked && <Unchecked>{part.unchecked}</Unchecked>}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

const shownUses = 5

function Uses({ uses, grant, closed, timeZone }: { uses?: AccessUse[]; grant: AccessGrant; closed: boolean; timeZone?: string }) {
  const [all, setAll] = React.useState(false)
  const checked = (uses ?? []).map((use) => ({ use, check: checkUse(grant, use) }))
  // Something that needs a look is never hidden behind the button.
  const visible = checked.filter(({ check }, index) => all || check !== "inside" || index >= checked.length - shownUses)

  return (
    <div className="border-t px-4.5 py-3 text-[0.8125rem]/5">
      <h3 className="flex justify-between gap-3 text-muted-foreground">
        What it did with it
        {checked.length > 0 && <span>{plural(checked.length, "time")}</span>}
      </h3>
      {!uses ? (
        <p className={cn("mt-1", flagged)}>This was not recorded, so nobody can tell.</p>
      ) : uses.length === 0 ? (
        <p className="mt-1">{closed ? "It never used it." : "Nothing yet."}</p>
      ) : (
        <>
          {visible.length < checked.length && (
            <button
              type="button"
              onClick={() => setAll(true)}
              className="mt-1 rounded-sm font-medium underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current focus-visible:outline-2 focus-visible:outline-ring"
            >
              Show {checked.length - visible.length} earlier
            </button>
          )}
          <ol className="mt-1">
            {visible.map(({ use, check }) => (
              <li
                key={use.id}
                className="grid animate-agent-in grid-cols-[auto_minmax(0,1fr)_1rem] gap-x-3 py-1 motion-reduce:animate-none"
              >
                <span className="text-muted-foreground tabular-nums">{formatClock(use.at, timeZone)}</span>
                <span>
                  {use.label}
                  {check === "outside" && <span className="block font-medium text-attention">Outside what was allowed</span>}
                  {check === "unknown" && <Unchecked>if this was allowed. Too little was recorded.</Unchecked>}
                </span>
                {use.running && !closed && (
                  <LoaderCircle aria-label="Working" className="mt-0.5 size-4 animate-spin stroke-[1.75] text-muted-foreground" />
                )}
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  )
}

/** What closing the access can't take back. */
function whatStays(parts: AccessPart[], uses: AccessUse[] | undefined) {
  if (!uses) return "Closing it does not undo what the agent already read or changed."
  const kinds = uses.map((use) => parts.find((part) => part.id === use.partId)?.kind)
  const read = kinds.some((kind) => kind !== "change")
  const changed = kinds.some((kind) => kind !== "read")
  if (uses.length === 0) return null
  return [read && "The agent may still know what it read.", changed && "Closing it does not undo what it changed."].filter(Boolean).join(" ")
}

function describeEnd(end: AccessEnd, now: number, timeZone?: string) {
  const when = formatMoment(end.at, now, timeZone)
  if (end.reason === "time") return `The time ran out ${when}.`
  if (end.reason === "task") return `The agent was finished ${when}.`
  return `Taken back${end.by ? ` by ${end.by}` : ""} ${when}.`
}

export type AccessRequestProps = Omit<React.ComponentProps<"section">, "children" | "title"> & {
  request: AccessRequestData
  /** Why the agent needs it. Can contain source tags. */
  reason?: React.ReactNode
  /** What the agent does if the answer is no. */
  ifDenied?: React.ReactNode
  /** Times to offer, in minutes. Longer ones than the agent asked for are left out. */
  minuteOptions?: number[]
  /** Set this if your server closes the access as soon as the agent is finished. */
  endsWithTask?: boolean
  /** What was allowed. Pass it from your server, also after it ended. */
  grant?: AccessGrant | null
  denied?: boolean
  /** What the agent did with the access. Leave it out if this isn't recorded. The screen then says so. */
  uses?: AccessUse[]
  /** Open the access, then pass it back as `grant`. If it rejects, the screen says it may already be open. */
  onAllow: (choice: AccessChoice) => void | Promise<unknown>
  /** Also close anything an earlier, unconfirmed yes may have opened. */
  onDeny: () => void | Promise<unknown>
  /** Close the access, then set `grant.ended`. If it rejects, the screen says it may still be open. */
  onTakeBack: () => void | Promise<unknown>
  /** Such as "Europe/Berlin". Defaults to the person's own. */
  timeZone?: string
}

/** The agent asks for access to one thing, for a limited time. Shows it while it is open, and lets a person take it back. */
export function AccessRequest(props: AccessRequestProps) {
  // Choices made for one request must never carry over to the next.
  return <AccessRequestCard key={props.request.id} {...props} />
}

type Action = "allow" | "deny" | "takeBack"

function AccessRequestCard({
  request,
  reason,
  ifDenied,
  minuteOptions,
  endsWithTask = false,
  grant,
  denied = false,
  uses,
  onAllow,
  onDeny,
  onTakeBack,
  timeZone,
  className,
  ...props
}: AccessRequestProps) {
  const id = React.useId()
  const root = React.useRef<HTMLElement>(null)
  const [picked, setPicked] = React.useState(() => request.parts.filter((part) => !part.optional).map((part) => part.id))
  const [pickedMinutes, setPickedMinutes] = React.useState<number | null>(null)
  const [busy, setBusy] = React.useState<Action | null>(null)
  const [failed, setFailed] = React.useState<Action | null>(null)
  // After an unconfirmed yes, the access may be open even though there is no grant.
  const [maybeOpen, setMaybeOpen] = React.useState(false)

  const now = useNow(grant ? (grant.ended ? null : 1000) : denied ? null : 5000)
  const phase = grant ? accessState(grant, now) : denied ? "denied" : "waiting"

  const options = timeOptions(request.minutes, minuteOptions)
  const minutes = pickedMinutes !== null && options.includes(pickedMinutes) ? pickedMinutes : options.at(-1)
  const parts = request.parts.filter((part) => picked.includes(part.id)).map((part) => part.id)

  const run = async (action: Action, call: () => void | Promise<unknown>) => {
    if (busy) return
    // The pressed button is about to be disabled or removed. Keep focus here instead of losing it.
    if (root.current?.contains(document.activeElement)) root.current.focus({ preventScroll: true })
    setBusy(action)
    setFailed(null)
    try {
      await call()
      if (action !== "takeBack") setMaybeOpen(false)
    } catch {
      setFailed(action)
      if (action === "allow") setMaybeOpen(true)
    } finally {
      setBusy(null)
    }
  }

  const spinner = <LoaderCircle aria-hidden className="size-4 animate-spin" />
  const total = grant ? new Date(grant.until).getTime() - new Date(grant.from).getTime() : 0
  const left = grant ? new Date(grant.until).getTime() - now : 0

  const problem =
    failed === "allow"
      ? "This was not confirmed. The access may already be open."
      : failed === "deny"
        ? maybeOpen
          ? "This was not confirmed. The access may still be open."
          : "Your answer may not have arrived. Try again."
        : null

  return (
    <section
      ref={root}
      tabIndex={-1}
      aria-labelledby={`${id}-title`}
      data-slot="access-request"
      data-status={phase}
      className={cn(
        "relative animate-agent-in overflow-hidden rounded-2xl border bg-card text-sm text-card-foreground shadow-xs outline-none motion-reduce:animate-none",
        className
      )}
      {...props}
    >
      {phase === "waiting" && (
        <>
          <div className="px-4.5 pt-4 pb-3">
            <div className="mb-1.5 flex items-center gap-2 text-xs font-medium text-attention">
              <span aria-hidden className="size-1.5 rounded-full bg-attention" /> {request.agent} asks for access
            </div>
            <h2 id={`${id}-title`} className="text-base/6 font-semibold tracking-tight text-pretty">
              {request.title}
            </h2>
            {reason && <div className="mt-1 text-[0.8125rem]/5 text-pretty text-muted-foreground">{reason}</div>}
          </div>
          <fieldset disabled={busy !== null} className="min-w-0 transition-opacity disabled:opacity-60">
            <legend className="sr-only">What to allow</legend>
            <ul className="space-y-0.5 px-1.5 pb-2">
              {request.parts.map((part) => (
                <PartChoice
                  key={part.id}
                  part={part}
                  picked={picked.includes(part.id)}
                  onChange={(on) => setPicked((ids) => (on ? [...ids, part.id] : ids.filter((other) => other !== part.id)))}
                />
              ))}
            </ul>
            {minutes !== undefined && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t px-4.5 py-3">
                <div className="mr-auto min-w-0 flex-1 basis-44">
                  <div className="font-medium">For how long</div>
                  <div className="text-[0.8125rem]/5 text-muted-foreground">
                    Ends {formatMoment(now + minutes * 60_000, now, timeZone)}
                    {endsWithTask && ", or when the agent is finished"}
                  </div>
                </div>
                {options.length > 1 ? (
                  <TimePicker options={options} value={minutes} onChange={setPickedMinutes} />
                ) : (
                  <div className="font-medium">{formatMinutes(minutes)}</div>
                )}
              </div>
            )}
          </fieldset>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 border-t py-3 pr-3.5 pl-4.5">
            <div className="mr-auto min-w-0 flex-1 basis-48 text-[0.8125rem]/5 text-muted-foreground">
              {problem ? (
                <span className={flagged}>{problem}</span>
              ) : (
                ifDenied && <>If you say no: {ifDenied}</>
              )}
            </div>
            <div className="flex gap-2 max-sm:w-full max-sm:*:flex-1">
              <button type="button" disabled={busy !== null} className={cn(button, "hover:bg-muted")} onClick={() => run("deny", onDeny)}>
                {busy === "deny" && spinner}
                Don’t allow
              </button>
              <button
                type="button"
                disabled={busy !== null || parts.length === 0 || minutes === undefined}
                className={cn(button, "bg-primary text-primary-foreground shadow-xs hover:opacity-90")}
                onClick={() => minutes !== undefined && run("allow", () => onAllow({ parts, minutes }))}
              >
                {busy === "allow" && spinner}
                Allow{minutes !== undefined && ` for ${formatMinutes(minutes, true)}`}
              </button>
            </div>
          </div>
        </>
      )}

      {phase === "denied" && (
        <div className="px-4.5 py-3.5">
          <h2 id={`${id}-title`} className="text-[0.8125rem]/5 text-muted-foreground">
            {request.title}
          </h2>
          <div className="mt-0.5 font-medium">Not allowed</div>
          {ifDenied && <div className="text-[0.8125rem]/5 text-muted-foreground">{ifDenied}</div>}
        </div>
      )}

      {grant && (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 py-3.5 pr-3.5 pl-4.5">
            <div className="mr-auto min-w-0 flex-1 basis-56">
              <h2 id={`${id}-title`} className="text-[0.8125rem]/5 text-muted-foreground">
                {request.title}
              </h2>
              <div className={cn("text-base/6 font-semibold tracking-tight", phase === "overdue" && "text-attention")}>
                {phase === "active" ? `${formatLeft(left)} left` : phase === "overdue" ? "Time is up" : "Access closed"}
              </div>
              <div className={cn("text-[0.8125rem]/5", failed === "takeBack" && phase !== "ended" ? flagged : "text-muted-foreground")}>
                {phase === "ended"
                  ? describeEnd(grant.ended!, now, timeZone)
                  : failed === "takeBack"
                    ? `This was not confirmed. ${request.agent} may still have access.`
                    : phase === "overdue"
                      ? "Nobody confirmed that the access was closed."
                      : `Ends ${formatMoment(grant.until, now, timeZone)}${endsWithTask ? ", or when the agent is finished" : ""}.${grant.by ? ` Allowed by ${grant.by}.` : ""}`}
              </div>
            </div>
            {phase !== "ended" && (
              <button
                type="button"
                disabled={busy !== null}
                className={cn(button, "border bg-background shadow-xs hover:bg-muted max-sm:w-full dark:bg-foreground/5")}
                onClick={() => run("takeBack", onTakeBack)}
              >
                {busy === "takeBack" && spinner}
                {phase === "overdue" ? "Close it now" : "Take back"}
              </button>
            )}
          </div>
          {phase === "active" && (
            <div aria-hidden className="mx-4.5 mb-3.5 h-1 overflow-hidden rounded-full bg-muted dark:bg-foreground/10">
              <div
                className="size-full origin-left rounded-full bg-foreground transition-transform duration-1000 ease-linear motion-reduce:transition-none"
                style={{ transform: `scaleX(${total > 0 ? Math.min(1, Math.max(0, left / total)) : 0})` }}
              />
            </div>
          )}
          <div className="border-t px-4.5 py-3">
            <Scope parts={request.parts} grant={grant} />
          </div>
          <Uses uses={uses} grant={grant} closed={phase === "ended"} timeZone={timeZone} />
          {phase === "ended" && whatStays(request.parts, uses) && (
            <p className="border-t px-4.5 py-3 text-[0.8125rem]/5 text-muted-foreground">{whatStays(request.parts, uses)}</p>
          )}
        </>
      )}

      <div role="status" className="sr-only">
        {busy === "allow" && "Opening the access"}
        {busy === "takeBack" && "Closing the access"}
        {!busy && failed && phase === "waiting" && problem}
        {!busy && failed === "takeBack" && (phase === "active" || phase === "overdue") && "Not confirmed. The agent may still have access"}
        {!busy && !failed && { waiting: "", denied: "Not allowed", active: "Access is open", overdue: "Time is up. Not confirmed as closed", ended: "Access closed" }[phase]}
      </div>
    </section>
  )
}
