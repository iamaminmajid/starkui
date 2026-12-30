"use client"

import * as React from "react"
import { Check, ChevronRight, CircleHelp, Hand, List, Orbit, RotateCcw, Square, TriangleAlert, X } from "lucide-react"

import {
  explain,
  explainGap,
  formatTime,
  isRunning,
  kindOrder,
  pathTo,
  quietLimitOf,
  readFleet,
  toDate,
  withHelpers,
  type FleetAgent,
  type FleetKind,
  type FleetNode,
} from "@/registry/default/lib/fleet-overview"
import { layoutFleet, type Circle } from "@/registry/default/lib/fleet-overview-layout"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

type Result = void | Promise<unknown>

export type FleetOverviewProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  title?: string
  agents: FleetAgent[]
  /** Called with the answer to `asks`. Leave it out to show questions without a way to answer. */
  onAnswer?: (id: string, answer: string) => Result
  /** Start a failed, stopped or silent agent again. */
  onRetry?: (id: string) => Result
  /** Stop an agent. `ids` has the agent and every helper below it that may still be running. */
  onStop?: (id: string, ids: string[]) => Result
  /** The person says they checked the result. Set `checkedBy: YOU` on that agent. */
  onCheck?: (id: string) => Result
  /** Seconds without news after which nobody can say how an agent is. Defaults to 60. */
  quietLimit?: number
  formatCost?: (cost: number) => string
  /** Set this to show the fleet at one moment, such as in a replay. Left out: the clock runs. */
  now?: Date
}

const kindText: Record<FleetKind, string> = {
  "needs-you": "Needs you",
  failed: "Failed",
  doubtful: "Says it is done",
  unknown: "Not reporting",
  working: "Working",
  done: "Finished",
  stopped: "Stopped",
}

const legendText: Record<FleetKind, (count: number) => string> = {
  "needs-you": (count) => (count === 1 ? "needs you" : "need you"),
  failed: () => "failed",
  doubtful: (count) => (count === 1 ? "says it is done" : "say they are done"),
  unknown: () => "not reporting",
  working: () => "working",
  done: () => "finished",
  stopped: () => "stopped",
}

const small =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color] active:scale-97 focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none [&_svg]:size-3.5 [&_svg]:stroke-[1.75]"
const outlined = "border bg-background shadow-xs hover:bg-muted"

const PANEL = 320
/** From this radius on, a name fits in it. */
const READABLE = 23
const layer = "bg-[color-mix(in_oklab,var(--foreground)_5%,var(--card))]"
const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`
const dollars = (cost: number) => `$${cost.toFixed(2)}`

function useNow(fixed?: Date) {
  const [now, setNow] = React.useState(() => new Date())
  const ticking = fixed === undefined
  React.useEffect(() => {
    if (!ticking) return
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [ticking])
  return fixed ?? now
}

function useWidth() {
  const ref = React.useRef<HTMLDivElement>(null)
  const [width, setWidth] = React.useState(900)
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

/** What the sign shows. The same as the state, except for these three. */
type Sign = FleetKind | "not-checked" | "blamed" | "calm"

function signOf(node: FleetNode): Sign {
  if (node.kind === "done" && !node.settled) return node.blamed ? "blamed" : "not-checked"
  // A failure that someone dealt with doesn't need to stand out.
  return node.kind === "failed" && node.settled ? "calm" : node.kind
}

const looks: Record<Sign, string> = {
  working: "text-background",
  "needs-you": "bg-attention text-attention-foreground ring-attention/25",
  failed: "bg-attention text-attention-foreground",
  doubtful: "border-[1.5px] border-attention bg-attention-soft text-attention",
  unknown: "border-[1.5px] border-dashed border-foreground/55 bg-card text-foreground",
  done: "bg-[color-mix(in_oklab,var(--foreground)_16%,var(--card))] text-foreground",
  "not-checked": "border-[1.5px] border-foreground/30 bg-card text-foreground",
  blamed: "border-[1.5px] border-attention bg-card text-attention",
  calm: "border-[1.5px] border-foreground/30 bg-card text-muted-foreground",
  stopped: "border-[1.5px] border-foreground/30 bg-card text-muted-foreground",
}

const icons: Record<Sign, React.ReactNode> = {
  working: null,
  "needs-you": <Hand />,
  failed: <X />,
  doubtful: <Check />,
  unknown: "?",
  done: <Check />,
  "not-checked": <Check />,
  blamed: <Check />,
  calm: <X />,
  stopped: <Square />,
}

/** The sign for a state. The same shapes are in the picture, the key, the lists and the details. */
function Mark({ kind, className }: { kind: Sign; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-grid size-4 shrink-0 place-items-center rounded-full text-[0.625rem] leading-none font-bold [&_svg]:size-2.5 [&_svg]:stroke-3",
        looks[kind],
        kind === "working" && "bg-foreground",
        className
      )}
    >
      {icons[kind]}
    </span>
  )
}

type DotProps = Circle & {
  id: string
  kind: Sign
  name: string
  /** From 1, just heard, to 0, as quiet as it may be. */
  warmth: number
  beat: number | null
  dimmed: boolean
  hidden: boolean
  picked: boolean
  fromX: number
  fromY: number
  /** It started helpers of its own. */
  lead: boolean
}

/** One agent. It moves only when it really reported something, and gets paler while it is quiet. */
const Dot = React.memo(function Dot({ id, x, y, r, kind, name, warmth, beat, dimmed, hidden, picked, fromX, fromY, lead }: DotProps) {
  const readable = r >= READABLE
  // Leads are rounded squares, helpers are round.
  const corners = lead ? "rounded-[32%]" : "rounded-full"
  // Text on it has to stay readable.
  const palest = readable ? 62 : 35
  return (
    <div
      aria-hidden
      data-slot="fleet-overview-agent"
      data-agent={id}
      data-kind={kind}
      className={cn(
        "pointer-events-none absolute top-0 left-0 transition-[translate,width,height,opacity,scale] duration-700 ease-[cubic-bezier(0.3,0,0.1,1)] motion-reduce:transition-none",
        "starting:scale-0 starting:[translate:var(--start)]",
        hidden ? "opacity-0" : dimmed && "opacity-15"
      )}
      style={{ width: r * 2, height: r * 2, translate: `${x - r}px ${y - r}px`, "--start": `${fromX - r}px ${fromY - r}px` } as React.CSSProperties}
    >
      {kind === "working" && beat !== null && !hidden && (
        <span
          key={beat}
          data-slot="fleet-overview-beat"
          className={cn(
            "absolute inset-0 scale-[1.45] border-[1.5px] border-foreground opacity-0 transition-[scale,opacity] duration-1000 ease-out motion-reduce:hidden starting:scale-90 starting:opacity-70",
            corners
          )}
        />
      )}
      <div
        className={cn(
          "absolute inset-0 grid place-items-center overflow-hidden p-[9%] text-center transition-[background-color,border-color,color,box-shadow] duration-500 motion-reduce:transition-none",
          corners,
          looks[kind],
          kind === "needs-you" && (r > 14 ? "ring-6" : "ring-4"),
          picked && "outline-2 outline-offset-3 outline-foreground"
        )}
        style={kind === "working" ? { backgroundColor: `color-mix(in oklab, var(--foreground) ${Math.round(palest + warmth * (100 - palest))}%, var(--card))` } : undefined}
      >
        {readable ? (
          <span className="flex w-full flex-col items-center gap-0.5 [&_svg]:size-3 [&_svg]:stroke-[2.5]">
            {icons[kind] && <span className="text-xs leading-3 font-bold">{icons[kind]}</span>}
            <span className={cn("line-clamp-3 w-full font-medium wrap-break-word", r < 30 ? "text-[0.625rem]/3" : r < 38 ? "text-[0.6875rem]/3.25" : "text-xs/4")}>{name}</span>
          </span>
        ) : (
          r >= 7 && (
            <span className="grid place-items-center leading-none font-bold [&_svg]:size-[1em] [&_svg]:stroke-3" style={{ fontSize: Math.min(16, r * 1.1) }}>
              {icons[kind]}
            </span>
          )
        )}
      </div>
    </div>
  )
})

/** A report on its way to the agent that started this one. It goes below all agents, so it never covers a name. */
const Report = React.memo(function Report({ x, y, toX, toY, size }: { x: number; y: number; toX: number; toY: number; size: number }) {
  return (
    <span
      aria-hidden
      data-slot="fleet-overview-report"
      className="pointer-events-none absolute top-0 left-0 rounded-full bg-foreground opacity-0 transition-[translate,opacity] duration-[0.9s,1.1s] ease-[ease-in-out,cubic-bezier(0.9,0,1,1)] motion-reduce:hidden starting:[translate:var(--start)] starting:opacity-100"
      style={{ width: size, height: size, translate: `${toX - size / 2}px ${toY - size / 2}px`, "--start": `${x - size / 2}px ${y - size / 2}px` } as React.CSSProperties}
    />
  )
})

/** Many agents and the helpers they started, in one live picture. A problem deep down is visible from the top. */
export function FleetOverview({
  title = "Agents",
  agents: list,
  onAnswer,
  onRetry,
  onStop,
  onCheck,
  quietLimit = 60,
  formatCost = dollars,
  now: fixedNow,
  className,
  onKeyDown,
  ...props
}: FleetOverviewProps) {
  const now = useNow(fixedNow)
  const [frame, width] = useWidth()
  const baseId = React.useId()
  const [openId, setOpenId] = React.useState<string | null>(null)
  const [asList, setAsList] = React.useState(false)
  const [only, setOnly] = React.useState<FleetKind | null>(null)
  const [allTrouble, setAllTrouble] = React.useState(false)
  const [current, setCurrent] = React.useState<string | null>(null)
  const [said, setSaid] = React.useState("")
  const stage = React.useRef<HTMLDivElement>(null)
  const tree = React.useRef<HTMLDivElement>(null)
  const panel = React.useRef<HTMLDivElement>(null)
  /** Where the keyboard goes once the new view is there. */
  const moveTo = React.useRef<"panel" | "stage" | null>(null)

  const fleet = React.useMemo(() => readFleet(list, { now, quietLimit }), [list, now, quietLimit])
  const { tops, byId, look, counts, cost, silentSince } = fleet
  const open = openId === null ? null : (byId.get(openId) ?? null)
  /** The ring that fills the picture. An agent without helpers is shown among the others. */
  const around = open && (open.helpers.length > 0 ? open : (open.parent ?? open))
  const wide = width >= 720
  const filter = only !== null && counts[only] > 0 ? only : null

  const priciest = Math.max(0, ...list.map((agent) => agent.cost ?? 0))
  const everyone = tops.flatMap(withHelpers)
  // Four sizes, so agents don't grow a little with every cent and push the others around.
  const level = (node: FleetNode) => (priciest > 0 ? Math.ceil(Math.sqrt((node.agent.cost ?? 0) / priciest) * 3) : 0)
  const shape = `${width}|${everyone.map((node) => `${node.agent.id}<${node.parent?.agent.id ?? ""}:${level(node)}`).join("|")}`
  const layout = React.useMemo(
    () =>
      layoutFleet(tops, {
        width: width - 24,
        maxHeight: wide ? 440 : 620,
        labelWidth: wide ? 132 : 104,
        sizeOf: (node) => 8 + level(node) * 1.5 + (node.helpers.length > 0 ? 2 : 0),
      }),
    // Everything the layout depends on is in `shape`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shape]
  )

  const stageWidth = open && wide ? width - PANEL : width
  const stageHeight = around ? (wide ? Math.max(460, Math.min(560, layout.height + 48)) : Math.min(width, 400)) : layout.height + 48
  const target = around && layout.spots.get(around.agent.id)!.ring
  const zoom = target ? Math.min(around!.helpers.length > 0 ? 5.5 : 72 / target.r, (Math.min(stageWidth, stageHeight) - 28) / (target.r * 2)) : 1
  const view = (circle: Circle): Circle =>
    target
      ? { x: (circle.x - target.x) * zoom + stageWidth / 2, y: (circle.y - target.y) * zoom + stageHeight / 2, r: circle.r * zoom }
      : { x: circle.x + 12, y: circle.y + 24, r: circle.r }

  const inView = around ? new Set(withHelpers(around).map((node) => node.agent.id)) : null
  /** What can be opened from here: one level at a time. */
  const reachable = around ? (around.helpers.length > 0 ? around.helpers : [around]) : tops
  const tabStop = reachable.find((node) => node.agent.id === (current ?? openId)) ?? reachable[0]

  const say = (node: FleetNode) => {
    const below = node.troubleBelow.length
    setSaid(`${node.agent.name}: ${kindText[node.kind]}. ${plural(node.size, "helper")}${below > 0 ? `, ${below} to look at` : ""}.`)
  }
  const show = (node: FleetNode, focus: "panel" | "stage" | null) => {
    moveTo.current = focus
    setOpenId(node.agent.id)
    setCurrent(node.helpers[0]?.agent.id ?? node.agent.id)
    say(node)
  }
  const goUp = () => {
    if (!open) return
    moveTo.current = asList ? null : "stage"
    // Going up from a helper that is shown among the others leaves the ring they share.
    const ring = around!
    setCurrent(open === ring ? ring.agent.id : open.agent.id)
    const next = open === ring ? ring.parent : ring
    setOpenId(next?.agent.id ?? null)
    if (next) say(next)
    else setSaid(`All agents. ${plural(tops.length, "agent")} with helpers of their own.`)
  }

  React.useEffect(() => {
    const where = moveTo.current
    moveTo.current = null
    if (where === "panel") panel.current?.querySelector<HTMLElement>("[data-heading]")?.focus({ preventScroll: wide })
    if (where === "stage") stage.current?.querySelector<HTMLElement>("button[tabindex='0']")?.focus({ preventScroll: true })
  }, [openId, wide])

  // The list has its own scrollbar. The page stays where it is.
  React.useEffect(() => {
    const box = tree.current
    const row = box?.querySelector<HTMLElement>("[aria-current]")
    if (!box || !row) return
    const away = row.getBoundingClientRect().top - box.getBoundingClientRect().top
    if (away < 0 || away > box.clientHeight - 40) box.scrollTop += away - box.clientHeight / 3
  }, [openId, asList])

  /** Moves to the closest one in the direction of the arrow. */
  const steer = (event: React.KeyboardEvent) => {
    const direction = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[event.key]
    if (!direction || !tabStop) return
    event.preventDefault()
    const middle = (node: FleetNode) => layout.spots.get(node.agent.id)!.ring
    const from = middle(tabStop)
    let best: FleetNode | null = null
    let bestScore = Infinity
    for (const node of reachable) {
      const to = middle(node)
      const ahead = (to.x - from.x) * direction[0]! + (to.y - from.y) * direction[1]!
      const aside = Math.abs((to.x - from.x) * direction[1]!) + Math.abs((to.y - from.y) * direction[0]!)
      if (node === tabStop || ahead <= 1) continue
      // Something that is mostly to the side is only taken when nothing else is that way.
      const score = ahead + aside * 2 + (aside > ahead * 2 ? 1e6 : 0)
      if (score < bestScore) {
        best = node
        bestScore = score
      }
    }
    if (!best) return
    setCurrent(best.agent.id)
    stage.current?.querySelector<HTMLElement>(`button[data-open="${CSS.escape(best.agent.id)}"]`)?.focus({ preventScroll: true })
  }

  const totalCost = (sum: { total: number; missing: number }, of: number) =>
    sum.missing === 0 ? formatCost(sum.total) : sum.missing >= of ? "Cost not known" : `At least ${formatCost(sum.total)}`

  const describe = (node: FleetNode) => {
    const below = node.troubleBelow.filter((other) => !node.gaps.some((gap) => gap.node === other))
    return [
      node.kind === "doubtful" ? `${node.agent.name}.` : `${node.agent.name}. ${kindText[node.kind]}.`,
      node.kind !== "working" && node.kind !== "done" && explain(node, now),
      node.size > 0 && `${plural(node.size, "helper")}.`,
      ...below.slice(0, 3).map((other) => `${other.agent.name}: ${kindText[other.kind].toLowerCase()}.`),
      below.length > 3 && `${below.length - 3} more to look at.`,
    ]
      .filter(Boolean)
      .join(" ")
  }

  /** The line below a name in the picture. */
  const caption = (node: FleetNode) => {
    if (node.trouble) return kindText[node.kind]
    const [first, ...rest] = node.troubleBelow
    if (!first) return node.kind === "working" ? (node.size > 0 ? plural(node.size, "helper") : "Working") : kindText[node.kind]
    if (rest.length > 0) return `${rest.length + 1} to look at`
    return { "needs-you": "One needs you", failed: "1 failed", doubtful: "1 not checked", unknown: "1 not reporting", working: "", done: "", stopped: "" }[first.kind]
  }

  const ringLook = (node: FleetNode) => {
    const bad = [node, ...node.troubleBelow].filter((other) => other.trouble)
    if (bad.length === 0) return "border-border"
    return bad.every((other) => other.kind === "unknown") ? "border-dashed border-foreground/45" : "border-attention"
  }

  const shownTrouble = allTrouble ? look : look.slice(0, look.length > 5 ? 4 : 5)

  return (
    <section
      aria-label={title}
      data-slot="fleet-overview"
      className={cn("relative rounded-2xl border bg-card text-sm text-card-foreground shadow-xs", className)}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (event.key !== "Escape" || event.defaultPrevented || !open) return
        event.preventDefault()
        goUp()
      }}
      {...props}
    >
      <header className="flex min-h-13 items-center gap-x-3 border-b py-2 pr-2.5 pl-4.5">
        {open ? (
          <nav aria-label="Where you are" className="mr-auto min-w-0">
            <ol className="flex flex-wrap items-center gap-x-1">
              <li>
                <button
                  type="button"
                  onClick={() => {
                    moveTo.current = "stage"
                    setCurrent(pathTo(open)[0]!.agent.id)
                    setOpenId(null)
                    setSaid("All agents.")
                  }}
                  className="-ml-1.5 rounded-md px-1.5 py-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {title}
                </button>
              </li>
              {pathTo(open).map((node) => (
                <li key={node.agent.id} className="flex min-w-0 items-center gap-1">
                  <ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
                  {node === open ? (
                    <span aria-current="true" className="px-1.5 py-1 font-semibold">
                      {node.agent.name}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => show(node, "panel")}
                      className="rounded-md px-1.5 py-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      {node.agent.name}
                    </button>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        ) : (
          <div className="mr-auto min-w-0">
            <div className="font-semibold">{title}</div>
            <div className="text-xs/4.5 text-muted-foreground tabular-nums">
              {plural(everyone.length, "agent")} on {plural(tops.length, "job")}
              {everyone.length > 0 && <>, {totalCost(cost, everyone.length).replace(/^[AC]/, (letter) => letter.toLowerCase())}</>}
            </div>
          </div>
        )}
        <button
          type="button"
          aria-pressed={asList}
          onClick={() => setAsList(!asList)}
          className={cn(small, "text-muted-foreground hover:bg-muted hover:text-foreground")}
        >
          {asList ? <Orbit aria-hidden /> : <List aria-hidden />}
          {asList ? "Show picture" : "Show list"}
        </button>
      </header>
      <p role="status" className="sr-only">
        {said}
      </p>

      {silentSince && (
        <p role="status" className={cn("border-b px-4.5 py-2 text-[0.8125rem]/5", flagged)}>
          Nothing heard from any agent for {formatTime(silentSince, now)}. Maybe the connection is down, not the agents.
        </p>
      )}

      <div ref={frame} className={cn(open && wide && "flex")}>
        {everyone.length === 0 ? (
          <p className="px-4.5 py-10 text-center text-muted-foreground">No agents yet.</p>
        ) : asList ? (
          <div ref={tree} className="relative max-h-[30rem] min-w-0 flex-1 overflow-y-auto [scrollbar-width:thin] px-2.5 py-2 max-md:max-h-96">
            <Tree nodes={tops} now={now} openId={openId} filter={filter} label={title} onOpen={(node) => show(node, "panel")} />
          </div>
        ) : (
          <div
            ref={stage}
            role="group"
            aria-label={around ? `${around.agent.name} and its helpers` : "All agents"}
            aria-describedby={`${baseId}-keys`}
            onKeyDown={steer}
            onClick={(event) => event.target === event.currentTarget && goUp()}
            className={cn("relative min-w-0 overflow-hidden transition-[height] duration-700 ease-[cubic-bezier(0.3,0,0.1,1)] motion-reduce:transition-none", open && wide && "flex-1", open && "cursor-zoom-out")}
            style={{ height: stageHeight }}
          >
            <p id={`${baseId}-keys`} hidden>
              Arrow keys move, Enter opens, Escape goes back. The list has the same agents as text.
            </p>
            {everyone.map((node) => {
              const { id, name } = node.agent
              const ring = view(layout.spots.get(id)!.ring)
              const usable = reachable.includes(node)
              return (
                <button
                  key={id}
                  type="button"
                  data-open={id}
                  data-slot="fleet-overview-ring"
                  inert={!usable}
                  tabIndex={node === tabStop ? 0 : -1}
                  aria-label={describe(node)}
                  title={name}
                  onFocus={() => setCurrent(id)}
                  // A click from the keyboard has no position. Then the keyboard stays in the picture.
                  onClick={(event) => show(node, event.detail === 0 && node.helpers.length > 0 ? "stage" : null)}
                  className={cn(
                    "absolute top-0 left-0 cursor-zoom-in rounded-full transition-[translate,width,height,opacity,scale,background-color,border-color] duration-700 ease-[cubic-bezier(0.3,0,0.1,1)] outline-offset-3 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none",
                    "starting:scale-50 starting:opacity-0",
                    node.helpers.length > 0 && ["border-[1.5px]", node.depth % 2 === 0 ? layer : "bg-card", ringLook(node), usable && "hover:bg-sidebar"],
                    node.helpers.length === 0 && usable && "hover:outline-2 hover:outline-foreground/30",
                    inView && !inView.has(id) && "opacity-0"
                  )}
                  style={{ width: ring.r * 2, height: ring.r * 2, translate: `${ring.x - ring.r}px ${ring.y - ring.r}px` }}
                >
                  {node.depth === 0 && (
                    <span
                      className={cn(
                        "absolute top-full left-1/2 block -translate-x-1/2 pt-1.5 text-center text-xs/4.25 transition-opacity duration-300 motion-reduce:transition-none",
                        wide ? "w-32" : "w-25",
                        open && "opacity-0"
                      )}
                    >
                      <span className="block truncate font-medium">{name}</span>
                      <span className={cn("block truncate tabular-nums", node.trouble || node.troubleBelow.length > 0 ? "text-attention" : "text-muted-foreground")}>
                        {caption(node)}
                      </span>
                    </span>
                  )}
                </button>
              )
            })}
            {everyone.map((node) => {
              const { id } = node.agent
              if (!node.parent || node.kind !== "working" || !node.lastSeen || (inView && !inView.has(id)) || filter) return null
              const from = view(layout.spots.get(id)!.core)
              const to = view(layout.spots.get(node.parent.agent.id)!.core)
              return <Report key={`${id}/${node.lastSeen.getTime()}`} x={from.x} y={from.y} toX={to.x} toY={to.y} size={from.r >= READABLE ? 9 : 5} />
            })}
            {everyone.map((node) => {
              const { id, name } = node.agent
              const core = view(layout.spots.get(id)!.core)
              const from = view(layout.spots.get(node.parent?.agent.id ?? id)!.core)
              const limit = quietLimitOf(node.agent, quietLimit) * 1000
              const quiet = node.lastSeen ? (now.getTime() - node.lastSeen.getTime()) / limit : 1
              return (
                <Dot
                  key={id}
                  id={id}
                  kind={signOf(node)}
                  name={name}
                  x={core.x}
                  y={core.y}
                  r={core.r}
                  fromX={from.x}
                  fromY={from.y}
                  warmth={Math.round((1 - Math.min(1, Math.max(0, quiet))) * 4) / 4}
                  beat={node.lastSeen?.getTime() ?? null}
                  dimmed={filter !== null && node.kind !== filter}
                  hidden={inView !== null && !inView.has(id)}
                  picked={open === node && around !== node}
                  lead={node.helpers.length > 0}
                />
              )
            })}
          </div>
        )}

        {open && (
          <div ref={panel} className={cn("relative", wide ? "w-80 shrink-0 border-l" : "border-t")}>
            <div className={cn(wide && (asList ? "max-h-[30rem] overflow-y-auto [scrollbar-width:thin]" : "absolute inset-0 overflow-y-auto [scrollbar-width:thin]"))}>
              <Details
                key={open.agent.id}
                node={open}
                now={now}
                formatCost={formatCost}
                costOf={totalCost}
                onOpen={(node) => show(node, "panel")}
                onAnswer={onAnswer}
                onRetry={onRetry}
                onStop={onStop}
                onCheck={onCheck}
              />
            </div>
          </div>
        )}
      </div>

      {everyone.length > 0 && (
        <ul aria-label="Show only" className="flex flex-wrap gap-x-1 gap-y-0.5 border-t px-2.5 py-2">
          {kindOrder
            .filter((kind) => counts[kind] > 0)
            .map((kind) => (
              <li key={kind}>
                <button
                  type="button"
                  aria-pressed={filter === kind}
                  onClick={() => setOnly(filter === kind ? null : kind)}
                  className={cn(small, "h-7 gap-2 px-2 font-normal text-muted-foreground tabular-nums hover:bg-muted hover:text-foreground", filter === kind && "bg-muted text-foreground")}
                >
                  <Mark kind={kind} />
                  {counts[kind]} {legendText[kind](counts[kind])}
                </button>
              </li>
            ))}
        </ul>
      )}

      {everyone.length > 0 && (
        <div className="border-t px-4.5 py-3.5 wrap-anywhere">
          {look.length === 0 ? (
            <p className="text-[0.8125rem]/5 text-muted-foreground">Nothing to look at. Every running agent reported in time.</p>
          ) : (
            <ul aria-label="What to look at" className="divide-y">
              {shownTrouble.map((node) => (
                <li key={node.agent.id} className="flex items-center gap-x-4 py-2.5 first:pt-0 last:pb-0">
                  <Mark kind={signOf(node)} className="mt-0.5 self-start" />
                  <div className="-ml-1.5 min-w-0 flex-1">
                    <p>
                      {pathTo(node)
                        .slice(0, -1)
                        .map((above) => (
                          <span key={above.agent.id} className="text-muted-foreground">
                            {above.agent.name}
                            <ChevronRight aria-hidden className="mx-0.5 inline size-3 align-[-0.1em]" />
                          </span>
                        ))}
                      <span className="font-medium">{node.agent.name}</span>
                    </p>
                    <p className={cn("text-[0.8125rem]/5", flagged)}>{explain(node, now)}</p>
                  </div>
                  <button type="button" aria-label={`Open ${node.agent.name}`} onClick={() => show(node, "panel")} className={cn(small, outlined)}>
                    {node.kind === "needs-you" && onAnswer ? "Answer" : "Open"}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {look.length > 5 && (
            <button type="button" aria-expanded={allTrouble} onClick={() => setAllTrouble(!allTrouble)} className={cn(small, "mt-1.5 -ml-2.5 text-muted-foreground hover:bg-muted hover:text-foreground")}>
              {allTrouble ? "Show less" : `Show ${look.length - 4} more`}
            </button>
          )}
        </div>
      )}
    </section>
  )
}

/** The same agents as text. */
function Tree({
  nodes,
  now,
  openId,
  filter,
  label,
  onOpen,
}: {
  nodes: FleetNode[]
  now: Date
  openId: string | null
  filter: FleetKind | null
  label?: string
  onOpen: (node: FleetNode) => void
}) {
  return (
    <ul aria-label={label} className={cn(!label && "ml-4 border-l pl-1.5")}>
      {nodes.map((node) => (
        <li key={node.agent.id}>
          <button
            type="button"
            aria-current={node.agent.id === openId || undefined}
            onClick={() => onOpen(node)}
            className={cn(
              "flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
              node.agent.id === openId && "bg-muted",
              filter !== null && node.kind !== filter && "opacity-45"
            )}
          >
            <Mark kind={signOf(node)} className="mt-0.5" />
            <span className="min-w-0 flex-1 text-[0.8125rem]/5 wrap-anywhere">
              <span className="font-medium">{node.agent.name}</span>
              <span className="sr-only">, {kindText[node.kind]}.</span>{" "}
              <span className={cn(node.trouble ? "text-foreground" : "text-muted-foreground")}>{explain(node, now)}</span>
            </span>
          </button>
          {node.helpers.length > 0 && <Tree nodes={node.helpers} now={now} openId={openId} filter={filter} onOpen={onOpen} />}
        </li>
      ))}
    </ul>
  )
}

function Details({
  node,
  now,
  formatCost,
  costOf,
  onOpen,
  onAnswer,
  onRetry,
  onStop,
  onCheck,
}: Pick<FleetOverviewProps, "onAnswer" | "onRetry" | "onStop" | "onCheck"> & {
  node: FleetNode
  now: Date
  formatCost: (cost: number) => string
  costOf: (cost: { total: number; missing: number }, of: number) => string
  onOpen: (node: FleetNode) => void
}) {
  const { agent, helpers } = node
  const heading = React.useRef<HTMLHeadingElement>(null)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState(false)
  const [stopping, setStopping] = React.useState(false)
  const [text, setText] = React.useState("")

  const run = async (action: () => Result) => {
    setBusy(true)
    setError(false)
    try {
      await action()
      setStopping(false)
      setText("")
      // The button that was pressed is gone now.
      heading.current?.focus({ preventScroll: true })
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  const running = withHelpers(node).filter(isRunning)
  const started = toDate(agent.startedAt)
  const ended = toDate(agent.endedAt)
  const canRetry = onRetry && (node.kind === "failed" || node.kind === "stopped" || node.kind === "unknown") && !(node.settled && node.kind === "failed")
  const canCheck = onCheck && agent.status === "done" && !node.settled
  const others = node.gaps.filter((gap) => gap.node !== node)
  const openGaps = others.filter((gap) => gap.reason !== "unchecked").length

  return (
    <div className="animate-agent-in space-y-4 px-4.5 py-4 wrap-anywhere motion-reduce:animate-none">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Mark kind={signOf(node)} />
          <h3 ref={heading} data-heading tabIndex={-1} className="min-w-0 font-semibold outline-none">
            {agent.name}
          </h3>
          <span className={cn("ml-auto shrink-0 text-xs", node.trouble ? "font-medium text-attention" : "text-muted-foreground")}>{node.kind !== "doubtful" && kindText[node.kind]}</span>
        </div>
        <p className={cn("text-[0.8125rem]/5", node.trouble ? "text-foreground" : "text-muted-foreground")}>{explain(node, now)}</p>
        {node.trouble && node.kind !== "failed" && agent.now && <p className="text-[0.8125rem]/5 text-muted-foreground">Last said: {agent.now}</p>}
        {node.orphan && <p className="text-[0.8125rem]/5 text-muted-foreground">The agent that started it is not in this list.</p>}
      </div>

      {agent.asks && node.kind === "needs-you" && onAnswer && (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (text.trim() && !busy) void run(() => onAnswer(agent.id, text.trim()))
          }}
        >
          {(agent.asks.options?.length ?? 0) > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {agent.asks.options!.map((option) => (
                <button key={option} type="button" disabled={busy} onClick={() => void run(() => onAnswer(agent.id, option))} className={cn(small, outlined)}>
                  {option}
                </button>
              ))}
            </div>
          )}
          <div className="flex gap-1.5">
            <input
              value={text}
              onChange={(event) => setText(event.target.value)}
              aria-label={`Answer ${agent.name}`}
              placeholder="Answer in your own words"
              className="h-8 min-w-0 flex-1 rounded-lg border bg-background px-2.5 text-[0.8125rem] placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring max-md:text-base"
            />
            <button type="submit" disabled={busy || !text.trim()} className={cn(small, "bg-primary text-primary-foreground")}>
              Send
            </button>
          </div>
        </form>
      )}

      {others.length > 0 && (
        <div>
          <p className="text-xs text-muted-foreground">What doesn’t fit with done</p>
          <ul className="mt-1">
            {others.map((gap) => (
              <li key={gap.node.agent.id}>
                <button
                  type="button"
                  onClick={() => onOpen(gap.node)}
                  className="-mx-2 flex w-[calc(100%+1rem)] items-start gap-2 rounded-lg px-2 py-1 text-left text-[0.8125rem]/5 text-foreground [&>svg]:text-attention transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <TriangleAlert aria-hidden className="mt-0.75 size-3.5 shrink-0 stroke-[1.75]" />
                  {explainGap(gap).replace(/^./, (letter) => letter.toUpperCase())}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {(agent.unchecked?.length ?? 0) > 0 && !node.settled && (
        <div className="flex items-start gap-2 text-[0.8125rem]/5 text-foreground [&>svg]:text-attention">
          <CircleHelp aria-hidden className="mt-0.75 size-3.5 shrink-0 stroke-[1.75]" />
          <p><b className="font-semibold text-attention">Not checked:</b> {agent.unchecked!.join("; ")}</p>
        </div>
      )}

      {(canRetry || canCheck || (onStop && running.length > 0)) && (
        <div className="space-y-2">
          {stopping && running.length > 0 ? (
            <>
              <p className="text-[0.8125rem]/5">
                {running.length === 1 ? "What it has so far may be lost." : `This stops ${running.length} agents. What they have so far may be lost.`}
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" autoFocus disabled={busy} onClick={() => void run(() => onStop!(agent.id, running.map((item) => item.agent.id)))} className={cn(small, "bg-primary text-primary-foreground")}>
                  Stop {running.length === 1 ? "it" : `all ${running.length}`}
                </button>
                <button type="button" disabled={busy} onClick={() => setStopping(false)} className={cn(small, "hover:bg-muted")}>
                  Keep going
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {canRetry && (
                <button type="button" disabled={busy} onClick={() => void run(() => onRetry(agent.id))} className={cn(small, "bg-primary text-primary-foreground")}>
                  <RotateCcw aria-hidden />
                  Try again
                </button>
              )}
              {canCheck && (
                <button type="button" disabled={busy} onClick={() => void run(() => onCheck(agent.id))} className={cn(small, outlined)}>
                  <Check aria-hidden />
                  {openGaps > 0 ? "Accept it anyway" : "I checked it"}
                </button>
              )}
              {onStop && running.length > 0 && (
                <button type="button" disabled={busy} onClick={() => setStopping(true)} className={cn(small, outlined)}>
                  <Square aria-hidden />
                  {running.length === 1 ? "Stop" : `Stop all ${running.length}`}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className={cn("text-[0.8125rem]/5", flagged)}>
          That did not go through. Try again.
        </p>
      )}

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[0.8125rem]/5 tabular-nums [&_dt]:text-muted-foreground">
        <dt>Cost</dt>
        <dd>{agent.cost === undefined ? "Not known" : formatCost(agent.cost)}</dd>
        {node.size > 0 && (
          <>
            <dt>With helpers</dt>
            <dd>
              {costOf(node.cost, node.size + 1)}
              {node.cost.missing > 0 && node.cost.missing <= node.size && <span className="text-muted-foreground">, {plural(node.cost.missing, "agent")} did not say</span>}
            </dd>
          </>
        )}
        {started && (
          <>
            <dt>{isRunning(node) ? "Running for" : "Ran for"}</dt>
            <dd>{isRunning(node) ? formatTime(started, now) : ended ? formatTime(started, ended) : "Not known"}</dd>
          </>
        )}
        {isRunning(node) && (
          <>
            <dt>Last heard</dt>
            <dd>{node.lastSeen ? `${formatTime(node.lastSeen, now)} ago` : "Never"}</dd>
          </>
        )}
      </dl>

      {helpers.length > 0 && (
        <div>
          <p className="text-xs text-muted-foreground">Helpers</p>
          <ul aria-label={`Helpers of ${agent.name}`} className="mt-1">
            {helpers.map((helper) => (
              <li key={helper.agent.id}>
                <button
                  type="button"
                  onClick={() => onOpen(helper)}
                  className="-mx-2 flex w-[calc(100%+1rem)] items-start gap-2.5 rounded-lg px-2 py-1.5 text-left text-[0.8125rem]/5 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <Mark kind={signOf(helper)} className="mt-0.5" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{helper.agent.name}</span>
                    <span className="sr-only">{kindText[helper.kind]}. </span>
                    <span className={cn("line-clamp-2", helper.trouble ? "text-attention" : "text-muted-foreground")}>{explain(helper, now)}</span>
                    {!helper.trouble && helper.troubleBelow.length > 0 && <span className="block text-attention">{helper.troubleBelow.length} to look at below it</span>}
                  </span>
                  <span className="shrink-0 text-muted-foreground tabular-nums">{costOf(helper.cost, helper.size + 1).replace("At least ", "≥ ").replace("Cost not known", "?")}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
