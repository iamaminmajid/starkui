"use client"

import * as React from "react"
import { Check, ChevronDown, GraduationCap, Info, LocateFixed, Plus, Trash2, Undo2, X } from "lucide-react"

import {
  askedSpot,
  compareDirections,
  crowdedFifth,
  describePlace,
  emptiestSpot,
  judgeAgainstYou,
  readPlace,
  type Direction,
  type Directions,
  type Idea,
  type Spot,
} from "@/registry/default/lib/option-space/option-space-lib"
import { MakingProblem, SpaceMap, still, surface, useSize, type MapItem } from "@/registry/default/components/option-space/space-map"
import { useOptionSpace, type Judge, type Make } from "@/registry/default/lib/option-space/use-option-space"
import { cn } from "@/lib/utils"

const focus = "focus-visible:outline-2 focus-visible:outline-ring"
const small = cn(
  "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-45 motion-reduce:transition-none [&_svg]:size-3.5 [&_svg]:stroke-[1.75]",
  focus
)
const outlined = cn(small, "border bg-background shadow-xs hover:bg-muted")
const solid = cn(small, "bg-primary text-primary-foreground shadow-xs hover:opacity-90")
const quiet = cn(small, "text-muted-foreground hover:bg-muted hover:text-foreground")
const chip = cn(small, "rounded-full border bg-card px-3 tabular-nums shadow-xs hover:bg-muted")
const input = cn("h-9 w-full min-w-0 rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring max-sm:text-base")

const arrow = ({ from, to }: Direction) => `${from} to ${to}`
const sides = ["across", "up"] as const
type Side = (typeof sides)[number]
type End = keyof Direction
type Words = { one: string; many: string }
type Panel = { type: "direction"; side: Side; end: End } | { type: "lost" } | { type: "unchecked" }

/** The mark for something that needs a person. */
const Dot = () => <span aria-hidden className="size-2 shrink-0 rounded-full bg-attention" />
/** The mark for something nobody verified. */
const DoubtMark = () => <span aria-hidden className="grid size-4 shrink-0 place-items-center rounded-full bg-attention text-[0.625rem] font-bold text-attention-foreground">?</span>

const endName: Record<Side, Record<End, string>> = { across: { from: "Left", to: "Right" }, up: { from: "Bottom", to: "Top" } }

// ---- Naming a direction ----

type DirectionFormProps = {
  side: Side
  end: End
  directions: Directions
  suggestions: Direction[]
  /** How many ideas the AI would have to place for it. */
  missing: (direction: Direction) => number
  what: Words
  onPick: (direction: Direction) => void
}

function DirectionForm({ side, end, directions, suggestions, missing, what, onPick }: DirectionFormProps) {
  const current = directions[side]
  const other = directions[side === "across" ? "up" : "across"]
  const [draft, setDraft] = React.useState(current)
  const form = React.useRef<HTMLFormElement>(null)
  const id = React.useId()
  React.useEffect(() => form.current?.querySelector<HTMLInputElement>(`input[name=${end}]`)?.select(), [end])

  const next = { from: draft.from.trim(), to: draft.to.trim() }
  const problem =
    !next.from || !next.to
      ? null
      : next.from.toLowerCase() === next.to.toLowerCase()
        ? "Both ends are the same."
        : compareDirections(next, other) !== 0
          ? `The map already goes from ${arrow(other)}.`
          : null
  const left = suggestions.filter((direction) => compareDirections(direction, current) === 0 && compareDirections(direction, other) === 0)
  const cost = missing(next)
  const ends: End[] = side === "up" ? ["to", "from"] : ["from", "to"]

  return (
    <>
      <form
        ref={form}
        onSubmit={(event) => {
          event.preventDefault()
          if (next.from && next.to && !problem) onPick(next)
        }}
      >
        <div className={cn("grid gap-1.5", side === "across" && "grid-cols-2")}>
          {ends.map((one) => (
            <div key={one}>
              <label htmlFor={`${id}${one}`} className="sr-only">
                {endName[side][one]}
              </label>
              <input id={`${id}${one}`} name={one} value={draft[one]} placeholder={endName[side][one]} maxLength={24} autoComplete="off" onChange={(event) => setDraft({ ...draft, [one]: event.target.value })} className={input} />
            </div>
          ))}
        </div>
        {problem && (
          <p className="mt-2 flex items-center gap-1.5 text-xs">
            <Dot /> {problem}
          </p>
        )}
        <button type="submit" disabled={!next.from || !next.to || problem !== null || compareDirections(next, current) === 1} className={cn(solid, "mt-1.5 h-9 w-full")}>
          {cost > 0 && !problem ? `Place ${cost} ${cost === 1 ? what.one : what.many}` : "Use this direction"}
        </button>
      </form>
      {left.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5 border-t pt-2.5">
          {left.map((direction) => (
            <li key={arrow(direction)}>
              <button type="button" onClick={() => onPick(direction)} className={cn(small, "h-7 rounded-full border px-2.5 text-xs font-normal hover:bg-muted")}>
                <span>
                  {direction.from} <span className="text-muted-foreground">to</span> {direction.to}
                </span>
                {missing(direction) === 0 && <Check role="img" aria-label="Placed before" className="text-muted-foreground" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

// ---- One idea ----

/** Where an idea sits on one direction, and how sure the AI is. */
function Track({ idea, direction, full }: { idea: Idea; direction: Direction; full: boolean }) {
  const { ai, yours, at } = readPlace(idea, direction)
  const percent = (value: number) => `${Math.min(1, Math.max(0, value)) * 100}%`
  return (
    <>
      <div className="contents text-xs/4 text-muted-foreground">
        <span className="max-w-20 truncate">{direction.from}</span>
        <span role="img" aria-label={at === null ? "Not placed" : describePlace(at, direction)} className="relative h-4">
          <span className="absolute inset-x-0 top-1/2 h-px bg-foreground/25" />
          {ai && (ai.give ?? 0) > 0 && <span className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-foreground/12" style={{ left: percent(ai.at - ai.give!), right: `calc(100% - ${percent(ai.at + ai.give!)})` }} />}
          {ai && <span className="absolute top-1/2 size-2.5 -translate-1/2 rounded-full border-[1.5px] border-foreground/70 bg-card" style={{ left: percent(ai.at) }} />}
          {yours !== undefined && <span className="absolute top-1/2 size-2.5 -translate-1/2 rounded-full bg-foreground" style={{ left: percent(yours) }} />}
        </span>
        <span className="max-w-20 truncate text-right">{direction.to}</span>
      </div>
      {full && ai?.why && <p className="col-span-3 mb-1.5 text-xs/4.5 text-pretty">“{ai.why}”</p>}
    </>
  )
}

type CardProps = {
  idea: Idea
  directions: Directions
  what: Words
  onMove: (spot: Partial<Spot>) => void
  onRelease: () => void
  onKeep: () => void
  onRemove: () => void
  onRetry: (spot: Spot) => void
}

function IdeaCard({ idea, directions, what, onMove, onRelease, onKeep, onRemove, onRetry }: CardProps) {
  const [full, setFull] = React.useState(false)
  const seen = { across: readPlace(idea, directions.across), up: readPlace(idea, directions.up) }
  const asked = askedSpot(idea.asked, directions)
  const guessed = sides.every((side) => seen[side].yours === undefined)
  const settled = seen.across.at !== null && seen.up.at !== null
  const missed = asked && settled && guessed && Math.max(Math.abs(asked.across - seen.across.at!), Math.abs(asked.up - seen.up.at!)) > 0.15
  return (
    <>
      <div className="flex gap-3">
        {idea.picture && <img src={idea.picture} alt="" className="w-19 shrink-0 self-start rounded-[4px] border" />}
        <div className="min-w-0 flex-1">
          <button type="button" aria-expanded={full} onClick={() => setFull(!full)} className={cn("group flex w-full items-start gap-1 rounded-md text-left in-data-[slot=space-card]:max-sm:pr-8", focus)}>
            <span className={cn("mr-auto min-w-0 font-semibold tracking-tight wrap-anywhere", idea.picture || idea.text.length > 22 ? "text-[0.9375rem]/5" : "text-2xl/7")}>{idea.text}</span>
            <ChevronDown aria-hidden className={cn("mt-1 size-4 shrink-0 stroke-[1.75] text-muted-foreground transition-transform group-hover:text-foreground motion-reduce:transition-none", full && "rotate-180")} />
          </button>
          {full && idea.note && <p className="mt-0.5 text-xs/4.5 text-pretty text-muted-foreground">{idea.note}</p>}
          <div className={"mt-2 grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-2.5 gap-y-0.5"}>
            {sides.map((side) => (
              <Track key={side} idea={idea} direction={directions[side]} full={full} />
            ))}
          </div>
        </div>
      </div>
      {idea.unchecked && (
        <p className="mt-2 flex gap-1.5 text-xs/4.5">
          <DoubtMark /> {idea.unchecked}
        </p>
      )}
      {missed && (
        <div className="mt-2 flex items-center gap-2 text-xs">
          <svg aria-hidden width="34" height="12" viewBox="0 0 34 12" className="shrink-0 fill-none stroke-foreground" strokeWidth="1.5">
            <circle cx="6" cy="6" r="4.5" strokeDasharray="2 2" className="stroke-muted-foreground" />
            <path d="M13 6H23" strokeDasharray="2 3" className="stroke-muted-foreground" />
            <circle cx="29" cy="6" r="3.5" />
          </svg>
          <span className="mr-auto">Missed your spot</span>
          <button type="button" className={cn(quiet, "-my-1 h-7 px-2 text-xs")} onClick={() => onRetry(asked!)}>
            Try again
          </button>
        </div>
      )}
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <button type="button" aria-pressed={idea.kept ?? false} aria-label={idea.kept ? "Kept" : `Keep this ${what.one}`} className={idea.kept ? outlined : solid} onClick={onKeep}>
          {idea.kept && <Check aria-hidden />} {idea.kept ? "Kept" : "Keep"}
        </button>
        {full && guessed && settled && (
          <button type="button" className={outlined} onClick={() => onMove({ across: seen.across.at!, up: seen.up.at! })}>
            Right place
          </button>
        )}
        {full && sides.some((side) => seen[side].ai && seen[side].yours !== undefined) && (
          <button type="button" className={outlined} onClick={onRelease}>
            <Undo2 aria-hidden /> AI’s guess
          </button>
        )}
        {full && (
          <button type="button" aria-label={`Remove ${idea.text}`} className={cn(quiet, "ml-auto w-8 px-0")} onClick={onRemove}>
            <Trash2 aria-hidden />
          </button>
        )}
      </div>
    </>
  )
}

// ---- The whole tool ----

export type OptionSpaceProps = Omit<React.ComponentProps<"section">, "title" | "children" | "about"> & {
  /** What the ideas are for, such as "Night train names". */
  title: string
  /** What one idea is called, and several. */
  what?: Words
  /** The first ideas. Those without a place are placed right away. Use a `key` to start over with others. */
  defaultIdeas: Idea[]
  /** The two directions the map starts with. */
  defaultDirections: Directions
  /** More directions to pick from. People can always type their own. */
  suggestions?: Direction[]
  /** Asks your AI where ideas sit on one direction. */
  judge: Judge
  /** Asks your AI for an idea at one spot. */
  make: Make
  /** Called with every idea, its places and whether it was kept, on every change. */
  onIdeasChange?: (ideas: Idea[]) => void
  /** Gives the kept ideas to your app. Without it they only collect in the bar. */
  onUse?: (kept: Idea[]) => void | Promise<unknown>
  /** What the button for `onUse` does, such as "Copy". */
  useLabel?: string
  /** What nobody checked about any of these ideas, such as "Nobody checked if these names are taken." */
  unchecked?: string
  /** Lets people type their own ideas. */
  canAdd?: boolean
  /** Shown behind the small "i" next to the title. */
  about?: React.ReactNode
  /** Your own buttons next to the title. */
  tools?: React.ReactNode
}

/** Ideas on a map whose directions you name. Point at an empty spot, and the AI makes the idea that is missing there. */
export function OptionSpace({
  title,
  what = { one: "idea", many: "ideas" },
  defaultIdeas,
  defaultDirections,
  suggestions = [],
  judge,
  make,
  onIdeasChange,
  onUse,
  useLabel = "Use",
  unchecked,
  canAdd = true,
  about,
  tools,
  className,
  onKeyDown,
  ...props
}: OptionSpaceProps) {
  const space = useOptionSpace({ ideas: defaultIdeas, directions: defaultDirections, judge, make, onIdeasChange })
  const { ideas, directions, runs, makings, removed } = space
  const [stage, size] = useSize<HTMLElement>({ width: 1200, height: 760 })
  const [chosenId, setChosenId] = React.useState<string | null>(null)
  const [holdingId, setHoldingId] = React.useState<string | null>(null)
  const [pin, setPin] = React.useState<Spot | null>(null)
  const [panel, setPanel] = React.useState<Panel | null>(null)
  const [showCrowd, setShowCrowd] = React.useState(false)
  const [using, setUsing] = React.useState<"no" | "busy" | "done" | "failed">("no")
  const [own, setOwn] = React.useState<string | null>(null)
  const panelRef = React.useRef<HTMLDivElement>(null)
  const opener = React.useRef<HTMLElement | null>(null)

  const waitingFor = (side: Side) => new Set(runs.filter((run) => run.status === "running" && compareDirections(run.direction, directions[side]) !== 0).flatMap((run) => run.ids))
  const waiting = { across: waitingFor("across"), up: waitingFor("up") }
  const items: MapItem[] = []
  const lost: Idea[] = []
  for (const idea of ideas) {
    const [across, up] = [readPlace(idea, directions.across), readPlace(idea, directions.up)]
    const pending = (across.at === null && waiting.across.has(idea.id)) || (up.at === null && waiting.up.has(idea.id))
    const known = (across.at !== null || waiting.across.has(idea.id)) && (up.at !== null || waiting.up.has(idea.id))
    if (known) items.push({ idea, across: across.at, up: up.at, waiting: pending, yours: across.yours !== undefined && up.yours !== undefined })
    else lost.push(idea)
  }
  const spots = items.flatMap(({ across, up }) => (across === null || up === null ? [] : [{ across, up }]))
  const active = runs.filter((run) => run.status === "running")
  const halted = runs.filter((run) => run.status !== "running")
  const busy = active.length > 0
  const [done, total] = [active.reduce((sum, run) => sum + run.done, 0), active.reduce((sum, run) => sum + run.ids.length, 0)]
  const crowd = busy || spots.length < 8 ? null : crowdedFifth(spots)
  const score = judgeAgainstYou(ideas, directions)
  const kept = ideas.filter((idea) => idea.kept)
  const holding = lost.find((idea) => idea.id === holdingId) ?? null
  const making = makings.flatMap((one) => askedSpot(one.asked, directions) ?? [])
  // An idea that went wrong for directions that are gone has no spot to stand at.
  const stray = makings.filter((one) => one.status === "failed" && !askedSpot(one.asked, directions))

  // ---- How much room the floating parts need ----
  const compact = size.width < 720
  const notices = halted.length + Number(removed !== null) + Number(holding !== null)
  const room = (word: string) => Math.min(190, Math.max(84, word.length * 8 + 62))
  const inset = compact
    ? { top: 144 + notices * 40, right: 48, bottom: 122, left: 48 }
    : { top: 78 + notices * 40, right: room(directions.across.to), bottom: 134, left: room(directions.across.from) }

  // ---- Panels ----
  const show = (next: Panel, from: HTMLElement) => {
    opener.current = from
    setChosenId(null)
    setPin(null)
    setPanel(next)
  }
  const hide = () => {
    setPanel(null)
    opener.current?.focus({ preventScroll: true })
  }
  React.useEffect(() => {
    if (!panel) return
    const outside = (event: PointerEvent) => {
      const target = event.target as Node
      if (!panelRef.current?.contains(target) && !opener.current?.contains(target)) setPanel(null)
    }
    document.addEventListener("pointerdown", outside)
    return () => document.removeEventListener("pointerdown", outside)
  }, [panel])

  // ---- An idea that is kept flies from the map to the bar ----
  const flight = React.useRef<{ id: string; from: DOMRect } | null>(null)
  const shelf = React.useRef<HTMLUListElement>(null)
  React.useLayoutEffect(() => {
    const { id, from } = flight.current ?? {}
    flight.current = null
    const goal = id === undefined ? null : shelf.current?.querySelector<HTMLElement>(`[data-kept="${CSS.escape(id)}"]`)
    if (!goal || !from || !stage.current) return
    goal.scrollIntoView?.({ inline: "nearest", block: "nearest" })
    if (still() || !goal.animate) return
    const [box, frame] = [goal.getBoundingClientRect(), stage.current.getBoundingClientRect()]
    const copy = goal.cloneNode(true) as HTMLElement
    Object.assign(copy.style, { position: "absolute", left: `${box.x - frame.x}px`, top: `${box.y - frame.y}px`, width: `${box.width}px`, listStyle: "none", zIndex: "50", pointerEvents: "none" })
    copy.inert = true
    stage.current.append(copy)
    goal.style.visibility = "hidden"
    const [x, y] = [from.x + from.width / 2 - box.x - box.width / 2, from.y + from.height / 2 - box.y - box.height / 2]
    const land = () => {
      copy.remove()
      goal.style.visibility = ""
    }
    const move = copy.animate(
      [{ transform: `translate(${x}px, ${y}px) scale(1.25)` }, { transform: `translate(${x * 0.45}px, ${y * 0.7 - 24}px) scale(1.15)`, offset: 0.45 }, { transform: "none" }],
      { duration: 520, easing: "cubic-bezier(0.3, 0.7, 0.25, 1)" }
    )
    move.onfinish = move.oncancel = land
  })

  const choose = (id: string | null) => {
    setChosenId(id)
    setPanel(null)
    if (id) {
      setPin(null)
      setHoldingId(null)
    }
  }
  const makeAt = async (spot: Spot, aspect = 1.6) => {
    setPin(null)
    setChosenId(null)
    const id = await space.make(spot, aspect)
    if (id) setChosenId(id)
  }
  const takeSpot = (spot: Spot, aspect: number) => {
    if (!holding) return void makeAt(spot, aspect)
    space.move(holding.id, spot)
    choose(holding.id)
  }
  const missing = (direction: Direction) => ideas.filter((idea) => readPlace(idea, direction).at === null && readPlace(idea, direction).ai !== null).length
  const hand = async () => {
    setUsing("busy")
    try {
      await onUse?.(kept)
      setUsing("done")
    } catch {
      setUsing("failed")
    }
  }
  const addOwn = () => {
    if (!own?.trim()) return
    choose(space.add(own))
    setOwn(null)
  }

  const endButton = (side: Side, end: End, style: React.CSSProperties, upright = false) => (
    <button
      type="button"
      aria-label={`${endName[side][end]}: ${directions[side][end]}. Change the direction`}
      aria-expanded={panel?.type === "direction" && panel.side === side}
      onClick={(event) => (panel?.type === "direction" && panel.side === side ? hide() : show({ type: "direction", side, end }, event.currentTarget))}
      className={cn(chip, "absolute z-10 max-w-40 text-sm font-semibold tracking-tight", upright && "h-auto max-h-36 w-8 max-w-none px-0 py-3 [writing-mode:vertical-rl]", upright && end === "from" && "rotate-180")}
      style={style}
    >
      <span key={directions[side][end]} className="animate-agent-word truncate motion-reduce:animate-none">
        {directions[side][end]}
      </span>
    </button>
  )
  const middleX = inset.left + (size.width - inset.left - inset.right) / 2
  const middleY = inset.top + (size.height - inset.top - inset.bottom) / 2
  const panelStyle = (): React.CSSProperties => {
    if (compact) return { left: 12, right: 12, top: 100 }
    if (panel?.type !== "direction") return { right: 20, top: 58, width: 300 }
    const width = 264
    if (panel.side === "up") return { width, left: middleX - width / 2, ...(panel.end === "to" ? { top: 56 } : { bottom: 122 }) }
    return { width, top: Math.max(64, middleY - 70), ...(panel.end === "from" ? { left: 16 } : { right: 16 }) }
  }

  return (
    <section
      ref={stage}
      aria-label={title}
      data-slot="option-space"
      className={cn("relative h-[46rem] min-h-[34rem] w-full overflow-hidden text-sm text-foreground", className)}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (event.key !== "Escape" || event.defaultPrevented) return
        if (panel) hide()
        else if (own !== null) setOwn(null)
        else if (pin) setPin(null)
        else if (holding) setHoldingId(null)
        else setChosenId(null)
      }}
      {...props}
    >
      <SpaceMap
        size={size}
        inset={inset}
        compact={compact}
        items={items}
        directions={directions}
        makings={makings}
        chosenId={chosenId}
        crowd={showCrowd ? crowd : null}
        one={what.one}
        holding={holding}
        pin={pin}
        onPin={setPin}
        onChoose={choose}
        onSpot={takeSpot}
        onMove={space.move}
        onStopMaking={space.cancelMaking}
        onRetryMaking={(one) => {
          space.cancelMaking(one.id)
          void makeAt(askedSpot(one.asked, directions) ?? one.asked.spot)
        }}
        card={(idea) => (
          <IdeaCard
            idea={idea}
            directions={directions}
            what={what}
            onMove={(spot) => space.move(idea.id, spot)}
            onRelease={() => space.release(idea.id)}
            onKeep={() => {
              const dot = stage.current?.querySelector(`[data-idea="${CSS.escape(idea.id)}"] button`)
              if (!idea.kept && dot) flight.current = { id: idea.id, from: dot.getBoundingClientRect() }
              space.keep(idea.id)
              setUsing("no")
            }}
            onRemove={() => {
              space.remove(idea.id)
              setChosenId(null)
            }}
            onRetry={(spot) => void makeAt(spot)}
          />
        )}
      />

      {endButton("across", "from", compact ? { left: 6, top: middleY, translate: "0 -50%" } : { right: size.width - inset.left + 22, top: middleY, translate: "0 -50%" }, compact)}
      {endButton("across", "to", compact ? { right: 6, top: middleY, translate: "0 -50%" } : { left: size.width - inset.right + 22, top: middleY, translate: "0 -50%" }, compact)}
      {endButton("up", "to", { top: inset.top - (compact ? 46 : 62) + (compact ? 0 : 0), left: middleX, translate: "-50% 0" })}
      {endButton("up", "from", { bottom: compact ? 76 : 82, left: middleX, translate: "-50% 0" })}

      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-start justify-between gap-x-4 gap-y-2 p-3 sm:px-5 sm:pt-4">
        <div className="pointer-events-auto min-w-0">
          <div className="flex min-h-7 min-w-0 items-center">
            <h2 className="truncate px-1 text-base font-semibold">{title}</h2>
            {about && (
              <details className="relative shrink-0" onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && event.currentTarget.removeAttribute("open")}>
                <summary aria-label="About this" className={cn("grid size-7 cursor-pointer list-none place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden", focus)}>
                  <Info aria-hidden className="size-4 stroke-[1.75]" />
                </summary>
                <div className={cn(surface, "absolute top-8 -left-20 z-40 w-64 p-3 text-xs/4.5 text-muted-foreground sm:left-0")}>{about}</div>
              </details>
            )}
            {tools && <div className="ml-2 shrink-0">{tools}</div>}
          </div>
          <p className="h-5 px-1 text-xs/5 text-muted-foreground tabular-nums">
            {crowd ? (
              <button
                type="button"
                aria-pressed={showCrowd}
                aria-label={`${crowd.count} of ${spots.length} ${what.many} are in one fifth of the map. Show where`}
                onClick={() => setShowCrowd(!showCrowd)}
                className={cn("rounded-sm underline-offset-3 hover:text-foreground hover:underline", focus, showCrowd && "text-foreground")}
              >
                {crowd.count} of {spots.length} crowd together
              </button>
            ) : (
              `${ideas.length} ${ideas.length === 1 ? what.one : what.many}`
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 *:pointer-events-auto">
          {lost.length > 0 && (
            <button type="button" aria-expanded={panel?.type === "lost"} onClick={(event) => (panel?.type === "lost" ? hide() : show({ type: "lost" }, event.currentTarget))} className={chip}>
              <Dot /> {lost.length} not placed
            </button>
          )}
          {unchecked && (
            <button type="button" aria-expanded={panel?.type === "unchecked"} onClick={(event) => (panel?.type === "unchecked" ? hide() : show({ type: "unchecked" }, event.currentTarget))} className={chip}>
              <DoubtMark /> Not checked
            </button>
          )}
        </div>
      </header>

      {notices > 0 && (
        <div role="status" className="pointer-events-none absolute inset-x-3 z-20 flex flex-col items-center gap-2 *:pointer-events-auto" style={{ top: compact ? 98 : 16 }}>
          {halted.map((run) => (
            <div key={run.id} className={cn(chip, "max-w-full pr-1 hover:bg-card")}>
              <Dot />
              <span className="truncate">
                {run.status === "failed" ? "The AI broke off" : "Stopped"}, {run.ids.length - run.done} left
              </span>
              <button type="button" className={cn(small, "h-6 rounded-full bg-muted px-2.5 text-xs hover:bg-foreground/10")} onClick={space.fill}>
                Place the rest
              </button>
            </div>
          ))}
          {holding && (
            <div className={cn(chip, "max-w-full pr-1 hover:bg-card")}>
              <span className="truncate">Where does “{holding.text}” go?</span>
              <button type="button" aria-label="Cancel" className={cn(quiet, "size-6 rounded-full px-0")} onClick={() => setHoldingId(null)}>
                <X aria-hidden />
              </button>
            </div>
          )}
          {removed && (
            <div className={cn(chip, "max-w-full pr-1 hover:bg-card")}>
              <span className="truncate">“{removed.idea.text}” removed</span>
              <button type="button" className={cn(small, "h-6 rounded-full bg-muted px-2.5 text-xs hover:bg-foreground/10")} onClick={space.restore}>
                Undo
              </button>
            </div>
          )}
        </div>
      )}

      {stray.map((one) => (
        <div key={one.id} role="alert" className={cn(surface, "absolute top-24 left-1/2 z-20 w-56 -translate-x-1/2 p-3")}>
          <MakingProblem
            making={one}
            onDismiss={() => space.cancelMaking(one.id)}
            onRetry={() => {
              space.cancelMaking(one.id)
              void makeAt(one.asked.spot)
            }}
          />
        </div>
      ))}

      {panel && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label={panel.type === "direction" ? (panel.side === "across" ? "From left to right" : "From bottom to top") : panel.type === "lost" ? "Not placed" : "Not checked"}
          className={cn(surface, "absolute z-40 max-h-[60%] animate-agent-in overflow-y-auto p-3 motion-reduce:animate-none")}
          style={panelStyle()}
        >
          {panel.type === "direction" ? (
            <DirectionForm
              key={panel.side}
              side={panel.side}
              end={panel.end}
              directions={directions}
              suggestions={suggestions}
              missing={missing}
              what={what}
              onPick={(direction) => {
                setHoldingId(null)
                setPin(null)
                space.setDirections({ ...directions, [panel.side]: direction })
                hide()
              }}
            />
          ) : panel.type === "unchecked" ? (
            <p className="text-[0.8125rem]/5 text-pretty">{unchecked}</p>
          ) : (
            <>
              <p className="mb-2.5 text-xs/4.5 text-muted-foreground">The AI hasn’t said where these sit. Pick one to place it yourself.</p>
              <ul className="flex flex-wrap gap-1.5">
                {lost.map((idea) => (
                  <li key={idea.id}>
                    <button
                      type="button"
                      aria-label={idea.text}
                      onClick={() => {
                        setHoldingId(idea.id)
                        hide()
                      }}
                      className={cn("rounded-lg border bg-background px-2 py-1 text-[0.8125rem] font-medium transition-colors hover:bg-muted", focus, idea.picture && "p-0")}
                    >
                      {idea.picture ? <img src={idea.picture} alt="" className="h-12 rounded-[7px]" /> : idea.text}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <div data-slot="space-bar" className={cn(surface, "absolute bottom-3 left-1/2 z-20 flex h-13 w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-1 overflow-hidden p-2 sm:bottom-4", compact ? "" : "w-auto max-w-[min(48rem,calc(100%-2rem))] min-w-md")}>
        {busy && <span aria-hidden className="absolute top-0 left-0 h-0.5 bg-foreground transition-[width] duration-200" style={{ width: `${(done / total) * 100}%` }} />}
        {own !== null ? (
          <form
            className="flex min-w-0 flex-1 gap-1.5"
            onSubmit={(event) => {
              event.preventDefault()
              addOwn()
            }}
          >
            <input autoFocus aria-label={`Add your own ${what.one}`} placeholder={`Your own ${what.one}`} value={own} onChange={(event) => setOwn(event.target.value)} className={input} />
            <button type="submit" disabled={!own.trim()} className={cn(solid, "h-9 px-3")}>
              Add
            </button>
            <button type="button" aria-label="Close" className={cn(quiet, "size-9 px-0")} onClick={() => setOwn(null)}>
              <X aria-hidden />
            </button>
          </form>
        ) : (
          <>
            {busy ? (
              <span className="flex items-center gap-1 pl-2">
                <span role="status" aria-label={`The AI is placing ${what.many}`} className="text-[0.8125rem] font-medium tabular-nums">
                  {done} of {total}
                </span>
                <button type="button" className={cn(quiet, "h-9")} onClick={() => active.forEach((run) => space.stopRun(run.id))}>
                  Stop
                </button>
              </span>
            ) : (
              <button
                type="button"
                aria-label="Find the emptiest spot"
                title="Find the emptiest spot"
                className={cn(small, "h-9 hover:bg-muted [&_svg]:size-4", compact && "w-9 px-0")}
                onClick={() => {
                  choose(null)
                  setPin(emptiestSpot([...spots, ...making]))
                }}
              >
                <LocateFixed aria-hidden /> {!compact && "Emptiest spot"}
              </button>
            )}
            {canAdd && (
              <button type="button" aria-label={`Add your own ${what.one}`} title={`Add your own ${what.one}`} className={cn(small, "size-9 px-0 hover:bg-muted [&_svg]:size-4")} onClick={() => setOwn("")}>
                <Plus aria-hidden />
              </button>
            )}
            {score && !busy && (
              <button
                type="button"
                aria-label={`The AI was off by ${Math.round(score.off * 100)}% of the map on the ${score.ideas === 1 ? what.one : `${score.ideas} ${what.many}`} you placed. Let it place the rest again`}
                title="Let the AI learn from your places"
                className={cn(small, "h-9 tabular-nums hover:bg-muted [&_svg]:size-4")}
                onClick={space.placeAgain}
              >
                <GraduationCap aria-hidden /> {!compact && "Teach"} <span className="text-xs font-normal text-muted-foreground">{Math.round(score.off * 100)}% off</span>
              </button>
            )}
            <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-border" />
            {kept.length === 0 ? (
              <span role="img" aria-label="Nothing kept yet" className="flex flex-1 gap-1.5 px-1">
                {[56, 40, 64].map((width) => (
                  <span key={width} className="h-7 rounded-lg border border-dashed border-foreground/20" style={{ width }} />
                ))}
              </span>
            ) : (
              <ul ref={shelf} aria-label={`Kept ${what.many}`} className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto px-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {kept.map((idea) => (
                  <li key={idea.id} data-kept={idea.id} className="shrink-0">
                    <button type="button" aria-label={idea.text} onClick={() => choose(idea.id)} className={cn("block h-8 rounded-lg text-[0.8125rem] font-medium", focus, "focus-visible:-outline-offset-2", idea.picture ? "overflow-hidden rounded-[4px] border" : "bg-primary px-2.5 text-primary-foreground")}>
                      {idea.picture ? <img src={idea.picture} alt="" className="h-full" /> : idea.text}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {onUse && kept.length > 0 && (
              <button type="button" aria-label={using === "done" ? "Done" : `${useLabel} ${kept.length} ${kept.length === 1 ? what.one : what.many}`} className={cn(outlined, "h-9")} disabled={using === "busy"} onClick={() => void hand()}>
                {using === "done" && <Check aria-hidden />}
                {using === "failed" && <Dot />}
                {using === "done" ? "Done" : using === "failed" ? "Try again" : `${useLabel} ${kept.length}`}
              </button>
            )}
          </>
        )}
      </div>
      <p role="alert" className="sr-only">
        {using === "failed" && "That didn’t work. Try again."}
      </p>
    </section>
  )
}
