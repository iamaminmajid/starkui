import type { ReactNode } from "react"

/** Where a value stands on the page. All numbers are fractions of the page, from 0 to 1, as most text readers return them. */
export type DocumentSpot = {
  /** The first page is 1. */
  page: number
  x: number
  y: number
  width: number
  height: number
}

export type DocumentField = {
  id: string
  label: string
  /** What the agent read. Use null when it found nothing. */
  value: string | null
  /** Where it was read. A value without a usable spot counts as not checked. */
  spot?: DocumentSpot
  /** The exact words in the document, if they differ from the value. */
  quote?: string
  /** Why this is not certain, or where the agent looked when it found nothing. */
  doubt?: ReactNode
  /** Can't be left empty. */
  required?: boolean
}

/** What the person decided, by field id. A missing id means they decided nothing. null means they left it empty. */
export type DocumentAnswers = Record<string, string | null>

export type FieldStatus =
  /** Read by the agent without doubts. No person has looked at it. */
  | "read"
  | "unchecked"
  | "missing"
  | "confirmed"
  | "changed"

/** False for a missing spot, and for numbers that don't fit on a page, such as pixels or percentages. */
export function hasSpot({ spot }: DocumentField): boolean {
  if (!spot) return false
  const { page, x, y, width, height } = spot
  const edge = 1.001 // Readers round, so a spot may end a hair outside the page.
  return Number.isInteger(page) && page >= 1 && x >= 0 && y >= 0 && width > 0 && height > 0 && x + width <= edge && y + height <= edge
}

export function fieldStatus(field: DocumentField, answers: DocumentAnswers): FieldStatus {
  const answer = answers[field.id]
  if (answer !== undefined && !(answer === null && field.required)) return answer === field.value ? "confirmed" : "changed"
  if (!field.value?.trim()) return "missing"
  return field.doubt || !hasSpot(field) ? "unchecked" : "read"
}

/** Fields that still need a person. Don't use the values before this is empty. */
export function openFields(fields: DocumentField[], answers: DocumentAnswers): DocumentField[] {
  return fields.filter((field) => ["unchecked", "missing"].includes(fieldStatus(field, answers)))
}

/** The values to use: what the person decided, and otherwise what the agent read. */
export function finalValues(fields: DocumentField[], answers: DocumentAnswers): Record<string, string | null> {
  return Object.fromEntries(fields.map((field) => [field.id, answers[field.id] === undefined ? field.value : answers[field.id]!]))
}
