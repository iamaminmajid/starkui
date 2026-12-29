// The rules of the room: who is in control, what needs a person, and what nobody has checked.
// No React in here, so your server can use the same file.

export type Holder =
  | { kind: "agent" }
  | { kind: "person"; id: string; name: string; /** In milliseconds, like Date.now(). */ since?: number }
  /** Nobody is driving, such as a browser without an agent. */
  | { kind: "nobody" }

export type RoomAsk = {
  /** What you need from a person, such as "Type the code from the phone". */
  title: string
  why?: string
  /** When the agent started waiting, in milliseconds like Date.now(). */
  since: number
  /** When the website gives up, such as a sign-in that runs out. */
  until?: number
  /** Answers that need no takeover. Leave them out if a person has to do something in the browser. */
  options?: { id: string; label: string }[]
}

export type RoomClaim = {
  id: string
  /** What the agent says it did. */
  text: string
  /** Who or what confirmed it, such as "Confirmation page". Without it, it counts as not checked. */
  checkedBy?: string
}

export type RoomBrowser = {
  id: string
  /** What it is there to do, such as "Renew parking permits". */
  job: string
  /** Name of the agent. Leave it out if there is none. */
  agent?: string
  address?: string
  /** Size of the page in its own pixels. */
  width: number
  height: number
  status: "working" | "asking" | "done" | "stopped" | "idle"
  holder: Holder
  /** What the agent is doing right now, in a few words. */
  doing?: string
  ask?: RoomAsk
  /** Where the agent's pointer is, in the page's own pixels. */
  pointer?: { x: number; y: number; pressed?: boolean }
  /** When the picture was last known to be current. Leave it out if there has never been one. */
  seenAt?: number
  claims?: RoomClaim[]
}

/** What a person did while in control. Typed text is never part of it, only how much was typed and where. */
export type PersonAction =
  | { kind: "click"; target?: string }
  | { kind: "type"; field?: string; characters: number }
  | { kind: "key"; key: string }
  | { kind: "scroll" }
  | { kind: "draw"; target?: string }
  | { kind: "open"; address: string }
  /** The view can't tell what happened in it, such as a page from another website. */
  | { kind: "unseen" }

export type Brief = {
  actions: PersonAction[]
  /** False if something may be missing from the actions. */
  complete: boolean
  note: string
  /** How long the person was in control. */
  seconds: number
}

export type Standing = "yours" | "theirs" | "lost" | "asking" | "working" | "idle" | "unchecked" | "done" | "stopped"

export const isUnchecked = (claim: RoomClaim) => !claim.checkedBy?.trim()
const isOver = (browser: RoomBrowser) => browser.status === "done" || browser.status === "stopped"

/** An old picture of a browser that is still running may hide what is going on in it. */
export const isLost = (browser: RoomBrowser, now: number, staleAfter: number) =>
  !isOver(browser) && (browser.seenAt === undefined || now - browser.seenAt > staleAfter)

/** Work that ended without a word is as unchecked as a claim without proof. */
export const openPoints = (browser: RoomBrowser) =>
  browser.status === "done" && !browser.claims?.length ? 1 : (browser.claims ?? []).filter(isUnchecked).length

export function standingOf(browser: RoomBrowser, me: string, now: number, staleAfter: number): Standing {
  if (browser.holder.kind === "person") return browser.holder.id === me ? "yours" : "theirs"
  if (browser.status === "asking") return "asking"
  if (isLost(browser, now, staleAfter)) return "lost"
  if (browser.status === "stopped") return "stopped"
  if (browser.status === "done") return openPoints(browser) > 0 ? "unchecked" : "done"
  return browser.status === "idle" ? "idle" : "working"
}

/** Who should go first: whatever runs out soonest, then whoever has waited longest. */
export const waitingLine = (browsers: RoomBrowser[]) =>
  browsers
    .filter((browser) => browser.status === "asking" && browser.holder.kind !== "person")
    .sort((a, b) => (a.ask?.until ?? Infinity) - (b.ask?.until ?? Infinity) || (a.ask?.since ?? 0) - (b.ask?.since ?? 0) || 0)

/** Adds an action, and joins it with the one before where a person would call it one thing. */
export function addAction(actions: PersonAction[], next: PersonAction): PersonAction[] {
  const last = actions.at(-1)
  if (next.kind === "type" && last?.kind === "type" && last.field === next.field)
    return [...actions.slice(0, -1), { ...last, characters: last.characters + next.characters }]
  if ((next.kind === "scroll" && last?.kind === "scroll") || (next.kind === "unseen" && actions.some((action) => action.kind === "unseen"))) return actions
  if (next.kind === "draw" && last?.kind === "draw" && last.target === next.target) return actions
  return [...actions, next]
}

export function describeAction(action: PersonAction): string {
  switch (action.kind) {
    case "click":
      return action.target ? `Clicked “${action.target}”` : "Clicked on the page"
    case "type":
      return `Typed ${action.characters} ${action.characters === 1 ? "character" : "characters"}${action.field ? ` in “${action.field}”` : ""}`
    case "key":
      return `Pressed ${action.key}`
    case "scroll":
      return "Scrolled"
    case "draw":
      return action.target ? `Drew in “${action.target}”` : "Drew on the page"
    case "open":
      return `Went to ${action.address}`
    case "unseen":
      return "This view can’t record what you do"
  }
}

export const makeBrief = (actions: PersonAction[], note: string, seconds: number): Brief => ({
  actions: actions.filter((action) => action.kind !== "unseen"),
  complete: !actions.some((action) => action.kind === "unseen"),
  note: note.trim(),
  seconds: Math.max(0, Math.round(seconds)),
})

/** The brief as plain text, for the agent's next prompt. */
export function briefToText({ actions, complete, note, seconds }: Brief): string {
  const did = actions.map((action) => `- ${describeAction(action)}`)
  return [
    `A person was in control for ${formatSpan(seconds)}. The page may have changed. Read it again before you do anything.`,
    did.length > 0 ? `What they did:\n${did.join("\n")}` : complete && "They did nothing on the page.",
    !complete && "Not everything they did was recorded.",
    note && `Their note:\n${note}`,
  ]
    .filter(Boolean)
    .join("\n\n")
}

export function formatSpan(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds))
  if (whole < 60) return `${whole} s`
  if (whole < 3600) return `${Math.floor(whole / 60)} min`
  return `${Math.floor(whole / 3600)} h ${Math.floor((whole % 3600) / 60)} min`
}

export const formatCountdown = (seconds: number) => {
  const whole = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`
}
