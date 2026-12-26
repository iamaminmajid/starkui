import * as React from "react"
import { LoaderCircle } from "lucide-react"

import { cn } from "@/lib/utils"

export type RunStatus = "attention" | "working" | "done" | "stopped"

const statusText: Record<RunStatus, string> = {
  attention: "Needs you",
  working: "Working",
  done: "Done",
  stopped: "Stopped",
}

const dot: Record<Exclude<RunStatus, "working">, string> = {
  attention: "bg-attention",
  done: "bg-success",
  stopped: "bg-muted-foreground",
}

export function RunList({ className, ...props }: React.ComponentProps<"nav">) {
  return <nav data-slot="run-list" aria-label="Agent runs" className={cn("space-y-4 text-sm", className)} {...props} />
}

export function RunGroup({ label, className, children, ...props }: React.ComponentProps<"section"> & { label: string }) {
  const id = React.useId()
  return (
    <section data-slot="run-group" aria-labelledby={id} className={className} {...props}>
      <h2 id={id} className="mb-1 px-2.5 text-xs font-medium text-muted-foreground">
        {label}
      </h2>
      <ul>{children}</ul>
    </section>
  )
}

export type RunItemProps = Omit<React.ComponentProps<"button">, "title" | "children"> & {
  title: string
  detail?: string
  status: RunStatus
  active?: boolean
}

export function RunItem({ title, detail, status, active = false, className, ...props }: RunItemProps) {
  return (
    <li>
      <button
        type="button"
        data-slot="run-item"
        aria-current={active || undefined}
        className={cn(
          "grid w-full grid-cols-[1rem_1fr] gap-x-2.5 rounded-lg border border-transparent px-2.5 py-2 text-left transition-colors hover:bg-foreground/4 focus-visible:outline-2 focus-visible:outline-ring",
          active && "border-border bg-background shadow-xs hover:bg-background",
          className
        )}
        {...props}
      >
        <span aria-hidden className="flex h-5 items-center justify-center">
          {status === "working" ? (
            <LoaderCircle className="size-4 animate-spin text-muted-foreground" />
          ) : (
            <span className={cn("size-2 rounded-full transition-colors", dot[status])} />
          )}
        </span>
        <span className="truncate font-medium">
          {title}
          <span className="sr-only">, {statusText[status]}</span>
        </span>
        {detail && <span className="col-start-2 truncate text-xs/5 text-muted-foreground">{detail}</span>}
      </button>
    </li>
  )
}
