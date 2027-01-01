"use client"

import * as React from "react"
import { TriangleAlert } from "lucide-react"

import {
  alignRows,
  compareText,
  showValue,
  type Difference,
  type Piece,
  type ResultPart,
  type RowsPart,
  type Verdict,
} from "@/registry/default/lib/two-futures/two-futures-lib"
import { cn } from "@/lib/utils"

type Marks = {
  verdicts: Map<string, Verdict>
  chosenId: string | null
  /** Differences that a filter leaves out are toned down. */
  faded: Set<string>
  onChoose: (id: string) => void
}

export function NotChecked({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("flex gap-1.5 text-xs/4.5 text-foreground [&>svg]:text-attention", className)}>
      <TriangleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0 stroke-[1.75]" />
      <span>{children}</span>
    </p>
  )
}

type MarkProps = { id: string | undefined; side: "left" | "right"; marks: Marks; children: React.ReactNode; className?: string }

/** One side of a difference. Choosing it shows where it comes from. */
function Mark({ id, side, marks, children, className }: MarkProps) {
  if (id === undefined) return <span className={className}>{children}</span>
  const varies = marks.verdicts.get(id)?.kind === "varies"
  const chosen = marks.chosenId === id
  const press = () => marks.onChoose(id)
  return (
    <mark
      role="button"
      tabIndex={side === "right" ? 0 : -1}
      aria-pressed={chosen}
      data-mark={id}
      data-side={side}
      onClick={press}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return
        event.preventDefault()
        press()
      }}
      className={cn(
        "cursor-pointer scroll-my-44 rounded-[4px] box-decoration-clone px-0.5 text-inherit transition-[background-color,color,opacity] duration-200 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring motion-reduce:transition-none",
        side === "left" ? "bg-foreground/8" : "bg-foreground/12 font-medium text-foreground",
        varies && "bg-transparent font-normal underline decoration-foreground/50 decoration-dashed decoration-1 underline-offset-4",
        marks.faded.has(id) && "opacity-35",
        chosen && "bg-foreground text-background no-underline opacity-100",
        className
      )}
    >
      {children}
    </mark>
  )
}

function Text({ pieces, partId, side, marks }: { pieces: Piece[]; partId: string; side: "left" | "right"; marks: Marks }) {
  return (
    <p className="text-sm/6.5 whitespace-pre-line">
      {pieces.map((piece, index) => {
        if (piece.hunk === undefined) return piece.text
        // Spaces at the ends stay out of the mark. An empty one still shows where the other side has more.
        const [, lead = "", text = "", trail = ""] = piece.text.match(/^(\s*)([\s\S]*?)(\s*)$/) ?? []
        return (
          <React.Fragment key={index}>
            {lead}
            <Mark id={`${partId}#${piece.hunk}`} side={side} marks={marks} className={text ? undefined : "mx-0.5 px-px"}>
              {text || <span className="sr-only">Nothing here</span>}
              {!text && "\u200b"}
            </Mark>
            {trail}
          </React.Fragment>
        )
      })}
    </p>
  )
}

function Rows({ part, other, side, marks, differences }: { part: RowsPart; other?: RowsPart; side: "left" | "right"; marks: Marks; differences: Set<string> }) {
  const lines = other ? (side === "left" ? alignRows(part, other) : alignRows(other, part)) : part.rows.map((row) => ({ id: row.id, old: row, now: row }))
  return (
    <table className="w-full table-fixed text-sm">
      <thead>
        <tr className="border-b text-xs text-muted-foreground">
          {part.columns.map((column, index) => (
            <th key={column.id} scope="col" className={cn("py-1.5 font-normal", index === 0 ? "w-1/2 text-left" : "text-right")}>
              {column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {lines.map((line) => {
          const row = side === "left" ? line.old : line.now
          const whole = `${part.id}/${line.id}`
          const wholeId = differences.has(whole) ? whole : undefined
          if (!row) {
            return (
              <tr key={line.id} className="border-b last:border-b-0">
                <td colSpan={part.columns.length} className="h-9 text-muted-foreground">
                  <Mark id={wholeId} side={side} marks={marks} className="font-normal">
                    Not in this future
                  </Mark>
                </td>
              </tr>
            )
          }
          return (
            <tr key={line.id} className="border-b last:border-b-0">
              {part.columns.map((column, index) => {
                const cell = `${whole}/${column.id}`
                return (
                  <td key={column.id} className={cn("h-9 pr-1", index > 0 && "pr-0 text-right tabular-nums")}>
                    <Mark id={differences.has(cell) ? cell : index === 0 ? wholeId : undefined} side={side} marks={marks}>
                      {showValue(row.cells[column.id], column.format)}
                    </Mark>
                  </td>
                )
              })}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function PartView({ part, other, side, marks, differences }: { part?: ResultPart; other?: ResultPart; side: "left" | "right"; marks: Marks; differences: Set<string> }) {
  if (!part) {
    return (
      <p className="text-sm text-muted-foreground">
        <Mark id={other?.id} side={side} marks={marks}>
          Not in this future
        </Mark>
      </p>
    )
  }
  const same = other?.type === part.type ? other : undefined
  const whole = other === undefined || same === undefined ? (differences.has(part.id) ? part.id : undefined) : undefined
  const title = whole ? <Mark id={whole} side={side} marks={marks}>{part.label}</Mark> : part.label
  if (part.type === "value") {
    return (
      <div>
        <div className="flex min-h-7 flex-wrap items-baseline justify-between gap-x-4 @max-3xl:block">
          <h4 className="text-sm text-muted-foreground">{title}</h4>
          <div className="text-lg/7 font-semibold tracking-tight">
            <Mark id={same && differences.has(part.id) ? part.id : undefined} side={side} marks={marks} className="font-semibold">
              {showValue(part.value, part.format)}
            </Mark>
          </div>
        </div>
        {part.unchecked && <NotChecked>{part.unchecked}</NotChecked>}
      </div>
    )
  }
  return (
    <div>
      <h4 className="mb-1 text-xs/4.5 text-muted-foreground">{title}</h4>
      {part.type === "text" && (
        <Text
          pieces={same?.type === "text" ? (side === "left" ? compareText(part.text, same.text).left : compareText(same.text, part.text).right) : [{ text: part.text }]}
          partId={part.id}
          side={side}
          marks={marks}
        />
      )}
      {part.type === "rows" && <Rows part={part} other={same?.type === "rows" ? same : undefined} side={side} marks={marks} differences={differences} />}
      {part.unchecked && <NotChecked className="mt-1.5">{part.unchecked}</NotChecked>}
    </div>
  )
}

const noMarks: Marks = { verdicts: new Map(), chosenId: null, faded: new Set(), onChoose: () => {} }

/** One result by itself. */
export function ResultView({ result }: { result: ResultPart[] }) {
  return (
    <div className="grid gap-x-8 gap-y-6 @xl:grid-cols-6">
      {result.map((part) => (
        <div key={part.id} className={part.type === "value" ? "@xl:col-span-2" : "@xl:col-span-3"}>
          <PartView part={part} side="right" marks={noMarks} differences={new Set()} />
        </div>
      ))}
    </div>
  )
}

type Ribbon = { id: string; d: string }

/** Two results next to each other, with a ribbon from every change to what it became. */
export function ResultCompare({ left, right, names, differences, ...marks }: Marks & { left: ResultPart[]; right: ResultPart[]; names: { left: string; right: string }; differences: Difference[] }) {
  const root = React.useRef<HTMLDivElement>(null)
  const [ribbons, setRibbons] = React.useState<Ribbon[]>([])
  const ids = new Set(differences.map((difference) => difference.id))
  const parts = [...new Set([...right, ...left].map((part) => part.id))].map((id) => ({
    id,
    left: left.find((part) => part.id === id),
    right: right.find((part) => part.id === id),
  }))

  React.useLayoutEffect(() => {
    const element = root.current
    if (!element) return
    const measure = () => {
      const box = element.getBoundingClientRect()
      const all = [...element.querySelectorAll<HTMLElement>("[data-mark]")]
      const next = differences.flatMap(({ id }): Ribbon[] => {
        const [a, b] = (["left", "right"] as const).map((side) => all.find((mark) => mark.dataset.mark === id && mark.dataset.side === side))
        const [from, to] = [a?.closest("[data-cell]")?.getBoundingClientRect(), b?.closest("[data-cell]")?.getBoundingClientRect()]
        // On a narrow screen the two sides are stacked, so there is no gap to bridge.
        if (!a || !b || !from || !to || to.left <= from.right) return []
        const [l, r] = [a.getBoundingClientRect(), b.getBoundingClientRect()]
        const [x1, x2] = [from.right - box.left, to.left - box.left]
        const middle = (x1 + x2) / 2
        const [t1, b1, t2, b2] = [l.top, l.bottom, r.top, r.bottom].map((at) => at - box.top) as [number, number, number, number]
        return [{ id, d: `M${x1} ${t1}C${middle} ${t1} ${middle} ${t2} ${x2} ${t2}V${b2}C${middle} ${b2} ${middle} ${b1} ${x1} ${b1}Z` }]
      })
      setRibbons((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next))
    }
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [differences])

  React.useEffect(() => {
    if (!marks.chosenId) return
    const all = [...(root.current?.querySelectorAll<HTMLElement>("[data-side=right]") ?? [])]
    all.find((mark) => mark.dataset.mark === marks.chosenId)?.scrollIntoView?.({ block: "nearest" })
  }, [marks.chosenId])

  return (
    <div ref={root} className="relative">
      <svg aria-hidden className="pointer-events-none size-full" style={{ position: "absolute", inset: 0 }}>
        {ribbons.map(({ id, d }) => (
          <path
            key={id}
            d={d}
            data-ribbon={id}
            className={cn(
              "transition-[fill,opacity] duration-200 motion-reduce:transition-none",
              marks.chosenId === id ? "fill-foreground" : marks.verdicts.get(id)?.kind === "varies" ? "fill-foreground/4" : "fill-foreground/10",
              marks.faded.has(id) && marks.chosenId !== id && "opacity-30"
            )}
          />
        ))}
      </svg>
      {parts.map((part, index) => {
        // On a narrow screen, short values still fit next to each other. Everything else goes below.
        const beside = (part.right ?? part.left)?.type === "value"
        const edge = cn(index === 0 && "@3xl:pt-5", index === parts.length - 1 && "@3xl:pb-5")
        return (
          <div key={part.id} className={cn("grid @max-3xl:mb-3 @max-3xl:overflow-hidden @max-3xl:rounded-2xl @max-3xl:border @3xl:grid-cols-[minmax(0,1fr)_3.5rem_minmax(0,1fr)]", beside && "@max-3xl:grid-cols-2")}>
            <div data-cell className={cn("min-w-0 bg-muted px-5 py-2 text-foreground/75 @max-3xl:px-4 @max-3xl:py-3", edge, index === 0 && "@3xl:rounded-t-2xl", index === parts.length - 1 && "@3xl:rounded-b-2xl")}>
              <div className="mb-1 truncate text-xs font-medium text-muted-foreground @3xl:sr-only">{names.left}</div>
              <PartView part={part.left} other={part.right} side="left" marks={marks} differences={ids} />
            </div>
            <div
              data-cell
              className={cn(
                "min-w-0 bg-card px-5 py-2 @max-3xl:px-4 @max-3xl:py-3 @3xl:col-start-3 @3xl:border-x",
                beside ? "@max-3xl:border-l" : "@max-3xl:border-t",
                edge,
                index === 0 && "@3xl:rounded-t-2xl @3xl:border-t",
                index === parts.length - 1 && "@3xl:rounded-b-2xl @3xl:border-b"
              )}
            >
              <div className="mb-1 truncate text-xs font-medium @3xl:sr-only">{names.right}</div>
              <PartView part={part.right} other={part.left} side="right" marks={marks} differences={ids} />
            </div>
          </div>
        )
      })}
    </div>
  )
}
