import type { SheetCell, SheetCells, SheetFormat } from "@/registry/default/lib/living-sheet/ripple"

const money: SheetFormat = { style: "money", currency: "EUR", digits: 0 }
const cents: SheetFormat = { style: "money", currency: "EUR", digits: 2 }
const percent: SheetFormat = { style: "percent" }
const months = ["B", "C", "D", "E", "F", "G"]

const row = (number: number, label: string, formula: (column: string, before: string) => string, total: string | null, format?: SheetFormat, strong?: boolean): SheetCells => ({
  [`A${number}`]: { input: label, strong },
  ...Object.fromEntries(months.map((column, index) => [`${column}${number}`, { input: formula(column, months[index - 1] ?? ""), format, strong }])),
  ...(total && { [`H${number}`]: { input: total, format, strong } }),
})
const pair = (label: string, labelCell: string, valueCell: string, input: string, format?: SheetFormat): Record<string, SheetCell> => ({ [labelCell]: { input: label }, [valueCell]: { input, format } })

/** Made up: half a year of a small coffee subscription. All the results are formulas. */
export const coffeePlan: SheetCells = {
  ...pair("Price per box", "A1", "B1", "24", cents),
  ...pair("Join each month", "A2", "B2", "160"),
  ...pair("Leave each month", "A3", "B3", "6%", percent),
  ...pair("Coffee and box", "A4", "B4", "9.50", cents),
  ...pair("Shipping per box", "D1", "G1", "4.20", cents),
  ...pair("Ads a month", "D2", "G2", "1800", money),
  ...pair("Team and rent a month", "D3", "G3", "6400", money),
  ...pair("Cash on January 1", "D4", "G4", "4000", money),

  ...Object.fromEntries(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Half year"].map((name, index) => [`${"BCDEFGH"[index]}5`, { input: name, strong: true, align: "right" }])),
  ...row(6, "Subscribers", (_, before) => (before ? `=${before}8` : "620"), "=B6"),
  ...row(7, "Leave", (column) => `=ROUND(${column}6*$B$3,0)`, "=SUM(B7:G7)"),
  ...row(8, "At the end", (column) => `=${column}6+$B$2-${column}7`, "=G8"),
  ...row(9, "Sales", (column) => `=${column}8*$B$1`, "=SUM(B9:G9)", money),
  ...row(10, "Coffee and boxes", (column) => `=${column}8*$B$4`, "=SUM(B10:G10)", money),
  ...row(11, "Shipping", (column) => `=${column}8*$G$1`, "=SUM(B11:G11)", money),
  ...row(12, "Ads", () => "=$G$2", "=SUM(B12:G12)", money),
  ...row(13, "Team and rent", () => "=$G$3", "=SUM(B13:G13)", money),
  ...row(14, "Profit", (column) => `=${column}9-SUM(${column}10:${column}13)`, "=SUM(B14:G14)", money, true),
  ...row(15, "Cash", (column, before) => `=${before ? `${before}15` : "$G$4"}+${column}14`, "=G15", money, true),

  ...pair("Lowest cash", "A17", "B17", "=MIN(B15:G15)", money),
  ...pair("Kept of each euro", "A18", "B18", "=H14/H9", percent),
  ...pair("Does it last?", "A19", "B19", '=IF(B17<0,"Runs out","Yes")'),
}
