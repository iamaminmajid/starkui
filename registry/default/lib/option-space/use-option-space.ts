"use client"

import * as React from "react"

import {
  compareDirections,
  describeSpot,
  readPlace,
  spotDistance,
  writePlace,
  type Direction,
  type Directions,
  type Idea,
  type Judgment,
  type Spot,
} from "@/registry/default/lib/option-space/option-space-lib"

/** Says where ideas sit on one direction. Yield them one by one, in any order. `at: null` means it can't say. */
export type Judge = (request: {
  direction: Direction
  ideas: Idea[]
  /** Where people put ideas themselves on this direction, as examples to learn from. */
  examples: { idea: Idea; at: number }[]
  signal: AbortSignal
}) => AsyncIterable<{ id: string } & (Judgment | { at: null })>

/** Makes one idea for a spot. Every piece replaces what came before, so text can be shown while it is written. */
export type Make = (request: {
  spot: Spot
  directions: Directions
  /** The spot in words, such as "Very bold, a little long". */
  words: string
  /** The closest ideas, closest first. */
  nearest: Idea[]
  /** Everything already on the map, so nothing is made twice. */
  ideas: Idea[]
  signal: AbortSignal
}) => AsyncIterable<Partial<Pick<Idea, "text" | "note" | "picture" | "unchecked">>>

export type PlacingRun = { id: string; direction: Direction; ids: string[]; done: number; status: "running" | "stopped" | "failed" }
export type Making = { id: string; asked: NonNullable<Idea["asked"]>; draft: Partial<Idea>; status: "running" | "failed"; problem?: string }

type State = { ideas: Idea[]; directions: Directions; runs: PlacingRun[]; makings: Making[]; removed: { idea: Idea; index: number } | null }
type Options = { ideas: Idea[]; directions: Directions; judge: Judge; make: Make; onIdeasChange?: (ideas: Idea[]) => void }

let made = 0
const newId = (kind: string) => `${kind}-${Date.now().toString(36)}-${++made}`
const sides = ["across", "up"] as const

export function useOptionSpace(options: Options) {
  const [state, setState] = React.useState<State>({ ideas: options.ideas, directions: options.directions, runs: [], makings: [], removed: null })
  // Answers arrive long after the render that asked for them, so they read and write the newest state here.
  const now = React.useRef(state)
  const latest = React.useRef(options)
  const controllers = React.useRef(new Map<string, AbortController>())
  React.useLayoutEffect(() => void (latest.current = options))

  const actions = React.useMemo(() => {
    const set = (change: Partial<State>) => {
      const before = now.current
      now.current = { ...before, ...change }
      setState(now.current)
      if (now.current.ideas !== before.ideas) latest.current.onIdeasChange?.(now.current.ideas)
    }
    const setIdea = (id: string, change: (idea: Idea) => Idea) => set({ ideas: now.current.ideas.map((idea) => (idea.id === id ? change(idea) : idea)) })
    const setRun = (id: string, change: Partial<PlacingRun>) => set({ runs: now.current.runs.map((run) => (run.id === id ? { ...run, ...change } : run)) })
    const setMaking = (id: string, change: Partial<Making>) => set({ makings: now.current.makings.map((making) => (making.id === id ? { ...making, ...change } : making)) })
    const start = (id: string) => {
      const controller = new AbortController()
      controllers.current.set(id, controller)
      return controller.signal
    }
    const abort = (id: string) => {
      controllers.current.get(id)?.abort()
      controllers.current.delete(id)
    }

    async function place(direction: Direction, ids: string[]) {
      if (ids.length === 0) return
      const id = newId("run")
      const signal = start(id)
      const left = new Set(ids)
      // An older run that ended early is about the same ideas, so this one replaces it.
      const runs = now.current.runs.filter((run) => run.status === "running" || compareDirections(run.direction, direction) === 0)
      set({ runs: [...runs, { id, direction, ids, done: 0, status: "running" }] })
      try {
        const ideas = now.current.ideas.filter((idea) => left.has(idea.id))
        const examples = now.current.ideas.flatMap((idea) => {
          const { yours } = readPlace(idea, direction)
          return yours === undefined || left.has(idea.id) ? [] : [{ idea, at: yours }]
        })
        for await (const { id: ideaId, ...judgment } of latest.current.judge({ direction, ideas, examples, signal })) {
          if (signal.aborted) return
          if (!left.delete(ideaId)) continue
          const known = judgment.at !== null && Number.isFinite(judgment.at)
          setIdea(ideaId, (idea) => writePlace(idea, direction, { ai: known ? (judgment as Judgment) : null }))
          setRun(id, { done: ids.length - left.size })
        }
        if (signal.aborted) return
        // What it left out, it could not place.
        for (const ideaId of left) setIdea(ideaId, (idea) => (readPlace(idea, direction).ai === undefined ? writePlace(idea, direction, { ai: null }) : idea))
        set({ runs: now.current.runs.filter((run) => run.id !== id) })
      } catch {
        if (!signal.aborted) setRun(id, { status: "failed" })
      } finally {
        controllers.current.delete(id)
      }
    }

    const running = (direction: Direction) => new Set(now.current.runs.flatMap((run) => (run.status === "running" && compareDirections(run.direction, direction) !== 0 ? run.ids : [])))

    /** Asks for every place the map needs and does not have. */
    function fill() {
      for (const side of sides) {
        const direction = now.current.directions[side]
        const busy = running(direction)
        void place(
          direction,
          now.current.ideas.filter((idea) => !busy.has(idea.id) && readPlace(idea, direction).ai === undefined && readPlace(idea, direction).yours === undefined).map((idea) => idea.id)
        )
      }
    }

    async function make(spot: Spot, aspect: number) {
      const id = newId("made")
      const signal = start(id)
      const { directions, ideas } = now.current
      const asked = { spot, directions }
      set({ makings: [...now.current.makings, { id, asked, draft: {}, status: "running" }] })
      const fail = (problem: string) => setMaking(id, { status: "failed", problem })
      try {
        const near = ideas.flatMap((idea) => {
          const [across, up] = [readPlace(idea, directions.across).at, readPlace(idea, directions.up).at]
          return across === null || up === null ? [] : [{ idea, far: spotDistance({ across, up }, spot, aspect) }]
        })
        const nearest = near.sort((a, b) => a.far - b.far).slice(0, 3)
        let draft: Partial<Idea> = {}
        for await (const piece of latest.current.make({ spot, directions, words: describeSpot(spot, directions), nearest: nearest.map(({ idea }) => idea), ideas, signal })) {
          if (signal.aborted) return
          draft = { ...draft, ...piece }
          setMaking(id, { draft })
        }
        if (signal.aborted) return
        const text = draft.text?.trim()
        if (!text) return fail("Nothing came back.")
        const twin = now.current.ideas.find((idea) => idea.text.trim().toLowerCase() === text.toLowerCase())
        if (twin && !draft.picture) return fail(`The AI came up with “${twin.text}” again, which you already have.`)
        set({ ideas: [...now.current.ideas, { ...draft, id, text, by: "ai", asked }], makings: now.current.makings.filter((making) => making.id !== id) })
        // The judge is not told which spot it was made for, so it can say that it missed.
        fill()
        return id
      } catch {
        if (!signal.aborted) fail("The AI stopped before it was finished.")
      } finally {
        controllers.current.delete(id)
      }
    }

    return {
      fill,
      make,
      stopAll() {
        for (const id of [...controllers.current.keys()]) abort(id)
      },
      cancelMaking(id: string) {
        abort(id)
        set({ makings: now.current.makings.filter((making) => making.id !== id) })
      },
      stopRun(id: string) {
        abort(id)
        setRun(id, { status: "stopped" })
      },
      setDirections(directions: Directions) {
        const shown = (direction: Direction) => sides.some((side) => compareDirections(directions[side], direction) !== 0)
        for (const run of now.current.runs) if (!shown(run.direction)) abort(run.id)
        set({ directions, runs: now.current.runs.filter((run) => shown(run.direction)) })
        fill()
      },
      /** Lets the AI place everything again that no person placed, with their places as examples. */
      placeAgain() {
        for (const side of sides) {
          const direction = now.current.directions[side]
          if (!now.current.ideas.some((idea) => readPlace(idea, direction).yours !== undefined)) continue
          const busy = running(direction)
          void place(direction, now.current.ideas.filter((idea) => !busy.has(idea.id) && readPlace(idea, direction).yours === undefined).map((idea) => idea.id))
        }
      },
      move(id: string, spot: Partial<Spot>) {
        const { directions } = now.current
        setIdea(id, (idea) => sides.reduce((next, side) => (spot[side] === undefined ? next : writePlace(next, directions[side], { yours: spot[side] })), idea))
      },
      /** Takes a person's place away again, so the AI's guess counts. */
      release(id: string) {
        const { directions } = now.current
        setIdea(id, (idea) => sides.reduce((next, side) => (readPlace(next, directions[side]).ai ? writePlace(next, directions[side], { yours: undefined }) : next), idea))
      },
      keep: (id: string) => setIdea(id, (idea) => ({ ...idea, kept: !idea.kept })),
      remove(id: string) {
        const index = now.current.ideas.findIndex((idea) => idea.id === id)
        if (index >= 0) set({ removed: { idea: now.current.ideas[index]!, index }, ideas: now.current.ideas.filter((idea) => idea.id !== id) })
      },
      restore() {
        const { removed, ideas } = now.current
        if (!removed) return
        set({ ideas: ideas.toSpliced(removed.index, 0, removed.idea), removed: null })
        fill()
      },
      /** Returns the id of the new idea, or of the one that says the same already. */
      add(text: string) {
        const twin = now.current.ideas.find((idea) => idea.text.trim().toLowerCase() === text.trim().toLowerCase())
        if (twin) return twin.id
        const id = newId("own")
        set({ ideas: [...now.current.ideas, { id, text: text.trim(), by: "person" }] })
        fill()
        return id
      },
    }
  }, [])

  React.useEffect(() => {
    now.current = { ...now.current, runs: [], makings: [] }
    actions.fill()
    return actions.stopAll
  }, [actions])

  return { ...state, ...actions }
}
