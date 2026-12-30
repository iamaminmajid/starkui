"use client"

import * as React from "react"
import { FileText, RotateCcw, TriangleAlert } from "lucide-react"

import type { Source } from "@/registry/default/components/sources"
import type { AnsweringAgent } from "@/registry/default/lib/agent-answers"
import {
  followedOthers,
  originOf,
  originsOf,
  positionsAt,
  readVote,
  tally,
  type VoteAnswer,
  type VoteEvidence,
  type VoteMove,
  type VotePosition,
  type VoteRound,
  type VoteTally,
} from "@/registry/default/lib/agent-vote"
import { cn } from "@/lib/utils"

export type VoteSource = Source & VoteEvidence

export type AgentVoteProps = Omit<React.ComponentProps<"section">, "children"> & {
  /** The question every agent got. */
  question: string
  /** The vote is open for as long as one agent has the status "working". */
  agents: AnsweringAgent[]
  /** Every answer that came up. Each one gets its own lane. */
  answers: VoteAnswer[]
  /** What happened, in order. Add a round when agents take or change a position, and the lines move on. */
  rounds: VoteRound[]
  /** Every source the agents used. Set `basedOn` on a source that only repeats another one. */
  sources: VoteSource[]
  /** How many rounds you expect. Leaves room on the right, so the lines don't get narrower while they grow. */
  expectedRounds?: number
  /** Below the vote, for example a button that lets a person settle it. */
  footer?: React.ReactNode
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`
const listNames = new Intl.ListFormat("en-GB", { type: "conjunction" })
const roundName = (round: VoteRound, index: number) => round.label ?? (index === 0 ? "Start" : `Round ${index + 1}`)
const roundOf = (rounds: VoteRound[], index: number) =>
  rounds[index]!.label ? `${rounds[index]!.label} (${index + 1} of ${rounds.length})` : `Round ${index + 1} of ${rounds.length}`
const initials = (name: string) => {
  const words = name.trim().split(/\s+/)
  return words.length > 1 ? (words[0]![0]! + words[1]![0]!).toUpperCase() : name.trim().slice(0, 2)
}

const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"
/** Solid, because words on a lane hide the lines behind them. In dark, `muted` is too close to the card. */
const laneColor = "bg-muted dark:bg-[color-mix(in_oklab,var(--foreground)_6%,var(--card))]"
const small =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[0.8125rem] font-medium transition-[transform,background-color,color] active:scale-97 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"

/* Sizes of the drawing, in pixels. */
const head = 26
const overlap = 21
const slotHeight = 32
const laneTop = 34
const laneBottom = 7
const laneGap = 6
const padStart = 22
const padEnd = 14
const minStep = 34

const easeInOut = (x: number) => x * x * (3 - 2 * x)

/** Height along the curve that `bend` draws, for a share of its width. Keeps an agent exactly on its line. */
function alongBend(share: number) {
  let low = 0
  let high = 1
  for (let i = 0; i < 14; i++) {
    const u = (low + high) / 2
    if (1.5 * u - 1.5 * u * u + u * u * u < share) low = u
    else high = u
  }
  return easeInOut((low + high) / 2)
}

const bend = (x0: number, y0: number, x1: number, y1: number) =>
  y0 === y1 ? `M${x0} ${y0}H${x1}` : `M${x0} ${y0}C${(x0 + x1) / 2} ${y0} ${(x0 + x1) / 2} ${y1} ${x1} ${y1}`

/** Moves numbers to new values. The first one is the time and moves evenly, the others ease. A new `size` jumps. */
function useGlide(target: number[], size: number) {
  const [values, setValues] = React.useState(target)
  const current = React.useRef(target)
  const lastSize = React.useRef(size)
  const key = target.join()

  React.useEffect(() => {
    const to = key.split(",").map(Number)
    const from = current.current
    const set = (next: number[]) => {
      current.current = next
      setValues(next)
    }
    const resized = lastSize.current !== size
    lastSize.current = size
    if (from.join() === key) return
    if (resized || from.length !== to.length || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return set(to)

    const duration = Math.abs(to[0]! - from[0]!) > 1 ? 450 : 750
    let frame = 0
    let start: number | null = null
    const tick = (now: number) => {
      start ??= now
      const share = Math.min(1, (now - start) / duration)
      set(share === 1 ? to : to.map((end, i) => from[i]! + (end - from[i]!) * (i === 0 ? share : easeInOut(share))))
      if (share < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [key, size])

  return values.length === target.length ? values : target
}

type Place = { lane: number; slot: number; order: number; group: number; checked: boolean }

/** Decides where every agent is drawn in every round. Agents that share a source share a line. */
function placeAgents(tallies: VoteTally[][], agents: AnsweringAgent[]) {
  const lanes = (tallies[0]?.length ?? 0) + 1
  const slots = Array.from({ length: lanes }, () => 1)
  let largest = 1
  let before = new Map<string, Place>()

  const places = tallies.map((round) => {
    const now = new Map<string, Place>()
    round.forEach((entry, lane) => {
      const rank = (ids: string[]) =>
        Math.min(...ids.map((id) => (before.get(id)?.lane === lane ? before.get(id)!.slot : slots[lane]! + agents.findIndex((agent) => agent.id === id))))
      // Lines that stay keep their order, so only agents that change their mind cross others.
      const groups = [...entry.groups].sort((a, b) => rank(a.agentIds) - rank(b.agentIds))
      groups.forEach((group, slot) => {
        // Agents that were here first stay first.
        const stayed = (id: string) => before.get(id)?.lane === lane
        const ids = [...group.agentIds].sort((a, b) => Number(stayed(b)) - Number(stayed(a)))
        ids.forEach((id, order) =>
          now.set(id, { lane, slot, order, group: group.agentIds.length, checked: group.sourceIds.length > 0 })
        )
        largest = Math.max(largest, group.agentIds.length)
      })
      slots[lane] = Math.max(slots[lane]!, groups.length)
    })
    const silent = agents.filter((agent) => !now.has(agent.id))
    silent.forEach((agent, order) => now.set(agent.id, { lane: lanes - 1, slot: 0, order, group: silent.length, checked: true }))
    largest = Math.max(largest, silent.length)
    before = now
    return now
  })
  return { places, slots, largest }
}

type TracksProps = {
  agents: AnsweringAgent[]
  answers: VoteAnswer[]
  tallies: VoteTally[][]
  /** The round to show. The drawing moves there. */
  shown: number
  /** Agents may still answer after the round that is shown. */
  working: boolean
  expectedRounds: number
  selected: string | null
  onSelect: (agentId: string) => void
}

/** The lanes and the lines. One line is one voice: agents that share a source run together. */
function Tracks({ agents, answers, tallies, shown, working, expectedRounds, selected, onSelect }: TracksProps) {
  const box = React.useRef<HTMLDivElement>(null)
  const clipId = React.useId()
  const [width, setWidth] = React.useState(560)

  React.useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    const measure = () => element.clientWidth > 0 && setWidth(element.clientWidth)
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const { places, slots, largest } = React.useMemo(() => placeAgents(tallies, agents), [tallies, agents])
  const silentLane = answers.length
  // The lane for agents without an answer goes away when it was never needed.
  const hasSilent = places.some((round) => [...round.values()].some((place) => place.lane === silentLane))
  const heights = slots.map((count, lane) => (lane === silentLane && !hasSilent ? 0 : laneTop + count * slotHeight + laneBottom))

  const room = Math.max(minStep, width - padStart - head / 2 - (largest - 1) * overlap - padEnd)
  // As many rounds as fit. With more, the lines move out on the left.
  const span = Math.min(Math.max(expectedRounds, tallies.length, 2) - 1, Math.max(1, Math.floor(room / minStep)))
  const [time = 0, step = 0, ...laneHeights] = useGlide([shown, room / span, ...heights], width)

  const tops: number[] = []
  let total = 0
  for (const height of laneHeights) {
    tops.push(total)
    if (height > 0) total += height + laneGap
  }
  total -= laneGap

  const shift = Math.max(0, time - span) * step
  const xAt = (round: number) => padStart + round * step - shift
  const yAt = (place: Place) => tops[place.lane]! + laneTop + (place.slot + 0.5) * slotHeight
  const last = places.length - 1
  const base = Math.min(Math.floor(time), last)
  const next = Math.min(base + 1, last)
  const share = time - base
  const now = places[shown]!
  const settled = Math.abs(time - shown) < 0.001

  const ordered = selected === null ? agents : [...agents].sort((a, b) => Number(a.id === selected) - Number(b.id === selected))
  // Agents on the same line would draw it twice.
  const drawn = new Set<string>()

  return (
    <div ref={box} data-slot="agent-vote-tracks" className="relative overflow-hidden" style={{ height: total }}>
      <ul aria-label="Answers">
        {[...answers, null].map((answer, lane) => {
          if (heights[lane] === 0) return null
          const entry = tallies[shown]![lane]
          const names = agents.filter((agent) => now.get(agent.id)!.lane === lane).map((agent) => agent.name)
          const missing = answer === null && !working && names.length > 0
          const unchecked = entry !== undefined && names.length > 0 && entry.sources === 0
          return (
            <li
              key={answer?.id ?? "none"}
              data-slot="agent-vote-lane"
              className={cn("absolute inset-x-0 rounded-xl", answer === null ? "border border-dashed" : laneColor)}
              style={{ top: tops[lane], height: laneHeights[lane] }}
            >
              {/* In front of the lines, so a line that passes never crosses the words. */}
              <div className="pointer-events-none absolute inset-x-0 top-0 z-1 flex items-baseline justify-between gap-3 px-2 pt-1.5">
                <span
                  className={cn(
                    "min-w-0 truncate rounded-md px-1.5 transition-[color] duration-300 motion-reduce:transition-none",
                    answer === null ? "bg-card" : cn(laneColor, "font-medium"),
                    names.length === 0 || answer === null ? "text-muted-foreground" : "text-foreground"
                  )}
                  title={answer?.text}
                >
                  {answer?.text ?? (working ? "No answer yet" : "No answer")}
                </span>
                <span
                  className={cn(
                    "shrink-0 rounded-md px-1.5 text-xs/5 tabular-nums",
                    answer === null ? "bg-card" : laneColor,
                    missing || unchecked ? "font-medium text-attention" : "text-muted-foreground"
                  )}
                >
                  {names.length === 0 ? (answer === null ? "Nobody" : "No agents") : plural(names.length, "agent")}
                  {entry && names.length > 0 && (unchecked ? ", not checked" : `, ${plural(entry.sources, "source")}`)}
                  {names.length > 0 && <span className="sr-only">: {listNames.format(names)}</span>}
                </span>
              </div>
            </li>
          )
        })}
      </ul>

      <svg aria-hidden width={width} height={Math.max(0, total)} className="pointer-events-none absolute inset-0">
        <clipPath id={clipId}>
          <rect x="0" y="0" width={Math.max(0, xAt(time))} height={Math.max(0, total)} />
        </clipPath>
        <g clipPath={`url(#${clipId})`} fill="none" strokeWidth="2">
          {ordered.map((agent) => {
            const active = agent.id === selected
            return places.map((round, index) => {
              const to = round.get(agent.id)!
              const from = index === 0 ? to : places[index - 1]!.get(agent.id)!
              const d = bend(index === 0 ? 0 : xAt(index - 1), yAt(from), xAt(index), yAt(to))
              if (!active && drawn.has(d)) return null
              drawn.add(d)
              const silent = to.lane === silentLane
              return (
                <path
                  key={`${agent.id}-${index}`}
                  data-agent={agent.id}
                  d={d}
                  strokeDasharray={silent ? "2 5" : to.checked ? undefined : "5 4"}
                  className={cn(
                    "transition-[stroke,opacity] duration-200 motion-reduce:transition-none",
                    !to.checked
                      ? "stroke-attention"
                      : active
                        ? "stroke-foreground"
                        : "stroke-[color-mix(in_oklab,var(--foreground)_30%,var(--muted))]",
                    selected !== null && !active && "opacity-40"
                  )}
                />
              )
            })
          })}
          {/* A dot where an agent changed its mind. */}
          {agents.flatMap((agent) =>
            places.map((round, index) => {
              const place = round.get(agent.id)!
              const from = places[index - 1]?.get(agent.id)
              if (!from || from.lane === place.lane) return null
              return (
                <circle
                  key={`${agent.id}-${index}`}
                  cx={xAt(index)}
                  cy={yAt(place)}
                  r="3"
                  strokeWidth="0"
                  className={cn(
                    place.checked ? "fill-foreground" : "fill-attention",
                    "transition-opacity duration-200 motion-reduce:transition-none",
                    selected !== null && selected !== agent.id && "opacity-25"
                  )}
                />
              )
            })
          )}
        </g>
      </svg>

      {/* One shell around agents that share a source. */}
      {[...now].map(([id, place]) =>
        place.order === 0 && place.group > 1 && place.lane !== silentLane ? (
          <span
            key={id}
            aria-hidden
            data-slot="agent-vote-shared"
            className={cn(
              "absolute rounded-full border bg-card shadow-xs transition-opacity duration-200 motion-reduce:transition-none",
              settled ? "opacity-100" : "opacity-0"
            )}
            style={{
              left: xAt(shown) - head / 2 - 4,
              top: yAt(place) - head / 2 - 4,
              width: head + (place.group - 1) * overlap + 8,
              height: head + 8,
            }}
          />
        ) : null
      )}

      {/* The agents themselves. The buttons below the lanes do the same for keyboards and screen readers. */}
      {agents.map((agent) => {
        const from = places[base]!.get(agent.id)!
        const to = places[next]!.get(agent.id)!
        const place = share > 0.5 ? to : from
        const y = yAt(from) + (yAt(to) - yAt(from)) * alongBend(share)
        const x = xAt(time) + (from.order + (to.order - from.order) * share) * overlap
        const active = agent.id === selected
        const alert = !place.checked || (place.lane === silentLane && !working)
        return (
          <span
            key={agent.id}
            aria-hidden
            data-slot="agent-vote-head"
            title={agent.name}
            onClick={() => onSelect(agent.id)}
            className={cn(
              "absolute top-0 left-0 grid cursor-pointer place-items-center rounded-full border text-[0.6875rem] leading-none font-semibold select-none transition-[background-color,color,border-color] duration-200 motion-reduce:transition-none",
              active
                ? "z-3 border-primary bg-primary text-primary-foreground"
                : cn("z-2 bg-background shadow-xs dark:bg-[color-mix(in_oklab,var(--foreground)_14%,var(--card))]", alert && "border-dashed border-attention text-attention")
            )}
            style={{ width: head, height: head, transform: `translate(${x - head / 2}px, ${y - head / 2}px)` }}
          >
            {initials(agent.name)}
          </span>
        )
      })}
    </div>
  )
}

/** The vote in one or two sentences. Says what the numbers rest on, not only who has more. */
function Verdict({ tallies, agents }: { tallies: VoteTally[]; agents: number }) {
  const { leading, strongerElsewhere } = readVote(tallies)
  const [first] = leading
  if (!first) return <>No agent has an answer{agents > 0 ? " yet" : ""}.</>
  if (leading.length > 1)
    return (
      <>
        <strong>The agents are split.</strong>{" "}
        {listNames.format(leading.map((entry) => `${entry.agentIds.length} say ${entry.answer.text}`))}.
      </>
    )

  const count = first.agentIds.length
  const all = count === 2 ? "both" : `all ${count}`
  return (
    <>
      <strong>
        {count} of {plural(agents, "agent")} {count === 1 ? "says" : "say"} {first.answer.text}
      </strong>
      {first.sources === 0 ? (
        <span className="text-attention">, without a checked source.</span>
      ) : count === 1 ? (
        "."
      ) : first.sources === 1 && first.withoutSource.length === 0 ? (
        `, but ${all} rely on one source.`
      ) : (
        `, based on ${plural(first.sources, "source")}.`
      )}
      {strongerElsewhere.map((entry) => (
        <React.Fragment key={entry.answer.id}>
          {" "}
          {entry.answer.text} has fewer agents but {first.sources === 0 ? plural(entry.sources, "checked source") : `more sources (${entry.sources})`}.
        </React.Fragment>
      ))}
    </>
  )
}

export function AgentVote({
  question,
  agents,
  answers,
  rounds,
  sources,
  expectedRounds = 5,
  footer,
  className,
  ...props
}: AgentVoteProps) {
  // Null follows the newest round.
  const [picked, setPicked] = React.useState<number | null>(null)
  const [playing, setPlaying] = React.useState(false)
  const [selected, setSelected] = React.useState<string | null>(null)

  const last = rounds.length - 1
  const shown = picked === null ? last : Math.min(picked, last)
  const working = agents.filter((agent) => agent.status === "working")
  const open = working.length > 0

  React.useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => {
      if (shown < last) return setPicked(shown + 1)
      setPicked(null)
      setPlaying(false)
    }, 1200)
    return () => clearTimeout(timer)
  }, [playing, shown, last])

  const positions = React.useMemo(() => rounds.map((_, index) => positionsAt(rounds, index, agents)), [rounds, agents])
  const tallies = React.useMemo(() => positions.map((entry) => tally(answers, entry, sources)), [positions, answers, sources])

  const nameOf = (id: string) => agents.find((agent) => agent.id === id)?.name ?? id
  const answerOf = (id: string | null | undefined) => answers.find((answer) => answer.id === id)?.text
  const sourceOf = (id: string) => sources.find((source) => source.id === id)

  const agentSelected = agents.find((agent) => agent.id === selected)
  const toggle = (id: string) => setSelected(selected === id ? null : id)

  /** What an agent did in a round, after its name. */
  const describe = (move: VoteMove, index: number) => {
    const before: VotePosition | undefined = positions[index - 1]?.find((position) => position.agentId === move.agentId)
    const from = answerOf(before?.answerId)
    const to = answerOf(move.answerId)
    if (to === undefined) return from === undefined ? "has no answer" : `took back ${from}`
    if (from === to) return `still says ${to}`
    return from === undefined ? `says ${to}` : `moved from ${from} to ${to}`
  }

  const renderMove = (move: VoteMove, index: number, full: boolean) => {
    const used = (move.sourceIds ?? []).map((id) => ({ id, source: sourceOf(id) }))
    const noEvidence = answerOf(move.answerId) !== undefined && originsOf(move, sources).length === 0
    return (
      <>
        <p className="text-pretty">
          <span className="font-medium">
            {full ? roundName(rounds[index]!, index) : nameOf(move.agentId)}
            {full && ":"}
          </span>{" "}
          {describe(move, index)}. {move.reason && <span className="text-muted-foreground">{move.reason}</span>}
        </p>
        {full
          ? used.map(({ id, source }) => {
              if (!source) return null
              const { id: origin, checked } = originOf(id, sources)
              return (
                <div key={id} className={cn("mt-1.5 flex gap-2 rounded-lg px-3 py-2", laneColor)}>
                  <span aria-hidden className={cn("mt-[3px] shrink-0 [&_svg]:size-3.5 [&_svg]:stroke-[1.75]", checked ? "text-muted-foreground" : "text-attention")}>
                    {checked ? (source.icon ?? <FileText />) : <TriangleAlert />}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap gap-x-2">
                      <span className="font-medium">
                        {!checked && <span className="text-attention">Not checked: </span>}
                        {source.title}
                      </span>
                      {source.meta && <span className="text-muted-foreground">{source.meta}</span>}
                    </div>
                    <div className="text-muted-foreground [&_strong]:font-medium [&_strong]:text-foreground">{source.excerpt}</div>
                    {origin !== id && (
                      <div className="font-medium">Repeats {sourceOf(origin)?.title ?? "another source"}, so they count as one.</div>
                    )}
                  </div>
                </div>
              )
            })
          : used.length > 0 &&
            !noEvidence && (
              <p className="text-xs/5 text-muted-foreground">Source: {listNames.format(used.map(({ id, source }) => source?.title ?? id))}</p>
            )}
        {followedOthers(rounds, index, move, agents, sources) && !noEvidence && (
          <p className="mt-1 font-medium">It brought no new source.</p>
        )}
        {noEvidence && <p className="mt-1 font-medium text-attention">No checked source.</p>}
      </>
    )
  }

  if (last < 0 || agents.length === 0)
    return (
      <section
        aria-label={question}
        data-slot="agent-vote"
        className={cn("rounded-2xl border bg-card px-4.5 py-3.5 text-sm text-card-foreground shadow-xs", className)}
        {...props}
      >
        <div className="font-semibold">{question}</div>
        <div className={cn("mt-0.5 w-fit text-[0.8125rem]/5", open ? shine : "text-muted-foreground")}>
          {open ? `${plural(agents.length, "agent")} ${agents.length === 1 ? "is" : "are"} looking for an answer` : "No agent answered."}
        </div>
      </section>
    )

  const final = positions[last]!
  const silent = final.filter((position) => answerOf(position.answerId) === undefined)
  const unproven = tallies[last]!.flatMap((entry) => entry.withoutSource)
  const story = agentSelected
    ? rounds.slice(0, shown + 1).flatMap((round, index) => round.moves.filter((move) => move.agentId === selected).map((move) => ({ move, index })))
    : // An agent that is still looking is already in its own lane.
      rounds[shown]!.moves.filter((move) => shown > 0 || move.answerId !== null).map((move) => ({ move, index: shown }))

  return (
    <section
      aria-label={question}
      data-slot="agent-vote"
      data-open={open}
      className={cn("relative rounded-2xl border bg-card text-sm text-card-foreground shadow-xs", className)}
      {...props}
    >
      <header className="@container px-4.5 pt-3.5 pb-3">
        <h3 className="font-semibold text-pretty">{question}</h3>
        {/* Keeps its height while the words change, so the lanes below stay where they are. */}
        <p role="status" className="mt-0.5 min-h-10 text-pretty @max-md:min-h-15 text-muted-foreground [&_strong]:font-medium [&_strong]:text-foreground">
          <Verdict tallies={tallies[shown]!} agents={agents.length} />
        </p>
      </header>

      <div className="px-2.5">
        <Tracks
          agents={agents}
          answers={answers}
          tallies={tallies}
          shown={shown}
          working={open || shown < last}
          expectedRounds={expectedRounds}
          selected={selected}
          onSelect={toggle}
        />
      </div>

      <div className="flex min-h-11 items-center gap-3 px-4.5 pt-1.5">
        {last > 0 && (
          <>
            {!open && (
              <button
                type="button"
                onClick={() => {
                  setPicked(0)
                  setPlaying(true)
                }}
                className={cn(small, "-ml-2 text-muted-foreground hover:bg-muted hover:text-foreground")}
              >
                <RotateCcw aria-hidden className="size-3.5 stroke-[1.75]" /> Replay
              </button>
            )}
            <input
              type="range"
              aria-label="Go to a round"
              aria-valuetext={roundOf(rounds, shown)}
              min={0}
              max={last}
              step={1}
              value={shown}
              onChange={(event) => {
                const value = Number(event.target.value)
                setPlaying(false)
                setPicked(value === last ? null : value)
              }}
              className={cn(
                "h-8 min-w-0 flex-1 cursor-pointer appearance-none rounded-lg bg-transparent focus-visible:outline-2 focus-visible:outline-ring",
                "[&::-webkit-slider-runnable-track]:h-0.5 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-border",
                "[&::-webkit-slider-thumb]:-mt-1.75 [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary",
                "[&::-moz-range-track]:h-0.5 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-border",
                "[&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-primary"
              )}
            />
          </>
        )}
        <span className={cn("shrink-0 text-[0.8125rem]/5 tabular-nums", open && picked === null ? cn(shine, "font-medium") : "text-muted-foreground")}>
          {open && picked === null ? `${plural(working.length, "agent")} still working` : roundOf(rounds, shown)}
        </span>
      </div>

      <div className="border-t px-4.5 pt-3 pb-4">
        <div role="group" aria-label="Follow one agent" className="-mx-1 flex flex-wrap gap-1">
          {agents.map((agent) => {
            const active = agent.id === selected
            return (
              <button
                key={agent.id}
                type="button"
                aria-pressed={active}
                title={agent.detail}
                onClick={() => toggle(agent.id)}
                className={cn(small, "gap-1.5", active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}
              >
                <span aria-hidden className="text-[0.6875rem] font-semibold opacity-60">
                  {initials(agent.name)}
                </span>
                {agent.name}
              </button>
            )
          })}
        </div>
        <div className="mt-2.5 min-h-16 text-[0.8125rem]/5">
          {agentSelected?.detail && <p className="mb-2 text-muted-foreground">{agentSelected.detail}</p>}
          <ul key={selected ?? shown} aria-label={agentSelected ? `What ${agentSelected.name} said` : `What changed: ${roundName(rounds[shown]!, shown)}`} className="space-y-2.5">
            {story.map(({ move, index }) => (
              <li key={`${move.agentId}-${index}`} className="animate-agent-in motion-reduce:animate-none">
                {renderMove(move, index, agentSelected !== undefined)}
              </li>
            ))}
          </ul>
          {story.length === 0 && (
            <p className="text-muted-foreground">{agentSelected ? `${agentSelected.name} has not said anything yet.` : "Nobody changed their mind."}</p>
          )}
        </div>
      </div>

      {!open && silent.length + unproven.length > 0 && (
        <div data-slot="agent-vote-unverified" className="flex gap-2 border-t px-4.5 py-3 text-[0.8125rem]/5 text-foreground [&>svg]:text-attention">
          <TriangleAlert aria-hidden className="mt-[3px] size-3.5 shrink-0 stroke-[1.75]" />
          <ul className="min-w-0 space-y-1">
            {unproven.length > 0 && (
              <li>
                <span className="font-medium text-attention">Not checked:</span> the {unproven.length === 1 ? "answer" : "answers"} from{" "}
                {listNames.format(unproven.map(nameOf))}. Nobody knows if {unproven.length === 1 ? "it is" : "they are"} right.
              </li>
            )}
            {silent.map((position) => (
              <li key={position.agentId}>
                <span className="font-medium text-attention">No answer:</span> {nameOf(position.agentId)}. {position.reason}
              </li>
            ))}
          </ul>
        </div>
      )}
      {footer && <div className="border-t px-4.5 py-3">{footer}</div>}
    </section>
  )
}
