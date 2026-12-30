"use client"

import * as React from "react"
import { ArrowRight, ChevronDown, ChevronUp, LoaderCircle, Moon, UserRoundX, X } from "lucide-react"

import {
  applyMoves,
  compareOrg,
  findAnswerer,
  NOBODY,
  readOrg,
  toDate,
  type AgentPlace,
  type OrgAgent,
  type OrgEffect,
  type OrgLoad,
  type OrgMove,
  type OrgPerson,
  type OrgProblem,
  type PersonPlace,
} from "@/registry/default/lib/agent-org"
import { coverLine, fitsTree, layoutOrg, readingOrder, TILE, type OrgBranch } from "@/registry/default/lib/agent-org-layout"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export type AgentOrgChartProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  title?: string
  people: OrgPerson[]
  agents: OrgAgent[]
  /** The id of the person who is looking. Questions for them turn blue. */
  me?: string
  /**
   * Gives agents to someone else. Update `agents` first, then let the promise resolve.
   * If it rejects, the plan stays on the chart. Leave it out for a chart that is only for looking.
   */
  onHandOver?: (moves: OrgMove[]) => void | Promise<unknown>
  /** When you last heard from the server. If that is too long ago, the chart says that it may be out of date. */
  updatedAt?: string | Date
  /** Seconds without news before the chart says so. */
  newsLimit?: number
  /** For dates, such as "Europe/Berlin". Left out: the time zone of the browser. */
  timeZone?: string
  /** A fixed time. Left out: the current time. */
  now?: Date
}

type Item = { type: "agent" | "person"; id: string }
type Drag = { id: string; x: number; y: number; over: string | null }

const small =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color,opacity] active:scale-97 focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none [&_svg]:size-3.5 [&_svg]:stroke-[1.75]"
const outlined = cn(small, "border bg-background shadow-xs hover:bg-muted")

const glide = "duration-500 ease-[cubic-bezier(0.3,0.8,0.3,1)] motion-reduce:transition-none"

const count = (amount: number, word: string) => `${amount} ${word}${amount === 1 ? "" : "s"}`
const firstName = (person: OrgPerson) => person.name.split(" ")[0]!
const initials = (name: string) => {
  const words = name.split(/\s+/).filter(Boolean)
  return `${words[0]?.[0] ?? ""}${words.length > 1 ? words.at(-1)![0] : ""}`.toUpperCase()
}
const list = (names: string[]) => new Intl.ListFormat("en").format(names)
const named = (agents: OrgAgent[]) => (agents.length > 3 ? count(agents.length, "agent") : list(agents.map((agent) => agent.name)))

function formatAge(since: Date, now: Date) {
  const minutes = Math.floor((now.getTime() - since.getTime()) / 60_000)
  if (minutes < 1) return "less than a minute"
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  return hours < 24 ? `${hours} hr` : count(Math.floor(hours / 24), "day")
}

/** A clock for "asked 12 min ago", unless a fixed time is given. */
function useNow(fixed?: Date) {
  const [now, setNow] = React.useState(() => new Date())
  const ticking = fixed === undefined
  React.useEffect(() => {
    if (!ticking) return
    const timer = setInterval(() => setNow(new Date()), 10_000)
    return () => clearInterval(timer)
  }, [ticking])
  return fixed ?? now
}

function useWidth() {
  const ref = React.useRef<HTMLDivElement>(null)
  const [width, setWidth] = React.useState(960)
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

/** Moves everything from its old place to its new one. A CSS transition would stop when the order in the page changes. */
function useGlide(root: React.RefObject<HTMLElement | null>, places: Map<string, { x: number; y: number }>, width: number) {
  const before = React.useRef({ places, width })
  React.useLayoutEffect(() => {
    const old = before.current
    before.current = { places, width }
    if (old.places === places || old.width !== width) return
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return
    root.current?.querySelectorAll<HTMLElement>("[data-place]").forEach((element) => {
      const from = old.places.get(element.dataset.place!)
      const to = places.get(element.dataset.place!)
      if (!from || !to || (from.x === to.x && from.y === to.y)) return
      element.animate?.([{ translate: `${from.x}px ${from.y}px` }, { translate: `${to.x}px ${to.y}px` }], {
        duration: 500,
        easing: "cubic-bezier(0.3, 0.8, 0.3, 1)",
      })
    })
  }, [root, places, width])
}

/** What an agent does, as a small square. A light runs around it while it works. */
function Tile({ place, live, mine, open, index }: { place: AgentPlace; live: boolean; mine: boolean; open: boolean; index: number }) {
  const { agent, owner, answers } = place
  const asks = (agent.questions?.length ?? 0) > 0
  const busy = !asks && !agent.stopped && agent.now !== undefined
  const loose = !owner || agent.accepted === false
  return (
    <span
      aria-hidden
      className={cn(
        "relative grid size-5.5 shrink-0 place-items-center rounded-[6px] border bg-card text-xs font-bold transition-colors duration-300 motion-reduce:transition-none",
        agent.stopped && "bg-muted",
        loose && "border-dashed border-attention/70",
        asks && "border-transparent bg-foreground text-background",
        asks && (mine || !answers) && "bg-attention text-attention-foreground"
      )}
    >
      {asks ? (
        "?"
      ) : agent.stopped ? (
        <span className="h-0.5 w-2 rounded-full bg-muted-foreground" />
      ) : (
        <span className={cn("rounded-[2px] transition-[width,height,background-color] duration-300", busy ? "size-2 bg-foreground" : "size-1 bg-muted-foreground/50")} />
      )}
      {busy && live && (
        <svg className="absolute -inset-px size-5.5 overflow-visible motion-reduce:hidden" fill="none">
          <rect
            x="0.5"
            y="0.5"
            width="21"
            height="21"
            rx="5.5"
            pathLength={40}
            strokeDasharray="11 29"
            strokeLinecap="round"
            strokeWidth={open ? 1.5 : 1.75}
            className="animate-agent-fork stroke-foreground"
            // Each agent has its own pace, so they never move as one.
            style={{ animationDuration: `${2 + ((index * 7) % 5) * 0.3}s`, animationDelay: `${-((index * 13) % 10) / 4}s`, animationDirection: "reverse" }}
          />
        </svg>
      )}
    </span>
  )
}

/** The ring fills up with what reaches this person in a day. */
function Avatar({ place, me, moved }: { place: PersonPlace; me: boolean; moved: boolean }) {
  const { person, away, load, questions, answers } = place
  const part = person.canCheck ? Math.min(100, (load.checks / person.canCheck) * 100) : person.canCheck === 0 && load.checks > 0 ? 100 : 0
  return (
    <span aria-hidden className="relative grid size-10 shrink-0 place-items-center">
      <svg viewBox="0 0 40 40" fill="none" className="absolute inset-0 -rotate-90">
        <circle cx="20" cy="20" r="18.5" strokeWidth="2" strokeDasharray={away ? "2.5 4" : undefined} className={cn(away && !answers ? "stroke-attention" : away ? "stroke-muted-foreground/50" : "stroke-border")} />
        {!away && part > 0 && (
          <circle
            cx="20"
            cy="20"
            r="18.5"
            strokeWidth="2.5"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${part} 101`}
            className={cn("transition-[stroke-dasharray,stroke]", glide, load.over ? "stroke-attention" : "stroke-foreground/75")}
          />
        )}
      </svg>
      <span
        className={cn(
          "grid size-8 place-items-center rounded-full bg-muted text-[0.6875rem] font-semibold transition-[background-color,color] duration-300 motion-reduce:transition-none",
          away && "text-muted-foreground",
          (me || moved) && "bg-primary text-primary-foreground"
        )}
      >
        {initials(person.name)}
      </span>
      {away && (
        <span className="absolute -right-0.5 -bottom-0.5 grid size-4 place-items-center rounded-full bg-card">
          <Moon className={cn("size-3 fill-current stroke-[1.75]", answers ? "text-muted-foreground" : "text-attention")} />
        </span>
      )}
      {questions > 0 && (
        <span
          key={questions}
          className={cn(
            "absolute -top-1 -right-1.5 grid h-4.5 min-w-4.5 animate-agent-in place-items-center rounded-full px-1 text-[0.6875rem] leading-none font-bold tabular-nums ring-2 ring-card motion-reduce:animate-none",
            me ? "bg-attention text-attention-foreground" : "bg-foreground text-background"
          )}
        >
          {questions}
        </span>
      )}
    </span>
  )
}

const checksOf = (load: OrgLoad) => `${load.checks}${load.unknown.length > 0 ? "+" : ""}`

/** One line below the name. */
function personText({ person, away, answers, load }: PersonPlace, before?: OrgLoad, narrow = false): { text: string; alert: boolean } {
  if (away) return answers ? { text: `${narrow ? "" : "Away, "}${firstName(answers)} covers`, alert: false } : { text: "Away, no cover", alert: true }
  const changed = before !== undefined && before.checks !== load.checks
  const now = changed ? `${before.checks} → ${checksOf(load)}` : checksOf(load)
  return { text: person.canCheck === undefined ? `${now} checks` : `${now} of ${person.canCheck}${changed || narrow ? "" : " checks"}`, alert: load.over }
}

function agentText({ agent, answers }: AgentPlace, me?: string): { text: string; alert: boolean; busy: boolean } {
  if (agent.questions?.length) {
    return answers
      ? { text: answers.id === me ? "Asks you" : `Asks ${firstName(answers)}`, alert: answers.id === me, busy: false }
      : { text: "No one to ask", alert: true, busy: false }
  }
  if (agent.stopped) return { text: "Stopped", alert: false, busy: false }
  return agent.now === undefined ? { text: "No work", alert: false, busy: false } : { text: agent.now, alert: false, busy: true }
}

const waiting = (questions: number) => (questions === 0 ? "" : ` ${count(questions, "question")} ${questions === 1 ? "waits" : "wait"} with no one to answer.`)

function explainProblem(problem: OrgProblem) {
  switch (problem.type) {
    case "nobody": {
      const { agents, left, questions } = problem
      const gone = left.length === 0 ? "" : left.length === agents.length ? " The person who did is no longer listed." : ` For ${named(left)}, the person who did is no longer listed.`
      return `Nobody answers for ${named(agents)}.${gone}${waiting(questions)}`
    }
    case "away":
      return `Away, and nobody covers for ${count(problem.agents.length, "agent")}.${waiting(problem.questions)}`
    case "over": {
      const { load, person } = problem
      return `Gets ${checksOf(load)} results to check a day and can check ${person.canCheck}. About ${load.checks - person.canCheck!} a day go unchecked.`
    }
    case "unconfirmed":
      return `Has not said yes to ${named(problem.agents)}.`
  }
}

function explainEffect(effect: OrgEffect): { text: string; alert: boolean } {
  switch (effect.type) {
    case "load": {
      const { person, before, after } = effect
      const start = `${person.name} gets ${checksOf(after)} results to check a day instead of ${checksOf(before)}`
      if (person.canCheck === undefined) return { text: `${start}. Nobody said how many they can check.`, alert: false }
      if (after.over) return { text: `${start}. They can check ${person.canCheck}, so that is ${before.over && after.checks < before.checks ? "still " : ""}too many.`, alert: true }
      return { text: `${start}, and can check ${person.canCheck}.`, alert: false }
    }
    case "answered":
      return {
        text: `${effect.person.name} would answer for ${named(effect.agents)}. Nobody does now.${effect.questions > 0 ? ` ${count(effect.questions, "waiting question")} would reach them.` : ""}`,
        alert: false,
      }
    case "unanswered":
      return { text: `${effect.person.name} is away and nobody covers, so nobody would answer for ${named(effect.agents)}.`, alert: true }
    case "redirected":
      return { text: `${count(effect.questions, "waiting question")} would go to ${effect.person.name}.`, alert: false }
    case "unknown":
      return { text: `Not known: how much there is to check from ${named(effect.agents)}.`, alert: true }
    case "changed":
      return { text: `${effect.agent.name} was given to ${effect.owner?.name ?? "nobody"} while you planned this.`, alert: true }
  }
}

/** Who answers for which agent, what each agent does now, and where nobody can answer. */
export function AgentOrgChart({
  title = "Who answers for which agent",
  people,
  agents,
  me,
  onHandOver,
  updatedAt,
  newsLimit = 60,
  timeZone,
  now: fixedNow,
  className,
  onKeyDown,
  ...props
}: AgentOrgChartProps) {
  const now = useNow(fixedNow)
  const [ref, width] = useWidth()
  const panel = React.useRef<HTMLDivElement>(null)
  const panelId = React.useId()
  const [picked, setPicked] = React.useState<Item | null>(null)
  /** Agents that are about to be handed over, while the person still has to say to whom. */
  const [handing, setHanding] = React.useState<string[] | null>(null)
  const [planned, setPlanned] = React.useState<OrgMove[]>([])
  const [status, setStatus] = React.useState<"idle" | "saving" | "failed">("idle")
  const [focused, setFocused] = React.useState<string | null>(null)
  const [drag, setDrag] = React.useState<Drag | null>(null)
  const pressed = React.useRef<{ id: string; x: number; y: number } | null>(null)
  const justDragged = React.useRef(false)
  /** Branches the person opened or closed, the last one first. */
  const [touched, setTouched] = React.useState<{ id: string; open: boolean }[]>([])
  const [entering, setEntering] = React.useState(true)
  React.useEffect(() => {
    const timer = setTimeout(() => setEntering(false), 1200)
    return () => clearTimeout(timer)
  }, [])

  const heard = toDate(updatedAt)
  const live = !heard || (now.getTime() - heard.getTime()) / 1000 <= newsLimit

  // Agents and people can disappear while a move is planned.
  const moves = planned.filter(({ agentId, to }) => people.some((person) => person.id === to) && agents.some((agent) => agent.id === agentId && agent.ownerId !== to))
  const org = readOrg(people, agents, now)
  const after = moves.length > 0 ? readOrg(people, applyMoves(agents, moves), now) : org
  const dragged = drag?.over ? [...moves.filter((move) => move.agentId !== drag.id), { agentId: drag.id, to: drag.over }] : null
  // While an agent hangs over a person, the numbers already show what dropping it would do.
  const shown = dragged ? readOrg(people, applyMoves(agents, dragged), now) : after
  const movedIds = new Set(moves.map((move) => move.agentId))

  const alone = [...after.agents.values()].filter((place) => !place.owner).map((place) => place.agent.id)
  const branches: OrgBranch[] = [
    ...people.map((person) => ({ id: person.id, parent: person.managerId, agents: after.people.get(person.id)!.agents.map((agent) => agent.id) })),
    ...(alone.length > 0 ? [{ id: NOBODY, agents: alone }] : []),
  ]
  // Fixed from the start. Otherwise the chart would rearrange itself while you read it.
  const [first] = React.useState(() => {
    const urgent = org.problems.map((problem) => (problem.type === "nobody" ? NOBODY : problem.person.id))
    const bySize = [...branches].sort((a, b) => b.agents.length - a.agents.length).map((branch) => branch.id)
    return { urgent: [...new Set(urgent)], all: [...new Set([...urgent, ...bySize])] }
  })
  const tree = fitsTree(branches, width)
  const untouched = (id: string) => !touched.some((entry) => entry.id === id)
  const start = tree ? [...first.all, ...branches.map((branch) => branch.id)] : first.urgent
  const wanted = [...touched.filter((entry) => entry.open).map((entry) => entry.id), ...start.filter(untouched)]

  const layoutKey = JSON.stringify([branches, wanted])
  const layout = React.useMemo(() => {
    const [keyBranches, keyWanted] = JSON.parse(layoutKey) as [OrgBranch[], string[]]
    return layoutOrg(keyBranches, width, keyWanted)
  }, [layoutKey, width])
  const places = React.useMemo(
    () =>
      new Map([
        ...[...layout.people].map(([id, box]) => [`person/${id}`, box] as const),
        ...[...layout.agents].map(([id, box]) => [`agent/${id}`, box] as const),
        ...[...layout.folds].map(([id, box]) => [`fold/${id}`, box] as const),
      ]),
    [layout]
  )
  useGlide(ref, places, width)

  const setOpen = (id: string, open: boolean) => setTouched((all) => [{ id, open }, ...all.filter((entry) => entry.id !== id)])
  const ordered = readingOrder(branches)
  const items = ordered.flatMap((node) => [
    { type: "person" as const, id: node.id, branch: node.id, level: node.depth + 1 },
    ...node.agents.map((id) => ({ type: "agent" as const, id, branch: node.id, level: node.depth + 2 })),
  ])
  const keyOf = (item: Item) => `${item.type}/${item.id}`
  const tabStop = items.some((item) => keyOf(item) === focused) ? focused : items[0] && keyOf(items[0])

  const pickedAgent = picked?.type === "agent" ? after.agents.get(picked.id) : undefined
  const pickedPerson = picked?.type === "person" ? after.people.get(picked.id) : undefined
  const pickedNobody = picked?.type === "person" && picked.id === NOBODY && alone.length > 0
  const toHand = handing?.filter((id) => org.agents.has(id)) ?? []

  const focusPanel = () => requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }))
  const pick = (item: Item | null) => {
    if (status === "saving") return
    setPicked((current) => (current && item && keyOf(current) === keyOf(item) ? null : item))
    setHanding(null)
  }
  const startHanding = (ids: string[]) => {
    setHanding(ids)
    focusPanel()
  }
  const plan = (ids: string[], to: string) => {
    setPlanned((all) => [
      ...all.filter((move) => !ids.includes(move.agentId)),
      ...ids.flatMap((id) => {
        const from = org.agents.get(id)?.agent.ownerId
        return from === to ? [] : [{ agentId: id, from, to }]
      }),
    ])
    setStatus("idle")
    setPicked(null)
    setHanding(null)
    setOpen(to, true)
  }
  const cancel = () => {
    setPlanned([])
    setStatus("idle")
    focusPanel()
  }
  const confirm = async () => {
    setStatus("saving")
    focusPanel()
    try {
      await onHandOver?.(moves)
      setPlanned([])
      setStatus("idle")
    } catch {
      setStatus("failed")
    }
  }

  const goTo = (item: Item | undefined) => {
    if (!item) return
    setFocused(keyOf(item))
    const element = [...(ref.current?.querySelectorAll<HTMLElement>("[role=treeitem]") ?? [])].find((entry) => entry.dataset.place === keyOf(item))
    element?.focus()
  }
  const onTreeKey = (event: React.KeyboardEvent) => {
    const index = items.findIndex((item) => keyOf(item) === tabStop)
    const item = items[index]
    if (!item || event.metaKey || event.ctrlKey || event.altKey) return
    const parent = ordered.find((node) => node.id === item.branch)?.parent
    const keys: Record<string, () => void> = {
      ArrowDown: () => goTo(items[index + 1]),
      ArrowUp: () => goTo(items[index - 1]),
      Home: () => goTo(items[0]),
      End: () => goTo(items.at(-1)),
      ArrowRight: () => {
        if (item.type === "agent") return
        if (layout.folds.has(item.id) && !layout.open.has(item.id)) setOpen(item.id, true)
        else if (items[index + 1]?.level === item.level + 1) goTo(items[index + 1])
      },
      ArrowLeft: () => {
        if (item.type === "agent") goTo({ type: "person", id: item.branch })
        else if (layout.open.has(item.id)) setOpen(item.id, false)
        else if (parent !== undefined) goTo(items.find((entry) => entry.type === "person" && entry.id === parent))
      },
      Enter: () => pick(item),
      " ": () => pick(item),
    }
    const run = keys[event.key]
    if (!run) return
    event.preventDefault()
    run()
  }

  // Dragging is a shortcut for the mouse. The panel does the same for keyboard and touch.
  const canDrag = onHandOver !== undefined && status !== "saving"
  const pointIn = (event: React.PointerEvent) => {
    const box = ref.current!.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }
  const dragHandlers = canDrag && {
    onPointerMove: (event: React.PointerEvent) => {
      const from = pressed.current
      if (!from) return
      // The button was let go outside the chart.
      if (event.buttons === 0) return void (pressed.current = null)
      const at = pointIn(event)
      if (!drag && Math.hypot(at.x - from.x, at.y - from.y) < 6) return
      if (!drag) ref.current?.setPointerCapture?.(event.pointerId)
      const over = [...layout.areas].find(([id, area]) => id !== NOBODY && at.x >= area.x && at.x < area.x + area.width && at.y >= area.y && at.y < area.y + area.height)
      setDrag({ id: from.id, x: at.x - from.x, y: at.y - from.y, over: over && after.agents.get(from.id)?.owner?.id !== over[0] ? over[0] : null })
    },
    onPointerUp: () => {
      pressed.current = null
      if (!drag) return
      justDragged.current = true
      setTimeout(() => (justDragged.current = false))
      if (drag.over) plan([drag.id], drag.over)
      setDrag(null)
    },
    onPointerCancel: () => {
      pressed.current = null
      setDrag(null)
    },
  }

  const until = (person: OrgPerson) => {
    const date = toDate(person.away?.until)
    return date ? ` until ${new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone }).format(date)}` : ""
  }
  const name = (person: OrgPerson) => (person.id === me ? `${person.name} (you)` : person.name)

  const agentLabel = (place: AgentPlace) => {
    const { agent, owner } = place
    const asked = agent.questions?.length ?? 0
    return [
      `${agent.name}, agent`,
      agentText(place, me).text,
      asked > 0 && count(asked, "question"),
      owner ? `${movedIds.has(agent.id) ? "would go to" : "belongs to"} ${owner.name}` : "nobody is responsible",
      agent.accepted === false && !movedIds.has(agent.id) && "not confirmed yet",
    ]
      .filter(Boolean)
      .join(", ")
  }

  const agentNode = (id: string, index: number) => {
    const place = shown.agents.get(id)!
    const box = layout.agents.get(id)!
    const isOpen = box.width > TILE
    const isDragged = drag?.id === id
    const key = `agent/${id}`
    const target = isDragged && drag.over ? shown.people.get(drag.over) : undefined
    // It covers the person it hangs over, so it carries their new numbers along.
    const { text, alert, busy } = target ? { ...personText(target, org.people.get(drag!.over!)?.load), busy: false } : agentText(place, me)
    const active = picked?.type === "agent" && picked.id === id
    return {
      key,
      className: cn("rounded-lg", isOpen && "flex items-center gap-2 pr-1 pl-0", isDragged && "pointer-events-none z-20", canDrag && "touch-pan-y"),
      style: { width: box.width, height: box.height, translate: `${box.x + (isDragged ? drag.x : 0)}px ${box.y + (isDragged ? drag.y : 0)}px` },
      label: agentLabel(place),
      active,
      moved: movedIds.has(id),
      onPointerDown: (event: React.PointerEvent) => {
        if (canDrag && event.button === 0 && event.pointerType === "mouse") pressed.current = { id, ...pointIn(event) }
      },
      content: (
        <>
          <span
            className={cn(
              "absolute rounded-lg transition-[background-color,box-shadow] duration-200 group-hover/node:bg-muted motion-reduce:transition-none",
              isOpen ? "-inset-x-1 inset-y-0" : "-inset-[3px]",
              active && "bg-muted inset-ring-1 inset-ring-foreground",
              movedIds.has(id) && !active && "inset-ring-1 inset-ring-foreground/40",
              isDragged && "bg-card shadow-lift"
            )}
          />
          <Tile place={place} live={live} mine={me !== undefined && place.answers?.id === me} open={isOpen} index={index} />
          {isOpen && (
            <span className="relative min-w-0 flex-1">
              <span className="block truncate text-[0.8125rem]/4.5 font-medium">{place.agent.name}</span>
              <span className={cn("block truncate text-xs/4", alert ? "font-medium text-attention" : "text-muted-foreground")}>
                <span key={text} className={cn("block animate-agent-word truncate motion-reduce:animate-none", busy && live && "text-muted-foreground")}>
                  {text}
                </span>
              </span>
            </span>
          )}
        </>
      ),
    }
  }

  const personNode = (id: string) => {
    const box = layout.people.get(id)!
    const place = shown.people.get(id)
    const active = picked?.type === "person" && picked.id === id
    const before = org.people.get(id)?.load
    const { text, alert } = place ? personText(place, before, tree && box.width < 130) : { text: "Nobody responsible", alert: true }
    const shownName = place ? place.person.name : "No one"
    const isTarget = drag?.over === id
    return {
      key: `person/${id}`,
      className: cn("rounded-xl", tree ? "flex flex-col items-center gap-1 text-center" : "flex items-center gap-2.5"),
      style: { width: box.width, height: box.height, translate: `${box.x}px ${box.y}px` },
      label: place
        ? [
            name(place.person),
            place.person.role,
            personText(place, before).text,
            place.load.over && "more than they can check",
            count(place.agents.length, "agent"),
            place.questions > 0 && `${count(place.questions, "question")} waiting`,
          ]
            .filter(Boolean)
            .join(", ")
        : `Nobody responsible, ${count(alone.length, "agent")}`,
      active,
      moved: false,
      onPointerDown: undefined,
      content: (
        <>
          <span className={cn("rounded-full outline-offset-2", active && "outline-2 outline-foreground")}>
            {place ? (
              <Avatar place={place} me={id === me} moved={isTarget} />
            ) : (
              <span aria-hidden className="grid size-10 place-items-center rounded-full border-2 border-dashed border-attention/70 text-attention">
                <UserRoundX className="size-4 stroke-[1.75]" />
              </span>
            )}
          </span>
          <span className={cn("block min-w-0", tree ? "w-full" : "flex-1")}>
            <span className="block truncate text-[0.8125rem]/4.5 font-semibold">{shownName}</span>
            <span className={cn("block truncate text-xs/4 tabular-nums", alert ? "font-medium text-attention" : "text-muted-foreground")}>{text}</span>
          </span>
        </>
      ),
    }
  }

  const line = (key: string, d: string, look: string, extra?: React.SVGProps<SVGPathElement>) => (
    // Browsers that can't animate `d` in CSS use the attribute and jump.
    <path key={key} d={d} style={{ d: `path("${d}")` } as React.CSSProperties} strokeWidth={1.5} className={cn("transition-[d,stroke,opacity]", glide, look)} {...extra} />
  )
  const dots = (key: string, d: string, alert: boolean) => (
    <path
      key={`${key}/dots`}
      d={d}
      strokeWidth={5}
      strokeLinecap="round"
      strokeDasharray="0 40"
      data-slot="agent-org-chart-question"
      className={cn(live && "animate-agent-fork motion-reduce:animate-none", alert ? "stroke-attention" : "stroke-foreground")}
      style={{ animationDuration: "1.8s" }}
    />
  )
  const covers = [...shown.people.values()].flatMap(({ person, away, answers, agents: own }) => {
    if (!away || !answers) return []
    const d = coverLine(layout, person.id, answers.id)
    return d ? [{ id: person.id, d, asks: own.some((agent) => agent.questions?.length), mine: answers.id === me }] : []
  })

  const waitingAgents = [...org.agents.values()].filter((place) => !place.answers).length
  const facts = moves.length > 0 ? compareOrg(org, after, moves).map(explainEffect) : []
  const anyOpen = layout.open.size > 0

  const candidates = (ids: string[]) =>
    people
      .filter((person) => !ids.every((id) => after.agents.get(id)?.owner?.id === person.id))
      .map((person) => {
        const would = readOrg(people, applyMoves(agents, [...moves.filter((move) => !ids.includes(move.agentId)), ...ids.map((agentId) => ({ agentId, to: person.id }))]), now)
        const place = would.people.get(person.id)!
        const free = person.canCheck === undefined ? 0 : person.canCheck - place.load.checks
        return { place, free, rank: place.away ? (place.answers ? 2 : 3) : place.load.over ? 1 : 0 }
      })
      .sort((a, b) => a.rank - b.rank || b.free - a.free)

  const personPicker = (ids: string[]) => (
    <>
      <div className="font-semibold">Who should answer for {named(ids.map((id) => org.agents.get(id)!.agent))}?</div>
      <ul aria-label="People" className="mt-2 grid gap-x-3 gap-y-0.5 sm:grid-cols-2 lg:grid-cols-3">
        {candidates(ids).map(({ place }) => {
          const { person, away, answers, load } = place
          const part = person.canCheck ? Math.min(100, (load.checks / person.canCheck) * 100) : 0
          return (
            <li key={person.id}>
              <button
                type="button"
                onClick={() => {
                  plan(ids, person.id)
                  focusPanel()
                }}
                className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="min-w-0 flex-1 text-[0.8125rem]/5">
                  <span className="block truncate font-medium">{name(person)}</span>
                  {away ? (
                    <span className={cn("block", answers ? "text-muted-foreground" : "text-attention")}>
                      Away{until(person)}, {answers ? `${firstName(answers)} covers` : "nobody covers"}
                    </span>
                  ) : (
                    <span className={cn("block tabular-nums", load.over ? "text-attention" : "text-muted-foreground")}>
                      {person.canCheck === undefined ? `Would get ${checksOf(load)} checks a day` : `Would get ${checksOf(load)} of ${person.canCheck} checks`}
                    </span>
                  )}
                </span>
                {!away && person.canCheck !== undefined && (
                  <span aria-hidden className="h-1.5 w-14 shrink-0 overflow-hidden rounded-full bg-border">
                    <span className={cn("block h-full rounded-full", load.over ? "bg-attention" : "bg-foreground/75")} style={{ width: `${part}%` }} />
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </>
  )

  const agentChips = (own: OrgAgent[]) => (
    <ul aria-label="Their agents" className="mt-2 flex flex-wrap gap-1.5">
      {[...own]
        .sort((a, b) => (b.checks ?? Infinity) - (a.checks ?? Infinity) || 0)
        .map((agent) => (
          <li key={agent.id}>
            <button type="button" onClick={() => (pick({ type: "agent", id: agent.id }), focusPanel())} className={cn(outlined, "h-7 rounded-md px-2 font-normal")}>
              {agent.name}
              <span className={cn("tabular-nums", agent.checks === undefined ? "text-attention" : "text-muted-foreground")}>{agent.checks ?? "not known"}</span>
            </button>
          </li>
        ))}
    </ul>
  )

  const agentDetails = (place: AgentPlace) => {
    const { agent, owner, answers } = place
    const cover = owner && isCovered(owner) ? findAnswerer(owner, new Map(people.map((person) => [person.id, person])), now) : null
    return (
      <>
        <div className="font-semibold wrap-anywhere">{agent.name}</div>
        <div className="space-y-0.5 text-[0.8125rem]/5 text-muted-foreground">
          <p>{agent.stopped ? "Stopped." : agent.now === undefined ? "No work right now." : `${agent.now}.`}</p>
          <p className={cn(!answers && flagged)}>
            {!owner
              ? agent.ownerId === undefined
                ? "Nobody is responsible for it."
                : "The person responsible for it is no longer listed."
              : cover
                ? `${name(owner)} is responsible. While they are away${until(owner)}, ${name(cover)} answers.`
                : answers
                  ? `${name(owner)} is responsible.`
                  : `${name(owner)} is responsible, but away${until(owner)}, and nobody covers.`}
          </p>
          {agent.accepted === false && owner && !movedIds.has(agent.id) && <p className="text-foreground"><span className="font-medium text-attention">Not confirmed:</span> {owner.name} has not said yes yet.</p>}
          <p className={cn(agent.checks === undefined && flagged)}>
            {agent.checks === undefined ? "Not known: how much of its work has to be checked." : `${count(agent.checks, "result")} to check a day.`}
          </p>
        </div>
        {(agent.questions?.length ?? 0) > 0 && (
          <ul aria-label="Questions" className="mt-2 space-y-1.5">
            {agent.questions!.map((question) => {
              const asked = toDate(question.askedAt)
              return (
                <li key={question.id} className="border-l-2 border-foreground/20 pl-3 text-[0.8125rem]/5">
                  <span className="wrap-anywhere">{question.text}</span>
                  <span className={cn("block", answers && answers.id !== me ? "text-muted-foreground" : flagged)}>
                    {answers ? `Waits for ${answers.id === me ? "you" : answers.name}` : "Nobody can answer"}
                    {asked ? `, asked ${formatAge(asked, now)} ago` : ". It is not known since when"}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </>
    )
  }
  const isCovered = (person: OrgPerson) => Boolean(after.people.get(person.id)?.away && after.people.get(person.id)?.answers)

  const personDetails = (place: PersonPlace) => {
    const { person, away, answers, covers: covered, agents: own, load } = place
    return (
      <>
        <div className="font-semibold wrap-anywhere">
          {name(person)} {person.role && <span className="font-normal text-muted-foreground">{person.role}</span>}
        </div>
        <div className="space-y-0.5 text-[0.8125rem]/5 text-muted-foreground">
          {away && (
            <p className={cn(!answers && flagged)}>
              Away{until(person)}. {answers ? `${name(answers)} answers for their agents.` : own.length > 0 ? "Nobody answers for their agents." : "They have no agents."}
            </p>
          )}
          {covered.length > 0 && <p>Also answers for {list(covered.map((other) => other.name))}, who {covered.length === 1 ? "is" : "are"} away.</p>}
          {!away && (
            <p className={cn(load.over && flagged)}>
              Gets {checksOf(load)} results to check a day.{" "}
              {person.canCheck === undefined ? "Nobody said how many they can check." : load.over ? `They can check ${person.canCheck}, so about ${load.checks - person.canCheck} go unchecked.` : `They can check ${person.canCheck}.`}
            </p>
          )}
          {!away && load.unknown.length > 0 && <p className="text-foreground"><span className="font-medium text-attention">Not known,</span> so not counted: {named(load.unknown)}.</p>}
        </div>
        {own.length > 0 ? agentChips(own) : !away && <p className="text-[0.8125rem]/5 text-muted-foreground">No agents of their own.</p>}
      </>
    )
  }

  const handAll = pickedPerson ? pickedPerson.agents.map((agent) => agent.id) : pickedNobody ? alone : []
  const showDetails = pickedAgent || pickedPerson || pickedNobody
  const sticky = showDetails || toHand.length > 0 || moves.length > 0

  return (
    <section
      aria-label={title}
      data-slot="agent-org-chart"
      data-live={live}
      data-mode={layout.mode}
      className={cn("relative rounded-2xl border bg-card text-sm text-card-foreground shadow-xs", className)}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (event.key !== "Escape" || status === "saving") return
        if (drag) {
          pressed.current = null
          setDrag(null)
        } else if (toHand.length > 0) startHanding([])
        else if (picked) {
          goTo(picked)
          setPicked(null)
        } else if (moves.length > 0) cancel()
      }}
      {...props}
    >
      <header className="flex min-h-13 items-center gap-3 border-b py-2 pr-2.5 pl-4.5">
        <div className="mr-auto min-w-0">
          <div className="font-semibold">{title}</div>
          <div role="status" className="text-xs/4.5 text-muted-foreground tabular-nums">
            {count(agents.length, "agent")}, {people.length} {people.length === 1 ? "person" : "people"}
            {waitingAgents > 0 && <span className="text-attention">, nobody to answer for {waitingAgents}</span>}
          </div>
        </div>
        {layout.folds.size > 0 && (
          <button
            type="button"
            className={cn(small, "text-muted-foreground hover:bg-muted hover:text-foreground")}
            onClick={() => setTouched(anyOpen ? branches.map(({ id }) => ({ id, open: false })) : tree ? [] : branches.map(({ id }) => ({ id, open: true })))}
          >
            {anyOpen ? "Hide names" : "Show names"}
          </button>
        )}
      </header>

      {!live && heard && (
        <p role="status" className={cn("border-b px-4.5 py-2 text-[0.8125rem]/5", flagged)}>
          No news for {formatAge(heard, now)}. This is how it was then, not how it is now.
        </p>
      )}

      <div className="px-4.5 pt-6 pb-5 max-sm:px-3">
        <div ref={ref} className={cn("relative select-none", drag && "cursor-grabbing")} style={{ height: layout.height }} {...dragHandlers}>
          {drag?.over && (
            <div
              aria-hidden
              className="absolute top-0 left-0 rounded-xl bg-muted"
              style={{ width: layout.areas.get(drag.over)!.width, height: layout.areas.get(drag.over)!.height, translate: `${layout.areas.get(drag.over)!.x}px ${layout.areas.get(drag.over)!.y}px` }}
            />
          )}
          <svg aria-hidden width="100%" height={layout.height} fill="none" className={cn("absolute inset-0 overflow-visible", entering && "animate-agent-in [animation-delay:0.35s] motion-reduce:animate-none")}>
            {/* Many lines share a stretch. Fading them together keeps that stretch as light as the rest. */}
            <g className="opacity-45">
              {[...layout.reports].map(([id, d]) => line(`report/${id}`, d, "stroke-muted-foreground"))}
              {branches.flatMap((branch) => {
                const loose = branch.id === NOBODY
                const look = loose ? "stroke-attention" : "stroke-muted-foreground"
                const dash = loose ? { strokeDasharray: "3 4" } : undefined
                const folded = layout.owned.get(branch.id)
                if (folded && !layout.open.has(branch.id)) return [line(`owned/${branch.id}`, folded, look, dash)]
                return branch.agents.flatMap((id) => {
                  const d = layout.owned.get(id)
                  return d ? [line(`owned/${id}`, d, cn(look, drag?.id === id && "opacity-0"), dash)] : []
                })
              })}
            </g>
            {covers.map(({ id, d }) => line(`cover/${id}`, d, "stroke-foreground/50", { strokeDasharray: "3 4" }))}
            {[...shown.agents.values()].flatMap(({ agent, answers }) => {
              const d = layout.owned.get(agent.id)
              return d && agent.questions?.length && drag?.id !== agent.id ? [dots(agent.id, d, !answers || answers.id === me)] : []
            })}
            {covers.flatMap(({ id, d, asks, mine }) => (asks ? [dots(`cover/${id}`, d, mine)] : []))}
          </svg>

          <div role="tree" aria-label={title} onKeyDown={onTreeKey}>
            {items.map((item, index) => {
              const node = item.type === "agent" ? agentNode(item.id, index) : personNode(item.id)
              const siblings = items.filter((other) => other.level === item.level && (item.type === "agent" ? other.branch === item.branch : other.type === "person"))
              return (
                <div
                  key={node.key}
                  role="treeitem"
                  data-place={node.key}
                  data-moved={node.moved || undefined}
                  aria-label={node.label}
                  aria-level={item.level}
                  aria-posinset={siblings.indexOf(item) + 1}
                  aria-setsize={siblings.length}
                  aria-selected={node.active}
                  aria-controls={panelId}
                  title={item.type === "agent" && layout.agents.get(item.id)!.width === TILE ? shown.agents.get(item.id)!.agent.name : undefined}
                  tabIndex={node.key === tabStop ? 0 : -1}
                  onFocus={() => setFocused(node.key)}
                  onPointerDown={node.onPointerDown}
                  onClick={() => !justDragged.current && pick(item)}
                  className={cn(
                    "group/node absolute top-0 left-0 cursor-pointer outline-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ring",
                    entering && "animate-agent-in motion-reduce:animate-none",
                    node.className
                  )}
                  style={{ ...node.style, ...(entering && { animationDelay: `${Math.min(index * 18, 600)}ms` }) }}
                >
                  {node.content}
                </div>
              )
            })}
          </div>

          {/* The arrow keys do the same in the chart, and nothing is hidden from a screen reader. */}
          <div aria-hidden>
            {[...layout.folds].map(([id, box]) => {
              const isOpen = layout.open.has(id)
              const size = branches.find((branch) => branch.id === id)!.agents.length
              const Icon = isOpen ? ChevronUp : ChevronDown
              return (
                <button
                  key={id}
                  type="button"
                  tabIndex={-1}
                  data-place={`fold/${id}`}
                  data-slot="agent-org-chart-fold"
                  onClick={() => setOpen(id, !isOpen)}
                  className="absolute top-0 left-0 flex items-center justify-center gap-1 rounded-md bg-card text-xs whitespace-nowrap text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  style={{ width: box.width, height: box.height, translate: `${box.x}px ${box.y}px` }}
                >
                  {count(size, "agent")}
                  <Icon className="size-3 stroke-[1.75]" />
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div
        ref={panel}
        id={panelId}
        role="region"
        aria-label="Details"
        tabIndex={-1}
        data-slot="agent-org-chart-details"
        className={cn("rounded-b-2xl border-t bg-card px-4.5 py-3.5 outline-none wrap-anywhere", sticky && "sticky bottom-0 z-10 max-h-[60vh] overflow-y-auto")}
      >
        {toHand.length > 0 ? (
          <div key="hand" className="animate-agent-in motion-reduce:animate-none">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">{personPicker(toHand)}</div>
              <button type="button" onClick={() => startHanding([])} className={cn(small, "-mr-2 text-muted-foreground hover:bg-muted hover:text-foreground")}>
                Back
              </button>
            </div>
          </div>
        ) : (
          showDetails && (
            <div key={keyOf(picked!)} className="animate-agent-in motion-reduce:animate-none">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1 pt-1">
                  {pickedAgent && agentDetails(pickedAgent)}
                  {pickedPerson && personDetails(pickedPerson)}
                  {pickedNobody && (
                    <>
                      <div className="font-semibold">Nobody responsible</div>
                      <p className={cn("text-[0.8125rem]/5", flagged)}>{after.problems.filter((problem) => problem.type === "nobody").map(explainProblem)}</p>
                      {agentChips(alone.map((id) => after.agents.get(id)!.agent))}
                    </>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => {
                    goTo(picked!)
                    setPicked(null)
                  }}
                  className={cn(small, "-mr-2 w-8 justify-center px-0 text-muted-foreground hover:bg-muted hover:text-foreground")}
                >
                  <X aria-hidden />
                </button>
              </div>
              {onHandOver && (pickedAgent || handAll.length > 0) && status !== "saving" && (
                <button type="button" onClick={() => startHanding(pickedAgent ? [pickedAgent.agent.id] : handAll)} className={cn(outlined, "mt-3")}>
                  {pickedAgent ? (pickedAgent.owner ? "Hand to someone else" : "Find someone") : handAll.length === 1 ? "Hand it over" : `Hand over all ${handAll.length}`}
                </button>
              )}
            </div>
          )
        )}

        {moves.length > 0 && toHand.length === 0 && (
          <div role="group" aria-label="Before you hand over" className={cn("animate-agent-in motion-reduce:animate-none", showDetails && "mt-3.5 border-t pt-3.5")}>
            <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
              <div className="min-w-0 flex-1 basis-72">
                <div className="font-semibold">
                  {moves.length === 1 ? (
                    <span className="flex flex-wrap items-center gap-x-1.5">
                      {org.agents.get(moves[0]!.agentId)!.agent.name}
                      <ArrowRight aria-label="to" className="size-3.5 stroke-[1.75] text-muted-foreground" />
                      {after.agents.get(moves[0]!.agentId)!.owner!.name}
                    </span>
                  ) : (
                    `Hand over ${moves.length} agents`
                  )}
                </div>
                {status === "failed" ? (
                  <p role="alert" className={cn("text-[0.8125rem]/5", flagged)}>
                    This was not confirmed. Check who has {moves.length === 1 ? "it" : "them"} before you try again.
                  </p>
                ) : (
                  <ul aria-label="What changes" className="space-y-0.5 text-[0.8125rem]/5 text-muted-foreground">
                    {facts.map(({ text, alert }) => (
                      <li key={text} className={cn(alert && flagged)}>
                        {text}
                      </li>
                    ))}
                    <li>{list([...new Set(moves.map((move) => after.people.get(move.to)!.person.name))])} still {new Set(moves.map((move) => move.to)).size === 1 ? "has" : "have"} to say yes.</li>
                  </ul>
                )}
              </div>
              <div className="ml-auto flex shrink-0 gap-2">
                <button type="button" disabled={status === "saving"} onClick={cancel} className={cn(small, "h-9 px-3.5 hover:bg-muted")}>
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={status === "saving"}
                  onClick={() => void confirm()}
                  className={cn(small, "h-9 bg-primary px-3.5 text-primary-foreground shadow-xs hover:opacity-90")}
                >
                  {status === "saving" && <LoaderCircle aria-hidden className="animate-spin" />}
                  {status === "failed" ? "Try again" : "Hand over"}
                </button>
              </div>
            </div>
          </div>
        )}

        {!sticky &&
          (org.problems.length > 0 ? (
            <ul aria-label="What needs a person" className="divide-y">
              {org.problems.map((problem) => {
                const item: Item = { type: "person", id: problem.type === "nobody" ? NOBODY : problem.person.id }
                return (
                  <li key={`${item.id}/${problem.type}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0 flex-1 basis-60">
                      <div className="font-medium">{problem.type === "nobody" ? "Nobody responsible" : name(problem.person)}</div>
                      <p className={cn("text-[0.8125rem]/5", flagged)}>{explainProblem(problem)}</p>
                    </div>
                    <button type="button" aria-label={`Show ${problem.type === "nobody" ? "agents with nobody responsible" : problem.person.name}`} onClick={() => (pick(item), focusPanel())} className={outlined}>
                      Show
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="text-[0.8125rem]/5 text-muted-foreground">
              {agents.length === 0 ? "No agents yet." : `Every agent has someone who answers for it${live ? " right now" : ""}.`}
            </p>
          ))}
      </div>
    </section>
  )
}
