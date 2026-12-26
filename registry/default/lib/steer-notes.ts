/** One thing the note asks for, in the agent's words. A note can ask for several. */
export type SteerPoint<Text = string> = {
  id: string
  text: string
  /** What the agent reports. "open" means it has not said yet. */
  status: "open" | "followed" | "not-followed"
  /** What shows that it was followed, such as a line in the order. Without it, the point counts as not checked. */
  proof?: Text
  /** Why it was not followed, or what could not be checked. */
  detail?: Text
  /** The person who checked the point or accepted that it was not followed. */
  settledBy?: string
}

export type SteerNote<Text = string> = {
  id: string
  /** Exactly what the person wrote. */
  text: string
  /** When it was sent, such as "Sent during step 3". */
  when?: Text
  /** True once the agent has really received the note, not when your server has. */
  read: boolean
  /** What the agent understood. Leave it out until the agent has said so. */
  points?: SteerPoint<Text>[]
  /** The person who accepted that the whole note got no reply. */
  settledBy?: string
}

export type SteerPointState = "open" | "followed" | "unchecked" | "not-followed" | "no-reply" | "settled"
export type SteerNoteState = "waiting" | "open" | "followed" | "unchecked" | "partly" | "not-followed" | "unread" | "no-reply" | "settled"

/** "followed" needs proof. The agent's word alone is "unchecked". */
export function pointState(point: SteerPoint<unknown>, working: boolean): SteerPointState {
  if (point.status === "open") return working ? "open" : point.settledBy ? "settled" : "no-reply"
  if (point.status === "followed" && point.proof) return "followed"
  if (point.settledBy) return "settled"
  return point.status === "followed" ? "unchecked" : "not-followed"
}

/** Sums up a note. Whatever a person should look at wins over what went well. */
export function noteState(note: SteerNote<unknown>, working: boolean): SteerNoteState {
  if (!note.read || !note.points?.length) {
    if (working) return note.read ? "open" : "waiting"
    if (note.settledBy) return "settled"
    return note.read ? "no-reply" : "unread"
  }
  const states = note.points.map((point) => pointState(point, working))
  // "partly" claims that something was followed, so it needs proof for that too.
  if (states.includes("not-followed")) return states.includes("followed") ? "partly" : "not-followed"
  if (states.includes("no-reply")) return "no-reply"
  if (states.includes("unchecked")) return "unchecked"
  if (states.includes("open")) return "open"
  return states.includes("settled") ? "settled" : "followed"
}

/** How many things a person still has to look at. Use it to warn before an approval. */
export function countUnsettled(notes: SteerNote<unknown>[], working: boolean) {
  return notes.reduce((sum, note) => {
    if (!note.read || !note.points?.length) return sum + (working || note.settledBy ? 0 : 1)
    const open = note.points.filter((point) => ["unchecked", "not-followed", "no-reply"].includes(pointState(point, working)))
    return sum + open.length
  }, 0)
}
