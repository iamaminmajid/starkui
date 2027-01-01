"use client"

import * as React from "react"
import { ChevronRight, Info, Maximize2, Minus, Plus, Redo2, Undo2 } from "lucide-react"

import {
  addStep,
  connect,
  editsBetween,
  groupResults,
  kindOf,
  missingIn,
  moveStep,
  pastAnswers,
  reachable,
  removeStep,
  renameStep,
  setSetting,
  stepAt,
  testFlow,
  traceWork,
  untriedSteps,
  verdictOn,
  waysOf,
  START,
  type Flow,
  type FlowEdit,
  type PastWork,
  type Result,
  type StepKind,
  type StepResult,
  type Trace,
  type Verdicts,
} from "@/registry/default/lib/flow-studio/flow"
import { FlowCanvas, type Picked } from "@/registry/default/components/flow-studio/canvas"
import { GroupPane, PointList, PublishPane, StepPane, WayPane, WorkPane, type OpenPoint } from "@/registry/default/components/flow-studio/panes"
import { chip, DoubtMark, focusRing, mainButton, quietButton, surface } from "@/registry/default/components/flow-studio/parts"
import { cardWidth, layoutRiver, wayKey } from "@/registry/default/lib/flow-studio/river"
import { findSpot, grow, type Rect } from "@/registry/default/lib/flow-studio/spots"
import { cn } from "@/lib/utils"

export type Measure = {
  id: string
  label: string
  /** Counts one piece of work. All of them are added up. */
  of: (trace: Trace) => number
  format?: (total: number) => string
}

export type PublishReport = {
  flow: Flow
  /** The version it was tested against. Refuse it on your server if something else was published since. */
  base: Flow
  edits: FlowEdit[]
  results: Result[]
  verdicts: Verdicts
  /** Everything the person was told that the test could not check. */
  open: string[]
}

export type FlowStudioProps = Omit<React.ComponentProps<"section">, "children" | "about"> & {
  /** The version that runs right now. */
  published: Flow
  /** Where the person left off. Only read once. */
  defaultDraft?: Flow
  onDraftChange?: (draft: Flow) => void
  /** The steps people can use. Keep it outside of your component, so it stays the same object. */
  kinds: StepKind[]
  icons?: Record<string, React.ReactNode>
  /** Real work from before, that both versions are tested with. Keep it the same object while nothing changes. */
  work: PastWork[]
  /** Such as "Refund requests from 28 December". */
  workLabel: string
  /** The first one is always in sight, the others open with the small i. */
  measures?: Measure[]
  /** A note behind the small i next to the name. */
  about?: React.ReactNode
  /** Shows what came in, such as the customer's message. */
  renderWork?: (item: PastWork) => React.ReactNode
  /** Leave it out if this person may not publish. Return a promise to show progress. If it rejects, nothing changes. */
  onPublish?: (report: PublishReport) => void | Promise<unknown>
}

const atOnce = 4
const zooms = [0.5, 0.65, 0.8, 1, 1.25]
const edge = 16
/** Width of each kind of floating card. */
const widths = { rest: 228, group: 244, step: 292, way: 320, work: 304, publish: 300, open: 300 }
const calm = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
const keyOf = (picked: Picked) => (picked === null ? "" : picked.type === "way" ? `way/${wayKey(picked.spot)}` : picked.type === "group" ? `group/${picked.key}` : "id" in picked ? `${picked.type}/${picked.id}` : picked.type)
const makeId = () => `step-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

/** Keeps every version of the draft, so that edits can be undone. */
function useDraft(start: Flow, onChange?: (flow: Flow) => void) {
  const [state, setState] = React.useState({ past: [] as Flow[], now: start, next: [] as Flow[] })
  const last = React.useRef({ tag: "", at: 0 })
  const tell = React.useRef(onChange)
  React.useEffect(() => void (tell.current = onChange))
  const first = React.useRef(true)
  React.useEffect(() => {
    if (!first.current) tell.current?.(state.now)
    first.current = false
  }, [state.now])

  /** Edits with the same tag in a row, such as one pull at a slider, are undone together. */
  const edit = (change: (flow: Flow) => Flow, tag = "") => {
    const joined = tag !== "" && last.current.tag === tag && Date.now() - last.current.at < 1200
    last.current = { tag, at: Date.now() }
    setState((old) => {
      const now = change(old.now)
      if (now === old.now) return old
      return { past: joined && old.past.length ? old.past : [...old.past, old.now], now, next: [] }
    })
  }
  const undo = () => {
    last.current.tag = ""
    setState((old) => (old.past.length ? { past: old.past.slice(0, -1), now: old.past.at(-1)!, next: [old.now, ...old.next] } : old))
  }
  const redo = () => {
    last.current.tag = ""
    setState((old) => (old.next.length ? { past: [...old.past, old.now], now: old.next[0]!, next: old.next.slice(1) } : old))
  }
  return { draft: state.now, edit, undo, redo, canUndo: state.past.length > 0, canRedo: state.next.length > 0 }
}

/** Runs the steps that have to ask something, such as an AI model. Everything else is worked out at once. */
function useAsking(published: Flow, draft: Flow, kinds: StepKind[], work: PastWork[]) {
  const recorded = React.useMemo(() => pastAnswers(published, kinds, work), [published, kinds, work])
  const [asked, setAsked] = React.useState<ReadonlyMap<string, StepResult>>(() => new Map())
  const answers = React.useMemo(() => new Map([...recorded, ...asked]), [recorded, asked])
  const [asking, setAsking] = React.useState(false)
  const [failed, setFailed] = React.useState(0)
  const latest = React.useRef({ published, draft, kinds, answers })
  React.useEffect(() => void (latest.current = { published, draft, kinds, answers }))
  const round = React.useRef(0)
  React.useEffect(() => () => void round.current++, [])

  const ask = async (items: PastWork[]) => {
    const mine = ++round.current
    const todo = [...items]
    // The state is only up to date after the next render, so the answers of this round are kept here too.
    const fresh = new Map<string, StepResult>()
    let broken = 0
    setAsking(true)
    setFailed(0)
    const worker = async () => {
      for (let item = todo.shift(); item && mine === round.current; item = todo.shift()) {
        const tried = new Set<string>()
        for (;;) {
          if (mine !== round.current) return
          const { published, draft, kinds, answers } = latest.current
          const known = new Map([...answers, ...fresh])
          const [flow, end] = [draft, published].map((flow) => [flow, traceWork(flow, kinds, item!, known).end] as const).find(([, end]) => end.type === "waiting" && !tried.has(end.key!)) ?? []
          if (!flow || !end || end.type !== "waiting") break
          const step = stepAt(flow, end.stepId)!
          tried.add(end.key!)
          try {
            const answer = await kindOf(kinds, step)!.ask!(end.data, step.settings)
            if (mine !== round.current) return
            fresh.set(end.key!, answer)
            setAsked((old) => new Map(old).set(end.key!, answer))
          } catch {
            broken++
          }
        }
      }
    }
    await Promise.all(Array.from({ length: atOnce }, worker))
    if (mine !== round.current) return
    setAsking(false)
    setFailed(broken)
  }
  const stop = () => {
    round.current++
    setAsking(false)
  }
  return { answers, asking, failed, ask, stop }
}

/** The size of an element, kept up to date. Falls back to a desktop where nothing can be measured. */
function useSize<T extends HTMLElement>(fallback: { width: number; height: number }) {
  const [element, ref] = React.useState<T | null>(null)
  const [size, setSize] = React.useState(fallback)
  React.useLayoutEffect(() => {
    if (!element) return
    const measure = () => {
      const { offsetWidth: width, offsetHeight: height } = element
      if (width > 0 && height > 0) setSize((old) => (old.width === width && old.height === height ? old : { width, height }))
    }
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [element])
  return [ref, size, element] as const
}

/** A workflow editor that sends real work from the past through every edit, before anything is published. */
export function FlowStudio({ published, defaultDraft, onDraftChange, kinds, icons, work, workLabel, measures = [], about, renderWork, onPublish, className, onKeyDown, ...props }: FlowStudioProps) {
  const { draft, edit, undo, redo, canUndo, canRedo } = useDraft(defaultDraft ?? published, onDraftChange)
  const { answers, asking, failed: notAnswered, ask, stop } = useAsking(published, draft, kinds, work)
  const results = React.useMemo(() => testFlow(published, draft, kinds, work, answers), [published, draft, kinds, work, answers])
  const groups = React.useMemo(() => groupResults(results), [results])
  const edits = React.useMemo(() => editsBetween(published, draft, kinds), [published, draft, kinds])
  const untried = React.useMemo(() => untriedSteps(draft, results), [draft, results])

  const [choice, setPicked] = React.useState<Picked>(() => (draft.first ? null : { type: "way", spot: { from: START, way: "next" } }))
  const [hovered, setHovered] = React.useState<string | null>(null)
  const [verdicts, setVerdicts] = React.useState<Verdicts>({})
  const [publishing, setPublishing] = React.useState(false)
  const [publishFailed, setPublishFailed] = React.useState<string | null>(null)
  const [zoomed, setZoomed] = React.useState<number | null>(null)
  const headingId = React.useId()

  // An undo, an edit or a new answer can take away what was picked.
  const hasSpot = (spot: { from: string; way: string }) => spot.from === START || waysOf(kinds, stepAt(draft, spot.from) ?? { id: "", kind: "", name: "", settings: {}, next: {} }).some((way) => way.id === spot.way)
  const here =
    choice === null ||
    (choice.type === "step" ? !!stepAt(draft, choice.id)
    : choice.type === "way" ? hasSpot(choice.spot) && (choice.spot.from === START || !!stepAt(draft, choice.spot.from))
    : choice.type === "work" ? results.some((result) => result.item.id === choice.id)
    : choice.type === "group" ? groups.some((group) => group.key === choice.key)
    : true)
  const picked = here ? choice : null
  const pickedKey = keyOf(picked)

  /* Where everything is. */

  const [stageRef, stage] = useSize<HTMLElement>({ width: 1200, height: 760 })
  const [cardRef, card, cardElement] = useSize<HTMLDivElement>({ width: 292, height: 260 })
  const scroller = React.useRef<HTMLDivElement>(null)
  const narrow = stage.width < 720
  const inset = narrow ? { top: 128, bottom: 212, side: 16 } : { top: 84, bottom: 92, side: 24 }
  const free = Math.max(200, stage.height - inset.top - inset.bottom)
  const river = React.useMemo(() => layoutRiver(draft, kinds, results, stage.width - inset.side * 2, free - 30), [draft, kinds, results, stage.width, inset.side, free])
  const fit = clamp(Math.min((stage.width - inset.side * 2) / river.width, free / river.height), 0.8, 1.2)
  const zoom = zoomed ?? fit
  const offset = { x: Math.max(inset.side, (stage.width - river.width * zoom) / 2), y: inset.top + Math.max(16, (free - river.height * zoom) * 0.3) }
  const sheet = narrow && picked !== null
  const content = {
    width: Math.max(stage.width, offset.x * 2 + river.width * zoom),
    height: Math.max(stage.height, offset.y + river.height * zoom + (sheet ? card.height + 110 : inset.bottom)),
  }
  const place = (rect: Rect): Rect => ({ x: offset.x + rect.x * zoom, y: offset.y + rect.y * zoom, width: rect.width * zoom, height: rect.height * zoom })
  const dot = (point: { x: number; y: number } | undefined): Rect | undefined => point && place({ x: point.x, y: point.y, width: 0, height: 0 })
  const endOf = (id: string) => dot(river.strands.find((strand) => strand.id === id)?.end)
  const groupEnd = (key: string) => {
    const ids = groups.find((group) => group.key === key)?.results.map((result) => result.item.id) ?? []
    return endOf(ids[Math.floor(ids.length / 2)] ?? "")
  }
  const anchorOf = (one: Picked): Rect | undefined => {
    if (one?.type === "step") {
      const step = river.steps.find((step) => step.id === one.id)
      return step && place({ x: step.x, y: step.y, width: cardWidth, height: step.height })
    }
    if (one?.type === "way") return dot(river.ways.find((way) => way.key === wayKey(one.spot))?.plus)
    if (one?.type === "work") return endOf(one.id)
    if (one?.type === "group") return groupEnd(one.key)
  }
  const anchor = anchorOf(picked)

  // The small cards look for a free place. One that would cover a step stays away, and its count is still at the top.
  const small = React.useMemo(() => {
    const taken = [
      ...river.steps.map((step) => ({ rect: place({ x: step.x, y: step.y - 18, width: cardWidth, height: step.height + 18 }), weight: 20 })),
      ...river.lanes.map((lane) => ({ rect: place({ ...lane, y: lane.y - 8, height: lane.height + 16 }), weight: 12 })),
      ...river.ways.map((way) => ({ rect: place({ x: way.x, y: Math.min(way.y, way.plus.y) - 16, width: (way.plus.x - way.x) * 2, height: Math.abs(way.y - way.plus.y) * 2 + 32 }), weight: 8 })),
    ]
    const spots = new Map<string, { x: number; y: number }>()
    if (narrow) return spots
    for (const group of groups) {
      const near = groupEnd(group.key)
      const size = { width: widths.rest, height: group.state === "untested" && !group.results.some(isWaiting) ? 74 : 116 }
      if (!near) continue
      const inside = { x: edge, y: inset.top, width: content.width - edge * 2, height: Math.max(stage.height, content.height) - inset.top - inset.bottom + 8 }
      const spot = findSpot(size, near, { inside, avoid: taken.map((one) => ({ ...one, rect: grow(one.rect, 12) })) })
      if (spot.covered > 0.6) continue
      spots.set(group.key, spot)
      taken.push({ rect: { ...spot, ...size }, weight: 60 })
    }
    return spots
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [river, groups, stage.width, stage.height, zoom, offset.x, offset.y, narrow])

  // The open card finds its place once and then stays there, so nothing moves under your hand while you edit.
  const [spot, setSpot] = React.useState<{ key: string; x: number; y: number } | null>(null)
  React.useLayoutEffect(() => {
    const box = scroller.current
    if (!box || !anchor || picked === null) return
    const view = { width: stage.width, height: stage.height }
    const low = view.height - (narrow ? card.height + 100 : inset.bottom)
    const inSight = (from: number, to: number, start: number, low: number, high: number, last: number) => (from < start + low || to > start + high ? clamp((from + to) / 2 - (low + high) / 2, 0, Math.max(0, last)) : start)
    const left = inSight(anchor.x, anchor.x + anchor.width, box.scrollLeft, 12, view.width - 12, content.width - view.width)
    const top = inSight(anchor.y, anchor.y + Math.min(anchor.height, 90), box.scrollTop, inset.top, low, content.height - view.height)
    if (Math.abs(left - box.scrollLeft) > 1 || Math.abs(top - box.scrollTop) > 1) box.scrollTo?.({ left, top, behavior: calm() ? "auto" : "smooth" })
    if (narrow) return
    const inside = { x: left + edge, y: top + 72, width: view.width - edge * 2, height: view.height - 72 - inset.bottom + 8 }
    const route = new Set(picked.type === "work" ? results.filter((result) => result.item.id === picked.id).flatMap((result) => [...result.after.hops, ...result.before.hops].map((hop) => hop.stepId)) : [])
    const found =
      (picked.type === "group" && small.get(picked.key)) ||
      findSpot(card, anchor, { inside, avoid: river.steps.map((step) => ({ rect: place({ x: step.x, y: step.y - 18, width: cardWidth, height: step.height + 18 }), weight: route.has(step.id) ? 24 : 1.2 })) }, 6)
    setSpot({ key: pickedKey, x: clamp(found.x, inside.x, inside.x + inside.width - card.width), y: found.y })
    // Only for another card, another screen or once its size is known. An edit must not move it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickedKey, stage.width, stage.height, zoom, cardElement, card.width])
  const spotted = spot?.key === pickedKey ? { x: spot.x, y: clamp(spot.y, 72, Math.max(72, content.height - inset.bottom + 8 - card.height)) } : null

  /* What the person does. */

  const opener = React.useRef<HTMLElement | null>(null)
  const pick = (next: Picked) => {
    if (picked === null) opener.current = document.activeElement as HTMLElement | null
    setPicked(next)
    setHovered(null)
    setPublishFailed(null)
    if (next === null && cardElement?.contains(document.activeElement)) opener.current?.focus?.({ preventScroll: true })
  }
  // The card is far away in the page, so the keyboard goes there. Not while somebody steps through the past work.
  React.useEffect(() => {
    if (cardElement && !document.activeElement?.matches("input[type=range]")) cardElement.focus({ preventScroll: true })
  }, [cardElement, pickedKey])
  const pickStep = (id: string) => pick({ type: "step", id })
  const pickWork = (id: string) => pick({ type: "work", id, group: picked?.type === "group" ? picked.key : undefined })
  const judge = (which: Result[], right: boolean | null) =>
    setVerdicts((old) => {
      const next = { ...old }
      for (const result of which) {
        if (right === null) delete next[result.item.id]
        else next[result.item.id] = { right, ending: result.ending }
      }
      return next
    })
  const zoomTo = (by: 1 | -1) => setZoomed(by === 1 ? (zooms.find((one) => one > zoom + 0.01) ?? zoom) : (zooms.findLast((one) => one < zoom - 0.01) ?? zoom))

  /* What there is to say. */

  const different = results.filter((result) => result.state === "different" || result.state === "failed")
  const untested = results.filter((result) => result.state === "untested")
  const waiting = results.filter(isWaiting)
  const doubtful = results.filter((result) => result.doubts.length > 0)
  const offRecord = results.filter((result) => result.offRecord)
  const unseen = different.filter((result) => !verdictOn(result, verdicts))
  const wrong = results.filter((result) => verdictOn(result, verdicts)?.right === false)
  const nameOf = (id?: string) => stepAt(draft, id)?.name
  const inUse = reachable(draft)
  const blinds = new Set(draft.steps.filter((step) => inUse.has(step.id)).flatMap((step) => kindOf(kinds, step)?.blind ?? []))
  const pickedGroup = picked?.type === "group" ? picked.key : hovered
  const lit = React.useMemo(
    () => new Set(picked?.type === "work" ? [picked.id] : (groups.find((group) => group.key === pickedGroup)?.results.map((result) => result.item.id) ?? [])),
    [picked, groups, pickedGroup]
  )

  const first = (some: Result[]) => () => pickWork(some[0]!.item.id)
  const unchecked: OpenPoint[] = [
    ...groups
      .filter((group) => group.state === "untested")
      .map((group) => ({ key: group.key, count: group.results.length, label: `Not tested, ${nameOf(group.stepId) ?? "live version"}`, text: `Not tested at ${nameOf(group.stepId) ?? "the live version"}. ${group.title}`, pick: () => pick({ type: "group", key: group.key }) })),
    ...(offRecord.length ? [{ key: "record", count: offRecord.length, label: "Not what really happened", text: "The test doesn’t match what really happened, even for the live version.", pick: first(offRecord) }] : []),
    ...(doubtful.length ? [{ key: "doubt", count: doubtful.length, label: "Uncertain answer", text: "An answer on the way may be wrong.", pick: first(doubtful) }] : []),
    ...untried.filter((step) => missingIn(kinds, step).length === 0).map((step) => ({ key: `untried-${step.id}`, count: 1, label: `Never reached, ${step.name}`, text: `No past work got through ${step.name}, so the test says nothing about it.`, pick: () => pickStep(step.id) })),
    ...[...blinds].map((blind) => ({ key: blind, count: 1, label: blind, text: `Can’t be tested: ${blind}` })),
  ]
  const uncheckedCount = unchecked.reduce((sum, point) => sum + (point.count ?? 1), 0)
  const points: OpenPoint[] = [...(unseen.length ? [{ key: "unseen", count: unseen.length, label: "Different, not looked at", text: "End differently, and you haven’t looked at them.", pick: first(unseen) }] : []), ...unchecked]
  const blockers: OpenPoint[] = [
    ...draft.steps.filter((step) => inUse.has(step.id) && missingIn(kinds, step).length > 0).map((step) => ({ key: step.id, count: 1, label: `${step.name} is not filled in`, text: `${step.name} is not filled in yet.`, pick: () => pickStep(step.id) })),
    ...wrong.map((result) => ({ key: `wrong-${result.item.id}`, count: 1, label: `${result.item.label} is marked wrong`, text: `You marked how ${result.item.label} ends as wrong.`, pick: () => pickWork(result.item.id) })),
    ...(asking ? [{ key: "asking", count: 1, label: "Still testing", text: "The test is still running." }] : []),
  ]
  const totals = measures.map((measure) => {
    const total = (key: "before" | "after") => results.reduce((sum, result) => (result.state === "untested" ? sum : sum + measure.of(result[key])), 0)
    const show = (value: number) => measure.format?.(value) ?? String(value)
    return { id: measure.id, label: measure.label, before: show(total("before")), after: show(total("after")) }
  })
  const headline = different.length > 0 ? `${different.length} of ${results.length} end differently` : untested.length ? "No difference found so far" : "Everything ends the same"

  const publish = async () => {
    setPublishing(true)
    setPublishFailed(null)
    try {
      await onPublish?.({ flow: draft, base: published, edits, results, verdicts, open: points.map((point) => `${point.count ?? 1}: ${point.text}`) })
      setVerdicts({})
    } catch (error) {
      setPublishFailed(error instanceof Error && error.message ? `Not published. ${error.message}` : "Not published. Try again.")
    } finally {
      setPublishing(false)
    }
  }

  const groupPane = (group: (typeof groups)[number], full: boolean) => (
    <GroupPane
      group={group}
      full={full}
      verdicts={verdicts}
      stepName={nameOf(group.stepId)}
      asking={asking && group.results.some(isWaiting)}
      notAnswered={notAnswered}
      waiting={group.results.filter(isWaiting).length}
      onOpen={() => pick(full ? null : { type: "group", key: group.key })}
      onPick={pickWork}
      onRight={(some) => judge(some, true)}
      onAsk={() => void ask(waiting.map((result) => result.item))}
      onStop={stop}
    />
  )

  const step = picked?.type === "step" ? stepAt(draft, picked.id) : undefined
  const result = picked?.type === "work" ? results.find((one) => one.item.id === picked.id) : undefined
  const group = picked?.type === "group" ? groups.find((one) => one.key === picked.key) : undefined
  const label = step?.name ?? result?.item.label ?? (picked?.type === "way" ? "Add a step" : picked?.type === "publish" ? "Publish" : picked?.type === "open" ? "Not checked" : "Result")
  const body = step ? (
    <StepPane
      key={step.id}
      flow={draft}
      kinds={kinds}
      step={step}
      results={results}
      edit={edits.find((one) => one.stepId === step.id)}
      untried={untried.some((one) => one.id === step.id)}
      waiting={waiting.filter((one) => one.after.end.type === "waiting" && one.after.end.stepId === step.id).length}
      asking={asking}
      notAnswered={notAnswered}
      onAsk={() => void ask(waiting.map((one) => one.item))}
      onStop={stop}
      onSetting={(setting, value) => edit((flow) => setSetting(flow, kinds, step.id, setting, value), `${step.id}/${setting}`)}
      onRename={(name) => edit((flow) => renameStep(flow, step.id, name), `${step.id}/name`)}
      onRemove={() => {
        edit((flow) => removeStep(flow, kinds, step.id))
        setPicked(null)
      }}
      onConnect={(spot, to) => edit((flow) => connect(flow, spot, to))}
      onPick={pickWork}
    />
  ) : picked?.type === "way" ? (
    <WayPane
      key={pickedKey}
      flow={draft}
      kinds={kinds}
      icons={icons}
      spot={picked.spot}
      moving={draft.steps.filter((one) => moveStep(draft, kinds, one.id, picked.spot) !== draft)}
      onAdd={(kind) => {
        const id = makeId()
        edit((flow) => addStep(flow, kinds, picked.spot, kind, id))
        pickStep(id)
      }}
      onConnect={(spot, to) => edit((flow) => connect(flow, spot, to))}
      onMove={(id) => {
        edit((flow) => moveStep(flow, kinds, id, picked.spot))
        pickStep(id)
      }}
    />
  ) : result ? (
    <WorkPane
      published={published}
      draft={draft}
      kinds={kinds}
      result={result}
      verdicts={verdicts}
      onVerdict={(right) => judge([result], right)}
      onBack={picked?.type === "work" && groups.some((one) => one.key === picked.group) ? () => pick({ type: "group", key: picked.group! }) : undefined}
      renderWork={renderWork}
    />
  ) : group ? (
    groupPane(group, true)
  ) : picked?.type === "publish" ? (
    <PublishPane edits={edits} points={points} blockers={blockers} busy={publishing} failed={publishFailed} onPublish={() => void publish()} />
  ) : picked?.type === "open" ? (
    <PointList points={unchecked} label="Not checked" />
  ) : null

  const floats = !narrow && picked !== null && picked.type !== "publish" && picked.type !== "open"
  const cardBox = picked && (
    <div
      key={pickedKey}
      ref={cardRef}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      data-slot="flow-studio-card"
      className={cn(
        surface,
        "pointer-events-auto absolute z-20 overflow-y-auto p-3 text-sm outline-none [scrollbar-width:none] motion-reduce:animate-none",
        narrow ? "inset-x-3 bottom-20 max-h-[52%] animate-agent-rise p-3.5" : "animate-agent-in",
        !narrow && picked.type === "publish" && "bottom-20 left-1/2 -ml-[150px]",
        !narrow && picked.type === "open" && "top-15 right-5",
        floats && !spotted && "invisible"
      )}
      style={narrow ? undefined : { width: widths[picked.type], maxHeight: stage.height - 72 - inset.bottom + 8, ...(floats && { left: spotted?.x ?? 0, top: spotted?.y ?? 0 }) }}
    >
      {body}
    </div>
  )
  const lines = [
    ...(floats && spotted && anchor ? [{ key: pickedKey, card: { ...spotted, width: card.width, height: card.height }, to: anchor, strong: true }] : []),
    ...(picked === null ? groups.flatMap((one) => { const at = small.get(one.key); const to = groupEnd(one.key); return at && to ? [{ key: one.key, card: { ...at, width: widths.rest, height: 70 }, to, strong: hovered === one.key }] : [] }) : []),
  ]
  const index = picked?.type === "work" ? results.findIndex((one) => one.item.id === picked.id) : -1

  return (
    <section
      ref={stageRef}
      data-slot="flow-studio"
      aria-labelledby={headingId}
      className={cn("relative h-[46rem] min-h-[34rem] w-full overflow-hidden text-sm text-foreground", className)}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (event.defaultPrevented) return
        if (event.key === "Escape" && picked) return pick(picked.type === "work" && picked.group && groups.some((one) => one.key === picked.group) ? { type: "group", key: picked.group } : null)
        const typing = (event.target as HTMLElement).matches("textarea, input:not([type=range])")
        if (typing || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z") return
        event.preventDefault()
        if (event.shiftKey) redo()
        else undo()
      }}
      {...props}
    >
      <div
        ref={scroller}
        data-slot="flow-studio-canvas"
        className="absolute inset-0 overflow-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onClick={(event) => picked && !(event.target as Element).closest("button, [data-step], [data-hit], [data-slot=flow-studio-card]") && pick(null)}
      >
        <div className="relative" style={{ width: content.width, height: content.height }}>
          <FlowCanvas
            flow={draft}
            kinds={kinds}
            icons={icons}
            results={results}
            edits={edits}
            untried={new Set(untried.map((one) => one.id))}
            picked={picked}
            lit={lit}
            asking={asking}
            river={river}
            zoom={zoom}
            offset={offset}
            onPick={pick}
            onConnect={(spot, to) => edit((flow) => connect(flow, spot, to))}
            onMove={(id, spot) => edit((flow) => moveStep(flow, kinds, id, spot))}
          />
          <svg aria-hidden width={content.width} height={content.height} className="pointer-events-none absolute top-0 left-0" style={{ position: "absolute" }}>
            {lines.map(({ key, card, to, strong }) => {
              const x = clamp(card.x + card.width / 2, to.x, to.x + to.width)
              const y = clamp(card.y + 30, to.y, to.y + to.height)
              return (
                <g key={key} data-slot="flow-studio-line">
                  <path d={`M${clamp(x, card.x, card.x + card.width)} ${clamp(y, card.y + 14, card.y + card.height - 14)}L${x} ${y}`} fill="none" className={cn("transition-[d,stroke] duration-400 ease-spring motion-reduce:transition-none", strong ? "stroke-foreground" : "stroke-foreground/40")} />
                  <circle cx={x} cy={y} r={3} strokeWidth={1.5} className="fill-foreground stroke-sidebar transition-[cx,cy] duration-400 ease-spring motion-reduce:transition-none" />
                </g>
              )
            })}
          </svg>
          {picked === null && !narrow && (
            <ul aria-label="Results">
              {groups.map((one) => {
                const at = small.get(one.key)
                return (
                  at && (
                    <li key={one.key} data-slot="flow-studio-result" className="absolute top-0 left-0 transition-transform duration-400 ease-spring motion-reduce:transition-none" style={{ width: widths.rest, transform: `translate(${at.x}px, ${at.y}px)` }} onPointerEnter={() => setHovered(one.key)} onPointerLeave={() => setHovered(null)}>
                      <div className={cn(surface, "animate-agent-in p-3 motion-reduce:animate-none")}>{groupPane(one, false)}</div>
                    </li>
                  )
                )
              })}
            </ul>
          )}
          {floats && cardBox}
        </div>
      </div>

      {narrow && picked === null && groups.length > 0 && (
        <ul aria-label="Results" className="absolute inset-x-0 bottom-17 flex snap-x snap-mandatory items-end gap-2.5 overflow-x-auto px-3 pt-2 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {groups.map((one) => (
            <li key={one.key} data-slot="flow-studio-result" className={cn(surface, "w-[min(16rem,82%)] shrink-0 animate-agent-in snap-center p-3 motion-reduce:animate-none")}>
              {groupPane(one, false)}
            </li>
          ))}
        </ul>
      )}

      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-start justify-between gap-x-4 gap-y-2 p-3 *:pointer-events-auto sm:px-5 sm:pt-4">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center">
            <h2 id={headingId} className="h-7 truncate px-1 text-base/7 font-semibold">
              {draft.name}
            </h2>
            <details className="relative ml-1 shrink-0" onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && event.currentTarget.removeAttribute("open")}>
              <summary aria-label="About this" className={cn("grid size-7 cursor-pointer list-none place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden", focusRing)}>
                <Info aria-hidden className="size-4 stroke-[1.75]" />
              </summary>
              <div className={cn(surface, "absolute top-8 left-0 z-30 w-64 max-w-[70vw] space-y-2 p-3 text-xs/4.5")}>
                <p className="text-muted-foreground">{workLabel}</p>
                {totals.length > 0 && (
                  <dl className="space-y-0.5">
                    {totals.map((total) => (
                      <div key={total.id} className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">{total.label}</dt>
                        <dd>
                          {total.before} → <span className="font-medium">{total.after}</span>
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
                {untested.length > 0 && (
                  <p className="flex gap-1.5">
                    <DoubtMark /> Without the {untested.length} not tested
                  </p>
                )}
                {about && <div className="border-t pt-2 text-muted-foreground">{about}</div>}
              </div>
            </details>
          </div>
          <p className="flex flex-wrap items-center gap-x-2 px-1 text-[0.8125rem]/5">
            <span role="status" className="font-medium">
              {headline}
            </span>
            {totals[0] && (
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                {totals[0].label} {totals[0].before} → {totals[0].after}
                {untested.length > 0 && <DoubtMark className="size-3.5" title={`Without the ${untested.length} not tested`} />}
              </span>
            )}
          </p>
        </div>
        <div className="flex gap-2">
          {different.length > 0 && (
            <button
              type="button"
              disabled={unseen.length === 0}
              onClick={() => {
                const at = unseen.findIndex((one) => picked?.type === "work" && one.item.id === picked.id)
                pick({ type: "work", id: unseen[(at + 1) % unseen.length]!.item.id })
              }}
              aria-label={unseen.length === 0 ? "All looked at" : `${unseen.length} need you, show the next`}
              className={cn(chip, "disabled:text-muted-foreground disabled:opacity-100")}
            >
              {unseen.length > 0 && <span aria-hidden className="size-2 rounded-full bg-attention" />}
              {unseen.length === 0 ? "All looked at" : `${unseen.length} ${unseen.length === 1 ? "needs" : "need"} you`}
              {unseen.length > 0 && <ChevronRight aria-hidden className="-mr-1 size-3.5! text-muted-foreground" />}
            </button>
          )}
          {uncheckedCount > 0 && (
            <button type="button" aria-expanded={picked?.type === "open"} onClick={() => pick(picked?.type === "open" ? null : { type: "open" })} className={cn(chip, picked?.type === "open" && "bg-muted")}>
              <DoubtMark /> {uncheckedCount} not checked
            </button>
          )}
        </div>
      </header>

      {!floats && cardBox}

      <div data-slot="flow-studio-bar" role="toolbar" aria-label="Workflow tools" className={cn(surface, "absolute bottom-3 left-1/2 z-10 flex w-[min(40rem,calc(100%-1.5rem))] -translate-x-1/2 items-center gap-0.5 p-2 sm:bottom-4 sm:gap-1")}>
        <button type="button" aria-label="Undo" disabled={!canUndo} onClick={undo} className={quietButton}>
          <Undo2 aria-hidden />
        </button>
        <button type="button" aria-label="Redo" disabled={!canRedo} onClick={redo} className={quietButton}>
          <Redo2 aria-hidden />
        </button>
        <PastStrip thin={narrow} results={results} index={index} onPick={(id) => pick({ type: "work", id })} />
        {!narrow && (
          <button type="button" aria-label="Zoom out" disabled={zoom <= zooms[0]! + 0.01} onClick={() => zoomTo(-1)} className={quietButton}>
            <Minus aria-hidden />
          </button>
        )}
        {/* On a phone, one button switches between everything and a size you can read. */}
        <button type="button" aria-label="Fit" onClick={() => setZoomed(narrow && zoomed === null ? 0.5 : null)} className={quietButton}>
          <Maximize2 aria-hidden />
        </button>
        {!narrow && (
          <button type="button" aria-label="Zoom in" disabled={zoom >= zooms.at(-1)! - 0.01} onClick={() => zoomTo(1)} className={quietButton}>
            <Plus aria-hidden />
          </button>
        )}
        {onPublish && (
          <button type="button" aria-expanded={picked?.type === "publish"} onClick={() => pick(picked?.type === "publish" ? null : { type: "publish" })} className={cn(picked?.type === "publish" ? quietButton : mainButton, "ml-1")}>
            {picked?.type === "publish" ? "Close" : "Publish…"}
          </button>
        )}
      </div>
    </section>
  )
}

const isWaiting = (result: Result) => result.after.end.type === "waiting" || result.before.end.type === "waiting"

/** All past work as one row of marks, in the order it came in. Drag along it to see one after the other. */
function PastStrip({ results, index, thin, onPick }: { thin: boolean; results: Result[]; index: number; onPick: (id: string) => void }) {
  if (results.length === 0) return <span className="flex-1" />
  const last = Math.max(1, results.length - 1)
  const say = { same: "ends the same", different: "ends differently", untested: "not tested", failed: "would fail" }
  const now = results[Math.max(0, index)]!
  return (
    <div className="relative mx-1 h-8 min-w-0 flex-1 sm:mx-3">
      <svg aria-hidden width="100%" height="100%" className="absolute inset-0 overflow-visible">
        {results.map((result, at) => {
          const tall = result.state === "same" ? 8 : 20
          return (
            <rect
              key={result.item.id}
              x={`${((at + 0.5) / results.length) * 100}%`}
              y={(32 - (at === index ? 30 : tall)) / 2}
              width={thin ? 1.5 : 2.5}
              height={at === index ? 30 : tall}
              rx={1.25}
              className={cn("-translate-x-px transition-[y,height,fill] duration-300 motion-reduce:transition-none", result.state === "untested" ? "fill-attention" : result.state === "same" && at !== index ? "fill-foreground/30" : "fill-foreground")}
            />
          )
        })}
      </svg>
      <input
        type="range"
        aria-label="Past work"
        aria-valuetext={`${now.item.label}, ${say[now.state]}`}
        min={0}
        max={last}
        value={Math.max(0, index)}
        onChange={(event) => onPick(results[Number(event.target.value)]!.item.id)}
        // The first mark is where it already stands before anything is picked, so it would not count as a change.
        onClick={(event) => index < 0 && onPick(results[Number(event.currentTarget.value)]!.item.id)}
        className={cn("absolute inset-0 m-0 size-full cursor-pointer appearance-none rounded-md bg-transparent [&::-moz-range-thumb]:opacity-0 [&::-webkit-slider-thumb]:opacity-0", focusRing)}
      />
    </div>
  )
}
