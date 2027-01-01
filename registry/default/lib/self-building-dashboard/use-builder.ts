"use client"

import * as React from "react"

import { describePieces, type BuildRequest } from "@/registry/default/lib/self-building-dashboard/agent-tools"
import { applyEvent, editPieces, emptyDashboard, noChanges, pieceOf, versionOf, type BuildEvent, type Dashboard, type Edit, type Version } from "@/registry/default/lib/self-building-dashboard/dashboard"
import type { Dataset, Filter } from "@/registry/default/lib/self-building-dashboard/data"
import { stillMotion } from "@/registry/default/lib/self-building-dashboard/motion"

/** Your agent. Send events as soon as you have them. Stop working when the signal is aborted. */
export type Build = (request: BuildRequest, signal: AbortSignal) => AsyncIterable<BuildEvent>

export type Notice = { kind: "nothing" | "failed"; ask: string; text: string }
type Live = { say: string; /** The piece it is working on. */ target: string | null }

const reason = (error: unknown) => (error instanceof Error && error.message ? error.message : "The agent ended without saying why.")

/** A dashboard that was stored while the agent was building can't go on by itself. */
const readStored = (dashboard: Dashboard): Dashboard => ({
  ...dashboard,
  versions: dashboard.versions.map((version) => (version.status === "building" ? { ...version, status: "stopped" } : version)),
})

export function useBuilder({ datasets, build, defaultValue, onChange, pace }: { datasets: Dataset[]; build: Build; defaultValue?: Dashboard; onChange?: (dashboard: Dashboard) => void; pace: number }) {
  const [dashboard, setDashboard] = React.useState<Dashboard>(() => readStored(defaultValue ?? emptyDashboard))
  const [live, setLive] = React.useState<Live | null>(null)
  const [notice, setNotice] = React.useState<Notice | null>(null)
  const latest = React.useRef({ dashboard, datasets, build, onChange, pace })
  React.useLayoutEffect(() => void (latest.current = { dashboard, datasets, build, onChange, pace }))
  const running = React.useRef<AbortController | null>(null)

  const first = React.useRef(true)
  React.useEffect(() => {
    if (first.current) first.current = false
    else latest.current.onChange?.(dashboard)
  }, [dashboard])

  React.useEffect(() => () => running.current?.abort(), [])

  const start = async (ask: string, only: Filter | null) => {
    if (running.current) return
    const controller = new AbortController()
    running.current = controller
    const { signal } = controller
    const { dashboard: now, datasets, build } = latest.current
    const base = versionOf(now)
    let number = now.versions.length
    do number++
    while (now.versions.some((version) => version.id === `v${number}`))
    const id = `v${number}`
    // An open wish belonged to the last question.
    const pieces = (base?.pieces ?? []).map((piece) => ({ ...piece, wish: undefined }))
    const update = (change: (version: Version) => Version) => setDashboard((old) => ({ ...old, versions: old.versions.map((version) => (version.id === id ? change(version) : version)) }))
    setDashboard((old) => ({ ...old, current: id, versions: [...old.versions, { id, ask, status: "building", pieces, changes: noChanges, leftOut: [] }] }))
    setNotice(null)
    setLive({ say: "Reading your question", target: null })

    const stopped = new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }))
    stopped.catch(() => {})
    const rest = (ms: number) => (ms > 0 ? Promise.race([new Promise((resolve) => setTimeout(resolve, ms)), stopped]) : undefined)

    let status: Version["status"] = "done"
    let error: string | undefined
    let words: string | undefined
    try {
      const events = build({ ask, only, pieces: describePieces(pieces), before: now.versions.filter((version) => version.status === "done").map(({ ask, answer }) => ({ ask, answer })) }, signal)[Symbol.asyncIterator]()
      try {
        for (;;) {
          const next = await Promise.race([events.next(), stopped])
          if (next.done) break
          const event = next.value
          const pace = stillMotion() ? 0 : latest.current.pace
          if (event.type === "say") words = event.text
          if (event.type === "say") setLive((old) => old && { ...old, say: event.text })
          else {
            // First the frame gets there, then the piece appears in it. So a fast agent can still be followed.
            setLive((old) => old && { ...old, target: pieceOf(event) })
            await rest(pace * 0.4)
          }
          update((version) => applyEvent(version, event, datasets))
          if (event.type !== "say") await rest(pace * 0.6)
        }
      } finally {
        void Promise.resolve(events.return?.()).catch(() => {})
      }
    } catch (problem) {
      status = signal.aborted ? "stopped" : "failed"
      if (!signal.aborted) error = reason(problem)
    }
    if (running.current === controller) running.current = null
    setLive(null)
    setDashboard((old) => {
      const version = old.versions.find((other) => other.id === id)
      if (!version) return old
      if (Object.values(version.changes).flat().length + version.leftOut.length > 0) return { ...old, versions: old.versions.map((other) => (other === version ? { ...version, status, error } : other)) }
      // Nothing came out of it, so it isn't a version. What the person moved in the meantime stays.
      const versions = old.versions.filter((other) => other !== version).map((other) => (other.id === base?.id ? { ...other, pieces: version.pieces } : other))
      return { ...old, versions, current: base?.id ?? null }
    })
    return { status, error, id, words }
  }

  const ask = async (text: string, only: Filter | null = null) => {
    const ended = await start(text, only)
    if (!ended) return
    // Reads the state after the last update went in.
    setDashboard((old) => {
      if (!old.versions.some((version) => version.id === ended.id) && ended.status !== "stopped") {
        queueMicrotask(() => setNotice(ended.status === "failed" ? { kind: "failed", ask: text, text: ended.error! } : { kind: "nothing", ask: text, text: ended.words ?? "Nothing changed." }))
      }
      return old
    })
  }

  const edit = (change: Edit) =>
    setDashboard((old) => ({ ...old, versions: old.versions.map((version) => (version.id === old.current ? { ...version, pieces: editPieces(version.pieces, change) } : version)) }))

  const check = (id: string, seen: string | null, by?: string) =>
    setDashboard((old) => {
      const { [id]: _old, ...checks } = old.checks
      return { ...old, checks: seen === null ? checks : { ...checks, [id]: { seen, at: new Date().toISOString(), ...(by && { by }) } } }
    })

  const show = (id: string) => {
    if (running.current) return
    setNotice(null)
    setDashboard((old) => ({ ...old, current: id }))
  }

  return { dashboard, live, notice, ask, stop: () => running.current?.abort(), edit, check, show, dismiss: () => setNotice(null) }
}
