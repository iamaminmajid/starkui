"use client"

import * as React from "react"
import { ArrowLeftRight, ArrowUpDown, Check, LocateFixed, Pencil, Plus, Trash2, TriangleAlert, X } from "lucide-react"

import {
  askedSpot,
  compareDirections,
  crowdedFifth,
  describePlace,
  describeSpot,
  emptiestSpot,
  judgeAgainstYou,
  readPlace,
  type Direction,
  type Directions,
  type Idea,
  type Spot,
} from "@/registry/pro/option-space/option-space-lib"
import { SpaceMap, type MapItem } from "@/registry/pro/option-space/space-map"
import { useOptionSpace, type Judge, type Make, type Making, type PlacingRun } from "@/registry/pro/option-space/use-option-space"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

const button =
  "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-[transform,background-color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-4 [&_svg]:stroke-[1.75]"
const quiet = cn(button, "text-muted-foreground hover:bg-foreground/6 hover:text-foreground")
const solid = cn(button, "bg-primary text-primary-foreground shadow-xs hover:opacity-90")
const outlined = cn(button, "border bg-card shadow-xs hover:bg-muted")
const input = "h-10 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring max-sm:text-base"

const arrow = ({ from, to }: Direction) => `${from} to ${to}`
const sides = ["across", "up"] as const
type Side = (typeof sides)[number]
type Words = { one: string; many: string }

function Unchecked({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("flex gap-1.5 text-xs/4.5 text-foreground [&>svg]:text-attention", className)}>
      <TriangleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0 stroke-[1.75]" />
      <span>{children}</span>
    </p>
  )
}

// ---- Naming a direction ----

type DirectionPickerProps = {
  side: Side
  directions: Directions
  suggestions: Direction[]
  /** How many ideas the AI would have to place for it. */
  missing: (direction: Direction) => number
  what: Words
  onPick: (direction: Direction) => void
}

function DirectionPicker({ side, directions, suggestions, missing, what, onPick }: DirectionPickerProps) {
  const current = directions[side]
  const other = directions[side === "across" ? "up" : "across"]
  const [open, setOpen] = React.useState(false)
  const [draft, setDraft] = React.useState(current)
  const box = React.useRef<HTMLDivElement>(null)
  const trigger = React.useRef<HTMLButtonElement>(null)
  const id = React.useId()

  React.useEffect(() => {
    if (!open) return
    box.current?.querySelector("input")?.select()
    const outside = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setOpen(false)
    document.addEventListener("pointerdown", outside)
    return () => document.removeEventListener("pointerdown", outside)
  }, [open])

  const next = { from: draft.from.trim(), to: draft.to.trim() }
  const problem =
    !next.from || !next.to
      ? null
      : next.from.toLowerCase() === next.to.toLowerCase()
        ? "Both ends are the same."
        : compareDirections(next, other) !== 0
          ? `The map already goes from ${arrow(other)} the other way.`
          : null
  const pick = (direction: Direction) => {
    onPick(direction)
    setOpen(false)
    trigger.current?.focus()
  }
  const left = suggestions.filter((direction) => compareDirections(direction, current) === 0 && compareDirections(direction, other) === 0)
  const Icon = side === "across" ? ArrowLeftRight : ArrowUpDown
  const cost = missing(next)

  return (
    <div
      ref={box}
      className="min-w-0"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return
        setOpen(false)
        trigger.current?.focus()
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-label={`${side === "across" ? "Left to right" : "Bottom to top"}: ${arrow(current)}. Change it`}
        className={cn(outlined, "max-w-full min-w-0 shrink")}
        onClick={() => {
          setDraft(current)
          setOpen(!open)
        }}
      >
        <Icon aria-hidden className="shrink-0 text-muted-foreground" />
        <span className="truncate">
          {current.from} <span className="font-normal text-muted-foreground">to</span> {current.to}
        </span>
      </button>
      {open && (
        <div role="dialog" aria-label={side === "across" ? "From left to right" : "From bottom to top"} className="absolute top-full right-0 z-40 mt-2 w-full animate-agent-in rounded-2xl border bg-card p-4 shadow-lift motion-reduce:animate-none @lg:w-80">
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (next.from && next.to && !problem) pick(next)
            }}
          >
            <div className="grid grid-cols-2 gap-2">
              {(["from", "to"] as const).map((end) => (
                <div key={end}>
                  <label htmlFor={`${id}${end}`} className="mb-1.5 block text-xs text-muted-foreground">
                    {side === "across" ? (end === "from" ? "Left" : "Right") : end === "from" ? "Bottom" : "Top"}
                  </label>
                  <input id={`${id}${end}`} value={draft[end]} maxLength={24} autoComplete="off" onChange={(event) => setDraft({ ...draft, [end]: event.target.value })} className={input} />
                </div>
              ))}
            </div>
            {problem && <p className={cn("mt-2 text-xs", flagged)}>{problem}</p>}
            <button type="submit" disabled={!next.from || !next.to || problem !== null || compareDirections(next, current) === 1} className={cn(solid, "mt-3 w-full")}>
              {cost > 0 && !problem ? `Let the AI place ${cost} ${cost === 1 ? what.one : what.many}` : "Use this direction"}
            </button>
          </form>
          {left.length > 0 && (
            <ul className="-mx-2 mt-3 border-t pt-2">
              {left.map((direction) => (
                <li key={arrow(direction)}>
                  <button type="button" onClick={() => pick(direction)} className="flex w-full items-center rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
                    <span className="mr-auto">
                      {direction.from} <span className="text-muted-foreground">to</span> {direction.to}
                    </span>
                    {missing(direction) === 0 && <span className="text-xs text-muted-foreground">Placed before</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

// ---- One idea ----

/** One direction as a line. The slider on it does the same as dragging the idea on the map. */
function Track({ idea, direction, waiting, onPlace }: { idea: Idea; direction: Direction; waiting: boolean; onPlace: (at: number) => void }) {
  const { ai, yours, at } = readPlace(idea, direction)
  const percent = (value: number) => `${Math.min(1, Math.max(0, value)) * 100}%`
  return (
    <div>
      <div className="flex justify-between gap-3 text-xs text-muted-foreground">
        <span className="truncate">{direction.from}</span>
        <span className="truncate">{direction.to}</span>
      </div>
      <div className="relative mx-1.5 my-1 h-6 has-focus-visible:rounded-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-ring">
        <div aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-foreground/25" />
        {ai && (ai.give ?? 0) > 0 && <div aria-hidden className="absolute top-1/2 h-2.5 -translate-y-1/2 rounded-full bg-foreground/10" style={{ left: percent(ai.at - ai.give!), right: `calc(100% - ${percent(ai.at + ai.give!)})` }} />}
        {ai && <span aria-hidden className="absolute top-1/2 size-3 -translate-1/2 rounded-full border-[1.5px] border-foreground/70 bg-card" style={{ left: percent(ai.at) }} />}
        {yours !== undefined && <span aria-hidden className="absolute top-1/2 size-3 -translate-1/2 rounded-full bg-foreground" style={{ left: percent(yours) }} />}
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round((at ?? 0.5) * 100)}
          aria-label={`Where it sits from ${arrow(direction)}`}
          aria-valuetext={at === null ? "Not placed" : describePlace(at, direction)}
          onChange={(event) => onPlace(Number(event.target.value) / 100)}
          className="absolute -inset-x-1.5 inset-y-0 m-0 w-[calc(100%+0.75rem)] cursor-ew-resize opacity-0"
        />
      </div>
      {ai ? (
        ai.why && <p className="text-xs/4.5 text-muted-foreground">The AI: “{ai.why}”</p>
      ) : (
        yours === undefined && (waiting ? <p className="text-xs/4.5 text-muted-foreground">The AI is still placing it.</p> : <Unchecked>{ai === null ? "The AI couldn’t say where this sits." : "The AI hasn’t placed this yet."} Place it yourself on the line.</Unchecked>)
      )}
    </div>
  )
}

type DetailProps = {
  idea: Idea
  directions: Directions
  waiting: { [side in Side]: boolean }
  what: Words
  onMove: (spot: Partial<Spot>) => void
  onRelease: () => void
  onKeep: () => void
  onRemove: () => void
  onRetry: (spot: Spot) => void
  onClose: () => void
}

function Detail({ idea, directions, waiting, what, onMove, onRelease, onKeep, onRemove, onRetry, onClose }: DetailProps) {
  const seen = { across: readPlace(idea, directions.across), up: readPlace(idea, directions.up) }
  const asked = askedSpot(idea.asked, directions)
  const guessed = sides.every((side) => seen[side].yours === undefined)
  const settled = seen.across.at !== null && seen.up.at !== null
  const off = asked && settled ? { across: Math.abs(asked.across - seen.across.at!), up: Math.abs(asked.up - seen.up.at!) } : null
  const missed = off && Math.max(off.across, off.up) > 0.15
  return (
    <section aria-label={idea.text} className="animate-agent-in motion-reduce:animate-none">
      <div className="flex items-start gap-2">
        <div className="mr-auto min-w-0">
          {idea.picture && <img src={idea.picture} alt={idea.text} className="mb-3 w-32 rounded-md shadow-lift" />}
          <h3 className={cn("font-semibold tracking-tight text-balance wrap-anywhere", idea.picture || idea.text.length > 24 ? "text-lg/6" : "text-3xl/9")}>{idea.text}</h3>
        </div>
        <button type="button" aria-label="Close" className={cn(quiet, "-mt-1 -mr-2 w-9 px-0")} onClick={onClose}>
          <X aria-hidden />
        </button>
      </div>
      {idea.note && <p className="mt-1 text-sm/5.5 text-pretty text-muted-foreground">{idea.note}</p>}
      {idea.by === "person" && <p className="mt-1 text-xs text-muted-foreground">Added by you</p>}

      <div className="mt-5 space-y-4">
        {sides.map((side) => (
          <Track key={`${side}${arrow(directions[side])}`} idea={idea} direction={directions[side]} waiting={waiting[side]} onPlace={(at) => onMove({ [side]: at })} />
        ))}
      </div>

      {missed && guessed && (
        <div className="mt-4 rounded-xl bg-muted p-3 text-sm/5.5">
          You asked for “{describeSpot(asked!, directions).toLowerCase()}”. The AI made this, then placed it somewhere else itself.
          <button type="button" className={cn(outlined, "mt-2 flex")} onClick={() => onRetry(asked!)}>
            Try that spot again
          </button>
        </div>
      )}
      {idea.unchecked && <Unchecked className="mt-4">{idea.unchecked}</Unchecked>}

      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" aria-pressed={idea.kept ?? false} className={idea.kept ? outlined : solid} onClick={onKeep}>
          {idea.kept ? (
            <>
              <Check aria-hidden /> Kept
            </>
          ) : (
            `Keep this ${what.one}`
          )}
        </button>
        {guessed && settled && (
          <button type="button" className={outlined} onClick={() => onMove({ across: seen.across.at!, up: seen.up.at! })}>
            It’s in the right place
          </button>
        )}
        {sides.some((side) => seen[side].ai && seen[side].yours !== undefined) && (
          <button type="button" className={outlined} onClick={onRelease}>
            Back to the AI’s guess
          </button>
        )}
        <button type="button" aria-label={`Remove ${idea.text}`} className={cn(quiet, "w-9 px-0")} onClick={onRemove}>
          <Trash2 aria-hidden />
        </button>
      </div>
    </section>
  )
}

// ---- What the AI is doing ----

function RunLine({ run, what, onStop, onAgain }: { run: PlacingRun; what: Words; onStop: () => void; onAgain: () => void }) {
  const left = run.ids.length - run.done
  const many = (count: number) => `${count} ${count === 1 ? what.one : what.many}`
  if (run.status === "running") {
    return (
      <div className="flex items-center gap-3 text-sm">
        <span className="mr-auto min-w-0 animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_40%,var(--foreground)_50%,var(--muted-foreground)_60%)] bg-size-[250%_100%] bg-clip-text text-transparent motion-reduce:animate-none">
          The AI is placing {many(run.ids.length)} from {arrow(run.direction)}
        </span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {run.done} of {run.ids.length}
        </span>
        <button type="button" className={cn(quiet, "-my-2")} onClick={onStop}>
          Stop
        </button>
      </div>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className={cn("mr-auto min-w-0", flagged)}>
        {run.status === "failed" ? "The AI stopped working" : "You stopped the AI"} with {many(left)} left to place from {arrow(run.direction)}.
      </span>
      <button type="button" className={cn(outlined, "-my-1")} onClick={onAgain}>
        Place the rest
      </button>
    </div>
  )
}

function MakingLine({ making, what, onCancel, onAgain }: { making: Making; what: Words; onCancel: () => void; onAgain: () => void }) {
  const spot = describeSpot(making.asked.spot, making.asked.directions).toLowerCase()
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className={cn("mr-auto min-w-0", making.status === "failed" ? flagged : "text-muted-foreground")}>
        {making.status === "failed" ? `No ${what.one} for “${spot}”. ${making.problem}` : `Making the missing ${what.one}: ${spot}`}
      </span>
      {making.status === "failed" && (
        <button type="button" className={cn(outlined, "-my-1")} onClick={onAgain}>
          Try again
        </button>
      )}
      <button type="button" className={cn(quiet, "-my-1")} onClick={onCancel}>
        {making.status === "failed" ? "Dismiss" : "Stop"}
      </button>
    </div>
  )
}

// ---- The whole tool ----

export type OptionSpaceProps = Omit<React.ComponentProps<"div">, "title" | "children"> & {
  /** What the ideas are for, such as "A name for a night train". */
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
  /** Gives the kept ideas to your app. Without it there is only the list of kept ideas. */
  onUse?: (kept: Idea[]) => void | Promise<unknown>
  /** What the button for `onUse` does, such as "Copy". */
  useLabel?: string
  /** What nobody checked about any of these ideas, such as "Nobody checked if these names are taken." */
  unchecked?: string
  /** Lets people type their own ideas. */
  canAdd?: boolean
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
  className,
  ...props
}: OptionSpaceProps) {
  const space = useOptionSpace({ ideas: defaultIdeas, directions: defaultDirections, judge, make, onIdeasChange })
  const { ideas, directions, runs, makings, removed } = space
  const [chosenId, setChosenId] = React.useState<string | null>(null)
  const [pin, setPin] = React.useState<Spot | null>(null)
  const map = React.useRef<HTMLDivElement>(null)
  const [using, setUsing] = React.useState<"no" | "busy" | "done" | "failed">("no")
  const [own, setOwn] = React.useState("")
  const [showLost, setShowLost] = React.useState(false)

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
  const busy = runs.some((run) => run.status === "running")
  const crowd = busy || spots.length < 8 ? null : crowdedFifth(spots)
  const score = judgeAgainstYou(ideas, directions)
  const kept = ideas.filter((idea) => idea.kept)
  const chosen = ideas.find((idea) => idea.id === chosenId)
  const open = makings.flatMap((making) => askedSpot(making.asked, directions) ?? [])

  const choose = (id: string | null) => {
    setChosenId(id)
    if (id) setPin(null)
  }
  const makeAt = async (spot: Spot, aspect = 1.6) => {
    setPin(null)
    setChosenId(null)
    const id = await space.make(spot, aspect)
    if (id) setChosenId(id)
  }
  const missing = (direction: Direction) => ideas.filter((idea) => readPlace(idea, direction).at === null && readPlace(idea, direction).ai !== null).length
  const setDirection = (side: Side, direction: Direction) => {
    setPin(null)
    setShowLost(false)
    space.setDirections({ ...directions, [side]: direction })
  }
  const hand = async () => {
    setUsing("busy")
    try {
      await onUse?.(kept)
      setUsing("done")
    } catch {
      setUsing("failed")
    }
  }

  return (
    <div data-slot="option-space" className={cn("@container", className)} {...props}>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <h2 className="mr-auto text-xl font-semibold tracking-tight text-balance">{title}</h2>
        <div className="relative flex max-w-full flex-wrap gap-2 @max-lg:w-full">
          {sides.map((side) => (
            <DirectionPicker key={side} side={side} directions={directions} suggestions={suggestions} missing={missing} what={what} onPick={(direction) => setDirection(side, direction)} />
          ))}
        </div>
      </header>

      <div className="mt-4 grid items-start gap-x-6 gap-y-5 @4xl:grid-cols-[minmax(0,1fr)_18rem]">
        <div ref={map} className="min-w-0 scroll-mt-4">
          <SpaceMap
            items={items}
            directions={directions}
            makings={makings}
            chosenId={chosenId}
            one={what.one}
            pin={pin}
            onPin={setPin}
            onChoose={choose}
            onMake={(spot, aspect) => void makeAt(spot, aspect)}
            onMove={space.move}
          />
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs/5 text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="size-2.25 rounded-full border-[1.5px] border-foreground/70" /> Where the AI thinks it sits
            </span>
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="size-2.25 rounded-full bg-foreground" /> Where you put it
            </span>
            <span className="@max-lg:hidden">The larger it is, the further from the others</span>
          </div>
          <div role="status" className="mt-3 space-y-3 empty:hidden">
            {runs.map((run) => (
              <RunLine key={run.id} run={run} what={what} onStop={() => space.stopRun(run.id)} onAgain={space.fill} />
            ))}
            {makings.map((making) => (
              <MakingLine
                key={making.id}
                making={making}
                what={what}
                onCancel={() => space.cancelMaking(making.id)}
                onAgain={() => {
                  space.cancelMaking(making.id)
                  void makeAt(askedSpot(making.asked, directions) ?? making.asked.spot)
                }}
              />
            ))}
            {removed && (
              <div className="flex items-center gap-3 text-sm text-muted-foreground">
                <span className="min-w-0 truncate">Removed “{removed.idea.text}”.</span>
                <button type="button" className={cn(quiet, "-my-2")} onClick={space.restore}>
                  Undo
                </button>
              </div>
            )}
          </div>
          {lost.length > 0 && (
            <div className="mt-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Unchecked className="mr-auto text-sm/5.5">
                  {lost.length} {lost.length === 1 ? `${what.one} is` : `${what.many} are`} not on this map, because the AI hasn’t said where {lost.length === 1 ? "it sits" : "they sit"}.
                </Unchecked>
                <button type="button" aria-expanded={showLost} className={cn(quiet, "-my-1")} onClick={() => setShowLost(!showLost)}>
                  {showLost ? "Hide" : "Show"}
                </button>
              </div>
              {showLost && (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {lost.map((idea) => (
                    <li key={idea.id}>
                      <button type="button" aria-pressed={idea.id === chosenId} onClick={() => choose(idea.id)} className="rounded-lg border bg-card px-2 py-1 text-sm transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
                        {idea.picture ? <img src={idea.picture} alt={idea.text} className="h-10" /> : idea.text}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <aside aria-label="About this map" className="min-w-0 space-y-6">
          {chosen ? (
            <Detail
              key={chosen.id}
              idea={chosen}
              directions={directions}
              waiting={{ across: waiting.across.has(chosen.id), up: waiting.up.has(chosen.id) }}
              what={what}
              onMove={(spot) => space.move(chosen.id, spot)}
              onRelease={() => space.release(chosen.id)}
              onKeep={() => {
                space.keep(chosen.id)
                setUsing("no")
              }}
              onRemove={() => {
                space.remove(chosen.id)
                setChosenId(null)
              }}
              onRetry={(spot) => void makeAt(spot)}
              onClose={() => setChosenId(null)}
            />
          ) : (
            <section aria-label="Overview">
              {(crowd || busy) && (
                <div className="min-h-21">
                  {crowd ? (
                    <>
                      <p className="text-3xl/9 font-semibold tracking-tight tabular-nums">
                        {crowd.count} of {spots.length}
                      </p>
                      <p className="mt-1 text-sm/5.5 text-pretty text-muted-foreground">
                        {what.many} sit in one fifth of the map: {describeSpot(crowd.middle, directions).toLowerCase()}.
                      </p>
                    </>
                  ) : (
                    <p className="text-sm/5.5 text-pretty text-muted-foreground">Where the {what.many} crowd together shows here once the AI has placed them all.</p>
                  )}
                </div>
              )}
              <button type="button" className={cn(outlined, "mt-4")} disabled={busy} onClick={() => {
                  setPin(emptiestSpot([...spots, ...open]))
                  // On a phone the map is above this button.
                  map.current?.scrollIntoView?.({ block: "nearest" })
                }}>
                <LocateFixed aria-hidden /> Find the emptiest spot
              </button>
              {score && (
                <div className="mt-6 text-sm/5.5">
                  <p>
                    On the {score.ideas === 1 ? what.one : `${score.ideas} ${what.many}`} you placed, the AI was {score.off < 0.005 ? "exactly right" : `off by ${Math.max(1, Math.round(score.off * 100))}% of the map on average`}.
                  </p>
                  <button type="button" className={cn(outlined, "mt-2")} disabled={busy} onClick={space.placeAgain}>
                    <Pencil aria-hidden /> Let it learn from that
                  </button>
                </div>
              )}
            </section>
          )}

          {canAdd && !chosen && (
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                if (!own.trim()) return
                choose(space.add(own))
                setOwn("")
              }}
            >
              <input aria-label={`Add your own ${what.one}`} placeholder={`Add your own ${what.one}`} value={own} onChange={(event) => setOwn(event.target.value)} className={input} />
              <button type="submit" aria-label="Add it" disabled={!own.trim()} className={cn(outlined, "size-10 px-0")}>
                <Plus aria-hidden />
              </button>
            </form>
          )}

          {kept.length > 0 && (
            <section aria-label={`Kept ${what.many}`} className="border-t pt-5">
              <h3 className="text-xs text-muted-foreground">Kept</h3>
              <ul className={cn("mt-2", kept.some((idea) => idea.picture) ? "flex flex-wrap gap-2" : "-mx-2")}>
                {kept.map((idea) => (
                  <li key={idea.id}>
                    <button type="button" aria-label={idea.text} onClick={() => choose(idea.id)} className={cn("rounded-lg text-left font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring", !idea.picture && "w-full px-2 py-1 hover:bg-muted")}>
                      {idea.picture ? <img src={idea.picture} alt="" className="w-12 rounded-[3px]" /> : idea.text}
                    </button>
                  </li>
                ))}
              </ul>
              {onUse && (
                <button type="button" className={cn(solid, "mt-3")} disabled={using === "busy"} onClick={() => void hand()}>
                  {using === "done" && <Check aria-hidden />}
                  {using === "done" ? "Done" : `${useLabel} ${kept.length} ${kept.length === 1 ? what.one : what.many}`}
                </button>
              )}
              {using === "failed" && (
                <p role="alert" className={cn("mt-2 text-xs", flagged)}>
                  That didn’t work. Try again.
                </p>
              )}
            </section>
          )}
          {unchecked && <Unchecked>{unchecked}</Unchecked>}
        </aside>
      </div>
    </div>
  )
}
