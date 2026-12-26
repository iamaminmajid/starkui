import { useCallback, useEffect, useRef, useState } from "react"

import { LiveLanes } from "@/registry/default/components/live-lanes"
import type { Lane, LaneHandoff, LaneStep, LaneWait } from "@/registry/default/lib/live-lanes"

type Picture = { lanes: Lane[]; handoffs: LaneHandoff[]; updatedAt: number }

const ids = { photos: "Photos", writer: "Writer", prices: "Prices", dutch: "Dutch", checker: "Checker" }
type Id = keyof typeof ids

/** What had already happened when you opened the page. */
function startPicture(): Picture {
  const now = Date.now()
  const at = (secondsAgo: number) => now - secondsAgo * 1000
  const step = (id: string, label: string, from: number, to: number, check?: LaneStep["check"]): LaneStep => ({
    type: "step", id, label, startedAt: at(from), endedAt: at(to), check,
  })
  const wait = (id: string, on: Id, reason: string, from: number, to: number): LaneWait => ({
    type: "wait", id, on: { agent: on }, reason, startedAt: at(from), endedAt: at(to),
  })
  const byChecker = { by: "checker" }
  return {
    updatedAt: now,
    lanes: [
      { id: "photos", name: "Photos", spans: [step("p1", "Crop photos of the mugs", 96, 62, byChecker), step("p2", "Crop photos of the bowls", 61, 26), step("p3", "Sort the vase photos", 25, 0, "not-needed")] },
      { id: "writer", name: "Writer", spans: [step("w0", "Read the style guide", 88, 63, "not-needed"), step("w1", "Write the mug pages", 60, 27, byChecker), step("w2", "Write the bowl pages", 24, 0)] },
      { id: "prices", name: "Prices", quietLimit: 14, spans: [step("r1", "Read the supplier’s price list", 92, 50, "not-needed"), step("r2", "Work out 24 prices", 49, 0)] },
      { id: "dutch", name: "Dutch", spans: [wait("d0", "writer", "Needs the mug pages", 84, 26), step("d1", "Translate the mug pages", 25, 0)] },
      { id: "checker", name: "Checker", spans: [wait("c0", "photos", "Needs the first photos", 90, 60), step("c1", "Check the mug photos", 59, 40, "not-needed"), wait("c2", "writer", "Needs the mug pages", 39, 26), step("c3", "Check the mug pages", 25, 0, "not-needed")] },
    ],
    handoffs: [
      { id: "h1", from: "photos", to: "checker", label: "8 mug photos", at: at(60), step: "p1" },
      { id: "h2", from: "writer", to: "dutch", label: "Mug pages", at: at(26), step: "w1" },
      { id: "h3", from: "photos", to: "writer", label: "6 bowl photos", at: at(25), step: "p2" },
    ],
  }
}

/** Five made-up agents that fill a web shop. Swap this for your own event stream. */
function useShopRun() {
  const [picture, setPicture] = useState(startPicture)
  const answers = useRef(new Map<string, (yes: boolean) => void>())

  useEffect(() => {
    let stopped = false
    let count = 0
    const timers = new Set<ReturnType<typeof setTimeout>>()
    const waiting = answers.current
    setPicture(startPicture())

    // A stopped run never goes on, so its promises simply stay open.
    const sleep = (seconds: number) =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          timers.delete(timer)
          if (!stopped) resolve()
        }, seconds * 1000)
        timers.add(timer)
      })
    const update = (edit: (all: Picture) => Picture) => {
      if (!stopped) setPicture(edit)
    }
    const change = (id: Id, edit: (lane: Lane) => Lane) =>
      update((all) => ({ ...all, updatedAt: Date.now(), lanes: all.lanes.map((lane) => (lane.id === id ? edit(lane) : lane)) }))
    const signal = (id: Id) => change(id, (lane) => ({ ...lane, signals: [...(lane.signals ?? []), Date.now()].slice(-60) }))
    const patch = (id: Id, spanId: string, values: Partial<LaneStep> | Partial<LaneWait>) =>
      change(id, (lane) => ({ ...lane, spans: lane.spans.map((span) => (span.id === spanId ? ({ ...span, ...values } as typeof span) : span)) }))
    const add = (id: Id, span: LaneStep | LaneWait) => change(id, (lane) => ({ ...lane, spans: [...lane.spans, span].slice(-40) }))

    const step = async (id: Id, label: string, seconds: number, check?: LaneStep["check"], silent = 0) => {
      const spanId = `s${count++}`
      add(id, { type: "step", id: spanId, label, startedAt: Date.now(), check })
      for (let left = seconds; left > 0; ) {
        const pause = Math.min(left, 0.6 + Math.random() * 1.8)
        await sleep(pause)
        left -= pause
        signal(id)
      }
      if (silent > 0) await sleep(silent)
      patch(id, spanId, { endedAt: Date.now() })
      return spanId
    }
    const wait = async <T,>(id: Id, on: LaneWait["on"], reason: string, until: Promise<T>, texts?: Pick<LaneWait, "yes" | "no">) => {
      const spanId = `s${count++}`
      let ready = false
      void until.then(() => (ready = true))
      await Promise.resolve()
      if (!ready) add(id, { type: "wait", id: spanId, on, reason, startedAt: Date.now(), ...texts })
      const result = await until
      patch(id, spanId, { endedAt: Date.now() })
      return result
    }
    const ask = (id: Id, question: string, texts: Pick<LaneWait, "yes" | "no">) =>
      wait(id, "you", question, new Promise<boolean>((resolve) => waiting.set(id, resolve)), texts)
    const give = (from: Id, to: Id, label: string, made: string) =>
      update((all) => ({ ...all, handoffs: [...all.handoffs, { id: `h-${count++}`, from, to, label, at: Date.now(), step: made }].slice(-30) }))

    const names = ["vase", "plate", "teapot", "candle", "tray", "jug"]
    const round = async (index: number) => {
      const name = names[index % names.length]!
      const signalOf = <T,>() => {
        let done!: (value: T) => void
        return { promise: new Promise<T>((resolve) => (done = resolve)), done: (value: T) => done(value) }
      }
      const [photos, pages, prices, checked] = [signalOf<string>(), signalOf<string>(), signalOf<string>(), signalOf<void>()]

      const runPhotos = async () => {
        const made = await step("photos", `Crop photos of the ${name}s`, 15)
        photos.done(made)
        give("photos", "writer", `6 ${name} photos`, made)
        await step("photos", "Make small versions", 9, "not-needed")
      }
      const runPrices = async () => {
        const made = await step("prices", `Look up ${name} prices`, 7)
        const yes = await ask("prices", `The supplier raised the ${name}s by 8%. Raise our price too?`, { yes: "Raise it", no: "Keep it" })
        // Every second round it goes quiet for a while.
        const set = await step("prices", yes ? `Raise ${name} prices by 8%` : `Keep the ${name} prices`, 6, undefined, index % 2 === 0 ? 24 : 0)
        void made
        prices.done(set)
        give("prices", "checker", `${name} prices`, set)
      }
      const runWriter = async () => {
        await wait("writer", { agent: "photos" }, `Needs the ${name} photos`, photos.promise)
        const made = await step("writer", `Write the ${name} pages`, 17)
        pages.done(made)
        give("writer", "dutch", `${name} pages`, made)
        await step("writer", "Fix two typing errors", 6)
      }
      const runDutch = async () => {
        await wait("dutch", { agent: "writer" }, `Needs the ${name} pages`, pages.promise)
        const made = await step("dutch", `Translate the ${name} pages`, 14)
        give("dutch", "checker", `Dutch ${name} pages`, made)
      }
      const runChecker = async () => {
        const made = await wait("checker", { agent: "photos" }, `Needs the ${name} photos`, photos.promise)
        await step("checker", `Check the ${name} photos`, 9, "not-needed")
        patch("photos", made, { check: { by: "checker" } })
        const set = await wait("checker", { agent: "prices" }, `Needs the ${name} prices`, prices.promise)
        await step("checker", `Check the ${name} prices`, 8, "not-needed")
        patch("prices", set, { check: { by: "checker" } })
        checked.done()
      }
      await Promise.all([runPhotos(), runPrices(), runWriter(), runDutch(), runChecker()])
    }
    void (async () => {
      for (let index = 0; !stopped; index++) await round(index)
    })()
    // The server reports in even when no agent does.
    const news = setInterval(() => update((all) => ({ ...all, updatedAt: Date.now() })), 5000)

    return () => {
      stopped = true
      waiting.clear()
      clearInterval(news)
      timers.forEach(clearTimeout)
    }
  }, [])

  const answer = useCallback((id: string, yes: boolean) => {
    answers.current.get(id)?.(yes)
    answers.current.delete(id)
  }, [])
  return { ...picture, answer }
}

export function LanesDemo({ className }: { className?: string }) {
  const { lanes, handoffs, updatedAt, answer } = useShopRun()
  return (
    <LiveLanes
      title="Filling the web shop"
      lanes={lanes}
      handoffs={handoffs}
      updatedAt={updatedAt}
      onAnswer={(lane, _, yes) => answer(lane.id, yes)}
      className={className}
    />
  )
}
