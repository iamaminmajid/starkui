// The agent in this demo is made of rules, not a model. It does read the sheet as it is now, and its edits are real edits.
import { isFormula, readInput } from "@/registry/default/lib/living-sheet/formula"
import type { SheetAnswer, SheetRequest } from "@/registry/default/components/living-sheet"
import { calculate, nameOf, showCell, type SheetCells, type SheetEdit } from "@/registry/default/lib/living-sheet/ripple"

export const ideas = ["Raise the price by €3", "Hire someone for €3,200 a month", "Spend twice as much on ads"]

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener("abort", () => (clearTimeout(timer), reject(new Error("Stopped"))), { once: true })
  })

const plain = (value: number) => String(Number(value.toFixed(2)))

export async function demoAgent({ text, cells, signal, show }: SheetRequest): Promise<SheetAnswer> {
  const look = async (doing: string, reading: string) => (show({ doing, reading }), await wait(850, signal))
  const { values } = calculate(cells)
  const number = (cell: string) => Number(values.get(cell) ?? 0)
  const was = (cell: string) => cells[cell]?.input ?? ""
  const id = `${Date.now()}`

  await look("Reading what you assume", "A1:G4")

  if (/hire/i.test(text)) {
    const cost = Number(/€?\s?([\d,.]*\d)/.exec(text)?.[1]?.replaceAll(",", "") ?? 3200)
    await look("Checking what is left each month", "B14:G14")
    await look("Following the cash", "B15:G15")
    const from = (columns: string[], month: string) => ({
      id: `${id}-${month}`,
      title: `From ${month}`,
      summary: `One more person from ${month}, for ${showMoney(cost)} a month.`,
      edits: columns.map(
        (column, index): SheetEdit => ({
          cell: `${column}13`,
          input: isFormula(was(`${column}13`)) ? `${was(`${column}13`)}+${cost}` : plain(number(`${column}13`) + cost),
          was: was(`${column}13`),
          basis: "your request",
          ...(index === 0 && { why: "The rent and the rest of the team stay the same." }),
        })
      ),
      unchecked: [`Whether ${showMoney(cost)} covers taxes and insurance. The sheet doesn’t say.`, "Whether the new person changes sales. I assumed they don’t."],
    })
    return [from(["D", "E", "F", "G"], "March"), from(["F", "G"], "May")]
  }

  if (/ads|advert/i.test(text) && /twice|double/i.test(text)) {
    await look("Looking at who joins", "B2")
    const joins = number("B2")
    return {
      id,
      title: "Spend twice as much on ads",
      edits: [
        { cell: "G2", input: plain(number("G2") * 2), was: was("G2"), basis: "your request" },
        { cell: "B2", input: plain(Math.round(joins * 1.45)), was: was("B2"), why: "More ads bring more people, but not twice as many.", unsure: "45% more people is my guess. Nothing in the sheet shows how ads worked before." },
      ],
    }
  }

  const price = /price/i.test(text) ? /\bby\s*€?\s?(\d+(?:\.\d+)?)(?!\s*%|\d)/i.exec(text) : null
  if (price && /raise|increase|lift/i.test(text)) {
    await look("Looking at who leaves", "B7:G7")
    await look("Following the profit", "B14:H14")
    const step = Number(price[1])
    const leaving = number("B3")
    return {
      id,
      title: `Raise the price to ${showMoney(number("B1") + step, 2)}`,
      edits: [
        { cell: "B1", input: plain(number("B1") + step), was: was("B1"), basis: "your request" },
        { cell: "B3", input: `${plain((leaving + step * 0.005) * 100)}%`, was: was("B3"), why: "Some people leave when a price goes up.", unsure: `Half a point more for each euro is my guess. You have never raised the price in this sheet.` },
      ],
      unchecked: ["Whether people who already subscribe can be moved to a new price. That depends on your terms."],
    }
  }

  const edit = readOrder(text, cells, number)
  if (edit) {
    await look(`Looking at ${nameOf(edit.cell, cells).toLowerCase()}`, edit.cell)
    return { id, title: `${nameOf(edit.cell, cells)}: ${edit.input}`, edits: [{ ...edit, was: was(edit.cell), basis: "your request" }] }
  }
  return "This demo has no model behind it. It understands the ideas below, and orders like “Set shipping per box to 3.80” or “Lower ads a month by 20%”."
}

const showMoney = (value: number, digits = 0) => showCell("A1", { A1: { input: "", format: { style: "money", currency: "EUR", digits: Number.isInteger(value) ? 0 : digits } } }, new Map([["A1", value]]))

/** "Set shipping per box to 3.80" and "Lower ads a month by 20%", for any row with a name and one number that was typed in. */
export function readOrder(text: string, cells: SheetCells, number: (cell: string) => number): SheetEdit | null {
  const order = /\b(set|change|raise|increase|lower|cut|reduce)\s+(?:the\s+)?(.+?)\s+(to|by)\s+(.+?)[.!]?$/i.exec(text.trim())
  if (!order) return null
  const [, verb, name, how, amount] = order
  const wanted = name!.toLowerCase()
  const cell = Object.keys(cells).find((address) => typeof readInput(cells[address]!.input) === "number" && !isFormula(cells[address]!.input) && nameOf(address, cells).toLowerCase() === wanted)
  const value = readInput(amount!)
  if (!cell || typeof value !== "number") return null
  if (how!.toLowerCase() === "to") return { cell, input: amount! }
  const sign = /lower|cut|reduce/i.test(verb!) ? -1 : 1
  const next = amount!.endsWith("%") ? number(cell) * (1 + sign * value) : number(cell) + sign * value
  return { cell, input: cells[cell]!.input.endsWith("%") ? `${plain(next * 100)}%` : plain(next) }
}
