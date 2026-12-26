"use client"

import * as React from "react"
import { FileText } from "lucide-react"

import { cn } from "@/lib/utils"

export type Source = {
  id: string
  title: string
  /** Short extra on the right, such as a date or "Section 3". */
  meta?: string
  icon?: React.ReactNode
  /** The exact passage, or what went wrong if it was not checked. */
  excerpt: React.ReactNode
  /** Set to false when the agent could not check this. Shown in the attention color. */
  checked?: boolean
}

type SourcesContextValue = {
  sources: Source[]
  activeId: string | null
  setActiveId: (id: string | null) => void
  baseId: string
}

const SourcesContext = React.createContext<SourcesContextValue | null>(null)

/** The sources and which one is open. For your own parts inside <SourcesProvider>. */
export function useSources() {
  const context = React.useContext(SourcesContext)
  if (!context) throw new Error("Source components must be used inside <SourcesProvider>.")
  return context
}

export type SourcesProviderProps = {
  sources: Source[]
  /** Id of the open source. Leave it out to let the component manage it. */
  activeId?: string | null
  onActiveIdChange?: (id: string | null) => void
  children: React.ReactNode
}

export function SourcesProvider({ sources, activeId, onActiveIdChange, children }: SourcesProviderProps) {
  const baseId = React.useId()
  const [ownId, setOwnId] = React.useState<string | null>(null)
  const current = activeId === undefined ? ownId : activeId

  const setActiveId = React.useCallback(
    (id: string | null) => {
      setOwnId(id)
      onActiveIdChange?.(id)
    },
    [onActiveIdChange]
  )

  const value = React.useMemo(
    () => ({ sources, activeId: current, setActiveId, baseId }),
    [sources, current, setActiveId, baseId]
  )
  return <SourcesContext value={value}>{children}</SourcesContext>
}

export type SourceTagProps = Omit<React.ComponentProps<"button">, "id" | "children"> & { sourceId: string }

/** Small inline tag. Hover, focus or click opens the matching source. Renders nothing for an unknown id. */
export function SourceTag({ sourceId, className, ...props }: SourceTagProps) {
  const { sources, activeId, setActiveId, baseId } = useSources()
  const source = sources.find((item) => item.id === sourceId)
  if (!source) return null

  const unchecked = source.checked === false
  const active = activeId === sourceId
  const open = () => setActiveId(sourceId)

  return (
    <button
      type="button"
      data-slot="source-tag"
      aria-label={unchecked ? `Not checked: ${source.title}` : `Source: ${source.title}`}
      aria-controls={`${baseId}-${sourceId}`}
      aria-expanded={active}
      onMouseEnter={open}
      onFocus={open}
      onClick={open}
      className={cn(
        "inline-flex h-5.5 items-center rounded-md px-2 align-[1.5px] text-xs leading-none font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        unchecked
          ? "bg-attention-soft text-attention"
          : "bg-muted text-muted-foreground inset-ring inset-ring-border",
        active && (unchecked ? "bg-attention text-attention-foreground" : "bg-primary text-primary-foreground"),
        className
      )}
      {...props}
    >
      {unchecked ? "Not checked" : source.title}
    </button>
  )
}

export function SourceList({ className, ...props }: Omit<React.ComponentProps<"ul">, "children">) {
  const { sources, activeId, setActiveId, baseId } = useSources()

  return (
    <ul data-slot="source-list" className={cn("text-sm", className)} {...props}>
      {sources.map((source) => {
        const open = source.id === activeId
        const unchecked = source.checked === false
        return (
          <li
            key={source.id}
            className={cn(
              "animate-agent-in rounded-xl border border-transparent transition-[background-color,border-color,box-shadow] duration-200 motion-reduce:animate-none",
              open && "border-border bg-card text-card-foreground shadow-lift"
            )}
          >
            <button
              type="button"
              aria-expanded={open}
              aria-controls={`${baseId}-${source.id}`}
              onClick={() => setActiveId(open ? null : source.id)}
              className="flex w-full items-center gap-2.5 rounded-xl p-2.5 text-left font-medium focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span
                aria-hidden
                className={cn("[&_svg]:size-4 [&_svg]:stroke-[1.75]", unchecked ? "text-attention" : "text-muted-foreground")}
              >
                {source.icon ?? <FileText />}
              </span>
              <span className="min-w-0 flex-1 truncate">{source.title}</span>
              <span className={cn("shrink-0 text-xs font-normal", unchecked ? "text-attention" : "text-muted-foreground")}>
                {unchecked ? "Not checked" : source.meta}
              </span>
            </button>
            <div
              id={`${baseId}-${source.id}`}
              inert={!open}
              className={cn(
                "grid transition-[grid-template-rows] duration-400 ease-out motion-reduce:transition-none",
                open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
              )}
            >
              <div className="min-h-0 overflow-hidden">
                <div
                  className={cn(
                    "pr-3 pb-3 pl-9 text-[0.8125rem]/5 text-muted-foreground [&_strong]:font-medium",
                    unchecked ? "[&_strong]:text-attention" : "[&_strong]:text-foreground"
                  )}
                >
                  {source.excerpt}
                </div>
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
