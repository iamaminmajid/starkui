import type { Handoff } from "@/registry/default/lib/human-handoff"

export type SearchedPlace = {
  id: string
  /** Where the agent looked, such as "Emails with Halden". */
  label: string
  /** How much it read, such as "126 emails since January" or "9 of 14 notes". */
  scope?: string
  /**
   * "all": read everything that was meant. "part": some of it is unread. "none": could not be opened.
   * Set this from what your search really returned, not from what the model says.
   */
  read: "all" | "part" | "none"
  /** The closest thing it found. Leave it out if there was nothing about the question. */
  found?: string
  /** Why it was not read in full, such as "The folder did not answer." */
  problem?: string
}

export type PersonToAsk = {
  id: string
  name: string
  role?: string
  /** Why this person might know, such as "Signed the current agreement". */
  because: string
  /** What the agent could not check about this person, such as "may be away until 5 January." */
  unchecked?: string
  /** Where the question goes, such as "jonas@example.com". Shown before it is sent. */
  contact?: string
  /** The question to start from. The person can change it. Left out: written by `draftQuestion`. */
  message?: string
  /** When this person was asked, such as "today at 09:14". */
  asked?: string
  reply?: {
    text: string
    /** Set to true only when something other than this person confirms it. */
    checked?: boolean
  }
}

/** Plain data, so an agent can write it as JSON and a server can store it. */
export type DontKnowAnswer = {
  /** What was asked, as one question. */
  question: string
  /** What is known and where that ends, as Markdown. Can contain source tags. Never put a guess here. */
  text: string
  places: SearchedPlace[]
  /** The words the agent searched for. Lets a person spot the one it didn't think of. */
  terms?: string[]
  /** What would settle the question, such as "The agreement for 2027". */
  missing: { id: string; label: string; why?: string }[]
  /** Best person first. */
  people: PersonToAsk[]
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Splits the places by whether the answer could still be there. Anything unclear counts as not read. */
export function sortPlaces(places: SearchedPlace[]) {
  const read = places.filter((place) => place.read === "all")
  const unread = places.filter((place) => place.read !== "all")
  return { read, unread }
}

/** What "I don't know" means here. Not finding something only counts where the agent really looked. */
export function howSure(places: SearchedPlace[]): { complete: boolean; text: string } {
  const { read, unread } = sortPlaces(places)
  if (places.length === 0) return { complete: false, text: "The agent didn’t say where it looked. The answer may be easy to find." }
  if (unread.length === 0) {
    return {
      complete: true,
      text: places.length === 1 ? "It was read in full. The answer is not in there." : `All ${places.length} places were read in full. The answer is in none of them.`,
    }
  }
  const where = read.length === 0 ? (unread.length === 1 ? "there" : "any of them") : unread.length === 1 ? "the other one" : `the other ${unread.length}`
  return { complete: false, text: `${read.length} of ${count(places.length, "place was", "places were")} read in full. The answer could still be in ${where}.` }
}

const list = (items: string[]) =>
  items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`

/** A question that also says where was already searched, so the other person doesn't start there. */
export function draftQuestion({ question, places }: DontKnowAnswer, person?: PersonToAsk) {
  if (person?.message) return person.message
  const { read, unread } = sortPlaces(places)
  const looked = [
    read.length > 0 && `Already searched: ${list(read.map((place) => place.label))}.`,
    unread.length > 0 && `Not fully searched: ${list(unread.map((place) => place.label))}.`,
  ].filter(Boolean)
  return [question, looked.join("\n")].filter(Boolean).join("\n\n")
}

const outcomes = { all: "worked", part: "unfinished", none: "failed" } as const

/**
 * The same answer as a handoff, for when a person should take over the search.
 * It leaves out `changes`, because this answer can't know them. Add an empty list if your agent only reads.
 */
export function toHandoff({ question, places, missing, people }: DontKnowAnswer): Handoff {
  const replies = people.filter((person) => person.reply)
  return {
    title: question,
    reason: `I could not find the answer. ${howSure(places).text}`,
    open: [
      {
        id: "answer",
        question,
        why: missing.length > 0 ? `Missing: ${missing.map((item) => item.label).join("; ")}` : undefined,
        who: people.length > 0 ? people.map((person) => person.name).join(" or ") : undefined,
      },
    ],
    known: [
      ...replies.map(({ id, name, reply }) => ({
        id: `reply-${id}`,
        text: `${name} replied: “${reply!.text}”`,
        source: { title: name, checked: reply!.checked === true, excerpt: reply!.checked ? undefined : `Only ${name} says so.` },
      })),
      ...places
        .filter((place) => place.found)
        .map((place) => ({ id: `place-${place.id}`, text: place.found!, source: { title: place.label, meta: place.scope } })),
    ],
    tried: [
      ...places.map((place) => ({
        id: `place-${place.id}`,
        label: `Searched ${place.label}`,
        result: place.problem ?? (place.read === "none" ? "Could not be opened." : (place.found ?? "Nothing about this.")),
        outcome: outcomes[place.read] ?? "failed",
      })),
      ...people
        .filter((person) => person.asked || person.reply)
        .map((person) => ({
          id: `person-${person.id}`,
          label: `Asked ${person.name}`,
          result: person.reply ? "Replied." : "No reply yet.",
          outcome: person.reply ? ("worked" as const) : ("unfinished" as const),
        })),
    ],
  }
}
