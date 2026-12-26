import { asInstalled } from "@/docs/site"

const files = import.meta.glob<string>("./examples/*.tsx", { query: "?raw", import: "default", eager: true })

/**
 * The first line of an example says where its component belongs: `// docs: group | README heading`.
 * Without a heading, the README is searched for the title in registry.json.
 */
export function readExample(name: string) {
  const text = files[`./examples/${name}.tsx`]
  if (!text) return undefined
  const [, group = "", heading] = text.match(/^\/\/ docs: ([\w-]+)(?: \| (.+))?\n/) ?? []
  return { group, heading, code: asInstalled(text.replace(/^\/\/ docs: .*\n/, "")).trimEnd() }
}
