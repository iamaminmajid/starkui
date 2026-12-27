import { lazy, Suspense, useRef, useState } from "react"
import { Check, Hammer } from "lucide-react"

import { byName } from "@/docs/catalog"
import { pathTo } from "@/docs/router"
import type { FaultId } from "@/site/faults"
import { cn } from "@/lib/utils"

const Fault = lazy(async () => ({ default: (await import("@/site/faults")).Fault }))

const faults: { id: FaultId; label: string; hint: string; component: string }[] = [
  { id: "agent", label: "Unplug an agent", hint: "It hangs in the middle of a step and can’t say so.", component: "live-lanes" },
  { id: "source", label: "Change a source", hint: "The hotel raises its price after the agent read it.", component: "stale-sources" },
  { id: "number", label: "Slip in a wrong number", hint: "The answer says something the bill doesn’t.", component: "number-trace" },
  { id: "budget", label: "Use up the budget", hint: "The next step could cost more than is left.", component: "spending-limit" },
  { id: "clash", label: "Let two agents clash", hint: "Both want to change the same booking.", component: "collision-warning" },
]

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

/** Five things that go wrong in AI products. The visitor causes them, a component shows them, and the visitor puts them right. */
export function BreakIt() {
  const [current, setCurrent] = useState<FaultId>("agent")
  const [broken, setBroken] = useState<FaultId[]>([])
  const [fixed, setFixed] = useState<FaultId[]>([])
  const fault = faults.find(({ id }) => id === current)!
  const isBroken = broken.includes(current)
  const item = byName.get(fault.component)

  // On a phone the result is below the list, so go there.
  const result = useRef<HTMLDivElement>(null)
  const show = () => {
    if (!result.current || result.current.getBoundingClientRect().top < window.innerHeight * 0.6) return
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    result.current.scrollIntoView?.({ block: "start", behavior: calm ? "auto" : "smooth" })
  }
  const smash = (id: FaultId) => {
    show()
    setCurrent(id)
    setBroken((all) => (all.includes(id) ? all : [...all, id]))
    setFixed((all) => all.filter((other) => other !== id))
  }

  return (
    <section aria-labelledby="break" className="mx-auto grid w-full max-w-322 gap-x-14 gap-y-10 px-4 pt-32 sm:px-10 sm:pt-48 lg:grid-cols-[29rem_minmax(0,1fr)]">
      <div>
        <h2 id="break" className="site-verb">
          Break it.
        </h2>
        <p className="mt-6 max-w-92 text-[0.9375rem]/6 text-muted-foreground sm:text-lg/7">
          AI products go wrong in ways a normal screen can’t show. Cause one of these, and see what your users would see.
        </p>
        <ul className="mt-8 border-t">
          {faults.map(({ id, label, hint }) => {
            const state = fixed.includes(id) ? "fixed" : broken.includes(id) ? "broken" : "whole"
            return (
              <li key={id} className="border-b">
                <button
                  type="button"
                  aria-pressed={id === current && isBroken}
                  onClick={() => (state === "whole" ? smash(id) : (setCurrent(id), show()))}
                  className={cn("group flex w-full items-center gap-3.5 rounded-lg py-3.5 text-left", focus)}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-lg border bg-background text-foreground shadow-xs transition-[transform,background-color,color] duration-200 group-hover:-rotate-12 group-active:rotate-12 motion-reduce:transform-none [&_svg]:size-4 [&_svg]:stroke-[1.75]",
                      state === "broken" && "border-transparent bg-attention text-attention-foreground shadow-none",
                      state === "fixed" && "border-transparent bg-transparent text-success shadow-none"
                    )}
                  >
                    {state === "fixed" ? <Check /> : state === "broken" ? <span className="text-sm font-bold">!</span> : <Hammer />}
                  </span>
                  <span className="min-w-0">
                    <span className={cn("block text-[0.9375rem]/5 font-medium", id !== current && state !== "whole" && "text-muted-foreground")}>{label}</span>
                    <span className="mt-0.5 block text-[0.8125rem]/5 text-muted-foreground">{hint}</span>
                  </span>
                  <span className="sr-only">{state === "broken" ? "Broken" : state === "fixed" ? "Put right" : ""}</span>
                </button>
              </li>
            )
          })}
        </ul>
        <p role="status" className="mt-5 min-h-12 max-w-92 text-[0.8125rem]/5 text-muted-foreground">
          {fixed.length === faults.length ? (
            <span className="font-medium text-foreground">Everything is whole again. You are good at this.</span>
          ) : (
            <>
              The components show what your code finds. Finding and stopping it is{" "}
              <a href={pathTo("your-part")} className={cn("rounded-sm underline decoration-muted-foreground/50 underline-offset-3 hover:text-foreground", focus)}>
                your server’s part
              </a>
              .
            </>
          )}
        </p>
      </div>

      <div ref={result} className="min-w-0 scroll-mt-3 self-start lg:sticky lg:top-[max(1.5rem,calc(50svh-23rem))]">
        <div className="flex min-h-120 flex-col rounded-3xl border bg-background p-3 shadow-xs sm:p-8 lg:min-h-176">
          <div className="mb-6 flex min-h-9 items-center gap-3 px-1 text-[0.8125rem] text-muted-foreground max-sm:pt-1">
            <span aria-hidden className={cn("size-2 rounded-full bg-success transition-colors", isBroken && !fixed.includes(current) && "bg-attention")} />
            <span className="mr-auto">{fixed.includes(current) ? "Put right" : isBroken ? "Needs you" : "All is well"}</span>
            {isBroken ? (
              <a href={pathTo(`components/${fault.component}`)} className={cn("rounded-sm font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-3", focus)}>
                Shown by {item?.title}
              </a>
            ) : (
              <button type="button" onClick={() => smash(current)} className={cn("h-9 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground hover:opacity-90", focus)}>
                {fault.label}
              </button>
            )}
          </div>
          <div className="flex flex-1 flex-col justify-center">
            <Suspense>
              <Fault key={current} id={current} broken={isBroken} onFixed={() => setFixed((all) => (all.includes(current) ? all : [...all, current]))} />
            </Suspense>
          </div>
        </div>
      </div>
    </section>
  )
}
