import { ArrowRight } from "lucide-react"

import { byName, groups, ordered } from "@/docs/catalog"
import { pathTo } from "@/docs/router"
import { examples } from "@/site/live-example"
import { Stage } from "@/site/stage"
import { heights } from "@/site/wall-layout"

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const tallest = 520

/** The wall for phones: one row for each group, to swipe through with a thumb. Only what is in view runs. */
export function Rails() {
  return (
    <section aria-labelledby="wall" className="pt-24">
      <div className="px-4">
        <h2 id="wall" className="site-verb">
          There are {ordered.length}.
        </h2>
        <p className="mt-4 max-w-80 text-[0.9375rem]/6 text-muted-foreground">All live. Swipe through them and use them right here.</p>
      </div>
      {groups.map((group) => {
        const height = Math.min(tallest, Math.max(...group.names.map((name) => (heights[name]?.height ?? 40) - 40)) + 32)
        return (
          <div key={group.id} className="mt-12">
            <h3 className="flex items-baseline justify-between px-4 text-lg font-semibold tracking-tight">
              {group.label} <span className="text-[0.8125rem] font-normal text-muted-foreground">{group.names.length}</span>
            </h3>
            <ul aria-label={group.label} className="mt-3 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
              {group.names.map((name) => {
                const Example = examples[name]
                const title = byName.get(name)?.title
                return (
                  <li key={name} className="w-[calc(100vw-3.5rem)] max-w-100 shrink-0 snap-start overflow-clip rounded-2xl border bg-background">
                    <a href={pathTo(`components/${name}`)} aria-label={`${title}: documentation`} className={`flex h-12 items-center gap-2 border-b px-4 text-sm font-medium ${focus} focus-visible:-outline-offset-2`}>
                      <span className="mr-auto truncate">{title}</span>
                      <span className="text-[0.8125rem] font-normal text-muted-foreground">Install</span>
                      <ArrowRight aria-hidden className="size-4 stroke-[1.75] text-muted-foreground" />
                    </a>
                    <div className="overflow-y-auto p-3" style={{ height }}>
                      <Stage minHeight={height - 24}>{Example && <Example />}</Stage>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
    </section>
  )
}
