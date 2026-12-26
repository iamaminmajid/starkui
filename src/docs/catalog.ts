import { readExample } from "@/docs/example-files"
import { components, type RegistryItem } from "@/docs/site"

export type Group = { id: string; label: string; about: string; names: string[] }

/** The order of the menu. The first line of each example says which group its component belongs to. */
const labels: Omit<Group, "names">[] = [
  {
    id: "answers",
    label: "Answers",
    about: "What the AI says, and what it rests on.",
  },
  {
    id: "working",
    label: "While it works",
    about: "What the agent does now, and ways to step in.",
  },
  {
    id: "approving",
    label: "Before it acts",
    about: "A person looks first, then decides.",
  },
  {
    id: "deciding",
    label: "When it can’t decide",
    about: "Questions, conflicts and handing over.",
  },
  {
    id: "overview",
    label: "Many runs",
    about: "Everything that runs, waits or has ended.",
  },
  {
    id: "undoing",
    label: "When it went wrong",
    about: "Going back, and finding out what happened.",
  },
  {
    id: "trust",
    label: "Rules and quality",
    about: "What an agent may do, and how good its work is.",
  },
]

const namesIn = (id: string) => components.filter((item) => readExample(item.name)?.group === id).map((item) => item.name)

const known = labels.map((group) => ({ ...group, names: namesIn(group.id) }))
const left = components.filter((item) => !known.some((group) => group.names.includes(item.name))).map((item) => item.name)

/** A component without an example or with an unknown group still gets a page. */
export const groups: Group[] = left.length > 0 ? [...known, { id: "other", label: "Other", about: "Not sorted yet.", names: left }] : known

export const byName = new Map(components.map((item) => [item.name, item]))

/** All components in the order of the menu. */
export const ordered = groups.flatMap((group) => group.names.map((name) => byName.get(name)).filter((item) => item !== undefined))

const plain = (text: string) => text.toLowerCase().replace(/[’']/g, "").replace(/-/g, " ")

/** Finds components that hold every word. The ones with a match in the name come first. */
export function searchComponents(query: string): RegistryItem[] {
  const words = plain(query).split(/\s+/).filter(Boolean)
  const found = ordered.filter((item) => {
    const group = groups.find((entry) => entry.names.includes(item.name))
    const text = plain(`${item.name} ${item.title} ${item.description} ${group?.label}`)
    return words.every((word) => text.includes(word))
  })
  const inName = (item: RegistryItem) => words.some((word) => plain(`${item.name} ${item.title}`).includes(word))
  return [...found.filter(inName), ...found.filter((item) => !inName(item))]
}
