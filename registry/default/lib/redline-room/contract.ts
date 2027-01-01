// A contract that two sides negotiate: whose words are whose, who said yes, and which clauses hang on which.
// No React in here, so your server can use the same rules. Every function returns a new room or the same one.
import { diffArrays } from "diff"

export type Side = {
  id: string
  /** Such as "Halden Glass". */
  name: string
}

export type Member = {
  id: string
  name: string
  side: string
  kind: "person" | "agent"
}

export type Clause = {
  id: string
  /** As it stands in the contract, such as "4" or "4A". Other clauses refer to it by this. */
  number: string
  title: string
  /** The wording the talks started with. Empty for a clause that somebody added later. */
  text: string
  /** Id of the member who wrote the first wording. Leave it out if both sides started from it, such as an old contract. */
  by?: string
}

/** Everything that happened, oldest first. Only add to it. All the rest is worked out from this list. */
export type Move = {
  id: string
  clauseId: string
  /** Id of the member who did it. */
  by: string
  /**
   * - `propose`: the other side can see it.
   * - `agree`: a person says yes to `text`. An agent can't.
   * - `draft`: only the own side can see it.
   * - `drop`: throws the draft in `from` away.
   */
  kind: "propose" | "agree" | "draft" | "drop"
  /** The whole clause as it would read. Empty takes the clause out of the contract. */
  text: string
  /** Why, in words the other side may read. */
  reason?: string
  /** What the agent could not verify. Only the own side sees it. */
  doubt?: string
  /** Id of the draft it came from. */
  from?: string
  at?: string
  /** What was on the screen. If the contract says something else by now, the move is refused. */
  saw?: Saw
}

export type Saw = {
  /** The other side's wording of this clause. */
  theirs?: string
  /** The wording of every clause this one hangs on, by clause id. */
  others: Record<string, string>
}

/** Something that ties two clauses together without a number or a defined word in the text. */
export type NoticedLink = {
  id: string
  /** The clause that has to follow. */
  from: string
  /** The clause it hangs on. */
  to: string
  /** Such as "The limit is one year of jars: 40,000 × €1.85." */
  because: string
  /** The exact words in `to` that matter. While they stay, a change there is harmless. */
  relies?: string
  /** The exact words in `from` that would have to change. */
  words?: string
  /** Id of the member who noticed it. Only their side sees it. */
  by: string
  /** What a person said about it. Without this, nobody has checked it. */
  check?: { by: string; right: boolean }
}

/** What an agent tells its own side about the other side's wording. */
export type Remark = {
  id: string
  clauseId: string
  by: string
  /** The wording it is about. It disappears when the other side moves on. */
  about: string
  text: string
  doubt?: string
}

export type Room = {
  title: string
  sides: [Side, Side]
  members: Member[]
  clauses: Clause[]
  moves: Move[]
  links?: NoticedLink[]
  remarks?: Remark[]
  /** The words in front of a clause number. Defaults to clause, section and article. */
  numberWords?: string[]
}

export type RoomAction =
  | {
      type: "move"
      move: Move
      /** For a clause that is not in the contract yet. It goes in after this one. */
      insert?: { after: string; number: string; title: string }
    }
  | { type: "link"; linkId: string; by: string; right: boolean }

export type Position = {
  text: string
  /** Id of the member who said it last. */
  by: string
  /** True if a person stands behind it, not only an agent. */
  person: boolean
  /** Place in the list of moves. -1 is the first wording. */
  index: number
  at?: string
}

export type ClauseLink = {
  from: string
  to: string
  kind: "number" | "term" | "noticed"
  /** The words in `from` that lean on the other clause, such as "clause 4" or "Unit Price". */
  words?: string
  relies?: string
  noticed?: NoticedLink
}

export type ClauseState = "agreed" | "yours" | "theirs"

export type WaitReason =
  /** You never said anything about it. */
  | "unanswered"
  /** The other side wants something else. */
  | "apart"
  /** Same wording, but on the side that has to act only an agent said so. */
  | "agent"
  /** A clause it hangs on changed after the yes. */
  | "changed"
  /** Your side has a draft that nobody sent. */
  | "draft"

export type ReadClause = {
  clause: Clause
  /** What counts now: the last wording both sides said yes to, or else the first one. */
  current: string
  /** Whether both sides ever said yes to `current`. */
  settled: boolean
  yours?: Position
  theirs?: Position
  state: ClauseState
  why?: WaitReason
  /** The drafts of your side that are neither sent nor dropped. */
  drafts: Move[]
  /** Links to clauses that changed after your side, or the other side, said yes. */
  changed: { yours: ClauseLink[]; theirs: ClauseLink[] }
  history: Move[]
}

export type ReadRoom = {
  room: Room
  you: Member
  yourSide: Side
  theirSide: Side
  clauses: ReadClause[]
  byId: Map<string, ReadClause>
  links: ClauseLink[]
  /** The wording that counted right after a move. */
  textAt: (clauseId: string, index: number) => string
}

const clean = (text: string) => text.replace(/\r\n?/g, "\n").trim()
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
/** Whole words only, so €1.85 is not found in €1.855. */
const wordPattern = (words: string, ending = "") => new RegExp(`(?<![\\p{L}\\p{N}])${escape(words)}${ending}(?![\\p{L}\\p{N}]|[.,]\\p{N})`, "u")
const has = (text: string, words: string) => words !== "" && wordPattern(words).test(text)

const defaultNumberWords = ["clauses", "clause", "sections", "section", "articles", "article"]

export type NumberMention = { number: string; words: string }

/** Finds "clause 4", "clauses 4, 6 and 9" and "section 4.2". */
export function numbersIn(text: string, numberWords = defaultNumberWords): NumberMention[] {
  const one = "\\d+[A-Z]?(?:\\.\\d+)*"
  const names = [...numberWords].sort((a, b) => b.length - a.length).map(escape).join("|")
  const lists = new RegExp(`(?<!\\p{L})(?:${names})\\s+(${one}(?:(?:\\s*,\\s*|\\s+(?:and|or|to)\\s+|\\s*,\\s*(?:and|or)\\s+)${one})*)(?![\\p{L}\\p{N}])`, "giu")
  return [...text.matchAll(lists)].flatMap((match) => {
    const numbers = match[1]!.match(new RegExp(one, "g")) ?? []
    return numbers.map((number) => ({ number, words: match[0] }))
  })
}

/** Words that a clause gives a meaning to: a name with a capital letter between quotation marks. */
export const termsDefinedIn = (text: string) => [...new Set([...text.matchAll(/[“"](\p{Lu}[^“”"\n]{1,60})[”"]/gu)].map((match) => match[1]!.trim()))]

/** The sentence that gives a word its meaning. */
function definitionOf(text: string, term: string) {
  const sentences = text.split(/(?<=[.;!?])\s+(?=[\p{Lu}“"(])/u)
  return sentences.find((sentence) => termsDefinedIn(sentence).includes(term))
}

/** The number as written, or the clause it is a part of: 4.2 belongs to 4 if there is no 4.2. */
function findNumber(byNumber: Map<string, string>, number: string) {
  for (let rest = number; rest; rest = rest.includes(".") ? rest.slice(0, rest.lastIndexOf(".")) : "") {
    const id = byNumber.get(rest)
    if (id) return id
  }
  return undefined
}

type Wordings = Map<string, string[]>

function findLinks(room: Room, wordings: Wordings, side: string): ClauseLink[] {
  const byNumber = new Map(room.clauses.map((clause) => [clause.number, clause.id]))
  const homes = new Map<string, string>()
  for (const [id, texts] of wordings) for (const text of texts) for (const term of termsDefinedIn(text)) if (!homes.has(term)) homes.set(term, id)

  const links = new Map<string, ClauseLink>()
  const add = (link: ClauseLink) => {
    const key = [link.from, link.to, link.kind, link.relies ?? link.noticed?.id ?? ""].join("|")
    if (link.from !== link.to && !links.has(key)) links.set(key, link)
  }
  for (const [from, texts] of wordings) {
    for (const text of texts) {
      for (const { number, words } of numbersIn(text, room.numberWords)) {
        const to = findNumber(byNumber, number)
        if (to) add({ from, to, kind: "number", words })
      }
      for (const [term, to] of homes) {
        const used = to !== from && text.match(wordPattern(term, "s?"))
        if (used) add({ from, to, kind: "term", words: used[0], relies: term })
      }
    }
  }
  const sideOf = new Map(room.members.map((member) => [member.id, member.side]))
  for (const noticed of room.links ?? []) {
    if (noticed.check?.right === false || sideOf.get(noticed.by) !== side || !wordings.has(noticed.from) || !wordings.has(noticed.to)) continue
    add({ from: noticed.from, to: noticed.to, kind: "noticed", words: noticed.words, relies: noticed.relies, noticed })
  }
  return [...links.values()]
}

/** Whether a change to a clause matters for one that hangs on it. */
export function breaksLink(link: ClauseLink, before: string, after: string): boolean {
  if (before === after) return false
  if (link.kind === "number" || !link.relies) return true
  if (link.kind === "term") return definitionOf(before, link.relies) !== definitionOf(after, link.relies)
  return !(has(before, link.relies) && has(after, link.relies))
}

/** Works out where everything stands, as seen by one member. */
export function readRoom(room: Room, youId: string): ReadRoom {
  const you = room.members.find((member) => member.id === youId)
  if (!you) throw new Error(`Redline Room: nobody in \`members\` has the id "${youId}".`)
  const yourSide = room.sides.find((side) => side.id === you.side)
  const theirSide = room.sides.find((side) => side.id !== you.side)
  if (!yourSide || !theirSide) throw new Error(`Redline Room: "${you.side}" is not one of the two sides.`)

  const members = new Map(room.members.map((member) => [member.id, member]))
  type Track = { sides: Map<string, Position>; wordings: { index: number; text: string }[]; settled: boolean; drafts: Move[]; history: Move[]; last?: string }
  const tracks = new Map<string, Track>()
  for (const clause of room.clauses) {
    const writer = clause.by === undefined ? undefined : members.get(clause.by)
    const text = clean(clause.text)
    const sides = new Map<string, Position>()
    if (writer) sides.set(writer.side, { text, by: writer.id, person: writer.kind === "person", index: -1 })
    tracks.set(clause.id, { sides, wordings: [{ index: -1, text }], settled: false, drafts: [], history: [], last: writer?.side })
  }

  room.moves.forEach((move, index) => {
    const track = tracks.get(move.clauseId)
    const member = members.get(move.by)
    if (!track || !member) return
    const person = member.kind === "person"
    // An agent can't say yes for anybody, whatever the list says.
    if (move.kind === "agree" && !person) return
    if (move.kind === "draft" || move.kind === "drop") {
      if (member.side !== you.side) return
      if (move.kind === "draft") track.drafts.push(move)
      else track.drafts = track.drafts.filter((draft) => draft.id !== move.from)
      if (move.kind === "draft") track.history.push(move)
      return
    }
    track.history.push(move)
    track.drafts = track.drafts.filter((draft) => draft.id !== move.from)
    const text = clean(move.text)
    track.sides.set(member.side, { text, by: member.id, person, index, at: move.at })
    track.last = member.side
    const [a, b] = room.sides.map((side) => track.sides.get(side.id))
    if (a?.person && b?.person && a.text === b.text) {
      if (track.wordings.at(-1)!.text !== text) track.wordings.push({ index, text })
      track.settled = true
    }
  })

  const textAt = (id: string, index: number) => tracks.get(id)?.wordings.findLast((wording) => wording.index <= index)?.text ?? ""
  const wordings: Wordings = new Map(
    room.clauses.map(({ id }) => {
      const track = tracks.get(id)!
      return [id, [...new Set([track.wordings.at(-1)!.text, ...[...track.sides.values()].map((position) => position.text)])]]
    })
  )
  const links = findLinks(room, wordings, yourSide.id)
  const theirLinks = findLinks(room, wordings, theirSide.id)
  const changedFor = (from: string, position: Position | undefined, known: ClauseLink[]) =>
    position?.person ? known.filter((link) => link.from === from && breaksLink(link, textAt(link.to, position.index), textAt(link.to, Infinity))) : []

  const clauses = room.clauses.map((clause): ReadClause => {
    const track = tracks.get(clause.id)!
    const yours = track.sides.get(yourSide.id)
    const theirs = track.sides.get(theirSide.id)
    const changed = { yours: changedFor(clause.id, yours, links), theirs: changedFor(clause.id, theirs, theirLinks) }
    let state: ClauseState = "agreed"
    let why: WaitReason | undefined
    if (yours && theirs && yours.text === theirs.text) {
      if (!yours.person || changed.yours.length) [state, why] = ["yours", yours.person ? "changed" : "agent"]
      else if (!theirs.person || changed.theirs.length) [state, why] = ["theirs", theirs.person ? "changed" : "agent"]
    } else if (track.last === yourSide.id) [state, why] = ["theirs", theirs ? "apart" : "unanswered"]
    else [state, why] = ["yours", yours ? "apart" : "unanswered"]
    if (state !== "yours" && track.drafts.length) [state, why] = ["yours", "draft"]
    return { clause, current: textAt(clause.id, Infinity), settled: track.settled, yours, theirs, state, why, drafts: track.drafts, changed, history: track.history }
  })
  return { room, you, yourSide, theirSide, clauses, byId: new Map(clauses.map((read) => [read.clause.id, read])), links, textAt }
}

export type Hit = {
  id: string
  /** 1 hangs on the changed clause itself. More means it hangs on one of those. */
  depth: number
  links: ClauseLink[]
}

/** Every clause that a new wording reaches, nearest first. Further away than 1 it is only a possibility. */
export function rippleOf(read: ReadRoom, clauseId: string, text: string): Hit[] {
  const before = read.byId.get(clauseId)?.current ?? ""
  const hits = new Map<string, Hit>()
  let ring = read.links.filter((link) => link.to === clauseId && breaksLink(link, before, clean(text)))
  for (let depth = 1; ring.length; depth++) {
    const found: string[] = []
    for (const link of ring) {
      if (link.from === clauseId) continue
      const known = hits.get(link.from)
      if (known && known.depth < depth) continue
      if (known) known.links.push(link)
      else {
        hits.set(link.from, { id: link.from, depth, links: [link] })
        found.push(link.from)
      }
    }
    ring = read.links.filter((link) => found.includes(link.to))
  }
  return [...hits.values()]
}

export type Problem =
  /** The number is in the text, but there is no such clause, or it was taken out. */
  | { kind: "number"; clauseId: string; number: string }
  /** The word is used, but no clause gives it a meaning any more. */
  | { kind: "term"; clauseId: string; term: string }

/** What a new wording would leave hanging. Only finds clause numbers and defined words, not wrong amounts or meanings. */
export function problemsOf(read: ReadRoom, clauseId: string, text: string): Problem[] {
  const next = clean(text)
  const texts = new Map(read.clauses.map((item) => [item.clause.id, item.clause.id === clauseId ? next : item.current]))
  // A clause that is only being written is not in the room yet.
  texts.set(clauseId, next)
  const numbers = new Map(read.clauses.filter((item) => item.clause.id === clauseId || item.current || item.yours?.text || item.theirs?.text).map((item) => [item.clause.number, item.clause.id]))
  if (!next) numbers.delete(read.byId.get(clauseId)?.clause.number ?? "")
  const defined = new Set([...texts.values()].flatMap(termsDefinedIn))
  const lost = termsDefinedIn(read.byId.get(clauseId)?.current ?? "").filter((term) => !defined.has(term))
  return [...texts].flatMap(([id, wording]): Problem[] => [
    ...[...new Set(numbersIn(wording, read.room.numberWords).map((mention) => mention.number))]
      .filter((number) => !findNumber(numbers, number))
      .map((number) => ({ kind: "number" as const, clauseId: id, number })),
    ...lost.filter((term) => wordPattern(term, "s?").test(wording)).map((term) => ({ kind: "term" as const, clauseId: id, term })),
  ])
}

/** What to send along with a move, so your server can tell if the person saw something old. */
export function sawNow(read: ReadRoom, clauseId: string): Saw {
  const others = read.links.filter((link) => link.from === clauseId).map((link) => [link.to, read.byId.get(link.to)!.current])
  return { theirs: read.byId.get(clauseId)?.theirs?.text, others: Object.fromEntries(others) }
}

/** Why an action can't be done now. Null if it can. */
export function whyRefused(room: Room, action: RoomAction): string | null {
  const by = action.type === "link" ? action.by : action.move.by
  const member = room.members.find((item) => item.id === by)
  if (!member) return "Nobody knows who did this."
  if (action.type === "link") {
    const link = room.links?.find((item) => item.id === action.linkId)
    const finder = room.members.find((item) => item.id === link?.by)
    if (!link || finder?.side !== member.side) return "This link is not there any more."
    return member.kind === "person" ? null : "Only a person can check a link."
  }

  const { move, insert } = action
  if (room.moves.some((item) => item.id === move.id)) return "This was already done."
  if (insert) {
    if (move.kind === "agree" || move.kind === "drop" || !clean(move.text)) return "A new clause needs a wording."
    if (room.clauses.some((clause) => clause.id === move.clauseId || clause.number === insert.number)) return `There is already a clause ${insert.number}.`
    return room.clauses.some((clause) => clause.id === insert.after) ? null : "The clause before it is not there any more."
  }
  const read = readRoom(room, member.id)
  const clause = read.byId.get(move.clauseId)
  if (!clause) return "This clause is not there any more."
  if (move.from !== undefined && !clause.drafts.some((draft) => draft.id === move.from)) return "Somebody already sent this draft or threw it away."
  if (move.kind === "drop") return move.from === undefined ? "It does not say which draft." : null
  if (move.kind === "draft") return null
  if (move.saw && move.saw.theirs !== clause.theirs?.text) return `${read.theirSide.name} changed the wording while you were reading.`
  if (move.kind === "propose") return null
  if (member.kind !== "person") return "Only a person can agree."
  const text = clean(move.text)
  if (text !== clause.theirs?.text && text !== clause.yours?.text) return "This wording is not on the table any more."
  const stale = Object.entries(move.saw?.others ?? {}).some(([id, wording]) => read.byId.get(id)?.current !== wording)
  return stale ? "A clause it hangs on changed while you were reading." : null
}

/** Does it, or returns the same room if it can't be done now. */
export function applyRoomAction(room: Room, action: RoomAction): Room {
  if (whyRefused(room, action) !== null) return room
  if (action.type === "link") {
    const check = { by: action.by, right: action.right }
    return { ...room, links: room.links?.map((link) => (link.id === action.linkId ? { ...link, check } : link)) }
  }
  const { move, insert } = action
  const clauses = insert
    ? room.clauses.flatMap((clause) => (clause.id === insert.after ? [clause, { id: move.clauseId, number: insert.number, title: insert.title, text: "" }] : [clause]))
    : room.clauses
  return { ...room, clauses, moves: [...room.moves, { ...move, text: clean(move.text) }] }
}

/**
 * The room without what the other side keeps to itself: drafts, doubts, remarks and links it noticed.
 * Call this on your server before you send a room to a browser. Hiding it on the screen is not enough.
 */
export function roomFor(room: Room, sideId: string): Room {
  const own = (id: string) => room.members.find((member) => member.id === id)?.side === sideId
  const sent = room.moves.filter((move) => own(move.by) || (move.kind !== "draft" && move.kind !== "drop"))
  // A clause that only exists as a draft would give the draft away.
  const hidden = new Set(room.clauses.filter((clause) => !clean(clause.text) && clause.by === undefined && !sent.some((move) => move.clauseId === clause.id)).map((clause) => clause.id))
  return {
    ...room,
    clauses: room.clauses.filter((clause) => !hidden.has(clause.id)),
    moves: sent.map((move) => {
      if (own(move.by)) return move
      const { doubt: _doubt, from: _from, saw: _saw, ...open } = move
      return open
    }),
    links: room.links?.filter((link) => own(link.by)),
    remarks: room.remarks?.filter((remark) => own(remark.by)),
  }
}

/** True once a person on each side said yes to every clause, and nothing changed under them since. */
export function allAgreed(room: Room): boolean {
  return room.sides.every((side) => {
    const member = room.members.find((item) => item.side === side.id)
    return member !== undefined && readRoom(room, member.id).clauses.every((clause) => clause.state === "agreed" || clause.why === "draft")
  })
}

/** The number for a clause that goes in after this one: 4A, then 4B. The other numbers stay, so nothing points to the wrong clause. */
export function numberAfter(room: Room, clauseId: string): string {
  const number = room.clauses.find((clause) => clause.id === clauseId)?.number ?? "1"
  const base = number.replace(/[A-Z]$/, "")
  const taken = new Set(room.clauses.map((clause) => clause.number))
  for (let code = 65; code <= 90; code++) {
    const next = base + String.fromCharCode(code)
    if (!taken.has(next)) return next
  }
  return `${number}.1`
}

export type Piece = { type: "same"; text: string } | { type: "change"; before: string; after: string }

const pieces = /\s+|[^\s]+?(?=[.,;:)”]*(?:\s|$))|[.,;:)”]+(?=\s|$)/gu

/** Compares whole words, so €1.85 and €1.95 are two prices and not one price with another digit. */
export function compareWordings(before: string, after: string): Piece[] {
  const parts = diffArrays(before.match(pieces) ?? [], after.match(pieces) ?? [], { maxEditLength: 1200 }) ?? [
    { value: [before], removed: true, added: false },
    { value: [after], removed: false, added: true },
  ]
  const result: Piece[] = []
  for (const { value, added, removed } of parts) {
    const text = value.join("")
    const last = result.at(-1)
    if (!added && !removed) {
      result.push({ type: "same", text })
      continue
    }
    const earlier = result.at(-2)
    let change: Piece & { type: "change" }
    if (last?.type === "change") change = last
    else if (last && /^\s+$/.test(last.text) && earlier?.type === "change") {
      // Two changes with only a space in between read as one.
      result.pop()
      earlier.before += last.text
      earlier.after += last.text
      change = earlier
    } else result.push((change = { type: "change", before: "", after: "" }))
    if (removed) change.before += text
    else change.after += text
  }
  return result
}
