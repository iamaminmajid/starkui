// The rules behind request sorting. No React in here, so your server can use the same file.
// Every place a request was sent to stays on record. Where it is now, and whether the sorter was wrong, is worked out from that.

/** Send a request here when the sorter isn't sure. It waits in sight until a person decides. */
export const HELD = "held"
/** Use this as `by` when the person who looks at the screen moved a request. */
export const YOU = "you"
/** Use this as `by` when the sorting agent decided. */
export const SORTER = "sorter"

export type RequestChannel = "mail" | "chat" | "ticket"

/** One place a request can go: an agent, or a team of people. */
export type SortingTeam = {
  id: string
  name: string
  /** People, not an agent. */
  people?: boolean
  /** What it is doing right now, such as "Checking a payment". */
  now?: string
}

export type RequestMove = {
  /** The id of a team, or `HELD`. */
  to: string
  /** `SORTER`, `YOU`, or the id of the team that sent it on because it was in the wrong place. */
  by: string
  at: string | Date
  /** A full sentence on why. */
  reason?: string
  /** The teams the sorter could not choose between. Only for `HELD`. */
  between?: string[]
}

export type SortingRequest = {
  id: string
  /** Who sent it. */
  from: string
  channel: RequestChannel
  text: string
  receivedAt: string | Date
  /** Set this when the sorter starts to read it. */
  readingAt?: string | Date
  /** The exact words the sorter went by. */
  words?: string[]
  /** What the sorter thinks it is about, such as "Charged twice". Used to find similar requests. */
  kind?: string
  /** Everywhere it was sent, oldest first. The last one says where it is. */
  moves: RequestMove[]
  /** Set this when the team it is with has finished it. */
  doneAt?: string | Date
  /** What nobody could verify, such as "If the order number is right". Remove an entry once it was checked. */
  unchecked?: string[]
}

/** Reads a date. Broken and missing dates are both "not known". */
export function toDate(value: string | Date | undefined) {
  if (value === undefined) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

const time = (value: string | Date | undefined) => toDate(value)?.getTime() ?? 0

/** The id of the team that has it, `HELD`, or null if it was not sorted yet. */
export const placeOf = (request: SortingRequest) => request.moves.at(-1)?.to ?? null

/** The moves that count. A move by a person that they took back right away is left out. */
export function lastingMoves(moves: RequestMove[]) {
  const kept: RequestMove[] = []
  for (const move of moves) {
    const undoes = move.by === YOU && kept.at(-1)?.by === YOU && kept.at(-2)?.to === move.to
    if (undoes) kept.pop()
    else kept.push(move)
  }
  return kept
}

export type WrongTurn = { from: string; to: string; by: string; reason?: string }

/** Each time a request turned out to be in the wrong place. Leaving the held ones is not a mistake: the sorter said it wasn't sure. */
export function wrongTurns(request: SortingRequest): WrongTurn[] {
  const moves = lastingMoves(request.moves)
  return moves.flatMap((move, index) => {
    const before = moves[index - 1]
    if (!before || before.to === HELD || move.by === SORTER || move.to === before.to) return []
    return [{ from: before.to, to: move.to, by: move.by, reason: move.reason }]
  })
}

export type SortingReview = {
  /** Not sorted yet, longest wait first. */
  arriving: SortingRequest[]
  /** The one the sorter reads now. If it reads several, the one it started first. */
  reading: SortingRequest | null
  /** Waits for a person, longest wait first. */
  held: SortingRequest[]
  /** What each team has to do, newest first. Ids of teams that are not in your list are in here too. */
  waiting: Map<string, SortingRequest[]>
  done: Map<string, SortingRequest[]>
  /** Everything that went to a wrong place first, newest first. */
  wrong: SortingRequest[]
  /** The request that was moved last. */
  latest: SortingRequest | null
  sorted: number
}

/** Where every request is. */
export function readSorting(requests: SortingRequest[]): SortingReview {
  const open = requests.filter((request) => request.moves.length === 0 && !request.doneAt)
  const movedAt = (request: SortingRequest) => time(request.moves.at(-1)?.at)
  const moved = requests.filter((request) => request.moves.length > 0).sort((a, b) => movedAt(b) - movedAt(a))
  const reading = open.filter((request) => request.readingAt).sort((a, b) => time(a.readingAt) - time(b.readingAt))[0] ?? null
  const waiting = new Map<string, SortingRequest[]>()
  const done = new Map<string, SortingRequest[]>()
  for (const request of moved) {
    const place = placeOf(request)!
    if (place === HELD && !request.doneAt) continue
    const group = request.doneAt ? done : waiting
    group.set(place, [...(group.get(place) ?? []), request])
  }
  return {
    arriving: open.filter((request) => request !== reading).sort((a, b) => time(a.receivedAt) - time(b.receivedAt)),
    reading,
    held: moved.filter((request) => placeOf(request) === HELD && !request.doneAt).reverse(),
    waiting,
    done,
    wrong: moved.filter((request) => wrongTurns(request).length > 0),
    latest: moved[0] ?? null,
    sorted: moved.filter((request) => placeOf(request) !== HELD).length,
  }
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export type SimilarRequest = {
  request: SortingRequest
  /** Set if the sorter thought both are about the same thing. */
  kind?: string
  /** Set if the sorter went by the same words in both. */
  word?: string
}

/**
 * After a person moved a request away from `from`: what the sorter put in that place for the same reason.
 * It is a hint, not a finding. What a person or another team put there is left out.
 */
export function findSimilar(requests: SortingRequest[], id: string, from: string): SimilarRequest[] {
  const moved = requests.find((request) => request.id === id)
  if (!moved) return []
  return requests.flatMap((request) => {
    const last = lastingMoves(request.moves).at(-1)
    if (request.id === id || last?.to !== from || last.by !== SORTER) return []
    const kind = moved.kind && request.kind && same(moved.kind, request.kind) ? request.kind : undefined
    const word = request.words?.find((own) => own.trim() && moved.words?.some((other) => same(own, other)))
    return kind || word ? [{ request, kind, word }] : []
  })
}

/** The requests after a move. Use it in your state, or on your server. A finished request that is moved is open again. */
export function moveRequests(requests: SortingRequest[], ids: string[], move: RequestMove): SortingRequest[] {
  return requests.map((request) =>
    ids.includes(request.id) && placeOf(request) !== move.to
      ? { ...request, doneAt: undefined, moves: [...request.moves, move] }
      : request
  )
}

export type TextPart = { text: string; marked: boolean }

/** Splits a text at the words the sorter went by. `missing` has the ones that are not in the text at all. */
export function markWords(text: string, words: string[] = []): { parts: TextPart[]; missing: string[] } {
  const lower = text.toLowerCase()
  const spans: [number, number][] = []
  const missing: string[] = []
  for (const word of words) {
    const wanted = word.trim().toLowerCase()
    if (!wanted) continue
    const start = lower.indexOf(wanted)
    if (start < 0) missing.push(word)
    else spans.push([start, start + wanted.length])
  }
  spans.sort((a, b) => a[0] - b[0])
  const parts: TextPart[] = []
  let at = 0
  for (const [start, end] of spans) {
    if (end <= at) continue
    const from = Math.max(start, at)
    if (from > at) parts.push({ text: text.slice(at, from), marked: false })
    parts.push({ text: text.slice(from, end), marked: true })
    at = end
  }
  if (at < text.length) parts.push({ text: text.slice(at), marked: false })
  return { parts, missing }
}
