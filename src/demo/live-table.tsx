import { useCallback, useEffect, useRef, useState } from "react"

import { LiveTable, type LiveTableColumn, type LiveTableRow } from "@/registry/default/components/live-table"
import type { ByCell, CellCorrection, CellSource, TableCell } from "@/registry/default/lib/live-table"

const columns: LiveTableColumn[] = [
  { id: "price", label: "Price for 500", question: "price for 500 jars" },
  { id: "minimum", label: "Smallest order", question: "smallest order" },
  { id: "delivery", label: "Delivery", question: "delivery time to Bremen" },
  { id: "origin", label: "Made in", question: "where the glass is made" },
  { id: "recycled", label: "Recycled glass", question: "share of recycled glass" },
  { id: "samples", label: "Free samples", question: "free samples" },
]

const rows: LiveTableRow[] = [
  { id: "aldergrove", label: "Aldergrove Glass", detail: "Leeds" },
  { id: "bruhn", label: "Bruhn & Lott", detail: "Hamburg" },
  { id: "corvina", label: "Vetreria Corvina", detail: "Parma" },
  { id: "dunmere", label: "Dunmere Jars", detail: "Cork" },
  { id: "eklund", label: "Eklund Glasbruk", detail: "Växjö" },
  { id: "fjordglas", label: "Fjordglas", detail: "Bergen" },
  { id: "halmer", label: "Halmer Verpackung", detail: "Kassel" },
  { id: "jarowski", label: "Jarowski Szkło", detail: "Kraków" },
  { id: "lumen", label: "Lumen & Co", detail: "Lyon" },
  { id: "oldmill", label: "Old Mill Glassworks", detail: "Ghent" },
]

let made = 0
const source = (title: string, excerpt: string, meta?: string): CellSource => ({ id: `source-${made++}`, title, excerpt, meta })
const found = (value: string, title: string, excerpt: string, meta?: string): TableCell => ({ status: "found", value, sources: [source(title, excerpt, meta)] })
const unsure = (value: string, doubt: string, ...sources: CellSource[]): TableCell => ({ status: "found", value, doubt, sources })
const missing = (looked: string[], note?: string): TableCell => ({ status: "missing", looked, note })

const list = "Price list"
const terms = "Delivery terms"
const shop = "Online shop"
const about = "About us"
const report = "Sustainability report"
const site = "Their website"

/** What the agent finds, in the order of the columns. All companies are made up. */
const answers: Record<string, TableCell[]> = {
  aldergrove: [
    found("€310", list, "340 ml round, 500 pcs: €310, lids not included.", "Page 2"),
    found("240 jars", list, "We ship from 240 jars, one full layer.", "Page 1"),
    found("9 days", terms, "Germany: 9 days after payment.", "Updated in October"),
    found("England", about, "Every jar is blown in our own hall in Leeds, England.", "Company page"),
    unsure("60%", "The page is from 2021, and the number may have changed.", source(report, "Our furnaces run on 60% recycled glass.", "2021")),
    found("Yes, 3 jars", shop, "Sample box: Yes, 3 jars of your choice, free of charge."),
  ],
  bruhn: [
    found("€285", list, "Rundglas 330 ml, ab 500 Stück: €285", "Page 4"),
    found("500 jars", list, "Mindestmenge: 500 jars / Gläser", "Page 1"),
    found("2 days", terms, "Bremen, Hamburg, Hannover: 2 days", "Zone 1"),
    found("Germany", about, "Our glass comes from two plants in Germany.", "Company page"),
    found("72%", report, "In 2026, 72% of our raw material was recycled glass.", "Page 11"),
    found("Yes", shop, "Free samples? Yes, just ask.", "Questions"),
  ],
  corvina: [
    found("€342", list, "Vaso 314 ml, 500 pezzi: €342", "Page 7"),
    found("300 jars", list, "Minimum: 300 jars per shape", "Page 2"),
    unsure("12 days", "Their terms say 12 days, and their shop says 3 weeks.", source(terms, "Northern Europe: 12 days", "Table 2"), source(shop, "Delivery outside Italy takes about 3 weeks.")),
    found("Italy", about, "Made in Parma, Italy, since 1961.", "Company page"),
    missing([report, "Company page", "Certificates page"], "They write “eco-friendly glass” but give no number."),
    found("No", shop, "Samples: No, but the first order can be a single box.", "Questions"),
  ],
  dunmere: [
    unsure("€298", "This is the price without tax. The other suppliers list it with tax.", source(list, "500 x 350 ml: €298 ex VAT", "Page 1")),
    found("100 jars", shop, "Order as few as 100 jars."),
    found("14 days", terms, "Mainland Europe: 14 days", "Updated in June"),
    missing([about, shop], "The jars are sold as “Dunmere”, with no country."),
    missing([about, shop, "Two news articles"]),
    found("Yes, 1 jar", shop, "Yes, 1 jar per customer. You pay the postage."),
  ],
  eklund: [
    found("€395", list, "Burk 350 ml, 500 st: €395", "Page 3"),
    found("200 jars", list, "From 200 jars.", "Page 1"),
    found("6 days", terms, "Germany and Denmark: 6 days", "Zone 2"),
    found("Sweden", about, "Melted and pressed in Växjö, Sweden.", "Company page"),
    found("85%", report, "85% recycled glass in all clear jars.", "Page 4"),
    found("Yes, 5 jars", shop, "Yes, 5 jars, sent with the next delivery."),
  ],
  fjordglas: [
    found("€420", list, "500 glass, 330 ml: €420", "Page 1"),
    found("250 jars", list, "250 jars or more.", "Page 1"),
    unsure("10 days", "Only the time to Denmark is listed. Bremen could take longer.", source(terms, "Denmark: 10 days", "Zone 3")),
    found("Norway", about, "Glass from Bergen, Norway.", "Company page"),
    unsure("90%", "Only a blog post says so. Their own report has no number.", source("Blog post", "Fjordglas jars are 90% recycled, I was told.", "Not theirs")),
    found("Yes", shop, "Would you like a sample? Yes, we send one free."),
  ],
  halmer: [
    found("€264", list, "Einmachglas 340 ml, 500 Stück €264", "Page 9"),
    found("1,000 jars", list, "Industry shapes from 1,000 jars.", "Page 9"),
    found("3 days", terms, "Within Germany: 3 days", "Page 1"),
    found("Czechia", about, "Our jars are made by our partner plant in Czechia.", "Company page"),
    unsure("65%", "The report gives one number for all products, not for jars.", source(report, "Across all packaging we reach 65%.", "Page 20")),
    found("Yes", shop, "Free samples: Yes", "Questions"),
  ],
  jarowski: [
    found("€248", list, "Słoik 330 ml, 500 szt.: €248", "Page 2"),
    found("480 jars", list, "One pallet layer, 480 jars", "Page 2"),
    found("7 days", terms, "Niemcy / Germany: 7 days", "Page 1"),
    found("Poland", about, "Our plant near Kraków, Poland, runs day and night.", "Company page"),
    missing([report, about, "Certificates page"]),
    found("Yes, 2 jars", shop, "Yes, 2 jars for new customers."),
  ],
  lumen: [
    found("€365", list, "Pot rond 324 ml, les 500 : €365", "Page 5"),
    found("150 jars", list, "From 150 jars", "Page 1"),
    found("5 days", terms, "Allemagne / Germany: 5 days", "Page 2"),
    found("France", about, "Fabriqué en France", "Company page"),
    found("78%", report, "Verre recyclé : 78%", "Page 6"),
    found("No", shop, "No free samples at the moment."),
  ],
  oldmill: [
    missing([site, "Two shops that sell their jars"], "Their website says “price on request”."),
    unsure("50 jars", "A shop says so, not the glassworks.", source("Shop in Antwerp", "Old Mill sells to us from 50 jars.", "Not theirs")),
    missing([site], "The website has no delivery page."),
    found("Belgium", site, "Hand-blown in Ghent, Belgium."),
    missing([site, "Two shops that sell their jars"]),
    missing([site], "They ask people to call."),
  ],
}

/** What a second look brings for some cells. The others stay as they were. */
const secondLook: ByCell<TableCell> = {
  aldergrove: { recycled: found("68%", report, "Recycled glass: 68% of what we melt.", "2026, page 5") },
  corvina: { delivery: found("12 days", "Email from their sales team", "We deliver to Bremen in 12 days. The shop page is old.", "Today") },
  dunmere: { price: found("€355", list, "500 x 350 ml: €298 ex VAT, €355 with VAT", "Page 1") },
  oldmill: { price: unsure("€520", "They said this on the phone. Nothing is in writing.", source("Phone call", "About €520 for 500, depending on the month.", "Today")) },
}

const doing = ["Reading the price list", "Reading the price list", "Reading the terms", "Reading about them", "Looking for a report", "Checking the shop"]

const order = rows.flatMap((row, rowIndex) => columns.map((column, index) => ({ row: row.id, column: column.id, index, at: rowIndex * 3 + index * 2 + ((rowIndex * 7 + index * 5) % 6) }))).sort((a, b) => a.at - b.at)

const answerOf = (row: string, column: string) => answers[row]![columns.findIndex((item) => item.id === column)]!

const finished: ByCell<TableCell> = Object.fromEntries(rows.map((row) => [row.id, Object.fromEntries(columns.map((column) => [column.id, answerOf(row.id, column.id)]))]))

/** Fills the table as if a real agent were sending it. Swap this for your own event stream. */
export function LiveTableDemo({ className, instant = false }: { className?: string; instant?: boolean }) {
  const [cells, setCells] = useState<ByCell<TableCell>>(instant ? finished : {})
  const [corrections, setCorrections] = useState<ByCell<CellCorrection>>({})
  const [busy, setBusy] = useState(instant ? 0 : 1)
  const alive = useRef(true)

  const put = useCallback((row: string, column: string, cell: TableCell) => setCells((all) => ({ ...all, [row]: { ...all[row], [column]: cell } })), [])

  useEffect(() => {
    alive.current = true
    if (instant) return () => void (alive.current = false)
    let stopped = false
    const queue = [...order]
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
    // Four cells at a time, each taking a little longer or shorter.
    const worker = async (offset: number) => {
      await wait(offset * 260)
      while (!stopped) {
        const next = queue.shift()
        if (!next) return
        put(next.row, next.column, { status: "working", doing: doing[next.index] })
        await wait(750 + ((next.at * 137) % 700))
        if (!stopped) put(next.row, next.column, answerOf(next.row, next.column))
      }
    }
    void Promise.all([0, 1, 2, 3].map(worker)).then(() => !stopped && setBusy(0))
    return () => {
      stopped = true
      alive.current = false
    }
  }, [instant, put])

  const askAgain = (row: string, column: string, hint?: string) => {
    setBusy((count) => count + 1)
    put(row, column, { status: "working", doing: hint ? "Looking where you said" : "Looking again" })
    setTimeout(() => {
      if (!alive.current) return
      put(row, column, secondLook[row]?.[column] ?? answerOf(row, column))
      setBusy((count) => count - 1)
    }, 2200)
  }

  return (
    <LiveTable
      title="Ten suppliers for glass jars"
      rowsLabel="Supplier"
      rows={rows}
      columns={columns}
      cells={cells}
      running={busy > 0}
      corrections={corrections}
      onCorrectionsChange={setCorrections}
      onAskAgain={askAgain}
      className={className}
    />
  )
}
