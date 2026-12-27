import { lazy, type ComponentType } from "react"

const files = import.meta.glob<{ default: ComponentType }>("../docs/examples/*.tsx")

/** The live example of every component, from its documentation page. */
export const examples = Object.fromEntries(Object.entries(files).map(([path, load]) => [path.slice(path.lastIndexOf("/") + 1, -4), lazy(load)]))

/** Gets the code of one before it is needed, such as when the pointer is over its picture. */
export const load = (name: string) => void files[`../docs/examples/${name}.tsx`]?.().catch(() => {})
