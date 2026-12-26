/** The group of each component, from the first line of its example. */
declare module "virtual:docs-groups" {
  const groups: Record<string, string | undefined>
  export default groups
}

declare module "virtual:docs-reference" {
  import type { ComponentReference } from "@/docs/reference-types"
  const reference: Record<string, ComponentReference>
  export default reference
}
