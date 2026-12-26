// The rules behind the incident view. No React in here, so your server can use the same file.
// Anything that is missing counts as not known. It is never treated as stopped, fixed or harmless.

export type IncidentStop = {
  id: string
  /** What had to be stopped: a run, a permission, a scheduled job, a payment on its way. */
  label: string
  detail?: string
  /**
   * stopped: it is certain that it stopped. running: it still goes on.
   * unconfirmed: someone tried to stop it, but nothing confirms that it worked.
   */
  state: "stopped" | "running" | "unconfirmed"
}

/**
 * wrong: affected, and not put right yet. unknown: nobody knows if it was affected.
 * fixed: it was put right. unaffected: someone looked, and it is fine.
 */
export type EffectState = "wrong" | "unknown" | "fixed" | "unaffected"

export type IncidentEffect = {
  id: string
  /** What was affected, such as "Customers charged twice". */
  label: string
  detail?: string
  state: EffectState
  /** How many. Leave it out when nobody counted. */
  count?: number
  /** The affected things by name. Can be fewer than `count`; the view says so. */
  items?: { id: string; label: string; detail?: string }[]
  /** The person who made sure of it. Without a name, "fixed" and "unaffected" are only the agent's word. */
  checkedBy?: string
}

export type IncidentEvent = {
  id: string
  label: string
  detail?: string
  /** Leave it out if it isn't known. The event then goes to the end of the list. */
  at?: string | Date
  runId?: string
  /** Marks the moments that matter. Steps without a kind are folded away at first. */
  kind?: "wrong" | "noticed" | "stopped"
  /** Set to false when only the agent says so. */
  checked?: boolean
}

export type IncidentRun = {
  id: string
  title: string
  agent: string
  startedAt: string | Date
  /** Leave it out while the run goes on, or if its end was not recorded. */
  endedAt?: string | Date
  running?: boolean
}

/** Plain data, so an agent can write it as JSON and a server can store it. */
export type Incident = {
  /** What went wrong, in one line. */
  title: string
  summary?: string
  /** Leave it out if you don't know what was stopped. The person is then told to check. */
  stops?: IncidentStop[]
  /** Use an empty list only when it is certain that nothing was affected. Leave it out when that isn't known. */
  effects?: IncidentEffect[]
  events: IncidentEvent[]
  runs: IncidentRun[]
  /** Leave it out while nobody knows. */
  cause?: {
    text: string
    /** What backs it up. Without a source, the cause counts as not checked. */
    source?: { title: string; meta?: string; excerpt?: string; checked?: boolean }
  }
  closed?: { by: string; at?: string | Date }
}

export const unknownStops = "There is no record of what was stopped. Assume that it still goes on."
export const unknownEffects = "There is no record of what was affected. Check before you tell anyone it is fine."
export const unknownCause = "Nobody knows yet why this happened. It can happen again."

/** Milliseconds, or null when the time is missing or can't be read. */
export function toTime(date?: string | Date) {
  const time = date === undefined ? NaN : new Date(date).getTime()
  return Number.isNaN(time) ? null : time
}

/** True when an effect is only said to be fine, and no person made sure. */
export const isClaim = (effect: IncidentEffect) =>
  (effect.state === "fixed" || effect.state === "unaffected") && !effect.checkedBy

export const isEffectOpen = (effect: IncidentEffect) =>
  effect.state === "wrong" || effect.state === "unknown" || isClaim(effect)

export const isCauseChecked = ({ cause }: Incident) => cause?.source !== undefined && cause.source.checked !== false

/** Oldest first. Events without a time go last, in the order they came. */
export function sortEvents(events: IncidentEvent[]) {
  return events
    .map((event) => ({ event, time: toTime(event.at) ?? Infinity }))
    .sort((a, b) => (a.time === b.time ? 0 : a.time - b.time))
    .map(({ event }) => event)
}

export function readIncident(incident: Incident) {
  const { stops, effects } = incident
  const events = sortEvents(incident.events)
  const running = stops?.filter((stop) => stop.state === "running") ?? []
  const unconfirmed = stops?.filter((stop) => stop.state === "unconfirmed") ?? []
  // An empty list says as little as no list: something that went wrong was either stopped or it goes on.
  const stopsKnown = stops !== undefined && stops.length > 0
  const state = running.length > 0 ? "running" : unconfirmed.length > 0 || !stopsKnown ? "unconfirmed" : "stopped"
  const find = (kind: IncidentEvent["kind"]) => events.filter((event) => event.kind === kind)

  return {
    events,
    /** Whether the harm goes on. Only "stopped" when every single thing is. */
    state: state as IncidentStop["state"],
    running,
    unconfirmed,
    openEffects: effects?.filter(isEffectOpen) ?? [],
    /** Things a person still has to settle, for the count next to the close button. */
    openCount:
      (effects === undefined ? 1 : effects.filter(isEffectOpen).length) + (isCauseChecked(incident) ? 0 : 1),
    wrong: find("wrong")[0],
    noticed: find("noticed")[0],
    // The last one: it is over when the last thing stopped, not the first.
    stopped: state === "stopped" ? find("stopped").at(-1) : undefined,
  }
}

/** Where each run sits on a shared time line, in percent. Runs whose start can't be read have no place on it. */
export function placeRuns(incident: Incident, now: Date) {
  const events = sortEvents(incident.events)
  const known = [
    ...incident.runs.flatMap((run) => [toTime(run.startedAt), toTime(run.endedAt)]),
    ...events.map((event) => toTime(event.at)),
    incident.runs.some((run) => run.running) ? now.getTime() : null,
  ].filter((time) => time !== null)
  const from = Math.min(...known)
  const to = Math.max(...known)
  const place = (time: number) => (to > from ? ((time - from) / (to - from)) * 100 : 0)

  const lanes = incident.runs.map((run) => {
    const start = toTime(run.startedAt)
    const recordedEnd = run.running ? now.getTime() : toTime(run.endedAt)
    const end: "running" | "recorded" | "unknown" = run.running ? "running" : recordedEnd === null ? "unknown" : "recorded"
    if (start === null) return { run, end, bar: null }
    const wrongAt = toTime(events.find((event) => event.kind === "wrong" && event.runId === run.id)?.at)
    const last = Math.max(start, recordedEnd ?? to)
    return {
      run,
      end,
      bar: {
        left: place(start),
        right: place(last),
        /** Where the run began to do harm. Null when no event says so. */
        wrong: wrongAt === null ? null : place(Math.min(Math.max(wrongAt, start), last)),
      },
    }
  })
  return { from: known.length > 0 ? from : null, to: known.length > 0 ? to : null, place, lanes }
}

/** Such as "35 min" or "2 hr 5 min". */
export function formatDuration(ms: number) {
  const minutes = Math.round(ms / 60_000)
  if (minutes < 1) return "less than 1 min"
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours >= 48) return `${Math.round(hours / 24)} days`
  return minutes % 60 ? `${hours} hr ${minutes % 60} min` : `${hours} hr`
}

/** Adds the date as soon as the times are not all on one day. */
export function timeFormat(times: (number | null)[], timeZone?: string) {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })
  const days = new Set(times.filter((time) => time !== null).map((time) => day.format(time)))
  const format = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    ...(days.size > 1 && { day: "numeric", month: "short" }),
    hour: "2-digit",
    minute: "2-digit",
  })
  return (date?: string | Date | number) => {
    const time = typeof date === "number" ? date : toTime(date)
    return time === null ? null : format.format(time)
  }
}

export const stopText: Record<IncidentStop["state"], string> = {
  stopped: "Stopped",
  running: "Still running",
  unconfirmed: "Not confirmed",
}

export function effectText(effect: IncidentEffect) {
  if (effect.state === "wrong") return "Not fixed yet"
  if (effect.state === "unknown") return "Not known"
  const word = effect.state === "fixed" ? "Fixed" : "Not affected"
  return effect.checkedBy ? `${word}, checked by ${effect.checkedBy}` : `${word}, says the agent. Nobody checked.`
}

/** The whole incident as plain text, for a ticket, a chat message or a report. */
export function incidentToText(incident: Incident, timeZone?: string) {
  const { stops, effects, cause, closed } = incident
  const { events } = readIncident(incident)
  const time = timeFormat([...events.map((event) => toTime(event.at)), toTime(closed?.at)], timeZone)
  const titles = new Map(incident.runs.map((run) => [run.id, run.title]))
  const section = (title: string, lines: string[]) => [title, ...lines.map((line) => `- ${line}`)].join("\n")
  const detailed = (label: string, detail?: string) => (detail ? `${label} (${detail})` : label)

  return [
    [incident.title, incident.summary].filter(Boolean).join("\n"),
    section("Stopped", stops?.length ? stops.map((stop) => `${detailed(stop.label, stop.detail)}: ${stopText[stop.state]}`) : [unknownStops]),
    section(
      "Affected",
      effects === undefined
        ? [unknownEffects]
        : effects.length === 0
          ? ["Nothing"]
          : effects.map((effect) => {
              const count = effect.count === undefined ? "number not known" : String(effect.count)
              return `${effect.label}, ${count}: ${effectText(effect)}${effect.detail ? ` ${effect.detail}` : ""}`
            })
    ),
    events.length > 0 &&
      section(
        "What happened",
        events.map((event) => {
          const run = event.runId && titles.get(event.runId)
          const line = `${time(event.at) ?? "Time not known"} ${detailed(event.label, event.detail)}`
          return `${line}${run ? ` [${run}]` : ""}${event.checked === false ? " [NOT CHECKED]" : ""}`
        })
      ),
    section("Why", [
      cause
        ? `${cause.text} [${[!isCauseChecked(incident) && "NOT CHECKED", [cause.source?.title, cause.source?.meta].filter(Boolean).join(", ")].filter(Boolean).join(": ")}]`
        : unknownCause,
    ]),
    closed && `Closed by ${closed.by}${time(closed.at) ? `, ${time(closed.at)}` : ""}`,
  ]
    .filter(Boolean)
    .join("\n\n")
}
