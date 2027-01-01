"use client"

import * as React from "react"

import {
  changedFields,
  controlFor,
  withValues,
  type Control,
  type FieldChange,
  type Future,
  type FutureStep,
  type ResultPart,
} from "@/registry/default/lib/two-futures/two-futures-lib"

export type RerunRequest = {
  /** The future the step was pulled out of. */
  parent: Future
  /** The steps before it. They already happened, so don't run them again. */
  before: FutureStep[]
  /** The step to start with, with its new values in `fields`. */
  step: FutureStep
  changes: FieldChange[]
  /** control: nothing was changed. It only shows what comes out differently by itself. */
  purpose: "change" | "control"
}

/** Send a step when it starts, with status "running", and again when it ends. Send the result last. */
export type RerunEvent = { type: "step"; step: FutureStep } | { type: "result"; result: ResultPart[] }

export type Rerun = (request: RerunRequest, signal: AbortSignal) => AsyncIterable<RerunEvent>

const reason = (error: unknown) => (error instanceof Error && error.message ? error.message : "The run ended without saying why.")

/** Reads a rerun until it ends or is stopped, also when it ignores the signal. */
async function read(rerun: Rerun, request: RerunRequest, signal: AbortSignal, onEvent: (event: RerunEvent) => void) {
  const stopped = new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }))
  stopped.catch(() => {})
  const events = rerun(request, signal)[Symbol.asyncIterator]()
  let result: ResultPart[] | undefined
  try {
    for (;;) {
      const next = await Promise.race([events.next(), stopped])
      if (next.done) break
      if (next.value.type === "result") result = next.value.result
      onEvent(next.value)
    }
  } finally {
    void Promise.resolve(events.return?.()).catch(() => {})
  }
  if (!result) throw new Error("The run ended without a result.")
  return result
}

export function useFutures(run: Future, initial: Future[], initialControls: Control[], rerun: Rerun, onChange?: (futures: Future[]) => void) {
  const [futures, setFutures] = React.useState<Future[]>(() => [run, ...initial])
  const [controls, setControls] = React.useState<Control[]>(initialControls)
  const running = React.useRef(new Map<string, AbortController>())
  const number = React.useRef(0)
  const latest = React.useRef(onChange)
  React.useEffect(() => void (latest.current = onChange))

  const first = React.useRef(true)
  React.useEffect(() => {
    if (first.current) first.current = false
    else latest.current?.(futures)
  }, [futures])

  React.useEffect(() => {
    const all = running.current
    return () => all.forEach((controller) => controller.abort())
  }, [])

  const update = (id: string, change: (future: Future) => Future) => setFutures((all) => all.map((future) => (future.id === id ? change(future) : future)))

  const play = async (id: string, request: RerunRequest) => {
    const controller = new AbortController()
    running.current.set(id, controller)
    let since = performance.now()
    try {
      await read(rerun, request, controller.signal, (event) => {
        if (controller.signal.aborted) return
        if (event.type === "result") return update(id, (future) => ({ ...future, result: event.result }))
        const ended = event.step.status !== "running"
        const seconds = event.step.seconds ?? (ended ? (performance.now() - since) / 1000 : undefined)
        if (ended) since = performance.now()
        const step = { ...event.step, seconds }
        update(id, (future) => {
          const at = future.steps.findIndex((other) => other.id === step.id)
          return { ...future, steps: at < 0 ? [...future.steps, step] : future.steps.with(at, step) }
        })
      })
      update(id, (future) => ({ ...future, status: "done" }))
    } catch (error) {
      // A step that never ended was cut off, so it doesn't count as done.
      update(id, (future) => ({
        ...future,
        status: controller.signal.aborted ? "stopped" : "failed",
        error: controller.signal.aborted ? undefined : reason(error),
        steps: future.steps.map((step) => (step.status === "running" ? { ...step, status: "failed" } : step)),
      }))
    } finally {
      if (running.current.get(id) === controller) running.current.delete(id)
    }
  }

  /** Plays on from a changed step. Returns the id of the new future, or null if nothing was changed. */
  const branch = (parent: Future, stepId: string, values: { [fieldId: string]: string }): string | null => {
    const at = parent.steps.findIndex((step) => step.id === stepId)
    const step = parent.steps[at]
    if (!step) return null
    const changes = changedFields(step, values)
    if (changes.length === 0) return null
    let id: string
    do id = `future-${++number.current}`
    while (futures.some((future) => future.id === id))
    const before = parent.steps.slice(0, at)
    const changed = { ...withValues(step, values), output: undefined, seconds: undefined, unchecked: undefined, status: "running" as const }
    setFutures((all) => [
      ...all,
      {
        id,
        name: changes.map((change) => `${change.label}: ${change.after}`).join(", "),
        status: "running",
        steps: [...before, changed],
        origin: { parentId: parent.id, stepId, changes },
      },
    ])
    void play(id, { parent, before, step: changed, changes, purpose: "change" })
    return id
  }

  /** Plays a future again from its changed step, for example after it failed. */
  const again = (future: Future) => {
    const parent = futures.find((other) => other.id === future.origin?.parentId)
    const at = future.steps.findIndex((step) => step.id === future.origin?.stepId)
    const step = future.steps[at]
    if (!parent || !step || !future.origin) return
    const before = future.steps.slice(0, at)
    const fresh = { ...step, output: undefined, seconds: undefined, unchecked: undefined, status: "running" as const }
    update(future.id, (old) => ({ ...old, status: "running", error: undefined, result: undefined, steps: [...before, fresh] }))
    void play(future.id, { parent, before, step: fresh, changes: future.origin.changes, purpose: "change" })
  }

  /** Plays the same step again without any change, several times at once. */
  const check = async (parent: Future, stepId: string, times: number) => {
    const at = parent.steps.findIndex((step) => step.id === stepId)
    const step = parent.steps[at]
    const key = `${parent.id}/${stepId}`
    if (!step || running.current.has(key)) return
    const controller = new AbortController()
    running.current.set(key, controller)
    const isThis = (control: Control) => control.parentId === parent.id && control.stepId === stepId
    const earlier = controlFor(controls, parent.id, stepId)?.results ?? []
    setControls((all) => [
      ...all.filter((control) => !isThis(control)),
      { parentId: parent.id, stepId, wanted: earlier.length + times, status: "running", results: earlier },
    ])
    const request: RerunRequest = { parent, before: parent.steps.slice(0, at), step, changes: [], purpose: "control" }
    const ends = await Promise.allSettled(
      Array.from({ length: times }, async () => {
        const result = await read(rerun, request, controller.signal, () => {})
        setControls((all) => all.map((control) => (isThis(control) ? { ...control, results: [...control.results, result] } : control)))
      })
    )
    running.current.delete(key)
    const status = controller.signal.aborted ? "stopped" : ends.some((end) => end.status === "rejected") ? "failed" : "done"
    setControls((all) => all.map((control) => (isThis(control) ? { ...control, status } : control)))
  }

  const stop = (id: string) => running.current.get(id)?.abort()

  return { futures, controls, branch, again, check, stop }
}
