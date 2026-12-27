import groupOf from "virtual:docs-groups"

import { components, type RegistryItem } from "@/docs/site"

export type Group = { id: string; label: string; about: string; names: string[] }

/** The order of the menu. The first line of each example says which group its component belongs to. */
const labels: Omit<Group, "names">[] = [
  { id: "basics", label: "Everyday parts", about: "What almost every AI product needs around its model." },
  { id: "working", label: "Agents at work", about: "What an agent does right now, and how people steer it." },
  { id: "together", label: "Agents working together", about: "Teams, handovers, votes and shared documents." },
  { id: "answers", label: "Answers and sources", about: "Answers that stream in, with everything they are based on." },
  { id: "approving", label: "Approvals and questions", about: "Where a person decides, edits or takes over." },
  { id: "overview", label: "Inbox and overview", about: "Everything that comes in, runs or waits." },
  { id: "history", label: "History and replay", about: "Past runs, recordings, and ways to go back." },
  { id: "settings", label: "Settings and quality", about: "What an agent may do, what it remembers, and how well it does." },
]

const namesIn = (id: string) => components.filter((item) => groupOf[item.name] === id).map((item) => item.name)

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
