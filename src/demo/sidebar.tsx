import { useState, type ReactNode } from "react"
import { ChevronDown, Search } from "lucide-react"

import { RunGroup, RunItem, RunList, type RunItemProps } from "@/registry/default/components/run-list"
import { cn } from "@/lib/utils"
import { Logo } from "@/site/logo"

export type SidebarRun = Pick<RunItemProps, "title" | "detail" | "status"> & { id: string; component: string; handled: boolean }
export type SidebarPage = { id: string; label: string; title: string; component: string; icon: React.ComponentType<{ className?: string }> }

const more =
  "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:bg-foreground/4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"

/** How many waiting runs show before "Show more". The list is long because each run shows another component. */
const short = 6

type SidebarProps = {
  runs: SidebarRun[]
  pageGroups: { label: string; pages: SidebarPage[] }[]
  /** The open run or page. */
  activeId: string
  onOpenRun: (id: string) => void
  onOpenPage: (id: string) => void
}

export function Sidebar({ runs, pageGroups, activeId, onOpenRun, onOpenPage }: SidebarProps) {
  const [query, setQuery] = useState("")
  const [all, setAll] = useState(false)
  // Only used on phones, where the list would push every screen far down.
  const [open, setOpen] = useState(false)

  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const searching = words.length > 0
  const matches = (...texts: (string | undefined)[]) => {
    const text = texts.join(" ").toLowerCase().replace(/’/g, "'")
    return words.every((word) => text.includes(word.replace(/’/g, "'")))
  }
  const leave = (go: () => void) => {
    go()
    setOpen(false)
    setQuery("")
    if (open) window.scrollTo(0, 0)
  }

  const found = runs.filter((run) => matches(run.title, run.detail, run.component))
  const waiting = found.filter((run) => !run.handled)
  const handled = found.filter((run) => run.handled)
  // The open run always stays in sight.
  const shown = searching || all ? waiting : waiting.filter((run, index) => index < short || run.id === activeId)
  const hidden = waiting.length - shown.length
  const groups = pageGroups
    .map((group) => ({ ...group, pages: group.pages.filter((page) => matches(page.label, page.title, page.component)) }))
    .filter((group) => group.pages.length > 0)

  const item = ({ id, title, detail, status, component }: SidebarRun) => (
    <RunItem
      key={id}
      title={title}
      detail={searching ? component : detail}
      status={status}
      active={id === activeId}
      onClick={() => leave(() => id !== activeId && onOpenRun(id))}
    />
  )
  const list = (label: string, content: ReactNode) => <RunGroup label={label}>{content}</RunGroup>

  return (
    <aside className="relative p-2.5 md:overflow-auto md:pt-4.5">
      <div className="flex items-center gap-2.5 px-2.5 text-sm font-semibold max-md:py-1 md:mb-4">
        <a href="/" className="flex items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <Logo />
          StarkUI
        </a>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="demo-screens"
          onClick={() => setOpen(!open)}
          className="ml-auto flex h-9 items-center gap-1.5 rounded-lg border bg-background px-3 text-[0.8125rem] font-medium shadow-xs md:hidden"
        >
          All screens
          <ChevronDown aria-hidden className={cn("size-4 text-muted-foreground transition-transform motion-reduce:transition-none", open && "rotate-180")} />
        </button>
      </div>
      <div id="demo-screens" className={cn("max-md:pt-3", !open && "max-md:hidden")}>
        <label className="mb-4 flex h-9 items-center gap-2 rounded-lg border bg-background px-2.5 has-focus-visible:outline-2 has-focus-visible:outline-ring">
          <Search aria-hidden className="size-4 shrink-0 stroke-[1.75] text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => event.key === "Escape" && setQuery("")}
            aria-label="Find a screen or component"
            placeholder="Find a component"
            className="min-w-0 flex-1 bg-transparent text-[0.8125rem] outline-none placeholder:text-muted-foreground max-md:text-base [&::-webkit-search-cancel-button]:hidden"
          />
        </label>
        <RunList>
          {waiting.length > 0 &&
            list(
              "Needs you",
              <>
                {shown.map(item)}
                {!searching && (hidden > 0 || all) && waiting.length > short && (
                  <li>
                    <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={more}>
                      <ChevronDown aria-hidden className={cn("size-4 stroke-[1.75] transition-transform motion-reduce:transition-none", all && "rotate-180")} />
                      {all ? "Show fewer" : `Show ${hidden} more`}
                    </button>
                  </li>
                )}
              </>
            )}
          {handled.length > 0 && list("Handled", handled.map(item))}
        </RunList>
        <nav aria-label="Other screens" className="mt-4 space-y-4">
          {groups.map((group) => (
            <section key={group.label} aria-label={group.label}>
              <h2 className="mb-1 px-2.5 text-xs font-medium text-muted-foreground">{group.label}</h2>
              <ul>
                {group.pages.map(({ id, label, icon: Icon }) => (
                  <li key={id}>
                    <button
                      type="button"
                      aria-current={id === activeId ? "page" : undefined}
                      onClick={() => leave(() => onOpenPage(id))}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-lg border border-transparent px-2.5 py-1.5 text-left text-sm font-medium transition-colors hover:bg-foreground/4 focus-visible:outline-2 focus-visible:outline-ring max-md:py-2",
                        id === activeId && "border-border bg-background shadow-xs hover:bg-background"
                      )}
                    >
                      <Icon className="size-4 stroke-[1.75] text-muted-foreground" /> {label}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
        <p className="mt-6 px-2.5 text-xs/4.5 text-muted-foreground">Everything here is made up. Nothing is sent or paid.</p>
        {searching && found.length === 0 && groups.length === 0 && (
          <p className="px-2.5 text-[0.8125rem]/5 text-muted-foreground">Nothing matches “{query.trim()}”.</p>
        )}
      </div>
    </aside>
  )
}
