"use client"

import * as React from "react"
import { Check, Info, Pause, Play, Undo2, X } from "lucide-react"

import { PromptBox } from "@/registry/default/components/prompt-box"
import { cn } from "@/lib/utils"
import type { Ripple, SheetEdit, SheetProposal } from "@/registry/default/lib/living-sheet/ripple"

export const focus = "focus-visible:outline-2 focus-visible:outline-ring"
export const small = cn(
  "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-45 motion-reduce:transition-none [&_svg]:size-3.5 [&_svg]:stroke-[1.75]",
  focus
)
export const outlined = cn(small, "border bg-background shadow-xs hover:bg-muted")
export const chip = cn(small, "rounded-full border bg-card px-3 tabular-nums shadow-xs hover:bg-muted")
export const icon = cn(small, "size-9 px-0 text-muted-foreground hover:bg-muted hover:text-foreground [&_svg]:size-4")
export const surface = "rounded-2xl border bg-card text-card-foreground shadow-lift"
const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none motion-reduce:bg-none motion-reduce:text-muted-foreground"

export const count = (number: number, one: string, many = `${one}s`) => `${number} ${number === 1 ? one : many}`

export const DoubtMark = ({ label }: { label?: string }) => (
  <span role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} className="grid size-4 shrink-0 place-items-center rounded-full bg-attention text-[0.625rem]/none font-bold text-attention-foreground">
    ?
  </span>
)
export const Dot = () => <span aria-hidden className="size-2 shrink-0 rounded-full bg-attention" />

/** A few more words behind a small "i". Closes when the focus leaves it. */
export function More({ label, up = false, children }: { label: string; up?: boolean; children: React.ReactNode }) {
  return (
    <details className="relative shrink-0" onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && event.currentTarget.removeAttribute("open")}>
      <summary aria-label={label} className={cn("grid size-7 cursor-pointer list-none place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden", focus)}>
        <Info aria-hidden className="size-4 stroke-[1.75]" />
      </summary>
      <div className={cn(surface, "absolute left-0 z-30 w-60 max-w-[70vw] p-3 text-xs/4.5 text-pretty text-muted-foreground", up ? "bottom-11" : "top-8")}>{children}</div>
    </details>
  )
}

export type DraftEdit = SheetEdit & {
  /** Left out by the person. */
  off: boolean
  /** The person typed this value. */
  yours: boolean
}

export type Playing = { step: number; front: number | null; playing: boolean; go: (to: number) => void; toggle: () => void }

export type DraftBarProps = {
  proposals: SheetProposal[]
  current: SheetProposal
  onPick: (id: string) => void
  request: string | null
  ripple: Ripple
  play: Playing
  onApply: () => void
  onDiscard: () => void
}

/** Plays the change through the sheet, and says yes or no to it. */
export function DraftBar({ proposals, current, onPick, request, ripple, play, onApply, onDiscard }: DraftBarProps) {
  const perLevel = Array.from({ length: ripple.last + 1 }, (_, level) => [...ripple.level.values()].filter((at) => at === level).length)
  const most = Math.max(1, ...perLevel)
  const edits = ripple.edited.length
  const [number, word] = play.step < 0 ? ["0", "before"] : play.front === null ? [String(ripple.level.size), "would change"] : [String(play.step + 1), `of ${ripple.last + 1} steps`]
  return (
    <div data-slot="living-sheet-draft" className={cn(surface, "flex w-full animate-agent-in flex-wrap items-center gap-x-2 gap-y-1.5 p-2 motion-reduce:animate-none @3xl:flex-nowrap @3xl:gap-x-3")}>
      <div className="flex min-w-0 items-center gap-0.5 @max-3xl:order-2 @max-3xl:mr-auto @3xl:max-w-64 @3xl:shrink-0">
        {proposals.length > 1 ? (
          <div role="group" aria-label="Ways to do it" className="flex min-w-0 gap-0.5 rounded-lg bg-muted p-0.5">
            {proposals.map((proposal) => (
              <button
                key={proposal.id}
                type="button"
                aria-pressed={proposal === current}
                onClick={() => onPick(proposal.id)}
                className={cn("h-8 min-w-0 truncate rounded-md px-2.5 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs dark:aria-pressed:bg-foreground/12", focus)}
              >
                {proposal.title}
              </button>
            ))}
          </div>
        ) : (
          <p title={current.title} className="min-w-0 truncate pl-2 text-[0.8125rem] font-medium">{current.title}</p>
        )}
        <More label="About this change" up>
          {request && <span className="block font-medium text-foreground">{request}</span>}
          {current.summary && <span className="block">{current.summary}</span>}
          <span className="block">
            {count(edits, "edit")}, {count(ripple.level.size - edits, "formula follows", "formulas follow")}. Nothing is changed yet.
          </span>
        </More>
      </div>

      <div className="flex min-w-0 flex-1 items-center gap-2 @max-3xl:order-1 @max-3xl:basis-full">
        <button type="button" onClick={play.toggle} aria-label={play.playing ? "Pause" : "Play the changes"} className={cn(icon, "text-foreground")}>
          {play.playing ? <Pause aria-hidden className="fill-current" /> : <Play aria-hidden className="translate-x-px fill-current" />}
        </button>
        <div className="relative h-7 min-w-0 flex-1">
          {/* One piece for each step, as high as the number of cells that change in it. The first is the sheet as it was. */}
          <div aria-hidden className="flex h-full items-end gap-[3px]">
            {[0, ...perLevel].map((cells, index) => (
              <span
                key={index}
                style={{ height: `${index === 0 ? 12 : 22 + (cells / most) * 78}%` }}
                className={cn("min-w-0.5 flex-1 rounded-[2px] transition-[background-color,height] duration-300 motion-reduce:transition-none", index - 1 <= play.step ? "bg-foreground/70" : "bg-foreground/15")}
              />
            ))}
          </div>
          <input
            type="range"
            min={-1}
            max={ripple.last}
            value={play.step}
            onChange={(event) => play.go(Number(event.target.value))}
            aria-label="Step through the changes"
            aria-valuetext={play.step < 0 ? "Before" : `Step ${play.step + 1} of ${ripple.last + 1}`}
            className={cn("absolute inset-0 m-0 size-full cursor-ew-resize touch-none appearance-none rounded-md bg-transparent opacity-0 focus-visible:opacity-100 [&::-moz-range-thumb]:opacity-0 [&::-webkit-slider-thumb]:opacity-0", focus)}
          />
        </div>
        <span className="w-19 shrink-0 whitespace-nowrap tabular-nums">
          <span className="block text-[0.9375rem]/5 font-semibold">{number}</span>
          <span className="block text-[0.6875rem]/3.5 text-muted-foreground">{word}</span>
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1 @max-3xl:order-3">
        <button type="button" onClick={onDiscard} className={cn(small, "h-9 text-muted-foreground hover:bg-muted hover:text-foreground")}>
          Discard
        </button>
        <button type="button" onClick={onApply} disabled={edits === 0} aria-label={`Apply ${count(edits, "edit")}`} className={cn(small, "h-9 bg-primary px-3.5 text-primary-foreground tabular-nums shadow-xs hover:opacity-90")}>
          Apply {edits}
        </button>
      </div>
    </div>
  )
}

/** What the agent does right now. */
export const WorkBar = ({ doing, onStop }: { doing: string; onStop: () => void }) => (
  <div data-slot="living-sheet-work" className={cn(surface, "mx-auto flex w-fit max-w-full items-center gap-3 p-2 pl-4")}>
    <p aria-live="polite" className={cn(shine, "min-w-0 truncate font-medium")}>{doing}</p>
    <button type="button" onClick={onStop} className={cn(small, "h-9 bg-foreground/8 hover:bg-foreground/12")}>
      <span aria-hidden className="size-2.5 rounded-[0.1875rem] bg-current" />
      Stop
    </button>
  </div>
)

export type Message = {
  text: string
  /** "note" goes away with the next click in the sheet, "done" too. The others stay until the person closes them. */
  kind: "note" | "done" | "answer" | "failed"
}

export type AskBarProps = {
  onAsk: (request: string) => void
  message: Message | null
  onClose: () => void
  /** Takes back what was just applied. */
  onUndo?: () => void
  onRetry?: () => void
  suggestions: string[]
  selected: string | null
}

export function AskBar({ onAsk, message, onClose, onUndo, onRetry, suggestions, selected }: AskBarProps) {
  const [inside, setInside] = React.useState(false)
  const ideas = suggestions.length > 0 && (inside || !message)
  return (
    <div className="mx-auto w-full max-w-2xl" onFocus={() => setInside(true)} onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setInside(false)}>
      {message && (
        <div role="status" data-slot="living-sheet-message" className={cn(surface, "mx-auto mb-2.5 flex w-fit max-w-full animate-agent-in items-start gap-2 rounded-xl py-1.5 pr-1.5 pl-3 text-[0.8125rem]/5 motion-reduce:animate-none")}>
          {message.kind === "done" && <Check aria-hidden className="mt-1.5 size-4 shrink-0" />}
          {message.kind === "failed" && <span className="mt-2.5 flex shrink-0"><Dot /></span>}
          <p className="max-h-32 min-w-0 overflow-y-auto py-1 text-pretty">{message.text}</p>
          {onUndo && (
            <button type="button" onClick={onUndo} className={cn(small, "h-7 border")}>
              <Undo2 aria-hidden />
              Undo
            </button>
          )}
          {onRetry && <button type="button" onClick={onRetry} className={cn(small, "h-7 border")}>Try again</button>}
          <button type="button" aria-label="Close" onClick={onClose} className={cn(small, "size-7 px-0 text-muted-foreground hover:bg-muted hover:text-foreground")}><X aria-hidden /></button>
        </div>
      )}
      <PromptBox
        compact
        canQueue={false}
        onSend={(message) => onAsk([message.text, ...message.pastes.map((paste) => paste.text)].filter(Boolean).join("\n"))}
        label="Ask for a change"
        placeholder={selected ? `Ask about ${selected}` : "Ask for a change"}
        hint={null}
        suggestions={
          ideas && (
            <ul aria-label="Ideas" className="mx-auto flex w-fit max-w-full gap-1.5 overflow-x-auto px-0.5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {suggestions.map((text) => (
                <li key={text} className="shrink-0">
                  {/* Keeps the focus in the field, or the ideas would go before the click arrives. */}
                  <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => onAsk(text)} className={chip}>
                    {text}
                  </button>
                </li>
              ))}
            </ul>
          )
        }
      />
    </div>
  )
}
