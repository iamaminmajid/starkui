import type { SureCase, SureVerdict } from "@/registry/default/lib/sure-or-right"

// 165 made-up invoices an agent put into an account. None of the companies or people are real.

type Judged = [sure: number, company: string, amount: string, account: string, note: string]

/** What people found wrong, written by hand. */
const mistakes: Judged[] = [
  [98, "Lumen Cloud", "€1,188", "Software", "It covers next year too, so most of it is prepaid."],
  [97, "Kranich Print", "€640", "Office supplies", "These are trade fair banners, so Marketing."],
  [96, "Lumen Cloud", "€2,376", "Software", "Two yearly licenses, so most of it is prepaid."],
  [94, "Halden Tools", "€1,450", "Small equipment", "Over €800, so it has to be written off over time."],
  [94, "Mirabel Catering", "€312", "Staff meals", "Lunch with a customer, so Entertainment."],
  [93, "Nordwind Travel", "€486", "Travel", "The trip was for a customer, who pays it back."],
  [92, "Papier Rosin", "€95", "Office supplies", "Gift cards for customers, so Marketing."],
  [92, "Halden Tools", "€2,090", "Small equipment", "Over €800, so it has to be written off over time."],
  [91, "Atrium Rent", "€900", "Rent", "It is the deposit. We get it back."],
  [90, "Veloce Courier", "€74", "Shipping", "Moved our own furniture, so Office costs."],
  [89, "Mirabel Catering", "€540", "Staff meals", "Food for the open day, so Marketing."],
  [89, "Studio Falk", "€1,200", "Consulting", "Photos for the shop, so Marketing."],
  [88, "Kranich Print", "€210", "Marketing", "Delivery notes, so Office supplies."],
  [88, "Signal Telecom", "€799", "Phone and internet", "A new phone, so Small equipment."],
  [87, "Nordwind Travel", "€128", "Travel", "Parking fine. It can’t be deducted."],
  [87, "Oberlin Legal", "€2,300", "Legal fees", "For buying the van, so it is part of its price."],
  [86, "Halden Tools", "€64", "Small equipment", "Spare parts for a machine, so Repairs."],
  [85, "Papier Rosin", "€430", "Office supplies", "A desk chair, so Small equipment."],
  [84, "Lumen Cloud", "€96", "Software", "A training course, so Training."],
  [83, "Atrium Rent", "€318", "Rent", "Heating for last year, so Utilities, last year."],
  [82, "Veloce Courier", "€156", "Shipping", "Customs duty, so Import costs."],
  [81, "Studio Falk", "€350", "Marketing", "Passport photos for staff badges, so Office costs."],
  [80, "Grünwerk", "€275", "Repairs", "Monthly plant care, so Office costs."],
  [79, "Oberlin Legal", "€410", "Legal fees", "Trademark fee, so it counts as an asset."],
  [78, "Grünwerk", "€1,900", "Repairs", "A new terrace, so it has to be written off over time."],
  [77, "Signal Telecom", "€45", "Phone and internet", "A private number. The employee pays it back."],
  [76, "Mirabel Catering", "€89", "Entertainment", "Only our own team was there, so Staff meals."],
  [75, "Studio Falk", "€760", "Consulting", "Drawings for the website, so Marketing."],
  [73, "Kranich Print", "€1,020", "Marketing", "Packaging, so Cost of goods."],
  [71, "Veloce Courier", "€38", "Shipping", "The customer had already paid for it, so Pass-through."],
  [66, "Grünwerk", "€140", "Cleaning", "Snow clearing, so Building costs."],
  [58, "Oberlin Legal", "€620", "Consulting", "Help with a contract, so Legal fees."],
  [55, "Papier Rosin", "€52", "Marketing", "Plain envelopes, so Office supplies."],
  [53, "Nordwind Travel", "€220", "Entertainment", "A hotel night, so Travel."],
  [51, "Halden Tools", "€310", "Repairs", "A new drill, so Small equipment."],
]

const unclear: Judged[] = [
  [95, "Mirabel Catering", "€420", "Staff meals", "The invoice doesn’t say who was there."],
  [84, "Studio Falk", "€980", "Marketing", "The second page is missing."],
]

const suppliers: [company: string, account: string, amounts: number[]][] = [
  ["Signal Telecom", "Phone and internet", [49, 62, 118]],
  ["Lumen Cloud", "Software", [29, 84, 146]],
  ["Veloce Courier", "Shipping", [17, 43, 91]],
  ["Papier Rosin", "Office supplies", [23, 58, 104]],
  ["Atrium Rent", "Rent", [1850, 420]],
  ["Nordwind Travel", "Travel", [139, 264, 377]],
  ["Klarwasser", "Utilities", [72, 188]],
  ["Halden Tools", "Small equipment", [119, 245, 390]],
  ["Kranich Print", "Marketing", [165, 480, 720]],
  ["Blitzblank", "Cleaning", [220, 310]],
  ["Oberlin Legal", "Legal fees", [540, 890]],
]

/** How many others there were at each sureness. */
const others: [sure: number, right: number, unchecked: number][] = [
  [99, 7, 3], [98, 6, 2], [97, 6, 2], [96, 5, 1], [95, 5, 1],
  [94, 4, 1], [93, 4, 1], [92, 3, 1], [91, 3, 1], [90, 3, 0],
  [89, 4, 1], [88, 4, 1], [87, 3, 1], [86, 3, 1], [85, 3, 1],
  [84, 3, 1], [83, 2, 1], [82, 2, 0], [81, 2, 0], [80, 1, 0],
  [79, 3, 1], [77, 3, 0], [76, 3, 1], [74, 3, 0], [72, 3, 0], [70, 2, 0],
  [68, 1, 1], [64, 1, 0], [62, 1, 0],
  [59, 2, 1], [57, 2, 0], [54, 2, 0], [52, 2, 0],
]

const people = ["Lea", "Jonas", "Amara"]
let count = 0
const other = (sure: number | undefined, verdict?: SureVerdict): SureCase => {
  const index = count++
  const [company, account, amounts] = suppliers[(index * 5) % suppliers.length]!
  return {
    id: `o${index}`,
    title: `${company}, €${amounts[index % amounts.length]!.toLocaleString("en")}`,
    answer: account,
    sure: sure === undefined ? undefined : sure / 100,
    verdict,
    by: verdict && people[index % 3],
  }
}
const judged = (rows: Judged[], verdict: SureVerdict) =>
  rows.map(([sure, company, amount, account, note], index): SureCase => ({
    id: `${verdict}${index}`,
    title: `${company}, ${amount}`,
    answer: account,
    sure: sure / 100,
    verdict,
    note,
    by: people[index % 3],
  }))

export const bookedInvoices: SureCase[] = [
  ...judged(mistakes, "wrong"),
  ...judged(unclear, "unsure"),
  ...others.flatMap(([sure, right, unchecked]) => [
    ...Array.from({ length: right }, () => other(sure, "right")),
    ...Array.from({ length: unchecked }, () => other(sure)),
  ]),
  other(undefined, "right"),
  other(undefined, "right"),
  other(undefined),
]
