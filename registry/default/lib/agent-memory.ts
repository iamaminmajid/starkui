// What an agent remembers, and which of it a person still has to check. No React in here, so your server can use the same file.

export type DateValue = string | number | Date

/** Where the agent learned something. */
export type MemorySource = {
  id: string
  title: string
  /** Short extra, such as a date or "Section 3". */
  meta?: string
  /** The exact passage, or why it could not be checked. */
  excerpt: string
  /** Set to false when the agent can't open it any more, or it does not really say this. */
  checked?: boolean
}

export type Memory = {
  id: string
  /** One thing the agent remembers, as one sentence. */
  text: string
  /** Who or what it is about, such as a customer. Memories are grouped by this. */
  about: string
  /**
   * told: someone said it to the agent.
   * read: it stood in a document, email or record.
   * guess: the agent concluded it. Shows as not checked until a person confirms it.
   * person: someone wrote it here.
   */
  learned: "told" | "read" | "guess" | "person"
  /** Who said or wrote it. */
  by?: string
  learnedAt?: DateValue
  /** Without a source that can be checked, it shows as not checked. */
  sources?: MemorySource[]
  /** Ids of other memories the agent concluded this from. */
  basedOn?: string[]
  /** What speaks against it, such as a newer email that says something else. Give the passage as `source` if there is one. */
  doubts?: { text: string; at: DateValue; source?: MemorySource }[]
  /** In how many runs the agent used it. Leave it out if you don't know. */
  used?: { runs: number; lastAt?: DateValue }
  /** The last time a person confirmed it, and the sentence they saw. It no longer counts once the text is different. */
  checked?: { by: string; at: DateValue; text: string }
}

/** Something a person deleted that the agent should not learn again. */
export type BlockedMemory = { id: string; text: string }

/**
 * doubt: something speaks against it.
 * changed: the text is not the one a person checked.
 * guess: the agent concluded it, and nobody confirmed it.
 * no-source: nobody can see where it came from.
 */
export type MemoryProblem = "doubt" | "changed" | "guess" | "no-source"

const time = (value: DateValue) => new Date(value).getTime()

/** The doubts a person has not looked at yet, newest first. */
export function openDoubts({ doubts = [], checked, text }: Memory) {
  const checkedAt = checked && checked.text === text ? time(checked.at) : NaN
  // Written this way so that a date nobody can read keeps the doubt open.
  return doubts.filter((doubt) => !(time(doubt.at) <= checkedAt)).sort((a, b) => time(b.at) - time(a.at))
}

/** Why a person has to look at this. Null if there is nothing to check. */
export function findProblem(memory: Memory): MemoryProblem | null {
  if (openDoubts(memory).length > 0) return "doubt"
  if (memory.checked) return memory.checked.text === memory.text ? null : "changed"
  if (memory.learned === "guess") return "guess"
  // What a person wrote here is its own source.
  if (memory.learned === "person") return null
  return memory.sources?.some((source) => source.checked !== false) ? null : "no-source"
}

/** Every memory the agent built on this one, also through others. */
export function findDependents(memories: Memory[], id: string) {
  const found = new Set([id])
  for (const known of found) {
    for (const memory of memories) if (memory.basedOn?.includes(known)) found.add(memory.id)
  }
  return memories.filter((memory) => memory.id !== id && found.has(memory.id))
}

function doubtDependents(memories: Memory[], id: string, text: string, at: DateValue) {
  const dependents = new Set(findDependents(memories, id).map((memory) => memory.id))
  return memories.map((memory) =>
    dependents.has(memory.id) ? { ...memory, doubts: [...(memory.doubts ?? []), { text, at }] } : memory
  )
}

export function confirmMemory(memories: Memory[], id: string, by: string, at: DateValue = new Date()) {
  return memories.map((memory) => (memory.id === id ? { ...memory, checked: { by, at, text: memory.text } } : memory))
}

/** Replaces the text. The old sources don't support the new text, so they go. Whatever was built on it has to be checked again. */
export function fixMemory(memories: Memory[], id: string, text: string, by: string, at: DateValue = new Date()) {
  return doubtDependents(memories, id, "It is based on another memory that a person changed", at).map(
    (memory): Memory =>
      memory.id === id
        ? { id, about: memory.about, text, learned: "person", by, learnedAt: at, checked: { by, at, text }, used: { runs: 0 } }
        : memory
  )
}

/** Removes it. Whatever was built on it stays, but has to be checked again. */
export function deleteMemory(memories: Memory[], id: string, at: DateValue = new Date()) {
  return doubtDependents(memories, id, "It was based on another memory that a person deleted", at)
    .filter((memory) => memory.id !== id)
    .map((memory) =>
      memory.basedOn?.includes(id) ? { ...memory, basedOn: memory.basedOn.filter((base) => base !== id) } : memory
    )
}

/** Finds memories that contain every word, in the text, what they are about, who said it or a source. */
export function searchMemories(memories: Memory[], query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return memories.filter((memory) => {
    const sources = memory.sources?.flatMap((source) => [source.title, source.excerpt]) ?? []
    const text = [memory.text, memory.about, memory.by, ...sources].join(" ").toLowerCase()
    return words.every((word) => text.includes(word))
  })
}

/** Groups by what they are about, in the order they first appear. */
export function groupMemories(memories: Memory[]) {
  const groups = new Map<string, Memory[]>()
  for (const memory of memories) groups.set(memory.about, [...(groups.get(memory.about) ?? []), memory])
  return [...groups].map(([about, items]) => ({ about, memories: items }))
}
