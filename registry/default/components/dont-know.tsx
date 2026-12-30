"use client"

import * as React from "react"
import { Check, LoaderCircle, TriangleAlert } from "lucide-react"

import { StreamingAnswer } from "@/registry/default/components/streaming-answer"
import {
  draftQuestion,
  howSure,
  sortPlaces,
  toHandoff,
  type DontKnowAnswer,
  type PersonToAsk,
  type SearchedPlace,
} from "@/registry/default/lib/dont-know"
import type { Handoff } from "@/registry/default/lib/human-handoff"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export type DontKnowProps = Omit<React.ComponentProps<"article">, "title" | "children"> & {
  answer: DontKnowAnswer
  /** True while `answer.text` is still arriving. The rest shows once it is false. */
  streaming?: boolean
  title?: string
  /** Sends the question. Nothing is sent before the person has seen it and pressed Send. If it rejects, the text stays. */
  onAsk?: (person: PersonToAsk, message: string) => void | Promise<unknown>
  /** Looks again in a place that was not read in full. Then pass the new places, or show the answer instead. */
  onSearchAgain?: (place: SearchedPlace) => void | Promise<unknown>
  /** Gives the search to a person, for example with HumanHandoff. */
  onHandOff?: (handoff: Handoff) => void | Promise<unknown>
}

const button =
  "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium transition-[transform,background-color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-3.5"
const quiet = cn(button, "border bg-background hover:bg-muted")
const solid = cn(button, "bg-primary text-primary-foreground shadow-xs hover:opacity-90")
const small = "text-[0.8125rem]/5 text-muted-foreground"

/** Runs an action once at a time and remembers how it went. */
function useAction() {
  const [state, setState] = React.useState<"idle" | "busy" | "done" | "failed">("idle")
  const run = async (action: () => void | Promise<unknown>) => {
    if (state === "busy") return false
    setState("busy")
    try {
      await action()
      setState("done")
      return true
    } catch {
      setState("failed")
      return false
    }
  }
  return { state, run }
}

function Section({ title, order, children }: { title: string; order: number; children: React.ReactNode }) {
  const id = React.useId()
  return (
    <section
      aria-labelledby={id}
      className="animate-agent-in motion-reduce:animate-none"
      style={{ animationDelay: `${order * 110}ms` }}
    >
      <h3 id={id} className="border-b pb-2 text-[0.8125rem] font-medium text-muted-foreground">
        {title}
      </h3>
      {children}
    </section>
  )
}

function Warning({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("flex gap-1.5 text-[0.8125rem]/5 text-foreground [&>svg]:text-attention", className)}>
      <TriangleAlert aria-hidden className="mt-[3px] size-3.5 shrink-0 stroke-[1.75]" />
      <span>{children}</span>
    </p>
  )
}

/** One piece per place: solid where the agent read everything, open where the answer could still be. */
function Coverage({ places }: { places: SearchedPlace[] }) {
  return (
    <div aria-hidden data-slot="dont-know-coverage" className="flex gap-1">
      {places.map((place, index) => (
        <span
          key={place.id}
          style={{ animationDelay: `${150 + index * 90}ms` }}
          className={cn(
            "relative h-1.5 flex-1 animate-agent-in overflow-hidden rounded-full motion-reduce:animate-none",
            place.read === "all" ? "bg-muted-foreground" : "bg-attention-soft inset-ring inset-ring-attention/60"
          )}
        >
          {place.read === "part" && <span className="absolute inset-y-0 left-0 w-1/2 bg-muted-foreground" />}
        </span>
      ))}
    </div>
  )
}

const readText = { all: "Read in full", part: "Read in part", none: "Not opened" }

function Place({ place, onSearchAgain }: { place: SearchedPlace; onSearchAgain?: DontKnowProps["onSearchAgain"] }) {
  const { state, run } = useAction()
  const row = React.useRef<HTMLLIElement>(null)
  const unread = place.read !== "all"
  const busy = state === "busy"

  return (
    <li ref={row} tabIndex={-1} className="flex items-start gap-3 py-3 outline-none">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-medium">{place.label}</span>
          {place.scope && <span className="text-xs text-muted-foreground">{place.scope}</span>}
        </div>
        {(place.found || !unread) && <div className={small}>{place.found ?? "Nothing about this."}</div>}
        {unread && !busy && (
          <Warning>
            {readText[place.read] ?? readText.none}
            {place.problem ? `. ${place.problem}` : ""}
          </Warning>
        )}
        {busy && <div className={small}>Searching again…</div>}
        {state === "failed" && <Warning>That didn’t work. Try again.</Warning>}
      </div>
      {unread && onSearchAgain ? (
        <button
          type="button"
          aria-label={`Search again: ${place.label}`}
          disabled={busy}
          className={quiet}
          onClick={() => {
            // The button disappears once the place was read. Keep focus on the row.
            row.current?.focus({ preventScroll: true })
            void run(() => onSearchAgain(place))
          }}
        >
          {busy && <LoaderCircle aria-hidden className="animate-spin" />}
          Search again
        </button>
      ) : (
        !unread && (
          <span className="flex shrink-0 items-center gap-1.5 text-xs/5 text-muted-foreground">
            <Check aria-hidden className="size-3.5" /> {readText.all}
          </span>
        )
      )}
      <span role="status" className="sr-only">
        {busy ? "Searching again" : state === "failed" ? "Searching again did not work" : state === "done" ? "Search finished" : ""}
      </span>
    </li>
  )
}

type PersonProps = {
  person: PersonToAsk
  draft: string
  writing: boolean
  onWritingChange: (writing: boolean) => void
  onAsk?: DontKnowProps["onAsk"]
}

function Person({ person, draft, writing, onWritingChange, onAsk }: PersonProps) {
  const id = React.useId()
  const row = React.useRef<HTMLLIElement>(null)
  const field = React.useRef<HTMLTextAreaElement>(null)
  // Follows the draft until the person changes it.
  const [ownText, setOwnText] = React.useState<string | null>(null)
  const text = ownText ?? draft
  const { state, run } = useAction()
  const busy = state === "busy"
  const asked = person.asked !== undefined || person.reply !== undefined || state === "done"
  const open = writing && !asked

  React.useEffect(() => {
    if (open) field.current?.focus()
  }, [open])

  const close = () => {
    row.current?.focus({ preventScroll: true })
    onWritingChange(false)
  }

  const send = async () => {
    if (!text.trim() || !onAsk) return
    row.current?.focus({ preventScroll: true })
    if (await run(() => onAsk(person, text.trim()))) onWritingChange(false)
  }

  return (
    <li ref={row} tabIndex={-1} aria-label={person.name} className="py-3 outline-none">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-medium">{person.name}</span>
            {person.role && <span className="text-xs text-muted-foreground">{person.role}</span>}
          </div>
          <div className={small}>{person.because}</div>
          {person.unchecked && !person.reply && <Warning><span className="font-medium">Not checked:</span> {person.unchecked}</Warning>}
        </div>
        {asked ? (
          <span className="shrink-0 text-xs/5 text-muted-foreground">
            {person.reply ? "Replied" : person.asked ? `Asked ${person.asked}` : "Asked"}
          </span>
        ) : (
          onAsk &&
          !open && (
            <button type="button" aria-label={`Ask ${person.name}`} className={quiet} onClick={() => onWritingChange(true)}>
              Ask
            </button>
          )
        )}
      </div>

      {person.reply && (
        <div className="mt-2 animate-agent-in rounded-lg bg-muted px-3 py-2 motion-reduce:animate-none">
          <p className="wrap-anywhere whitespace-pre-wrap">{person.reply.text}</p>
          {person.reply.checked !== true && <Warning className="mt-1"><span className="font-medium">Not checked:</span> only {person.name} says so.</Warning>}
        </div>
      )}

      {open && (
        <div className="mt-2.5 animate-agent-in motion-reduce:animate-none">
          <textarea
            ref={field}
            aria-label={`Question for ${person.name}`}
            aria-describedby={person.contact ? id : undefined}
            rows={3}
            value={text}
            disabled={busy}
            onChange={(event) => setOwnText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.stopPropagation()
                close()
              } else if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.repeat) {
                event.preventDefault()
                void send()
              }
            }}
            // 16px on phones, or iOS zooms the page when the field gets focus.
            className="field-sizing-content block max-h-72 min-h-20 w-full resize-none rounded-lg border border-input bg-background px-3 py-2 text-base/6 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60 md:text-sm/5.5"
          />
          <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
            <div id={id} className={cn(small, "mr-auto min-w-0 wrap-anywhere")}>
              {state === "failed" ? (
                <span className={flagged}>This may not have arrived. Sending again could ask twice.</span>
              ) : (
                person.contact && `Goes to ${person.contact}`
              )}
            </div>
            <button type="button" disabled={busy} className={cn(button, "hover:bg-muted")} onClick={close}>
              Cancel
            </button>
            <button type="button" disabled={busy || !text.trim()} className={solid} onClick={() => void send()}>
              {busy && <LoaderCircle aria-hidden className="animate-spin" />}
              {state === "failed" ? "Send again" : "Send"}
            </button>
          </div>
        </div>
      )}
      <span role="status" className="sr-only">
        {person.reply ? `${person.name} replied` : state === "failed" ? "The question may not have arrived" : state === "done" ? "Question sent" : ""}
      </span>
    </li>
  )
}

/** An answer for when the agent has none: what it searched, what is missing and who might know. */
export function DontKnow({
  answer,
  streaming = false,
  title = "I don’t know",
  onAsk,
  onSearchAgain,
  onHandOff,
  className,
  ...props
}: DontKnowProps) {
  const titleId = React.useId()
  const [writingTo, setWritingTo] = React.useState<string | null>(null)
  const handOff = useAction()
  const { read, unread } = sortPlaces(answer.places)
  // Where the answer could still be comes first.
  const places = [...unread, ...read]
  const sure = howSure(answer.places)

  return (
    <article data-slot="dont-know" aria-labelledby={titleId} className={cn("relative text-sm", className)} {...props}>
      <h2 id={titleId} className="mb-1.5 animate-agent-in text-xl/7 font-semibold tracking-tight motion-reduce:animate-none">
        {title}
      </h2>
      <StreamingAnswer text={answer.text} streaming={streaming} />

      {!streaming && (
        <div className="mt-7 space-y-7">
          <Section title="Where it looked" order={0}>
            <div className="space-y-2.5 pt-3.5 pb-1.5">
              {places.length > 0 && <Coverage places={places} />}
              <p className={cn("text-pretty", !sure.complete && flagged)}>{sure.text}</p>
            </div>
            {places.length > 0 && (
              <ul className="divide-y">
                {places.map((place) => (
                  <Place key={place.id} place={place} onSearchAgain={onSearchAgain} />
                ))}
              </ul>
            )}
            {answer.terms && answer.terms.length > 0 && (
              <p className={cn(small, "border-t py-3")}>
                Searched for {answer.terms.map((term) => `“${term}”`).join(", ")}
              </p>
            )}
          </Section>

          <Section title="What’s missing" order={1}>
            {answer.missing.length === 0 ? (
              <Warning className="py-3">The agent didn’t say what would answer this.</Warning>
            ) : (
              <ul className="divide-y">
                {answer.missing.map((item) => (
                  <li key={item.id} className="py-3">
                    <div className="font-medium">{item.label}</div>
                    {item.why && <div className={small}>{item.why}</div>}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Who might know" order={2}>
            {answer.people.length === 0 ? (
              <Warning className="py-3">The agent doesn’t know who to ask.</Warning>
            ) : (
              <ul className="divide-y">
                {answer.people.map((person) => (
                  <Person
                    key={person.id}
                    person={person}
                    draft={draftQuestion(answer, person)}
                    writing={writingTo === person.id}
                    onWritingChange={(writing) => setWritingTo(writing ? person.id : null)}
                    onAsk={onAsk}
                  />
                ))}
              </ul>
            )}
            {onHandOff && (
              <div className="flex flex-wrap items-center gap-3 border-t pt-3">
                <div role="status" className={cn("mr-auto", small, handOff.state === "failed" && flagged)}>
                  {handOff.state === "done"
                    ? "Handed over with everything above."
                    : handOff.state === "failed"
                      ? "That didn’t work. Try again."
                      : "Or let someone else find out."}
                </div>
                {handOff.state !== "done" && (
                  <button
                    type="button"
                    disabled={handOff.state === "busy"}
                    className={quiet}
                    onClick={() => void handOff.run(() => onHandOff(toHandoff(answer)))}
                  >
                    {handOff.state === "busy" && <LoaderCircle aria-hidden className="animate-spin" />}
                    Hand over
                  </button>
                )}
              </div>
            )}
          </Section>
        </div>
      )}
    </article>
  )
}
