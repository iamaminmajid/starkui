/** What scripts/docs-reference.mjs reads from the source of a component. */
export type ReferenceField = {
  name: string
  type: string
  required: boolean
  note: string
  default?: string
  /** The fields of an object inside `type`, when they have their own notes. */
  fields?: ReferenceField[]
}
export type ReferenceComponent = { name: string; note: string; props: ReferenceField[]; from: string[]; file: string }
/** `code` is set instead of `fields` when the type is better read as code. */
export type ReferenceType = { name: string; note: string; fields: ReferenceField[]; from: string[]; code?: string; isLib: boolean; file: string }
export type ReferenceFunction = { name: string; signature: string; note: string; isLib: boolean; /** Where to import it from, such as "lib/number-trace". */ file: string }
export type ComponentReference = { components: ReferenceComponent[]; types: ReferenceType[]; functions: ReferenceFunction[] }
