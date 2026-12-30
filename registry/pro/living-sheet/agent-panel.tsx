"use client"

import * as React from "react"
import { Check, Undo2 } from "lucide-react"

import { PromptBox } from "@/registry/default/components/prompt-box"
import { cn } from "@/lib/utils"
import { isFormula } from "./formula"
import { nameOf, type Finding, type Ripple, type SheetCells, type SheetEdit, type SheetProposal } from "./ripple"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
export const button = cn(
  "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3.5 text-sm font-medium transition-[transform,background-color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none [&_svg]:size-4",
  focus
)
const solid = cn(button, "bg-primary text-primary-foreground shadow-xs hover:opacity-90")
const quiet = cn(button, "hover:bg-muted")
const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none motion-reduce:bg-none motion-reduce:text-muted-foreground"

export const count = (number: number, one: string, many = `${one}s`) => `${number} ${number === 1 ? one : many}`

export type DraftEdit = SheetEdit & {
  /** Left out by the person. */
  off: boolean
  /** The person typed this value. */
  yours: boolean
}

export type Applied = { title: string; edits: number; followed: number; doubts: string[]; unchecked: string[] }

type EditRowProps = {
  edit: DraftEdit
  cells: SheetCells
  onToggle: () => void
  onType: (input: string) => void
  onShow: () => void
}

function EditRow({ edit, cells, onToggle, onType, onShow }: EditRowProps) {
  const [text, setText] = React.useState(edit.input)
  const [shown, setShown] = React.useState(edit.input)
  // The value can also change in the sheet itself.
  if (shown !== edit.input) {
    setShown(edit.input)
    setText(edit.input)
  }
  const name = nameOf(edit.cell, cells)
  const was = cells[edit.cell]?.input ?? ""
  const save = () => text !== edit.input && onType(text)
  return (
    <li data-slot="living-sheet-edit" data-off={edit.off || undefined} className="flex gap-3 py-3">
      <label className="relative -m-2 grid size-9 shrink-0 cursor-pointer place-items-center">
        <input type="checkbox" checked={!edit.off} onChange={onToggle} aria-label={`Include ${name}`} className={cn("peer size-4.5 cursor-pointer appearance-none rounded-md border border-foreground/30 bg-background transition-colors checked:border-transparent checked:bg-primary", focus)} />
        <Check aria-hidden className="pointer-events-none absolute size-3 stroke-3 text-primary-foreground opacity-0 peer-checked:opacity-100" />
      </label>
      <div className={cn("min-w-0 flex-1 transition-opacity", edit.off && "opacity-50")}>
        <div className="flex items-baseline gap-2">
          <button type="button" onClick={onShow} className={cn("min-w-0 truncate rounded-sm text-left font-medium underline-offset-3 hover:underline", focus)}>
            {name}
          </button>
          <span className="text-xs text-muted-foreground">{edit.cell}</span>
        </div>
        <div className="mt-1.5 flex items-center gap-2">
          <s className={cn("max-w-2/5 truncate text-muted-foreground", !was && "no-underline")}>{was || "empty"}</s>
          <span aria-hidden className="text-muted-foreground">
            →
          </span>
          <input
            aria-label={`New value for ${name}`}
            value={text}
            disabled={edit.off}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setText(event.target.value)}
            onBlur={save}
            onKeyDown={(event) => {
              if (event.key === "Enter") save()
              if (event.key === "Escape") setText(edit.input)
            }}
            className={cn("h-8 min-w-0 rounded-lg border bg-background px-2.5 font-medium focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-ring max-md:text-base", isFormula(text) ? "flex-1" : "w-24")}
          />
        </div>
        <div className="mt-1.5 text-[0.8125rem]/5 text-pretty">
          {edit.yours ? (
            <p className="text-muted-foreground">You typed this.</p>
          ) : (
            <>
              {edit.why && <p className="text-muted-foreground">{edit.why}</p>}
              {edit.basis && <p className="text-muted-foreground">From: {edit.basis}</p>}
              {edit.unsure && (
                <p className="text-foreground">
                  <span className="font-medium text-attention">Not checked.</span> {edit.unsure}
                </p>
              )}
              {!edit.why && !edit.basis && !edit.unsure && <p className={flagged}>The agent didn’t say why.</p>}
            </>
          )}
        </div>
      </div>
    </li>
  )
}

export type DraftViewProps = {
  proposals: SheetProposal[]
  current: SheetProposal
  onPick: (id: string) => void
  edits: DraftEdit[]
  /** Edits that point outside the sheet. */
  lost: string[]
  cells: SheetCells
  ripple: Ripple
  found: Finding[]
  onToggle: (cell: string) => void
  onType: (cell: string, input: string) => void
  onShow: (cell: string) => void
  onApply: () => void
  onDiscard: () => void
}

export function DraftView({ proposals, current, onPick, edits, lost, cells, ripple, found, onToggle, onType, onShow, onApply, onDiscard }: DraftViewProps) {
  const heading = React.useRef<HTMLHeadingElement>(null)
  React.useEffect(() => heading.current?.focus({ preventScroll: true }), [])
  const followed = ripple.level.size - ripple.edited.length
  const unchecked = [...(current.unchecked ?? []), ...(lost.length ? [`The agent also wanted to change ${lost.join(", ")}, outside this sheet. That was left out.`] : [])]
  return (
    <>
      <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-2">
        {proposals.length > 1 && (
          <div role="group" aria-label="Ways to do it" className="mb-4 grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-muted p-1">
            {proposals.map((proposal) => (
              <button
                key={proposal.id}
                type="button"
                aria-pressed={proposal === current}
                onClick={() => onPick(proposal.id)}
                className={cn("min-h-8 rounded-lg px-2 py-1 text-[0.8125rem]/4.5 font-medium text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs dark:aria-pressed:bg-foreground/12", focus)}
              >
                {proposal.title}
              </button>
            ))}
          </div>
        )}
        <h3 ref={heading} tabIndex={-1} className={cn("text-base/6 font-semibold tracking-tight text-balance outline-none", proposals.length > 1 && "sr-only")}>
          {current.title}
        </h3>
        {current.summary && <p className="mt-1 text-pretty text-muted-foreground">{current.summary}</p>}
        <p className="mt-1 text-muted-foreground">
          <span className="text-foreground">{followed === 0 ? "No formula follows." : `${count(followed, "formula follows", "formulas follow")}.`}</span> Nothing is changed yet.
        </p>

        {found.length > 0 && (
          <section className="mt-4">
            <h4 className="text-xs/5 font-medium text-attention">Look at this first</h4>
            <ul className="mt-1 divide-y divide-border rounded-xl bg-attention-soft">
              {found.map((finding) => (
                <li key={finding.kind + finding.cells[0]}>
                  <button type="button" onClick={() => onShow(finding.cells[0]!)} className={cn("w-full rounded-xl px-3 py-2 text-left text-[0.8125rem]/5 text-pretty hover:underline", focus)}>
                    {finding.text}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <ul className="mt-2 divide-y" aria-label="Edits">
          {edits.map((edit) => (
            <EditRow key={edit.cell} edit={edit} cells={cells} onToggle={() => onToggle(edit.cell)} onType={(input) => onType(edit.cell, input)} onShow={() => onShow(edit.cell)} />
          ))}
        </ul>

        {unchecked.length > 0 && (
          <section className="border-t py-3">
            <h4 className="text-xs/5 font-medium text-attention">The agent couldn’t check</h4>
            <ul className="mt-1 space-y-1 text-[0.8125rem]/5 text-pretty">
              {unchecked.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <div className="flex items-center justify-end gap-2 border-t p-3">
        <button type="button" onClick={onDiscard} className={quiet}>
          Discard
        </button>
        <button type="button" onClick={onApply} disabled={ripple.edited.length === 0} className={solid}>
          Apply {count(ripple.edited.length, "edit")}
        </button>
      </div>
    </>
  )
}

export type AskViewProps = {
  onAsk: (request: string) => void
  onStop: () => void
  request: string | null
  /** What the agent does now. */
  doing: string | null
  answer: { text: string; failed: boolean } | null
  applied: Applied | null
  canUndo: boolean
  onUndo: () => void
  suggestions: string[]
  selected: string | null
}

export function AskView({ onAsk, onStop, request, doing, answer, applied, canUndo, onUndo, suggestions, selected }: AskViewProps) {
  const working = doing !== null
  const open = applied ? [...applied.doubts, ...applied.unchecked] : []
  return (
    <>
      <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-2" aria-live="polite">
        {working ? (
          <>
            {request && <p className="font-medium text-pretty">{request}</p>}
            <p className={cn(shine, "mt-1")}>{doing}</p>
          </>
        ) : applied ? (
          <div className="animate-agent-in motion-reduce:animate-none">
            <h3 className="text-base/6 font-semibold tracking-tight">{applied.title}</h3>
            <p className="mt-1 text-muted-foreground">
              {count(applied.edits, "edit")} applied, {count(applied.followed, "formula")} followed.
            </p>
            {open.length > 0 && (
              <div className="mt-3">
                <h4 className="text-xs/5 font-medium text-attention">Still not checked</h4>
                <ul className="mt-1 space-y-1 text-[0.8125rem]/5 text-pretty">
                  {open.map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              </div>
            )}
            {canUndo && (
              <button type="button" onClick={onUndo} className={cn(button, "mt-3 border bg-background hover:bg-muted")}>
                <Undo2 aria-hidden />
                Undo all of it
              </button>
            )}
          </div>
        ) : answer ? (
          <>
            {request && <p className="font-medium text-pretty">{request}</p>}
            <p className={cn("mt-1 text-pretty", answer.failed ? flagged : "text-muted-foreground")}>{answer.text}</p>
          </>
        ) : (
          <>
            <h3 className="text-base/6 font-semibold tracking-tight">Ask for a change</h3>
            <p className="mt-1 text-pretty text-muted-foreground">You see what it does to every formula before anything changes.</p>
          </>
        )}
        {!working && suggestions.length > 0 && (
          <ul className="mt-4 divide-y border-t" aria-label="Ideas">
            {suggestions.map((text) => (
              <li key={text}>
                <button type="button" onClick={() => onAsk(text)} className={cn("w-full rounded-md py-2.5 text-left text-pretty transition-colors hover:text-muted-foreground", focus)}>
                  {text}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="p-3">
        <PromptBox
          compact
          canQueue={false}
          answering={working}
          onStop={onStop}
          onSend={(message) => onAsk([message.text, ...message.pastes.map((paste) => paste.text)].filter(Boolean).join("\n"))}
          label="Ask for a change"
          placeholder={selected ? `Ask about ${selected}` : "Ask for a change"}
          hint={null}
        />
      </div>
    </>
  )
}
