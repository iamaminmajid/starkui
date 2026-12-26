// Which single actions of an agent can still be undone, and for how long. No React in here, so your server can use the same file.
// The screen only shows the time that is left. Your server has to check it again before it undoes anything.

export type DateValue = Date | string | number

export type UndoOption =
  | {
      can: "yes"
      /** When the chance to undo ends. Leave it out if there is no fixed time. */
      until?: DateValue
      /**
       * What ends it, such as "Until the warehouse packs the parcel".
       * Without `until` nobody knows the time, and the log says so. Without both, there is no time limit.
       */
      limit?: string
    }
  | { can: "no"; reason?: string }
  /** Nobody could tell. Say why, such as "The carrier doesn’t say if a hold can be lifted." */
  | { can: "unknown"; reason?: string }

export type LoggedAction = {
  id: string
  /** What the agent did, such as "Refunded €84.00 to Mira Osei". */
  label: string
  at: DateValue
  run?: { title: string; href?: string }
  /** What the agent could not check before it did this. */
  doubt?: string
  undo: UndoOption
  /** What undoing puts back, such as "The refund is cancelled." */
  restores?: string
  /** What stays even after undoing. An empty list means nothing does. Leave it out if you don't know. */
  stays?: string[]
  /** What a person can do when it can't be undone, or when nobody knows, such as "Send a correction." */
  instead?: string
  /** Set this once someone undid it. Use `confirmed: false` if nothing proves that it worked. */
  undone?: { at: DateValue; by?: string; confirmed?: boolean }
}

export type UndoState =
  /** Can be undone. */
  | "open"
  /** Could be undone, but the time ran out. */
  | "ended"
  | "never"
  | "unknown"
  | "undone"
  /** Someone tried to undo it, and nobody knows if it worked. */
  | "unconfirmed"

/** When the chance to undo ends, or null if there is no readable time. */
export function endOf({ undo }: LoggedAction): number | null {
  if (undo.can !== "yes" || undo.until === undefined) return null
  const end = new Date(undo.until).getTime()
  return Number.isNaN(end) ? null : end
}

export function undoState(action: LoggedAction, now: DateValue = Date.now()): UndoState {
  const { undo, undone } = action
  if (undone) return undone.confirmed === false ? "unconfirmed" : "undone"
  if (undo.can === "no") return "never"
  if (undo.can !== "yes") return "unknown"
  const end = endOf(action)
  // A time nobody can read is not the same as no time limit.
  if (end === null) return undo.until === undefined ? "open" : "unknown"
  return new Date(now).getTime() < end ? "open" : "ended"
}

/** Whether undoing may still be tried. Use this on your server too, with the time of the server. */
export function canUndo(action: LoggedAction, now: DateValue = Date.now()) {
  if (action.undone && action.undone.confirmed !== false) return false
  return undoState({ ...action, undone: undefined }, now) === "open"
}

/** How much of the time to undo is left, from 0 to 1. Null without a fixed time. */
export function shareLeft(action: LoggedAction, now: DateValue = Date.now()): number | null {
  const end = endOf(action)
  const start = new Date(action.at).getTime()
  if (end === null || !(end > start)) return null
  return Math.min(1, Math.max(0, (end - new Date(now).getTime()) / (end - start)))
}

/** Always rounds down, so it never promises more time than there is. */
export function formatLeft(milliseconds: number) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000))
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)
  if (minutes < 1) return `${seconds} s`
  if (minutes < 10) return `${minutes} min ${seconds % 60} s`
  if (hours < 1) return `${minutes} min`
  if (days < 1) return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`
  return `${days} ${days === 1 ? "day" : "days"}`
}

/** What runs out first comes first. Then what could end any moment, then what has no limit. */
export function byUrgency(a: LoggedAction, b: LoggedAction) {
  const rank = (action: LoggedAction) => (endOf(action) !== null ? 0 : action.undo.can === "yes" && action.undo.limit ? 1 : 2)
  return rank(a) - rank(b) || (endOf(a) ?? 0) - (endOf(b) ?? 0) || byNewest(a, b)
}

export function byNewest(a: LoggedAction, b: LoggedAction) {
  return new Date(b.at).getTime() - new Date(a.at).getTime()
}
