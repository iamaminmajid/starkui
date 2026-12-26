import { Activity, lazy, Suspense, useState, type KeyboardEvent, type ReactNode } from "react"

import { HeroRun } from "@/site/hero-run"
import { cn } from "@/lib/utils"

const Lanes = lazy(async () => ({ default: (await import("@/demo/lanes")).LanesDemo }))
const Document = lazy(async () => ({ default: (await import("@/demo/shared-document")).SharedDocumentDemo }))
const Table = lazy(async () => ({ default: (await import("@/demo/live-table")).LiveTableDemo }))

const padded = (content: ReactNode) => <div className="px-2 py-4 sm:p-6">{content}</div>

const views = [
  { id: "run", label: "One agent", content: <HeroRun /> },
  { id: "lanes", label: "A team of agents", content: padded(<Lanes />) },
  { id: "table", label: "Research", content: padded(<Table />) },
  { id: "document", label: "Writing together", content: padded(<Document />) },
]

/** The first thing a visitor sees: four kinds of AI work, live. Only the open one runs, and each keeps its place. */
export function Hero() {
  const [current, setCurrent] = useState("run")
  const [opened, setOpened] = useState(["run"])

  const open = (id: string) => {
    setCurrent(id)
    setOpened((all) => (all.includes(id) ? all : [...all, id]))
  }
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const index = views.findIndex(({ id }) => id === current)
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: views.length - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    const view = views[(next + views.length) % views.length]!
    open(view.id)
    document.getElementById(`hero-tab-${view.id}`)?.focus()
  }

  return (
    <section aria-label="Live examples" className="overflow-clip rounded-2xl border bg-background shadow-xs">
      <div className="flex items-center border-b px-2 sm:px-4">
        <div role="tablist" aria-label="Live examples" onKeyDown={onKeyDown} className="flex min-w-0 gap-1 overflow-x-auto py-2 [scrollbar-width:none]">
          {views.map(({ id, label }) => (
            <button
              key={id}
              id={`hero-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={id === current}
              aria-controls={`hero-${id}`}
              tabIndex={id === current ? 0 : -1}
              onClick={() => open(id)}
              className={cn(
                "h-9 shrink-0 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                id === current && "bg-muted text-foreground"
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="ml-auto shrink-0 pr-2 pl-4 text-[0.8125rem] text-muted-foreground max-sm:hidden">Live, with made-up data</span>
      </div>
      {views.map(({ id, content }) => (
        <div key={id} id={`hero-${id}`} role="tabpanel" aria-labelledby={`hero-tab-${id}`} hidden={id !== current} className="lg:min-h-132">
          {opened.includes(id) && (
            <Activity mode={id === current ? "visible" : "hidden"}>
              <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading</p>}>{content}</Suspense>
            </Activity>
          )}
        </div>
      ))}
    </section>
  )
}
