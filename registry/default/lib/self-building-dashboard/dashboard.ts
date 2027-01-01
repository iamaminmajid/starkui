// The dashboard, its earlier versions, and the rule that the agent can't touch what a person pinned.
import type { Place } from "@/registry/default/lib/self-building-dashboard/arrange"
import { readPiece, type Check, type Piece, type Placed, type Wish } from "@/registry/default/lib/self-building-dashboard/pieces"
import type { Dataset } from "@/registry/default/lib/self-building-dashboard/data"

export type Changes = { added: string[]; changed: string[]; removed: string[]; /** Only made bigger or smaller. */ resized: string[]; /** Pinned pieces the agent wanted to touch. */ held: string[] }

export type Version = {
  id: string
  /** What the person asked for. */
  ask: string
  /** What the agent said at the end. */
  answer?: string
  status: "building" | "done" | "stopped" | "failed"
  error?: string
  pieces: Placed[]
  changes: Changes
  /** Pieces that could not be built, and why. */
  leftOut: { title: string; problem: string }[]
}

/** Plain data, so you can store it as JSON and give it back later. */
export type Dashboard = {
  versions: Version[]
  /** The id of the version on the screen. */
  current: string | null
  /** By piece id. */
  checks: Record<string, Check>
}

export const emptyDashboard: Dashboard = { versions: [], current: null, checks: {} }
export const noChanges: Changes = { added: [], changed: [], removed: [], resized: [], held: [] }
export const versionOf = (dashboard: Dashboard) => dashboard.versions.find((version) => version.id === dashboard.current)

/** What your agent sends while it builds. */
export type BuildEvent =
  /** What it is doing right now. The last one stays as its answer. */
  | { type: "say"; text: string }
  /** Adds a piece, or changes the one with the same id. `before` puts it in front of another piece. */
  | { type: "piece"; piece: unknown; before?: string }
  | { type: "remove"; id: string }

const content = ({ pin: _pin, wish: _wish, ...piece }: Placed): Piece => piece
export const samePiece = (a: Placed, b: Piece) => JSON.stringify(sorted(content(a))) === JSON.stringify(sorted(b))
function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted)
  if (typeof value !== "object" || value === null) return value
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, entry]) => [key, sorted(entry)]))
}

const mark = (changes: Changes, kind: keyof Changes, id: string): Changes => (changes[kind].includes(id) ? changes : { ...changes, [kind]: [...changes[kind], id] })
const unmark = (changes: Changes, kind: keyof Changes, id: string): Changes => ({ ...changes, [kind]: changes[kind].filter((other) => other !== id) })

/** One step of the agent. A pinned piece only gets a wish, and stays exactly as it is. */
export function applyEvent(version: Version, event: BuildEvent, datasets: Dataset[]): Version {
  if (event.type === "say") return { ...version, answer: event.text }

  const wishFor = (id: string, wish: Wish): Version => ({
    ...version,
    pieces: version.pieces.map((piece) => (piece.id === id ? { ...piece, wish } : piece)),
    changes: mark(version.changes, "held", id),
  })

  if (event.type === "remove") {
    const old = version.pieces.find((piece) => piece.id === event.id)
    if (!old) return version
    if (old.pin) return wishFor(old.id, { remove: true })
    const isNew = version.changes.added.includes(old.id)
    const changes = unmark(unmark(version.changes, "added", old.id), "changed", old.id)
    return { ...version, pieces: version.pieces.filter((piece) => piece !== old), changes: isNew ? changes : mark(changes, "removed", old.id) }
  }

  const read = readPiece(event.piece, datasets)
  if ("problem" in read) return { ...version, leftOut: [...version.leftOut, read] }
  const { piece } = read
  const old = version.pieces.find((other) => other.id === piece.id)
  if (old && samePiece(old, piece)) {
    // The agent agrees with what is there, so an earlier wish is off the table.
    return old.wish ? { ...version, pieces: version.pieces.map((other) => (other === old ? { ...other, wish: undefined } : other)), changes: unmark(version.changes, "held", piece.id) } : version
  }
  if (old?.pin) return wishFor(old.id, { piece })

  const rest = version.pieces.filter((other) => other !== old)
  const before = event.before === undefined ? -1 : rest.findIndex((other) => other.id === event.before)
  const at = before >= 0 ? before : old ? version.pieces.indexOf(old) : rest.length
  const back = version.changes.removed.includes(piece.id)
  const kind = old && samePiece({ ...old, size: piece.size, lead: piece.lead }, piece) ? "resized" : "changed"
  const changes = old ? (version.changes.added.includes(piece.id) ? version.changes : mark(version.changes, kind, piece.id)) : mark(unmark(version.changes, "removed", piece.id), back ? "changed" : "added", piece.id)
  return { ...version, pieces: rest.toSpliced(at, 0, piece), changes }
}

export const pieceOf = (event: BuildEvent) => (event.type === "remove" ? event.id : event.type === "piece" && typeof event.piece === "object" && event.piece !== null && "id" in event.piece ? String(event.piece.id) : null)

// ---- What a person does ----

export type Edit =
  | { type: "pin"; id: string; place: Place }
  | { type: "unpin"; id: string }
  /** A person changed it, so it is theirs now. */
  | { type: "change"; piece: Piece; place: Place }
  | { type: "remove"; id: string }
  | { type: "use-wish"; id: string }
  | { type: "drop-wish"; id: string }

export function editPieces(pieces: Placed[], edit: Edit): Placed[] {
  const id = edit.type === "change" ? edit.piece.id : edit.id
  return pieces.flatMap((piece): Placed[] => {
    if (piece.id !== id) return [piece]
    switch (edit.type) {
      case "pin":
        return [{ ...piece, pin: edit.place }]
      case "unpin":
        // Keeps the size it has now, so it doesn't jump more than it has to.
        return [{ ...piece, size: piece.pin ? { w: piece.pin.w, h: piece.pin.h } : piece.size, pin: undefined, wish: undefined }]
      case "change":
        return [{ ...edit.piece, pin: edit.place, wish: undefined }]
      case "remove":
        return []
      case "drop-wish":
        return [{ ...piece, wish: undefined }]
      case "use-wish":
        if (!piece.wish) return [piece]
        // It stays pinned where it is. Only what it shows changes.
        return "remove" in piece.wish ? [] : [{ ...piece.wish.piece, pin: piece.pin }]
    }
  })
}
