"use client"

import * as React from "react"
import { ArrowUpRight, Check, FileText, TriangleAlert } from "lucide-react"

import {
  decide,
  decisionOf,
  documentForNextTime,
  factLabels,
  markPassage,
  openConflicts,
  passageDoubts,
  pickForRest,
  undoDocument,
  winningDocument,
  type ConflictDecision,
  type ConflictingDocument,
  type DocumentChoice,
  type DocumentConflict,
  type Passage,
} from "@/registry/default/lib/document-conflicts"
import { cn } from "@/lib/utils"

export type ConflictingSourcesProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  /** What the person is deciding, such as "Can Jonas still send his chair back?". */
  title: string
  /** Why the agent can't decide this alone. */
  reason?: React.ReactNode
  /** The two documents, left and right. */
  documents: readonly [ConflictingDocument, ConflictingDocument]
  conflicts: DocumentConflict[]
  /** What the person decided so far. Start with `noChoice`. */
  choice: DocumentChoice
  onChoiceChange: (choice: DocumentChoice) => void
  /** True while the agent is still comparing. Nothing can be decided until it has finished. */
  comparing?: boolean
  /** Lets the person write what counts if neither document is right. */
  allowOwnAnswer?: boolean
  /** Offers to use the same document next time. Only turn it on if your agent really follows `nextTime`. */
  offerNextTime?: boolean
  /** Stops changes, for example once the agent has acted on the decision. */
  locked?: boolean
}

const button =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium transition-[transform,background-color,color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
const outlined = "border bg-background shadow-xs hover:bg-muted dark:bg-foreground/5 dark:hover:bg-foreground/10"
const quiet = "text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
const columns = "grid gap-2.5 @2xl:grid-cols-2"

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`

function Warning({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex gap-1.5 text-[0.8125rem]/5 text-foreground [&>svg]:text-attention">
      <TriangleAlert aria-hidden className="mt-[3px] size-3.5 shrink-0 stroke-[1.75]" />
      <span className="min-w-0 text-pretty wrap-anywhere">{children}</span>
    </p>
  )
}

type DocumentHeadProps = {
  document: ConflictingDocument
  labels: string[]
  total: number
  /** How many conflicts this document has won. */
  won: number
  /** How many conflicts are still open. */
  open: number
  comparing: boolean
  locked: boolean
  onPick: () => void
  onUndo: () => void
}

function DocumentHead({ document, labels, total, won, open, comparing, locked, onPick, onUndo }: DocumentHeadProps) {
  const decided = open < total
  const pickLabel = open === 1 ? "Use for the last one" : decided ? `Use for the other ${open}` : `Use for all ${total}`

  return (
    <div className="flex min-w-0 flex-col gap-2.5 px-3.5 py-1">
      <div className="flex items-start gap-2">
        <FileText aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75] text-muted-foreground" />
        <h3 className="min-w-0 font-semibold wrap-anywhere">
          {document.href ? (
            <a
              href={document.href}
              target="_blank"
              rel="noreferrer"
              className="rounded-sm underline decoration-muted-foreground/40 underline-offset-3 transition-colors hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {document.title}
              <ArrowUpRight aria-hidden className="ml-0.5 inline size-3.5 stroke-[1.75] text-muted-foreground" />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ) : (
            document.title
          )}
        </h3>
      </div>
      {labels.length > 0 && (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-0.5 text-[0.8125rem]/5">
          {labels.map((label) => {
            const value = document.facts?.find((fact) => fact.label === label)?.value
            return (
              <React.Fragment key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd className={cn("wrap-anywhere", !value && "text-attention")}>{value ?? "Not known"}</dd>
              </React.Fragment>
            )
          })}
        </dl>
      )}
      {document.unread && <Warning>{document.unread}</Warning>}
      {/* With one conflict, the buttons at the passages already say it all. */}
      {total > 1 && (
        <div className="mt-auto flex min-h-8 flex-wrap items-center gap-2">
          {decided && (
            <span className={cn("flex shrink-0 items-center gap-1.5 text-[0.8125rem]/5", won > 0 ? "font-medium" : "text-muted-foreground")}>
              {won > 0 && <Check aria-hidden className="size-3.5 stroke-[2.5] text-success" />}
              {won === 0 ? (open === 0 ? "Doesn’t count here" : "Not used so far") : won === total ? `Counts for all ${total}` : `Counts for ${won} of ${total}`}
            </span>
          )}
          {!locked && (open > 0 || won > 0) && (
            <button
              type="button"
              disabled={comparing}
              aria-label={open > 0 ? `${pickLabel}: ${document.title}` : `Undo: ${document.title}`}
              onClick={open > 0 ? onPick : onUndo}
              className={cn(button, open > 0 ? outlined : quiet)}
            >
              {open > 0 ? pickLabel : "Undo"}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

type State = "open" | "counts" | "overruled"

type SheetProps = {
  document: ConflictingDocument
  passage: Passage | undefined
  state: State
  comparing: boolean
  locked: boolean
  onPick: () => void
  onUndo: () => void
}

/** One passage, shown as a piece of its page. */
function Sheet({ document, passage, state, comparing, locked, onPick, onUndo }: SheetProps) {
  const overruled = state === "overruled"
  const counts = state === "counts"

  return (
    <div
      role="group"
      aria-label={document.title}
      data-slot="conflicting-sources-passage"
      data-state={state}
      className={cn(
        "flex min-w-0 flex-col rounded-xl border p-3.5 transition-[background-color,border-color,box-shadow] duration-300 motion-reduce:transition-none",
        overruled ? "border-transparent bg-transparent" : "bg-background dark:bg-foreground/5",
        state === "open" && "shadow-xs",
        counts && "border-foreground/25 shadow-lift"
      )}
    >
      {/* Side by side, the document's name is already on top of the column. */}
      <div className="mb-1 text-xs/5 text-muted-foreground">
        <span className={cn("font-medium text-foreground", passage?.place ? "@2xl:sr-only" : "")}>
          {document.title}
          {passage?.place && ", "}
        </span>
        {passage?.place}
      </div>
      {!passage ? (
        <Warning>The passage is missing, so this document can’t be used here.</Warning>
      ) : (
        <>
          <div
            className={cn(
              "text-base/6 font-semibold tracking-tight wrap-anywhere transition-colors duration-300 first-letter:uppercase",
              overruled && "font-medium text-muted-foreground line-through decoration-muted-foreground/60"
            )}
          >
            {passage.says}
          </div>
          {/* The quote stays readable after it lost. Only the marked words fade. */}
          <blockquote className="mt-1.5 text-[0.8125rem]/5.5 text-pretty wrap-anywhere text-muted-foreground">
            {passage.before && <span>{passage.before} </span>}
            <span className={cn("transition-colors duration-300", !overruled && "text-foreground")}>
              {markPassage(passage).map((part, index) =>
                part.marked ? (
                  <mark
                    key={index}
                    className={cn(
                      "rounded-sm bg-linear-to-r from-primary to-primary bg-[length:0%_100%] bg-no-repeat box-decoration-clone px-0.5 py-0.5 text-inherit transition-[background-size,background-color,color] duration-500 ease-out motion-reduce:transition-none",
                      overruled ? "-mx-0.5 bg-transparent" : "bg-foreground/10",
                      counts && "bg-[length:100%_100%] text-primary-foreground"
                    )}
                  >
                    {part.text}
                  </mark>
                ) : (
                  <React.Fragment key={index}>{part.text}</React.Fragment>
                )
              )}
            </span>
            {passage.after && <span> {passage.after}</span>}
          </blockquote>
          {!overruled && passageDoubts(passage).length > 0 && (
            <div className="mt-2 space-y-1">
              {passageDoubts(passage).map((doubt) => (
                <Warning key={doubt}>{doubt}</Warning>
              ))}
            </div>
          )}
          <div className="mt-auto flex items-end gap-3 pt-3 empty:hidden">
            {passage.leadsTo && (
              <p className={cn("min-w-0 flex-1 self-center text-[0.8125rem]/5 text-pretty", overruled && "text-muted-foreground")}>
                <span className="text-muted-foreground">{overruled ? "Would mean: " : counts ? "So: " : "Then: "}</span>
                {passage.leadsTo}
              </p>
            )}
            {!locked && (
              <button
                type="button"
                disabled={comparing}
                aria-label={counts ? `Undo: ${passage.says}, ${document.title}` : `Use this: ${passage.says}, ${document.title}`}
                onClick={counts ? onUndo : onPick}
                className={cn(button, "ml-auto", state === "open" ? outlined : quiet)}
              >
                {counts ? "Undo" : "Use this"}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}

type OwnAnswerProps = {
  question: string
  saved: string | null
  disabled: boolean
  locked: boolean
  onSave: (text: string) => void
  onUndo: () => void
}

function OwnAnswer({ question, saved, disabled, locked, onSave, onUndo }: OwnAnswerProps) {
  const [editing, setEditing] = React.useState(false)
  const [text, setText] = React.useState(saved ?? "")
  const target = React.useRef<HTMLElement>(null)
  const moveFocus = React.useRef(false)
  const mode = saved !== null ? "saved" : editing ? "editing" : "closed"

  // The pressed button is replaced in every step. Focus goes to what took its place.
  React.useLayoutEffect(() => {
    if (moveFocus.current) target.current?.focus()
    moveFocus.current = false
  }, [mode])

  const setTarget = (element: HTMLElement | null) => {
    target.current = element
  }
  const go = (action: () => void) => {
    moveFocus.current = true
    action()
  }

  if (mode === "saved")
    return (
      <div className="flex items-start gap-3 rounded-xl border border-foreground/25 bg-background p-3.5 shadow-lift dark:bg-foreground/5">
        <div className="min-w-0 flex-1">
          <div className="mb-1 text-xs/5 text-muted-foreground">Written by you, not in either document</div>
          <div className="text-base/6 font-semibold tracking-tight wrap-anywhere">{saved}</div>
        </div>
        {!locked && (
          <button
            ref={setTarget}
            type="button"
            aria-label={`Undo your answer: ${question}`}
            onClick={() =>
              go(() => {
                setText(saved ?? "")
                setEditing(true)
                onUndo()
              })
            }
            className={cn(button, quiet, "self-end")}
          >
            Undo
          </button>
        )}
      </div>
    )

  if (mode === "closed")
    return (
      <button ref={setTarget} type="button" disabled={disabled} onClick={() => go(() => setEditing(true))} className={cn(button, quiet, "ml-0.5")}>
        Neither is right
        <span className="sr-only">: {question}</span>
      </button>
    )

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (text.trim() && !disabled) 
          go(() => {
            setEditing(false)
            onSave(text.trim())
          })
      }}
      className="flex flex-wrap gap-2"
    >
      {/* Below 16px, phones zoom in on a text field. */}
      <input
        ref={setTarget}
        aria-label={`What counts instead: ${question}`}
        placeholder="What counts instead?"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => event.key === "Escape" && go(() => setEditing(false))}
        className="h-8 min-w-48 flex-1 rounded-lg border bg-background px-2.5 text-base outline-none placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring md:text-sm dark:bg-foreground/5"
      />
      <button type="submit" disabled={disabled || !text.trim()} className={cn(button, outlined)}>
        Use this
      </button>
      <button type="button" onClick={() => go(() => setEditing(false))} className={cn(button, quiet)}>
        Cancel
      </button>
    </form>
  )
}

type ConflictProps = Pick<ConflictingSourcesProps, "documents"> & {
  conflict: DocumentConflict
  decision: ConflictDecision | null
  comparing: boolean
  allowOwnAnswer: boolean
  locked: boolean
  onDecide: (decision: ConflictDecision | null) => void
}

function Conflict({ documents, conflict, decision, comparing, allowOwnAnswer, locked, onDecide }: ConflictProps) {
  const id = React.useId()
  const own = decision?.documentId === null

  return (
    <section aria-labelledby={id} data-decided={decision !== null} className="animate-agent-in border-t px-2.5 pt-3.5 pb-2.5 motion-reduce:animate-none">
      <h4 id={id} className="mb-2.5 flex items-baseline gap-2 px-3.5 font-medium text-pretty">
        <span aria-hidden className="grid w-4 shrink-0 place-items-center self-center">
          {decision ? (
            <Check className="size-3.5 stroke-[2.5] text-success" />
          ) : (
            <span className={cn("size-1.5 rounded-full", comparing ? "bg-muted-foreground" : "bg-attention")} />
          )}
        </span>
        {conflict.question}
        <span className="sr-only">{decision ? " (decided)" : " (not decided)"}</span>
      </h4>
      <div className={columns}>
        {documents.map((document) => {
          const passage = conflict.passages[document.id]
          return (
            <Sheet
              key={document.id}
              document={document}
              passage={passage}
              state={!decision ? "open" : decision.documentId === document.id ? "counts" : "overruled"}
              comparing={comparing}
              locked={locked}
              onPick={() => passage && onDecide({ documentId: document.id, text: passage.says })}
              onUndo={() => onDecide(null)}
            />
          )
        })}
      </div>
      {(own || (allowOwnAnswer && !locked)) && (
        <div className="mt-2">
          <OwnAnswer
            question={conflict.question}
            saved={own ? decision.text : null}
            disabled={comparing}
            locked={locked}
            onSave={(text) => onDecide({ documentId: null, text })}
            onUndo={() => onDecide(null)}
          />
        </div>
      )}
    </section>
  )
}

/** Two documents say different things. Shows both passages next to each other and lets a person decide which one counts. */
export function ConflictingSources({
  title,
  reason,
  documents,
  conflicts,
  choice,
  onChoiceChange,
  comparing = false,
  allowOwnAnswer = true,
  offerNextTime = false,
  locked = false,
  className,
  ...props
}: ConflictingSourcesProps) {
  const id = React.useId()
  const open = openConflicts(conflicts, choice).length
  const unread = documents.some((document) => document.unread)
  const winner = documents.find((document) => document.id === winningDocument(conflicts, choice))
  const nextTime = documentForNextTime(conflicts, choice) !== null
  const labels = factLabels(documents)

  return (
    <section
      aria-labelledby={id}
      data-slot="conflicting-sources"
      data-status={comparing ? "comparing" : open > 0 ? "open" : "decided"}
      className={cn(
        "@container relative animate-agent-in overflow-clip rounded-2xl border bg-muted text-sm text-card-foreground shadow-xs motion-reduce:animate-none",
        className
      )}
      {...props}
    >
      <header className="border-b bg-card px-6 pt-4 pb-4.5">
        <div role="status" className="mb-1.5 flex flex-wrap items-center gap-x-2 text-xs/5 font-medium">
          {comparing ? (
            <span className="animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none">
              Comparing the documents{conflicts.length > 0 && `, ${plural(conflicts.length, "disagreement")} so far`}
            </span>
          ) : open > 0 ? (
            <span className="flex items-center gap-2 text-attention">
              <span aria-hidden className="size-1.5 rounded-full bg-attention" />
              {plural(open, "disagreement")} {open === 1 ? "needs" : "need"} you
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-muted-foreground">
              {conflicts.length > 0 && <Check aria-hidden className="size-3.5 stroke-[2.5] text-success" />}
              {conflicts.length > 0 ? `${plural(conflicts.length, "disagreement")} decided` : "No disagreement found"}
            </span>
          )}
          {!comparing && unread && (
            <span className="text-attention">
              <span aria-hidden className="mr-2 text-muted-foreground @max-lg:hidden">
                ·
              </span>
              Not everything was read
            </span>
          )}
        </div>
        <h2 id={id} className="text-base/6 font-semibold tracking-tight text-pretty">
          {title}
        </h2>
        {reason && <p className="mt-1 max-w-[65ch] text-pretty text-muted-foreground">{reason}</p>}
      </header>

      <div className={cn(columns, "px-2.5 py-3 @max-2xl:gap-5")}>
        {documents.map((document) => (
          <DocumentHead
            key={document.id}
            document={document}
            labels={labels}
            total={conflicts.length}
            won={conflicts.filter((conflict) => decisionOf(conflict, choice)?.documentId === document.id).length}
            open={open}
            comparing={comparing}
            locked={locked}
            onPick={() => onChoiceChange(pickForRest(conflicts, choice, document.id))}
            onUndo={() => onChoiceChange(undoDocument(conflicts, choice, document.id))}
          />
        ))}
      </div>

      {conflicts.map((conflict) => (
        <Conflict
          key={conflict.id}
          documents={documents}
          conflict={conflict}
          decision={decisionOf(conflict, choice)}
          comparing={comparing}
          allowOwnAnswer={allowOwnAnswer}
          locked={locked}
          onDecide={(decision) => onChoiceChange(decide(choice, conflict.id, decision))}
        />
      ))}

      {offerNextTime && winner && !comparing && (!locked || nextTime) && (
        <label className="flex animate-agent-in items-start gap-2.5 border-t bg-card px-6 py-3.5 motion-reduce:animate-none">
          <input
            type="checkbox"
            checked={nextTime}
            disabled={locked}
            onChange={(event) => onChoiceChange(event.target.checked ? { ...choice, nextTime: winner.id } : { decisions: choice.decisions })}
            className="mt-0.5 size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
          <span className="min-w-0">
            <span className="font-medium">Next time, use “{winner.title}” without asking</span>
            <span className="block text-[0.8125rem]/5 text-muted-foreground">Only when these two documents disagree.</span>
          </span>
        </label>
      )}
    </section>
  )
}
