import { useEffect, useRef, useState } from "react"
import { Check } from "lucide-react"

import { groups, byName, ordered } from "@/docs/catalog"
import { Command } from "@/docs/command"
import { pathTo } from "@/docs/router"
import { addressOf } from "@/docs/site"
import { cn } from "@/lib/utils"

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

/** A bill for everything on the page. It is long, and it comes to nothing. */
export function KeepIt() {
  const [left, setLeft] = useState<string[]>([])
  const [printed, setPrinted] = useState(0)
  const paper = useRef<HTMLDivElement>(null)
  const kept = ordered.filter((item) => !left.includes(item.name))
  const all = left.length === 0

  // Counts along while the bill scrolls by.
  useEffect(() => {
    let frame = 0
    const count = () => {
      frame = 0
      const lines = paper.current?.querySelectorAll("[data-line]")
      if (!lines) return
      const edge = window.innerHeight * 0.72
      let seen = 0
      for (const line of lines) if (line.getBoundingClientRect().top < edge) seen++
      setPrinted(seen)
    }
    const onScroll = () => void (frame ||= requestAnimationFrame(count))
    count()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      window.removeEventListener("scroll", onScroll)
      cancelAnimationFrame(frame)
    }
  }, [])

  const toggle = (names: string[], keep: boolean) => setLeft((before) => (keep ? before.filter((name) => !names.includes(name)) : [...new Set([...before, ...names])]))

  return (
    <section aria-labelledby="keep" className="mx-auto grid w-full max-w-322 gap-x-14 gap-y-12 px-4 pt-32 pb-24 sm:px-10 sm:pt-52 lg:grid-cols-[minmax(0,1fr)_27rem]">
      <div className="min-w-0 self-start lg:sticky lg:top-[max(2rem,calc(50svh-21rem))]">
        <h2 id="keep" className="site-verb">
          Keep it.
        </h2>
        <p className="mt-6 max-w-120 text-[0.9375rem]/6 text-muted-foreground sm:text-lg/7">
          Every component on this page is free, also in products you sell. The license is MIT: keep its text with the code, and the rest is up to you.
        </p>
        <p aria-hidden className="mt-9 flex items-baseline gap-4 max-lg:hidden">
          <span className="text-6xl font-semibold tracking-[-0.05em]">$0.00</span>
          <span className="text-muted-foreground">after {printed} of {ordered.length} parts</span>
        </p>
        <div className="mt-9 max-w-155">
          <h3 className="mb-2.5 text-sm font-medium" aria-live="polite">
            {all ? `Take all ${ordered.length} with one command` : kept.length === 0 ? "Pick at least one" : `Take ${kept.length === 1 ? "this one" : `these ${kept.length}`} with one command`}
          </h3>
          {kept.length > 0 && <Command run={`add ${all ? addressOf("all") : kept.map((item) => addressOf(item.name)).join(" ")}`} />}
          <p className="mt-3 text-[0.8125rem]/5 text-muted-foreground">
            You need React 19, Tailwind v4 and shadcn.{" "}
            <a href={pathTo("installation")} className={cn("rounded-sm font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-3", focus)}>
              How to install
            </a>
          </p>
        </div>
      </div>

      <div ref={paper} className="site-paper min-w-0 bg-background px-5 pt-9 pb-14 sm:px-8">
        <h3 className="text-xl font-semibold tracking-tight">Your bill</h3>
        <p className="mt-1 text-[0.8125rem]/5 text-muted-foreground">Leave out what you don’t need. It won’t get cheaper.</p>
        {groups.map((group) => {
          const count = group.names.filter((name) => !left.includes(name)).length
          return (
            <fieldset key={group.id} className="mt-6 min-w-0">
              <legend className="flex w-full items-baseline border-b border-dashed pb-1.5 text-[0.8125rem] font-medium text-muted-foreground">
                {group.label}
                <button type="button" onClick={() => toggle(group.names, count === 0)} className={cn("ml-auto rounded-sm text-xs hover:text-foreground", focus)}>
                  {count === 0 ? "Add these" : "Leave these out"}
                </button>
              </legend>
              {group.names.map((name) => {
                const keep = !left.includes(name)
                return (
                  <div key={name} data-line className="flex items-center text-sm/8">
                    <label className="group flex min-w-0 cursor-pointer items-center gap-2.5">
                      <input type="checkbox" checked={keep} onChange={() => toggle([name], !keep)} className="peer sr-only" />
                      <span
                        aria-hidden
                        className="grid size-4 shrink-0 place-items-center rounded-[5px] border border-foreground/25 text-background peer-checked:border-foreground peer-checked:bg-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring"
                      >
                        {keep && <Check className="size-3 stroke-[3]" />}
                      </span>
                      <span className={cn("truncate", !keep && "text-muted-foreground line-through")}>{byName.get(name)?.title}</span>
                    </label>
                    <a href={pathTo(`components/${name}`)} aria-label={`${byName.get(name)?.title}: documentation`} className={cn("ml-3 rounded-sm text-xs text-muted-foreground hover:text-foreground hover:underline", focus)}>
                      Docs
                    </a>
                    <span className={cn("ml-auto font-mono text-[0.8125rem]", !keep && "text-muted-foreground")}>{keep ? "$0.00" : "–"}</span>
                  </div>
                )
              })}
            </fieldset>
          )
        })}
        <div className="mt-8 border-t-2 border-foreground pt-4">
          <p className="flex items-baseline justify-between text-3xl font-semibold tracking-tight">
            Total <span>$0.00</span>
          </p>
          <p className="mt-2 text-[0.8125rem]/5 text-muted-foreground">
            {kept.length} {kept.length === 1 ? "component" : "components"}. Nothing to pay, no account, no email address.
          </p>
        </div>
      </div>
    </section>
  )
}
