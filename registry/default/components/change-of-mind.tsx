"use client"

import * as React from "react"
import { FileText, RotateCcw, TriangleAlert } from "lucide-react"

import type { Source } from "@/registry/default/components/sources"
import {
  answerIsBacked,
  isUnbacked,
  isUnexplained,
  originalOf,
  readMind,
  summarizeMind,
  type MindAnswer,
  type MindMoment,
  type MindShift,
  type MindSource,
  type MindStep,
} from "@/registry/default/lib/change-of-mind"
import { cn } from "@/lib/utils"

export type ChangeOfMindSource = Source & MindSource

export type ChangeOfMindProps = Omit<React.ComponentProps<"section">, "children"> & {
  question: string
  /** Every answer it considered. The first is drawn on the left, the second on the right, and so on in turns. Only add new ones at the end. */
  answers: MindAnswer[]
  /** Its view over time, oldest first. Add a moment and the line moves on. */
  moments: MindMoment[]
  sources: ChangeOfMindSource[]
  /** True while the agent may still change its view. */
  working?: boolean
  /** Below everything, for example a button that sends it back to the evidence. */
  footer?: React.ReactNode
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`
const listNames = new Intl.ListFormat("en-GB", { type: "conjunction" })
const listChoices = new Intl.ListFormat("en-GB", { type: "disjunction" })

const shiftNames: Record<MindShift, string> = {
  start: "First view",
  found: "Found an answer",
  surer: "Surer",
  "less-sure": "Less sure",
  changed: "Changed its mind",
  lost: "Gave up its answer",
  same: "Didn’t move",
}

const viewOf = ({ answer, moment }: MindStep) =>
  !answer
    ? "No answer"
    : `${{ leaning: "Leaning", fairly: "Fairly sure", sure: "Sure", unsaid: "Didn’t say how sure" }[moment.sureness ?? "unsaid"]}: ${answer.text}`

const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"
/** In dark, `muted` is too close to the card. */
const bank = "bg-muted dark:bg-[color-mix(in_oklab,var(--foreground)_6%,var(--card))]"
const lineColor = "stroke-[color-mix(in_oklab,var(--foreground)_55%,var(--card))]"

/** Height of the part where the line bends, in pixels. The words start level with its end. */
const bendHeight = 44

/** The middle is "no answer". Each side belongs to an answer, and further out is surer. */
const placeOf = (step: MindStep, answers: MindAnswer[]) =>
  step.answer ? 50 + (answers.indexOf(step.answer) % 2 === 0 ? -1 : 1) * step.level * (100 / 7) : 50

function bendPath(from: number, to: number, throughMiddle: boolean) {
  const curve = (x0: number, y0: number, x1: number, y1: number) => {
    const middle = (y0 + y1) / 2
    return `C${x0} ${middle} ${x1} ${middle} ${x1} ${y1}`
  }
  return throughMiddle
    ? `M${from} 0${curve(from, 0, 50, bendHeight / 2)}${curve(50, bendHeight / 2, to, bendHeight)}`
    : `M${from} 0${curve(from, 0, to, bendHeight)}`
}

type BendProps = { step: MindStep; before?: MindStep; answers: MindAnswer[]; continues: boolean }

/** One piece of the line: how the view moved, and where it stayed until the next moment. */
function Bend({ step, before, answers, continues }: BendProps) {
  const x = placeOf(step, answers)
  const from = before ? placeOf(before, answers) : x
  const guess = step.standing === "guess"
  const unexplained = !guess && step.standing !== "checked"
  const moved = step.shift !== "same"
  // Another answer on the same side still means that it let go of the first one.
  const throughMiddle = step.shift === "changed" && from < 50 === x < 50
  const stroke = {
    fill: "none",
    strokeWidth: 2.5,
    vectorEffect: "non-scaling-stroke" as const,
    strokeDasharray: unexplained || guess ? "5 5" : undefined,
    className: unexplained ? "stroke-attention" : lineColor,
  }

  return (
    <div aria-hidden data-slot="change-of-mind-line" data-standing={step.standing} className="relative">
      {before && (
        <svg viewBox={`0 0 100 ${bendHeight}`} preserveAspectRatio="none" className="absolute inset-x-0 top-0 w-full overflow-visible" style={{ height: bendHeight }}>
          <path d={bendPath(from, x, throughMiddle)} {...stroke} />
        </svg>
      )}
      {continues && (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 w-full overflow-visible" style={{ top: bendHeight, height: `calc(100% - ${bendHeight}px)` }}>
          {/* A little too long, so no gap shows between two rows. */}
          <path d={`M${x} 0V101`} {...stroke} />
        </svg>
      )}
      {/* Ties the bend to the words that explain it. */}
      <span
        className={cn("absolute right-0 border-t", moved && isUnexplained(step) ? "border-dashed border-attention" : "border-[color-mix(in_oklab,var(--foreground)_22%,transparent)]")}
        style={{ left: `${x}%`, top: bendHeight }}
      />
      <span
        className={cn(
          "absolute -translate-1/2 rounded-full border-2",
          step.shift === "changed" ? "size-4" : moved ? "size-3" : "size-2",
          unexplained
            ? "border-attention bg-card"
            : guess || !moved
              ? "border-[color-mix(in_oklab,var(--foreground)_55%,var(--card))] bg-card"
              : "border-foreground bg-foreground"
        )}
        style={{ left: `${x}%`, top: bendHeight }}
      />
    </div>
  )
}

/** Why nothing backs this shift. Empty when something does. */
function gapOf(step: MindStep) {
  if (step.shift === "start" && step.support === "none") return step.answer ? "A guess. It had read nothing yet." : undefined
  if (!isUnexplained(step)) return undefined
  if (step.support === "repeated") return "Nothing new. It had read this before."
  if (step.support === "against") return "What it read doesn’t speak for this."
  if (step.support === "unchecked") return "It could not check the source for this."
  return step.moment.said ? "Nothing it read explains this. Only your message came before it." : "Nothing it read explains this."
}

export function ChangeOfMind({ question, answers, moments, sources, working = false, footer, className, ...props }: ChangeOfMindProps) {
  // How many moments a replay has reached. Null shows everything.
  const [played, setPlayed] = React.useState<number | null>(null)
  const steps = React.useMemo(() => readMind(moments, answers, sources), [moments, answers, sources])
  const shown = played === null ? steps.length : Math.min(played, steps.length)
  const replaying = shown < steps.length

  React.useEffect(() => {
    if (played === null) return
    const timer = setTimeout(() => setPlayed(played < steps.length ? played + 1 : null), 1300)
    return () => clearTimeout(timer)
  }, [played, steps.length])

  const titleOf = (id: string) => sources.find((source) => source.id === id)?.title ?? id
  const textOf = (id: string) => answers.find((answer) => answer.id === id)?.text ?? id
  const visible = steps.slice(0, shown)
  const now = visible.at(-1)
  const summary = summarizeMind(visible, sources)
  const against = Object.entries(summary.speaksAgainst)
  const sides = [0, 1].map((side) => listChoices.format(answers.filter((_, index) => index % 2 === side).map((answer) => answer.text)))

  if (!now)
    return (
      <section aria-label={question} data-slot="change-of-mind" className={cn("rounded-2xl border bg-card px-4.5 py-3.5 text-sm text-card-foreground shadow-xs", className)} {...props}>
        <h3 className="font-semibold text-pretty">{question}</h3>
        <p className={cn("mt-0.5 w-fit text-[0.8125rem]/5", working ? shine : "text-muted-foreground")}>
          {working ? "It has no view yet" : "Its view was not recorded."}
        </p>
      </section>
    )

  const speaking = [
    ...(now.answer ? [`${plural(summary.speaksFor.length, "checked source")} for this answer`] : []),
    ...against.map(([id, ids]) => `${ids.length} for ${textOf(id)}`),
  ]

  return (
    <section
      aria-label={question}
      data-slot="change-of-mind"
      data-working={working}
      className={cn("@container relative rounded-2xl border bg-card text-sm text-card-foreground shadow-xs", className)}
      {...props}
    >
      <div className="[--track:6.5rem] @xl:[--track:17rem]">
        <header className="flex items-start gap-3 px-4.5 pt-3.5 pb-3.5">
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-pretty">{question}</h3>
            {/* Keeps its height during a replay, so the line below stays where it is. */}
            <p role="status" className="mt-0.5 min-h-10 text-pretty text-muted-foreground @max-xl:min-h-15">
              <span className="font-medium text-foreground">{viewOf(now)}.</span>{" "}
              {summary.changes > 0 && `Changed its mind ${summary.changes === 1 ? "once" : `${summary.changes} times`}. `}
              {speaking.length > 0 && `It read ${listNames.format(speaking)}.`}
            </p>
          </div>
          {!working && steps.length > 1 && (
            <button
              type="button"
              disabled={replaying}
              onClick={() => setPlayed(1)}
              className="-mt-1 -mr-2 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[0.8125rem] font-medium text-muted-foreground transition-[transform,background-color,color,opacity] hover:bg-muted hover:text-foreground active:scale-97 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
            >
              <RotateCcw aria-hidden className="size-3.5 stroke-[1.75]" /> Replay
            </button>
          )}
        </header>

        <div className="px-4.5">
          {/* The key to the drawing. Every row says the same in words. */}
          <div aria-hidden data-slot="change-of-mind-key" className="mb-2 text-xs/4 @xl:w-(--track)">
            <div className="flex justify-between gap-4 font-medium">
              <span className="min-w-0 text-pretty">
                <span className="font-normal text-muted-foreground @xl:hidden">Left: </span>
                {sides[0]}
              </span>
              <span className="min-w-0 text-right text-pretty">
                <span className="font-normal text-muted-foreground @xl:hidden">Right: </span>
                {sides[1]}
              </span>
            </div>
            <div className="mt-1 flex w-(--track) justify-between text-muted-foreground">
              <span>Sure</span>
              <span className="@max-xl:hidden">No answer</span>
              <span>Sure</span>
            </div>
          </div>

          <div className="relative">
            <div aria-hidden className="absolute inset-y-0 left-0 flex w-(--track) gap-1">
              <div className={cn("flex-1 rounded-xl", bank)} />
              <div className={cn("flex-1 rounded-xl", bank)} />
            </div>
            <ol aria-label="How its view moved" className="relative">
              {steps.map((step, index) => {
                const { moment } = step
                const hidden = index >= shown
                const gap = gapOf(step)
                const alert = isUnexplained(step)
                const last = index === steps.length - 1
                return (
                  <li
                    key={moment.id}
                    data-slot="change-of-mind-moment"
                    data-shift={step.shift}
                    data-support={step.support}
                    aria-hidden={hidden || undefined}
                    className="grid grid-cols-[var(--track)_minmax(0,1fr)]"
                  >
                    <div
                      className={cn(
                        "grid duration-700 ease-out motion-reduce:transition-none",
                        // The line is drawn downwards. Room at the sides, so the dots are not cut off.
                        hidden
                          ? "[clip-path:inset(0_-1rem_100%_-1rem)]"
                          : "transition-[clip-path] [clip-path:inset(0_-1rem_-2px_-1rem)] starting:[clip-path:inset(0_-1rem_100%_-1rem)]"
                      )}
                    >
                      <Bend step={step} before={steps[index - 1]} answers={answers} continues={!last || working} />
                    </div>
                    <div
                      className={cn(
                        "pb-1 pl-3 text-[0.8125rem]/5 duration-400 motion-reduce:transition-none",
                        hidden ? "opacity-0" : "opacity-100 transition-opacity delay-300 starting:opacity-0"
                      )}
                      // The first line of words is level with the dot.
                      style={{ paddingTop: bendHeight - 10 }}
                    >
                      <p className="text-muted-foreground">
                        <span className={cn(step.shift === "changed" && "font-medium text-foreground")}>{shiftNames[step.shift]}</span>
                        {moment.at && <span>, {moment.at}</span>}
                      </p>
                      <p className="text-sm/5.5 font-medium text-pretty">{viewOf(step)}</p>
                      {moment.said && (
                        <p className="mt-1 text-pretty">
                          <span className="text-muted-foreground">You wrote:</span> “{moment.said}”
                        </p>
                      )}
                      {moment.evidence?.map(({ sourceId }) => {
                        const source = sources.find((entry) => entry.id === sourceId)
                        const original = originalOf(sourceId, sources)
                        return (
                          <div key={sourceId} data-slot="change-of-mind-evidence" className="mt-1.5 flex gap-2">
                            <span aria-hidden className={cn("mt-[3px] shrink-0 [&_svg]:size-3.5 [&_svg]:stroke-[1.75]", original.checked ? "text-muted-foreground" : "text-attention")}>
                              {original.checked ? (source?.icon ?? <FileText />) : <TriangleAlert />}
                            </span>
                            <div className="min-w-0 text-pretty">
                              <span className="font-medium">
                                {!original.checked && <span className="text-attention">Not checked: </span>}
                                {titleOf(sourceId)}
                              </span>
                              {source?.meta && <span className="text-muted-foreground">, {source.meta}</span>}
                              <div className="text-muted-foreground [&_strong]:font-medium [&_strong]:text-foreground">
                                {source?.excerpt ?? "This source is missing."}
                              </div>
                              {original.id !== sourceId && <div className="font-medium">Repeats {titleOf(original.id)}, so they count as one.</div>}
                            </div>
                          </div>
                        )
                      })}
                      {moment.reason && (
                        <p className="mt-1 text-pretty text-muted-foreground">
                          Its reason: {moment.reason}
                        </p>
                      )}
                      {gap && <p className={cn("mt-1 font-medium text-pretty", alert && "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden")}>{gap}</p>}
                    </div>
                  </li>
                )
              })}
              {working && (
                <li className="grid grid-cols-[var(--track)_minmax(0,1fr)]">
                  <span />
                  <span className={cn("my-3 ml-3 w-fit text-[0.8125rem]/5 font-medium", shine)}>Still reading</span>
                </li>
              )}
            </ol>
          </div>
          <p className="mt-3 pb-4 text-xs/5 text-pretty text-muted-foreground">
            How sure it is comes from the agent itself. Nobody measured it.
          </p>
        </div>

        {!working && !replaying && (isUnbacked(now) || summary.unexplained.length + summary.unchecked.length > 0) && (
          <div data-slot="change-of-mind-unverified" className="flex gap-2 border-t px-4.5 py-3 text-[0.8125rem]/5 text-foreground [&>svg]:text-attention">
            <TriangleAlert aria-hidden className="mt-[3px] size-3.5 shrink-0 stroke-[1.75]" />
            <ul className="min-w-0 space-y-1 text-pretty">
              {isUnbacked(now) && (
                <li>
                  <span className="font-medium">
                    {now.standing === "guess"
                      ? "Its answer is still a first guess."
                      : answerIsBacked(visible)
                        ? "Nothing new and checked explains how sure it is now."
                        : "Nothing new and checked led to the answer it has now."}
                  </span>
                  {against.length > 0 && ` What it read also speaks for ${listNames.format(against.map(([id]) => textOf(id)))}.`}
                </li>
              )}
              {summary.unexplained.length > (isUnbacked(now) && now.standing !== "guess" ? 1 : 0) && (
                <li>{summary.unexplained.length === 1 ? "1 shift has" : `${summary.unexplained.length} shifts have`} no new, checked evidence behind {summary.unexplained.length === 1 ? "it" : "them"}.</li>
              )}
              {summary.unchecked.length > 0 && <li><span className="font-medium text-attention">Not checked:</span> {listNames.format(summary.unchecked.map(titleOf))}.</li>}
            </ul>
          </div>
        )}
        {footer && <div className="border-t px-4.5 py-3">{footer}</div>}
      </div>
    </section>
  )
}
