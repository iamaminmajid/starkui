import { useEffect, useState } from "react"

import type { AgentStep } from "@/registry/default/components/agent-steps"
import type { DemoRun } from "@/demo/runs"

type State = { steps: AgentStep[]; sourceIds: string[]; text: string; phase: "working" | "answering" | "ready" }

const empty: State = { steps: [], sourceIds: [], text: "", phase: "working" }

/** Plays a run back as if a real agent were sending it. Swap this for your own event stream. */
export function useDemoRun(run: Pick<DemoRun, "steps" | "sources" | "answer">, instant: boolean) {
  const [state, setState] = useState<State>(() =>
    instant
      ? {
          steps: run.steps.map(({ failed, ...step }) => ({ ...step, status: failed ? "failed" : "done" })),
          sourceIds: run.sources.map((source) => source.id),
          text: run.answer,
          phase: "ready",
        }
      : empty
  )

  useEffect(() => {
    if (instant) return
    let stopped = false
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

    const play = async () => {
      setState(empty)
      for (const { failed, source, ...step } of run.steps) {
        setState((s) => ({ ...s, steps: [...s.steps, { ...step, status: "running" }] }))
        await wait(failed ? 1100 : 620)
        if (stopped) return
        setState((s) => ({
          ...s,
          steps: [...s.steps.slice(0, -1), { ...step, status: failed ? "failed" : "done" }],
          sourceIds: source ? [...s.sourceIds, source] : s.sourceIds,
        }))
      }
      await wait(350)
      for (let end = 0; end < run.answer.length; end += 5) {
        if (stopped) return
        setState((s) => ({ ...s, phase: "answering", text: run.answer.slice(0, end) }))
        await wait(24)
      }
      if (!stopped) setState((s) => ({ ...s, phase: "ready", text: run.answer }))
    }
    void play()
    return () => {
      stopped = true
    }
  }, [run, instant])

  return state
}
