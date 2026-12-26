declare module "virtual:docs-reference" {
  import type { ComponentReference } from "@/docs/reference-types"
  const reference: Record<string, ComponentReference>
  export default reference
}
