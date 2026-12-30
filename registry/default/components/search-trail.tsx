"use client"

import * as React from "react"
import { ArrowRight, ArrowUpRight, Search, X } from "lucide-react"

import {
  amountRead,
  describeStep,
  pathTo,
  readTrail,
  type TrailNode,
  type TrailOutcome,
  type TrailStep,
} from "@/registry/default/lib/search-trail"
import { layoutTrail, LINE_Y, ROW_HEIGHT, type LayoutNode } from "@/registry/default/lib/search-trail-layout"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export type SearchTrailProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  title?: string
  question: string
  /** Every search and page, in the order the agent came across them. Add to the list while it works. */
  steps: TrailStep[]
  /** Leave it out until there is one. */
  answer?: string
  /**
   * Sends the agent to a place it never opened, could not open or did not read in full. Adds a button for it.
   * If the promise fails, the trail says that the agent was not sent.
   */
  onSend?: (step: TrailStep) => void | Promise<void>
  /** From this many steps on, paths that did not lead to the answer are folded. */
  foldFrom?: number
}

/** Steps shown as one. `outcome` is set when all of them ended the same way. */
type Fold = { outcome?: TrailOutcome; nodes: TrailNode[]; open: boolean }
type Item = { id: string; node?: TrailNode; fold?: Fold; children: Item[] }
type Row = { item: Item; level: number; index: number; size: number; parent?: string }

const small =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color] active:scale-97 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60 motion-reduce:transition-none [&_svg]:size-3.5 [&_svg]:stroke-[1.75]"
const outlined = "border bg-background shadow-xs hover:bg-muted dark:bg-foreground/5 dark:hover:bg-foreground/10"
const calm = "motion-reduce:animate-none motion-reduce:transition-none"
const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"

const endings: { outcome: TrailOutcome; label: string; one?: string }[] = [
  { outcome: "used", label: "led to the answer" },
  { outcome: "aside", label: "read, not used" },
  { outcome: "skimmed", label: "only skimmed" },
  { outcome: "dead-end", label: "dead ends", one: "dead end" },
  { outcome: "failed", label: "didn’t load" },
  { outcome: "unopened", label: "never opened" },
]
const endingLabel = (outcome: TrailOutcome, count: number) => {
  const ending = endings.find((entry) => entry.outcome === outcome)
  return (count === 1 && ending?.one) || ending?.label || ""
}
const foldable: TrailOutcome[] = ["aside", "skimmed", "dead-end", "failed", "unopened"]
const SHOWN_BEFORE_FOLD = 2
const MARKS_IN_FOLD = 9

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`

function useWidth() {
  const ref = React.useRef<HTMLDivElement>(null)
  const [width, setWidth] = React.useState(860)
  React.useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => element.clientWidth > 0 && setWidth(element.clientWidth)
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

const matches = (node: TrailNode, outcome: TrailOutcome) => (outcome === "used" ? node.step.used === true : node.outcome === outcome)

const isBusy = (node: TrailNode): boolean => node.outcome === "working" || node.children.some(isBusy)
const withAfter = (nodes: TrailNode[]): TrailNode[] => nodes.flatMap((node) => [node, ...withAfter(node.children)])

type ArrangeOptions = { only: TrailOutcome | null; folding: boolean; unfolded: ReadonlySet<string> }

/** What is drawn: the steps without what the filter hides, and with folded paths in a long trail. */
function arrange(nodes: TrailNode[], options: ArrangeOptions, parent?: TrailNode): Item[] {
  const { only, folding, unfolded } = options
  if (only) {
    return nodes.flatMap((node) => {
      const children = arrange(node.children, options, node)
      return children.length > 0 || matches(node, only) ? [{ id: node.step.id, node, children }] : []
    })
  }
  const items = nodes.map((node): Item => ({ id: node.step.id, node, children: arrange(node.children, options, node) }))
  if (!folding) return items

  const all = withAfter(nodes)
  if (parent && all.length > 1 && !parent.onWay && !isBusy(parent)) {
    const id = `fold:${parent.step.id}`
    const open = unfolded.has(id)
    return [...(open ? items : []), { id, fold: { nodes: all, open }, children: [] }]
  }

  const folds: Item[] = []
  const hidden = new Set<Item>()
  for (const outcome of foldable) {
    const same = items.filter(({ node }) => node!.outcome === outcome && node!.children.length === 0 && !node!.step.used)
    // Folding a single one would save no space.
    if (same.length <= SHOWN_BEFORE_FOLD + 1) continue
    const id = `fold:${outcome}:${parent?.step.id ?? ""}`
    const rest = same.slice(SHOWN_BEFORE_FOLD)
    const open = unfolded.has(id)
    if (!open) rest.forEach((item) => hidden.add(item))
    folds.push({ id, fold: { outcome, nodes: rest.map((item) => item.node!), open }, children: [] })
  }
  return [...items.filter((item) => !hidden.has(item)), ...folds]
}

/** Such as "9 steps", and how they ended, with what was not checked first. */
function foldWords({ outcome, nodes, open }: Fold): { label: string; detail: string; alert: boolean } {
  if (open) return { label: "Fold", detail: "", alert: false }
  if (outcome) return { label: `${nodes.length} more, ${endingLabel(outcome, nodes.length)}`, detail: "", alert: outcome === "unopened" || outcome === "failed" }
  const ends = [...endings].reverse().flatMap((ending) => {
    const count = nodes.filter((node) => node.outcome === ending.outcome).length
    return count > 0 ? [`${count} ${ending.outcome === "aside" ? "not used" : endingLabel(ending.outcome, count)}`] : []
  })
  const alert = nodes.some((node) => node.outcome === "unopened" || node.outcome === "failed")
  const kind = nodes.every((node) => node.step.kind === "page") ? "page" : "step"
  return { label: plural(nodes.length, kind), detail: ends.join(", "), alert }
}

const flatten = (items: Item[], level = 1, parent?: string): Row[] =>
  items.flatMap((item, index) => [{ item, level, index, size: items.length, parent }, ...flatten(item.children, level + 1, item.id)])

const toLayout = (items: Item[], hasAnswer: boolean): LayoutNode[] =>
  items.map((item) => ({ id: item.id, toAnswer: hasAnswer && item.node?.step.used === true, children: toLayout(item.children, hasAnswer) }))

/** Where a path stops. */
const Stop = ({ className }: { className?: string }) => (
  <span aria-hidden data-slot="search-trail-stop" className={cn("flex shrink-0 items-center", className)}>
    <span className="h-[1.5px] w-3.5 bg-muted-foreground/45" />
    <span className="h-3 w-[2.5px] rounded-full bg-muted-foreground" />
  </span>
)

type MarkProps = { kind: TrailStep["kind"]; outcome: TrailOutcome; share: number | null; strong: boolean; dim?: boolean; className?: string }

/** A page fills up with how much of it was read. It is dark on the way to the answer. */
function Mark({ kind, outcome, share, strong, dim, className }: MarkProps) {
  const open = outcome === "unopened"
  const broken = outcome === "failed"
  const faded = cn("transition-opacity duration-300", dim && "opacity-40", calm)
  if (kind === "search") {
    return (
      <span aria-hidden className={cn("grid size-4 shrink-0 place-items-center bg-card", className)}>
        <Search
          strokeDasharray={open ? "2 3" : undefined}
          className={cn("size-3.5 stroke-2", open || broken ? "text-attention" : strong ? "text-foreground" : "text-muted-foreground", faded)}
        />
      </span>
    )
  }
  return (
    <span aria-hidden className={cn("flex w-4 shrink-0 justify-center", className)}>
      <span className="rounded-[3px] bg-card">
        <span
          className={cn(
            "relative block h-4 w-3 overflow-hidden rounded-[3px] border-[1.5px]",
            open || broken ? "border-attention" : strong ? "border-foreground" : "border-muted-foreground",
            open && "border-dashed",
            faded
          )}
        >
          {broken ? (
            <span className="absolute inset-0 bg-[linear-gradient(to_top_right,transparent_42%,var(--attention)_42%,var(--attention)_58%,transparent_58%)]" />
          ) : (
            <span
              className={cn("absolute inset-x-0 top-0 transition-[height] duration-700 ease-out", strong ? "bg-foreground" : "bg-muted-foreground", calm)}
              // A little is always visible, so a page that was opened never looks unopened.
              style={{ height: open ? 0 : `${share ? Math.max(share * 100, 25) : 0}%` }}
            />
          )}
        </span>
      </span>
    </span>
  )
}

type LineProps = { glides: boolean; d: string; look: "plain" | "strong" | "doubt" | "open" | "working"; dim: boolean; fresh: boolean; slot: string }

function Line({ glides, d, look, dim, fresh, slot }: LineProps) {
  // Only lines that appear while you watch draw themselves. One that was already there as a dashed line just turns solid.
  const [drawn] = React.useState(fresh && look !== "working" && look !== "open")
  const dashes = { plain: undefined, strong: undefined, doubt: "4 5", open: "1 5", working: "5 5" }[look]
  const drawing = drawn && !dashes
  return (
    <path
      data-slot={slot}
      data-look={look}
      d={d}
      pathLength={drawing ? 100 : undefined}
      strokeDasharray={drawing ? 100 : dashes}
      strokeLinecap="round"
      strokeWidth={look === "strong" || look === "doubt" ? 2 : 1.5}
      style={{ d: `path("${d}")` } as React.CSSProperties}
      className={cn(
        "duration-500", glides ? "transition-[opacity,stroke,d]" : "transition-none",
        look === "strong" || look === "working" ? "stroke-foreground" : look === "doubt" ? "stroke-attention" : look === "open" ? "stroke-muted-foreground/70" : "stroke-muted-foreground/45",
        drawing && "animate-agent-countdown [animation-duration:0.7s]",
        look === "working" && "animate-agent-fork",
        fresh && !drawn && "starting:opacity-0",
        dim && "opacity-20",
        calm
      )}
    />
  )
}

/** The words under a step. What was not checked comes before what was found. */
function shortState({ step, outcome, doubt, onWay }: TrailNode): { text: string; alert: boolean } {
  const amount = amountRead(step)
  const search = step.kind === "search"
  if (doubt === "never-read") return { text: "Used, but never read", alert: true }
  if (outcome === "working") return { text: `${search ? "Searching" : "Reading"}${amount ? `, ${amount}` : ""}`, alert: false }
  if (doubt) return { text: amount ? `Only read ${amount}` : "Not known how much it read", alert: true }
  if (outcome === "failed") return { text: step.problem ?? (search ? "Didn’t work" : "Didn’t load"), alert: true }
  if (outcome === "unopened") return { text: search ? "Never searched" : "Never opened", alert: true }
  if (outcome === "dead-end") return { text: search ? "Nothing came up" : "Nothing about this", alert: false }
  if (search) return { text: [step.place, amount].filter(Boolean).join(", ") || "Searched", alert: false }
  if (outcome === "skimmed") return { text: amount ? `Skimmed, ${amount}` : "Not known how much it read", alert: false }
  return { text: step.found ?? (onWay ? "Led on from here" : (step.place ?? "Read")), alert: false }
}

/** How an agent looked for an answer: what it searched, what it opened, where paths ended and where it never looked. */
export function SearchTrail({
  title = "Search trail",
  question,
  steps,
  answer,
  onSend,
  foldFrom = 24,
  className,
  onKeyDown,
  ...props
}: SearchTrailProps) {
  const [ref, width] = useWidth()
  // The first measurement places everything. Only later changes glide.
  const [glides, setGlides] = React.useState(false)
  React.useEffect(() => {
    const frame = requestAnimationFrame(() => setGlides(true))
    return () => cancelAnimationFrame(frame)
  }, [])
  const panelId = React.useId()
  const root = React.useRef<HTMLElement>(null)
  const panel = React.useRef<HTMLDivElement>(null)
  const [pickedId, setPickedId] = React.useState<string | null>(null)
  const [focusId, setFocusId] = React.useState<string | null>(null)
  const [filter, setFilter] = React.useState<TrailOutcome | null>(null)
  const [unfolded, setUnfolded] = React.useState<ReadonlySet<string>>(new Set())
  const [asText, setAsText] = React.useState(false)
  const [sending, setSending] = React.useState<string | null>(null)
  const [notSent, setNotSent] = React.useState<string | null>(null)
  // Only what happens while you look is shown as movement.
  const [before] = React.useState(() => new Set(steps.map((step) => step.id)))

  const { roots, nodes, doubts, counts } = React.useMemo(() => readTrail(steps), [steps])
  const amountOf = (outcome: TrailOutcome) => (outcome === "used" ? nodes.filter((node) => node.step.used).length : counts[outcome])
  // The last one can disappear while you look at it, for example because the agent went there.
  const only = filter && amountOf(filter) > 0 ? filter : null
  const folding = steps.length >= foldFrom
  const items = React.useMemo(() => arrange(roots, { only, folding, unfolded }), [roots, only, folding, unfolded])
  const rows = React.useMemo(() => flatten(items), [items])
  const hasAnswer = answer !== undefined
  const layout = React.useMemo(() => layoutTrail(toLayout(items, hasAnswer), width), [items, hasAnswer, width])

  const picked = nodes.find((node) => node.step.id === pickedId)
  const path = picked ? pathTo(roots, picked.step.id) : []
  const lit = picked ? new Set(path.map((node) => node.step.id)) : null
  const tabStop = rows.some(({ item }) => item.id === focusId) ? focusId : rows[0]?.item.id

  const pages = nodes.filter((node) => node.step.kind === "page")
  const searches = nodes.filter((node) => node.step.kind === "search" && node.step.state !== "unopened").length
  const opened = pages.filter((node) => node.step.state === "done" || node.step.state === "working").length
  const working = counts.working > 0
  const used = nodes.filter((node) => node.step.used)

  const height = ({ item: { id, node } }: Row) => (lit?.has(id) ? 2 : 0) + (node?.onWay ? 1 : 0)
  // Solid lines cover dashed ones where they share the way down, except for the one you picked.
  const exits = [...used].sort((a, b) => {
    const top = (node: TrailNode) => (node === picked ? 2 : node.doubt ? 0 : 1)
    return top(a) - top(b)
  })

  const focusRow = (id: string | undefined) => {
    if (id === undefined) return
    setFocusId(id)
    const element = [...(root.current?.querySelectorAll<HTMLElement>("[data-step]") ?? [])].find((entry) => entry.dataset.step === id)
    element?.focus()
  }
  const toggleFold = (id: string) =>
    setUnfolded((now) => {
      const next = new Set(now)
      if (!next.delete(id)) next.add(id)
      return next
    })
  const pick = (id: string | null) => {
    setPickedId(id)
    setNotSent(null)
  }
  const activate = ({ id, fold }: Item) => (fold ? toggleFold(id) : pick(pickedId === id ? null : id))

  const moveFocus = (event: React.KeyboardEvent, row: Row) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const at = rows.indexOf(row)
    const { item } = row
    const go: Record<string, () => void> = {
      ArrowDown: () => focusRow(rows[at + 1]?.item.id),
      ArrowUp: () => focusRow(rows[at - 1]?.item.id),
      Home: () => focusRow(rows[0]?.item.id),
      End: () => focusRow(rows.at(-1)?.item.id),
      ArrowRight: () => (item.fold && !item.fold.open ? toggleFold(item.id) : focusRow(item.children[0]?.id)),
      ArrowLeft: () => (item.fold?.open ? toggleFold(item.id) : focusRow(row.parent)),
      Enter: () => activate(item),
      " ": () => activate(item),
    }
    if (!Object.hasOwn(go, event.key)) return
    event.preventDefault()
    go[event.key]!()
  }

  const send = async (step: TrailStep) => {
    setNotSent(null)
    setSending(step.id)
    // The button goes away when the agent sets off, and the focus must not go with it.
    panel.current?.focus()
    try {
      await onSend?.(step)
    } catch {
      setNotSent(step.id)
    } finally {
      setSending((now) => (now === step.id ? null : now))
    }
  }
  const sendLabel = ({ step, share }: TrailNode) => {
    if (step.state === "unopened") return step.kind === "search" ? "Search for this" : "Look here"
    if (step.state === "failed") return "Try again"
    return step.state === "done" && step.kind === "page" && share !== 1 ? (share === null ? "Read all of it" : "Read the rest") : null
  }

  const textList = (list: Item[]): React.ReactNode => (
    <ul className="space-y-3">
      {list.map(({ id, node, children }) => (
        <li key={id} className="space-y-3">
          <div className="text-[0.8125rem]/5">
            <button
              type="button"
              aria-pressed={pickedId === id}
              onClick={() => pick(pickedId === id ? null : id)}
              className="rounded-sm text-left text-sm font-medium underline decoration-transparent underline-offset-3 transition-colors wrap-anywhere hover:decoration-muted-foreground/60 focus-visible:outline-2 focus-visible:outline-ring aria-pressed:decoration-foreground"
            >
              {node!.step.kind === "search" ? `Searched “${node!.step.label}”` : node!.step.label}
            </button>
            <p className={node!.doubt || node!.outcome === "failed" || node!.outcome === "unopened" ? flagged : "text-muted-foreground"}>
              {describeStep(node!)}
            </p>
            {node!.step.found && <p>It noted: {node!.step.found}</p>}
          </div>
          {children.length > 0 && <div className="border-l pl-4">{textList(children)}</div>}
        </li>
      ))}
    </ul>
  )

  const label = picked && sendLabel(picked)

  return (
    <section
      ref={root}
      aria-label={title}
      data-slot="search-trail"
      className={cn("relative rounded-2xl border bg-card text-sm text-card-foreground shadow-xs", className)}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (event.key !== "Escape" || !pickedId) return
        const id = pickedId
        pick(null)
        // The panel closes, so the focus goes back to where it was opened.
        if (!asText) focusRow(id)
      }}
      {...props}
    >
      <header className="border-b py-2 pr-2.5 pl-4.5">
        <div className="flex min-h-9 items-center gap-3">
          <div className="mr-auto min-w-0">
            <div className="font-semibold">{title}</div>
            <div role="status" className="text-xs/4.5 text-muted-foreground tabular-nums">
              {plural(searches, "search", "searches")}, opened {opened} of {plural(pages.length, "page")} it knew about
            </div>
          </div>
          <button type="button" onClick={() => setAsText(!asText)} className={cn(small, "text-muted-foreground hover:bg-muted hover:text-foreground")}>
            {asText ? "Show as map" : "Show as text"}
          </button>
        </div>
        {nodes.length > 0 && (
          <div role="group" aria-label="Show only" className="-ml-2 flex flex-wrap pt-0.5">
            {endings.map(({ outcome }) => {
              const count = amountOf(outcome)
              return (
                count > 0 && (
                  <button
                    key={outcome}
                    type="button"
                    aria-pressed={only === outcome}
                    onClick={() => {
                      setFilter(only === outcome ? null : outcome)
                      pick(null)
                    }}
                    className={cn(
                      "flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs text-muted-foreground tabular-nums transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-muted aria-pressed:text-foreground aria-pressed:inset-ring-1 aria-pressed:inset-ring-border",
                      calm
                    )}
                  >
                    {outcome === "dead-end" ? <Stop /> : <Mark kind="page" outcome={outcome} share={outcome === "skimmed" ? 0.3 : 1} strong={outcome === "used"} />}
                    <span>
                      <b className="font-semibold text-foreground">{count}</b> {endingLabel(outcome, count)}
                    </span>
                  </button>
                )
              )
            })}
          </div>
        )}
      </header>

      <div className="px-4.5 pt-5 pb-4.5">
        <div className="flex gap-3.5">
          <span aria-hidden className="flex w-4 shrink-0 flex-col items-center">
            <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-foreground" />
            {!asText && rows.length > 0 && <span className={cn("w-0.5 flex-1", hasAnswer && used.length > 0 ? "bg-foreground" : "bg-muted-foreground/45")} />}
          </span>
          <p className="pb-3 text-base/5.5 font-semibold text-balance wrap-anywhere">{question}</p>
        </div>

        {asText && (
          <div data-slot="search-trail-text" className="pl-7.5">
            {textList(arrange(roots, { only, folding: false, unfolded }))}
          </div>
        )}
        <div ref={ref} className={cn("relative", glides && "transition-[height] duration-500", calm)} style={{ height: asText ? 0 : layout.height }}>
          {!asText && (
            <>
              <svg aria-hidden width={width} height={layout.height} fill="none" className="absolute inset-0 overflow-visible">
                {/* The last ones lie on top: what you picked, then what led to the answer. */}
                {[...rows]
                  .sort((a, b) => height(a) - height(b))
                  .map(({ item: { id, node, fold } }) => {
                    const outcome = node?.outcome ?? fold?.outcome
                    const look = outcome === "working" ? "working" : node?.onWay ? "strong" : outcome === "unopened" ? "open" : "plain"
                    return (
                      <Line
                        key={id}
                        glides={glides}
                        slot="search-trail-line"
                        d={layout.lines.get(id)!}
                        look={look}
                        dim={lit !== null && !lit.has(id)}
                        fresh={node !== undefined && !before.has(id)}
                      />
                    )
                  })}
                {exits.map((node) => {
                  const id = node.step.id
                  const exit = layout.exits.get(id)
                  return (
                    exit && (
                      <Line
                        key={id}
                        glides={glides}
                        slot="search-trail-exit"
                        d={exit}
                        look={node.doubt ? "doubt" : "strong"}
                        dim={picked !== undefined && picked.step.id !== id}
                        fresh={!before.has(id)}
                      />
                    )
                  )
                })}
              </svg>

              <ul role="tree" aria-label="Where it looked">
                {rows.map((row) => {
                  const { item, level, index, size } = row
                  const { id, node, fold } = item
                  const spot = layout.spots.get(id)!
                  const folded = fold && foldWords(fold)
                  const state = node ? shortState(node) : folded!.detail ? { text: folded!.detail, alert: folded!.alert } : null
                  const faded = lit !== null && !lit.has(id)
                  const active = pickedId === id
                  const ended = (node?.outcome ?? fold?.outcome) === "dead-end"
                  const words = folded ? folded.label : node!.step.kind === "search" ? `“${node!.step.label}”` : node!.step.label
                  return (
                    <li
                      key={id}
                      role="treeitem"
                      data-step={id}
                      data-outcome={node?.outcome}
                      aria-level={level}
                      aria-posinset={index + 1}
                      aria-setsize={size}
                      aria-selected={active}
                      aria-expanded={fold?.open}
                      aria-controls={node && active ? panelId : undefined}
                      aria-label={node ? `${node.step.kind === "search" ? "Search" : "Page"}: ${words}. ${describeStep(node)}` : [words, folded!.detail].filter(Boolean).join(": ")}
                      tabIndex={id === tabStop ? 0 : -1}
                      onClick={() => {
                        setFocusId(id)
                        activate(item)
                      }}
                      onFocus={() => setFocusId(id)}
                      onKeyDown={(event) => moveFocus(event, row)}
                      className={cn(
                        "group absolute top-0 left-0 flex cursor-pointer gap-1 rounded-lg outline-none duration-500",
                        glides ? "transition-[translate,opacity]" : "transition-none",
                        node && !before.has(id) && "delay-[0s,0.35s] starting:opacity-0",
                        calm
                      )}
                      style={{ translate: `${spot.x - 8}px ${spot.y - LINE_Y}px`, maxWidth: spot.room + 20, height: ROW_HEIGHT - 4 }}
                    >
                      {node ? (
                        <Mark kind={node.step.kind} outcome={node.outcome} share={node.share} strong={node.onWay || node.outcome === "working"} dim={faded} className="mt-1.5" />
                      ) : (
                        <span aria-hidden className="mt-1.5 grid size-4 shrink-0 place-items-center">
                          <span className="size-1.5 rounded-full bg-muted-foreground" />
                        </span>
                      )}
                      <span className="flex min-w-0 flex-col">
                        <span className="flex min-w-0 items-center">
                          <span
                            className={cn(
                              "min-w-0 truncate rounded-md bg-card px-1.5 text-[0.8125rem]/7 transition-colors group-hover:bg-muted group-focus-visible:outline-2 group-focus-visible:-outline-offset-2 group-focus-visible:outline-ring",
                              node ? "font-medium" : "text-muted-foreground",
                              faded && "text-card-foreground/40",
                              active && "bg-foreground text-background group-hover:bg-foreground",
                              calm
                            )}
                          >
                            {words}
                          </span>
                          {ended && !fold?.open && <Stop className={faded ? "opacity-40" : undefined} />}
                          {fold && !fold.open && !fold.outcome && (
                            <span aria-hidden className={cn("flex shrink-0 gap-px bg-card pr-1.5", faded && "opacity-40")}>
                              {fold.nodes.slice(0, MARKS_IN_FOLD).map((inner) => (
                                <Mark key={inner.step.id} kind={inner.step.kind} outcome={inner.outcome} share={inner.share} strong={false} className="-mx-0.5 scale-75" />
                              ))}
                              {fold.nodes.length > MARKS_IN_FOLD && <span className="pl-1 text-xs/4 text-muted-foreground">…</span>}
                            </span>
                          )}
                        </span>
                        {state && (
                          <span className={cn("truncate px-1.5 text-xs/4 transition-opacity", state.alert ? "text-attention" : "text-muted-foreground", faded && "opacity-45")}>
                            <span className={cn(node?.outcome === "working" && shine)}>{state.text}</span>
                          </span>
                        )}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </div>

        {(answer !== undefined || working) && (
          <div data-slot="search-trail-answer" className={cn("relative rounded-xl border bg-muted px-4 py-3 text-[0.8125rem]/5", asText && "mt-5", hasAnswer ? "border-foreground" : "border-dashed")}>
            {hasAnswer ? (
              <p className="animate-agent-in text-sm/5.5 font-medium text-pretty wrap-anywhere motion-reduce:animate-none" key={answer}>
                {answer}
              </p>
            ) : (
              <p className={cn("inline-block", shine)}>Still looking</p>
            )}
            {hasAnswer && used.length === 0 && (
              <p className="mt-1 text-foreground">
                <b className="font-semibold text-attention">Not checked:</b> No path leads here. It is not known where this answer comes from.
              </p>
            )}
            {hasAnswer && doubts.length > 0 && (
              <p className="mt-1 text-foreground">
                <b className="font-semibold text-attention">Not checked:</b>{" "}
                {doubts.length === used.length
                  ? used.length === 1
                    ? "The only place behind this was not read in full."
                    : `None of the ${used.length} places behind this were read in full.`
                  : `${doubts.length} of the ${used.length} places behind this ${doubts.length === 1 ? "was" : "were"} not read in full.`}
              </p>
            )}
            {hasAnswer && working && <p className="mt-1 text-muted-foreground">It is still looking, so this may change.</p>}
          </div>
        )}
      </div>

      {picked && (
        <div
          key={picked.step.id}
          ref={panel}
          id={panelId}
          tabIndex={-1}
          role="group"
          aria-label={picked.step.label}
          data-slot="search-trail-details"
          className="sticky bottom-0 z-10 max-h-[60dvh] animate-agent-in overflow-auto rounded-b-2xl border-t bg-card outline-none px-4.5 py-3.5 text-[0.8125rem]/5 wrap-anywhere motion-reduce:animate-none"
        >
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1 pt-1.5 text-sm font-semibold">{picked.step.label}</div>
            <button
              type="button"
              aria-label="Close"
              onClick={() => {
                const id = picked.step.id
                pick(null)
                if (!asText) focusRow(id)
              }}
              className={cn(small, "-mr-2 w-8 justify-center px-0 text-muted-foreground hover:bg-muted hover:text-foreground")}
            >
              <X aria-hidden />
            </button>
          </div>
          <div className="space-y-1.5">
            <ol aria-label="How it got here" className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs/4.5 text-muted-foreground">
              <li>The question</li>
              {path.map((node, index) => (
                <li key={node.step.id} className="flex min-w-0 items-center gap-1.5">
                  <ArrowRight aria-hidden className="size-3 shrink-0 stroke-[1.75]" />
                  {index === path.length - 1 ? "here" : node.step.kind === "search" ? `“${node.step.label}”` : node.step.label}
                </li>
              ))}
            </ol>
            <p className={picked.doubt || picked.outcome === "failed" || picked.outcome === "unopened" ? flagged : "text-foreground"}>
              {describeStep(picked)}
            </p>
            {picked.step.found && <p>It noted: {picked.step.found}</p>}
            {picked.step.why && <p className="text-muted-foreground">{picked.step.why}</p>}
            {picked.step.asked && <p className="text-muted-foreground">You sent it here.</p>}
          </div>
          {((onSend && label) || /^https?:\/\//i.test(picked.step.url ?? "")) && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {onSend && label && (
                <button type="button" disabled={sending !== null} onClick={() => void send(picked.step)} className={cn(small, "bg-primary text-primary-foreground hover:bg-primary/88")}>
                  {sending === picked.step.id ? "Sending" : label}
                </button>
              )}
              {/^https?:\/\//i.test(picked.step.url ?? "") && (
                <a href={picked.step.url} target="_blank" rel="noreferrer" className={cn(small, outlined)}>
                  Open it yourself <ArrowUpRight aria-hidden />
                </a>
              )}
              {notSent === picked.step.id && (
                <span role="alert" className={flagged}>
                  The agent was not sent there. Try again.
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
