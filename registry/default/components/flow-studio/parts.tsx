"use client"

import { cn } from "@/lib/utils"

export const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const button = cn(
  "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,opacity,color] active:scale-97 disabled:pointer-events-none disabled:opacity-45 motion-reduce:transition-none pointer-coarse:h-10 [&_svg]:size-4 [&_svg]:stroke-[1.75]",
  focusRing
)
export const mainButton = cn(button, "bg-primary text-primary-foreground hover:opacity-90")
export const plainButton = cn(button, "border bg-card hover:bg-muted")
export const quietButton = cn(button, "text-muted-foreground hover:bg-foreground/6 hover:text-foreground")
export const field = cn("w-full min-w-0 rounded-lg border border-input bg-background px-2.5 text-sm pointer-coarse:text-base", focusRing)
export const small = "text-[0.8125rem]/5"
export const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"

export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`

/** How the lines in the river look, as a small sample. */
export function Sample({ look, className }: { look: "same" | "different" | "untested"; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 20 8" className={cn("h-2 w-5 shrink-0", className)}>
      <path
        d={look === "untested" ? "M1 4H14" : "M1 4H19"}
        fill="none"
        strokeLinecap="round"
        className={look === "same" ? "stroke-foreground/25" : look === "different" ? "stroke-foreground" : "stroke-attention"}
        strokeWidth={look === "same" ? 1.5 : 2.5}
      />
      {look === "untested" && <circle cx={16.5} cy={4} r={2.8} className="fill-attention" />}
    </svg>
  )
}

export const surface = "rounded-2xl border bg-card text-card-foreground shadow-lift"
export const chip = cn(button, "rounded-full border bg-card px-3 tabular-nums shadow-xs hover:bg-muted")
/** For words that need a person. The dot has the color, so the words stay easy to read. */
export const flagged = "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:shrink-0 before:rounded-full before:bg-attention empty:before:hidden"

/** Marks what nobody has checked. */
export const DoubtMark = ({ className, title }: { className?: string; title?: string }) => (
  <span aria-hidden title={title} className={cn("inline-grid size-4 shrink-0 place-items-center rounded-full bg-attention text-[0.625rem]/none font-bold text-attention-foreground", className)}>
    ?
  </span>
)
