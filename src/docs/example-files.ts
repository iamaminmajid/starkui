import { asInstalled } from "@/docs/site"

const files = import.meta.glob<string>("./examples/*.tsx", { query: "?raw", import: "default", eager: true })

/** The first line of an example says which group its component belongs to: `// docs: group`. */
export function readExample(name: string) {
  const text = files[`./examples/${name}.tsx`]
  if (!text) return undefined
  const [, group = ""] = text.match(/^\/\/ docs: ([\w-]+)\n/) ?? []
  return { group, code: asInstalled(text.replace(/^\/\/ docs: .*\n/, "")).trimEnd() }
}
