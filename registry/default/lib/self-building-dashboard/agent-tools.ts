// Connects the dashboard to a language model. No React and no SDK in here: use it on your server, with any provider that takes JSON Schema tools.
// Give the model buildInstructions, describeData(), describePieces() and the question, together with dashboardTools().
// Turn each tool call into an event with eventFromCall(), send it to the browser, and yield it from your `build` function.
import type { BuildEvent, Version } from "@/registry/default/lib/self-building-dashboard/dashboard"
import type { Dataset, Filter } from "@/registry/default/lib/self-building-dashboard/data"
import { views, type Placed } from "@/registry/default/lib/self-building-dashboard/pieces"

export type AgentTool = { name: string; description: string; input_schema: Record<string, unknown> }

/** What the model gets to know. Fields and a few values, never your rows. */
export type DataSummary = {
  id: string
  many: string
  rows: number
  until: string
  fields: { id: string; label: string; type: string; about?: string; /** For texts with few different values. */ values?: string[]; empty: number }[]
}

export function describeData(datasets: Dataset[], mostValues = 12): DataSummary[] {
  return datasets.map((dataset) => ({
    id: dataset.id,
    many: dataset.many,
    rows: dataset.total ?? dataset.rows.length,
    until: dataset.until,
    fields: dataset.fields.map(({ id, label, type, about }) => {
      const filled = dataset.rows.map((row) => row[id]).filter((cell) => cell !== null && cell !== undefined && cell !== "")
      const values = type === "text" ? [...new Set(filled.map(String))] : []
      return { id, label, type, ...(about && { about }), ...(values.length > 0 && values.length <= mostValues && { values }), empty: dataset.rows.length - filled.length }
    }),
  }))
}

export const buildInstructions = [
  "You build a dashboard by calling tools. Say with `say` in a few words what you are about to do, and end with one sentence as your answer.",
  "Never write a number yourself. Say what to calculate, and the dashboard calculates it from the data. In a note, write {name} and define it in `values`.",
  "Only use `said` for a number that isn't in the data, and say in `from` where you have it from. It shows as not checked.",
  "If you had to assume something, such as what counts as late, write it in `unsure`.",
  "Give the one chart that answers the question `lead`. It gets big, and everything else stays small around it. Leave `size` out, unless a small piece needs more room.",
  "Keep titles to a few words. Send the most important piece first. Send an existing id again to change that piece. Remove what doesn't help with the question.",
  "Pinned pieces belong to the person. You can suggest a change to one, but it stays until the person agrees, so don't build a second copy of it.",
].join("\n")

/** Tool definitions with your own fields in them, so the model can hardly pick one that doesn't exist. */
export function dashboardTools(datasets: Dataset[]): AgentTool[] {
  const ids = (type?: string) => [...new Set(datasets.flatMap((dataset) => dataset.fields.filter((field) => !type || field.type === type).map((field) => field.id)))]
  const object = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, required, additionalProperties: false })
  // An empty enum is not valid JSON Schema.
  const oneOf = (list: readonly string[]) => (list.length > 0 ? { type: "string", enum: list } : { type: "string" })
  const where = {
    type: "array",
    items: object({ field: oneOf(ids()), op: oneOf(["is", "not", "above", "below"]), value: { anyOf: [{ type: "string" }, { type: "number" }, { type: "array", items: { type: "string" } }] } }, ["field", "op", "value"]),
  }
  const group = object({ field: oneOf(ids()), step: { ...oneOf(["day", "week", "month", "weekday"]), description: "Only for a date." } }, ["field"])
  const measure = object(
    {
      how: { ...oneOf(["count", "sum", "average", "lowest", "highest", "ratio", "share"]), description: "ratio: total `field` divided by total `per`. share: percent of rows that fit `where`." },
      field: oneOf(ids("number")),
      per: oneOf(ids("number")),
      percent: { type: "boolean" },
      where,
    },
    ["how"]
  )
  const query = object(
    { data: oneOf(datasets.map((dataset) => dataset.id)), measure, by: group, across: group, where, period: object({ field: oneOf(ids("date")), days: { type: "integer", minimum: 1 } }, ["field", "days"]), limit: { type: "integer", minimum: 1 } },
    ["data", "measure"]
  )
  return [
    { name: "say", description: "Tell the person in a few words what you are doing. The last one stays as your answer.", input_schema: object({ text: { type: "string" } }, ["text"]) },
    {
      name: "put_piece",
      description: "Add a piece, or change the one with the same id. line needs `by` with days, weeks or months. bars need `by`. grid needs `by` and `across`. table shows rows. note needs `text`.",
      input_schema: object(
        {
          id: { type: "string" },
          title: { type: "string" },
          view: oneOf(views),
          lead: { type: "boolean", description: "The one big chart. Only for line, bars, grid or table." },
          size: { ...object({ w: { type: "integer", minimum: 2, maximum: 12 }, h: { type: "integer", minimum: 2, maximum: 12 } }, ["w", "h"]), description: "In a grid of 12 columns. Usually left out: a number is 2 by 2 and a chart 4 by 4." },
          query,
          said: object({ value: { anyOf: [{ type: "number" }, { type: "string" }] }, from: { type: "string" } }, ["value"]),
          text: { type: "string" },
          values: { type: "object", additionalProperties: query },
          columns: { type: "array", items: oneOf(ids()) },
          sort: object({ field: oneOf(ids()), down: { type: "boolean" } }, ["field"]),
          compare: { type: "boolean", description: "For a number with a period: compare it with the period before." },
          unsure: { type: "string" },
          before: { type: "string", description: "The id of the piece it should come in front of." },
        },
        ["id", "title", "view"]
      ),
    },
    { name: "remove_piece", description: "Take a piece away.", input_schema: object({ id: { type: "string" } }, ["id"]) },
  ]
}

/** Turns a tool call of the model into an event for the dashboard. Null if it isn't one of these tools. */
export function eventFromCall(name: string, input: unknown): BuildEvent | null {
  const values = typeof input === "object" && input !== null ? (input as Record<string, unknown>) : {}
  if (name === "say") return { type: "say", text: String(values.text ?? "") }
  if (name === "remove_piece") return { type: "remove", id: String(values.id ?? "") }
  if (name !== "put_piece") return null
  const { before, ...piece } = values
  return { type: "piece", piece, ...(typeof before === "string" && { before }) }
}

/** What is on the screen now, for the model. */
export const describePieces = (pieces: Placed[]) => pieces.map(({ pin, wish: _wish, ...piece }) => ({ ...piece, pinned: pin !== undefined }))

export type BuildRequest = {
  ask: string
  pieces: ReturnType<typeof describePieces>
  /** The filter on the whole dashboard, such as only one region. */
  only: Filter | null
  /** Earlier questions, oldest first. */
  before: Pick<Version, "ask" | "answer">[]
}
