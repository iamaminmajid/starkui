"use client"

import * as React from "react"
import { ArrowLeft, Check, ChevronRight, CircleHelp, TextSearch, TriangleAlert } from "lucide-react"

import {
  checkAnswer,
  checkFigure,
  formatFigure,
  readFormula,
  readNumber,
  traceFigure,
  type Figure,
  type FigureCheck,
  type FigureRow,
  type FigureSource,
  type FigureStatus,
  type Mention,
} from "@/registry/default/lib/number-trace"
import { cn } from "@/lib/utils"

type Active = Mention & {
  /** Figures opened from this one, the last one is on screen. */
  path: string[]
  /** Clicked in the answer, so the panel may still be out of view. */
  fromAnswer?: boolean
}

type NumberTraceContextValue = {
  figures: Figure[]
  text: string
  streaming: boolean
  locale: string
  active: Active | null
  setActive: (active: Active | null) => void
  onCorrect?: (mention: Mention, corrected: string) => void
  baseId: string
}

const NumberTraceContext = React.createContext<NumberTraceContextValue | null>(null)

function useNumberTrace() {
  const context = React.useContext(NumberTraceContext)
  if (!context) throw new Error("Number trace components must be used inside <NumberTraceProvider>.")
  return context
}

export type NumberTraceProviderProps = {
  /** The answer as Markdown, with numbers linked as `[€84.00](#figure-id)`. Pass the same text to StreamingAnswer. */
  text: string
  figures: Figure[]
  /** True while more is coming. Until it turns false, a number without its rows does not show as unchecked. */
  streaming?: boolean
  /** How the agent writes numbers. It decides if "1.234" is one or one thousand. */
  locale?: string
  /** Lets the person put the calculated number into the answer. Use replaceFigure() to change your text. */
  onCorrect?: (mention: Mention, corrected: string) => void
  children: React.ReactNode
}

export function NumberTraceProvider({
  text,
  figures,
  streaming = false,
  locale = "en",
  onCorrect,
  children,
}: NumberTraceProviderProps) {
  const baseId = React.useId()
  const [active, setActive] = React.useState<Active | null>(null)
  const value = React.useMemo(
    () => ({ text, figures, streaming, locale, active, setActive, onCorrect, baseId }),
    [text, figures, streaming, locale, active, onCorrect, baseId]
  )
  return <NumberTraceContext value={value}>{children}</NumberTraceContext>
}

const statusText: Record<FigureStatus, string> = {
  matches: "Matches the calculation",
  differs: "Doesn’t match the calculation",
  unchecked: "Not checked",
}

const statusIcons: Record<FigureStatus, React.ReactNode> = {
  matches: <Check />,
  differs: <TriangleAlert />,
  unchecked: <CircleHelp />,
}

const operators: Record<string, string> = { "+": "+", "-": "−", "*": "×", "/": "÷", "(": "(", ")": ")" }

const prefix = "#figure-"
const small = "text-[0.8125rem]/5 text-muted-foreground"
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const textLink = "font-medium underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current"
const smallButton = cn("flex items-center gap-1.5 rounded-md text-[0.8125rem]/5 font-medium text-muted-foreground transition-colors hover:text-foreground [&_svg]:size-3.5", focusRing)

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`

function textOf(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node)
  if (Array.isArray(node)) return node.map(textOf).join("")
  return React.isValidElement<{ children?: React.ReactNode }>(node) ? textOf(node.props.children) : ""
}

const isSame = (a: Mention | null, b: Mention) => a?.id === b.id && a.written === b.written

/** A number in the answer. Any other link stays a normal link. */
function FigureLink({ href, children }: { href?: string; children?: React.ReactNode }) {
  const { figures, streaming, locale, active, setActive, baseId } = useNumberTrace()
  const id = href?.startsWith(prefix) ? href.slice(prefix.length) : null
  const written = textOf(children).trim()
  const check = React.useMemo(
    () => (id === null ? null : checkFigure(figures, { id, written }, locale)),
    [figures, id, written, locale]
  )

  if (id === null || !check) {
    return (
      // The address is empty while a link is still arriving, and when it was unsafe. Then it is not clickable.
      <a href={href || undefined} title={href || undefined} target="_blank" rel="noopener noreferrer" className={textLink}>
        {children}
      </a>
    )
  }

  const waiting = streaming && check.status === "unchecked"
  const open = isSame(active, { id, written })
  const problem = !waiting && check.status !== "matches"

  return (
    <button
      type="button"
      data-slot="figure-link"
      data-status={waiting ? "waiting" : check.status}
      data-figure={`${baseId} ${id} ${written}`}
      aria-label={`${written}, ${waiting ? "calculation is coming" : statusText[check.status].toLowerCase()}`}
      aria-expanded={open}
      aria-controls={`${baseId}-panel`}
      onClick={() => setActive({ id, written, path: [id], fromAnswer: true })}
      className={cn(
        "rounded-[5px] px-0.5 font-medium whitespace-nowrap underline decoration-muted-foreground/70 decoration-dotted underline-offset-4 transition-colors hover:bg-muted",
        focusRing,
        problem && "bg-attention-soft px-1.25 text-attention decoration-attention/70 hover:bg-attention-soft hover:decoration-solid",
        open && "bg-primary text-primary-foreground decoration-transparent hover:bg-primary",
        open && problem && "bg-attention text-attention-foreground hover:bg-attention"
      )}
    >
      {children}
      {problem && (
        <span aria-hidden className="ml-1 inline-block align-[-1.5px] [&_svg]:size-3.5 [&_svg]:stroke-2">
          {statusIcons[check.status]}
        </span>
      )}
    </button>
  )
}

/** Pass this to StreamingAnswer as `components`, so linked numbers open their calculation. */
export const figureComponents = { a: FigureLink }

export type NumberTraceProps = Omit<React.ComponentProps<"section">, "children">

/** The calculation behind the number the person clicked. Lists every number in the answer until they pick one. */
export function NumberTrace({ className, ...props }: NumberTraceProps) {
  const { active, setActive, baseId } = useNumberTrace()
  const heading = React.useRef<HTMLHeadingElement>(null)
  const view = active ? active.path.join(" ") : ""
  const shown = React.useRef(active)
  const closing = React.useRef(false)

  React.useEffect(() => {
    const before = shown.current
    shown.current = active
    // Correcting a number changes the text, but the person is still in the same place.
    if (before === active || (before && active && !active.fromAnswer && before.path === active.path)) return
    const target = heading.current
    // Closed with Escape: the focus is already back in the answer.
    if (closing.current) {
      closing.current = false
      return
    }
    if (!target) return
    target.focus({ preventScroll: true })
    // On a phone the panel is below the answer. Bring it up, or a tap would seem to do nothing.
    const below = target.getBoundingClientRect().top > window.innerHeight * 0.6
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    target.scrollIntoView?.({ block: below ? "start" : "nearest", behavior: calm ? "auto" : "smooth" })
  }, [active])

  const showInAnswer = (mention: Mention) => {
    const key = `${baseId} ${mention.id} ${mention.written}`
    const link = [...document.querySelectorAll<HTMLElement>("[data-figure]")].find((item) => item.dataset.figure === key)
    link?.focus({ preventScroll: true })
    link?.scrollIntoView?.({ block: "center", behavior: "smooth" })
  }

  return (
    <section
      id={`${baseId}-panel`}
      data-slot="number-trace"
      aria-label="Numbers in this answer"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !active) return
        event.stopPropagation()
        closing.current = true
        showInAnswer(active)
        setActive(null)
      }}
      className={cn("relative text-sm", className)}
      {...props}
    >
      {active ? (
        <Detail key={view} active={active} heading={heading} onShowInAnswer={() => showInAnswer(active)} />
      ) : (
        <Overview heading={heading} />
      )}
    </section>
  )
}

type HeadingRef = { heading: React.RefObject<HTMLHeadingElement | null> }

function Overview({ heading }: HeadingRef) {
  const { text, figures, streaming, locale, setActive } = useNumberTrace()
  const answer = React.useMemo(() => checkAnswer(text, figures, locale), [text, figures, locale])
  const { figures: mentions, differs, unchecked } = answer
  const untraced = streaming ? [] : answer.untraced
  const open = [
    differs > 0 && `${differs} ${differs === 1 ? "doesn’t" : "don’t"} match`,
    unchecked > 0 && `${unchecked} not checked`,
  ].filter(Boolean)

  return (
    <>
      <h2 ref={heading} tabIndex={-1} className="scroll-mt-4 px-2.5 text-[0.8125rem]/5 font-semibold outline-none">
        Numbers
      </h2>
      <p role="status" className={cn(small, "mb-2.5 px-2.5")}>
        {streaming ? (
          <span className="animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none">
            Checking the numbers
          </span>
        ) : mentions.length + untraced.length === 0 ? (
          "No amounts in this answer."
        ) : open.length > 0 ? (
          <span className="text-attention">{open.join(", ")}.</span>
        ) : (
          `${mentions.length === 1 ? "It matches its" : `All ${mentions.length} match their`} calculation.`
        )}
      </p>
      <ul>
        {mentions.map(({ check, ...mention }) => {
          const figure = figures.find((item) => item.id === mention.id)
          const waiting = streaming && check.status === "unchecked"
          const problem = !waiting && check.status !== "matches"
          return (
            <li key={`${mention.id} ${mention.written}`} className="animate-agent-in motion-reduce:animate-none">
              <button
                type="button"
                onClick={() => setActive({ ...mention, path: [mention.id] })}
                className={cn(
                  "grid w-full grid-cols-[1rem_minmax(0,1fr)_auto] items-start gap-2.5 rounded-xl p-2.5 text-left transition-colors hover:bg-muted",
                  focusRing
                )}
              >
                <span aria-hidden className={cn("mt-0.5 [&_svg]:size-4 [&_svg]:stroke-[1.75]", problem ? "text-attention" : "text-muted-foreground")}>
                  {waiting ? null : statusIcons[check.status]}
                </span>
                <span className="font-medium">
                  {figure?.label ?? "Unknown number"}
                  <span className={cn("block text-xs/4.5 font-normal text-attention", !problem && "sr-only")}>
                    {waiting ? "Calculation is coming" : statusText[check.status]}
                  </span>
                </span>
                <span className="tabular-nums">{mention.written}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {untraced.length > 0 && (
        <p className="mx-2.5 mt-2 border-t pt-3 text-[0.8125rem]/5 text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden">
          The agent didn’t say where {untraced.length === 1 ? "this comes" : "these come"} from: {untraced.join(", ")}
        </p>
      )}
    </>
  )
}

function Detail({ active, heading, onShowInAnswer }: HeadingRef & { active: Active; onShowInAnswer: () => void }) {
  const { figures, streaming, locale, setActive, onCorrect } = useNumberTrace()
  const { path } = active
  const id = path.at(-1)!
  const isInput = path.length > 1
  const labelOf = (figureId: string) => figures.find((item) => item.id === figureId)?.label ?? figureId
  const figure = figures.find((item) => item.id === id)
  const trace = traceFigure(figures, id, locale)
  // An input is not in the answer, so there is nothing to compare it with.
  const check = isInput ? null : checkFigure(figures, active, locale)
  const waiting = streaming && !figure

  const goTo = (next: string[] | null) => setActive(next && { id: active.id, written: active.written, path: next })
  const openInput = (input: string) => goTo([...path, input])

  return (
    <div className="animate-agent-in px-2.5 motion-reduce:animate-none">
      <div className="mb-4 flex items-center justify-between gap-3">
        <button type="button" onClick={() => goTo(isInput ? path.slice(0, -1) : null)} className={cn(smallButton, "min-w-0")}>
          <ArrowLeft aria-hidden className="shrink-0" />
          <span className="truncate">{isInput ? labelOf(path.at(-2)!) : "All numbers"}</span>
        </button>
        <button type="button" onClick={onShowInAnswer} className={cn(smallButton, "shrink-0")}>
          <TextSearch aria-hidden /> Show in answer
        </button>
      </div>

      <h2 ref={heading} tabIndex={-1} className="scroll-mt-14 outline-none">
        <span className={cn(small, "block")}>{figure?.label ?? "Unknown number"}</span>
        <span className="block text-2xl/8 font-semibold tracking-tight wrap-anywhere">
          {!isInput ? active.written : trace.value === null ? "Unknown" : formatFigure(figure, trace.value, locale)}
        </span>
      </h2>

      {waiting ? (
        <p className={cn(small, "mt-1")}>The calculation is still coming.</p>
      ) : (
        <Result
          check={check ?? { ...trace, status: trace.problems.length > 0 ? "unchecked" : "matches", hiddenMinus: false }}
          isInput={isInput}
          figure={figure}
          written={active.written}
          onOpen={(input) => (input === id ? undefined : openInput(input))}
          onCorrect={
            onCorrect &&
            ((corrected) => {
              onCorrect({ id: active.id, written: active.written }, corrected)
              setActive({ ...active, fromAnswer: false, written: corrected })
              heading.current?.focus({ preventScroll: true })
            })
          }
        />
      )}
      {figure && <Calculation figure={figure} value={trace.value} partial={trace.problems.length > 0} onOpen={openInput} />}
    </div>
  )
}

type ResultProps = {
  check: FigureCheck
  isInput: boolean
  figure?: Figure
  written: string
  onOpen: (id: string) => void
  onCorrect?: (corrected: string) => void
}

/** Says if the number is right, and what kept it from being checked. */
function Result({ check, isInput, figure, written, onOpen, onCorrect }: ResultProps) {
  const { figures, locale } = useNumberTrace()
  const { status, value, problems, hiddenMinus, corrected } = check
  if (isInput && status === "matches") return null

  // Shows enough decimals to see the difference.
  const exact = value === null ? null : formatFigure(figure, value, locale, readNumber(written, locale)?.decimals)

  return (
    <div className={cn("mt-1 text-[0.8125rem]/5", status === "matches" && "text-muted-foreground")}>
      <p role="status" className={cn(status !== "matches" && "text-attention", "flex gap-1.5 font-medium [&_svg]:mt-0.75 [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:stroke-2")}>
        {statusIcons[status]}
        {status === "differs" ? `The calculation gives ${exact}` : statusText[status]}
      </p>
      {problems.length > 0 && (
        <ul className="mt-1 space-y-1">
          {problems.map((problem) => {
            const input = problem.figureId !== figure?.id && figures.find((item) => item.id === problem.figureId)
            return (
              <li key={`${problem.figureId} ${problem.text}`}>
                {input && (
                  <>
                    <button type="button" onClick={() => onOpen(problem.figureId)} className={cn("rounded-sm text-left font-medium underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current", focusRing)}>
                      {input.label}
                    </button>
                    {": "}
                  </>
                )}
                {problem.text}
              </li>
            )
          })}
        </ul>
      )}
      {hiddenMinus && (
        <p className="mt-1 text-muted-foreground">
          The result is negative ({exact}). The answer has no minus, so its words have to say so.
        </p>
      )}
      {status === "differs" && corrected && onCorrect && (
        <button
          type="button"
          onClick={() => onCorrect(corrected)}
          className={cn(
            "mt-3 inline-flex h-8 items-center rounded-lg border bg-background px-3 font-medium text-foreground transition-[transform,background-color] hover:bg-muted active:scale-97 motion-reduce:transition-none",
            focusRing
          )}
        >
          Use {corrected} in the answer
        </button>
      )}
    </div>
  )
}

const ledger = "grid animate-agent-in grid-cols-[minmax(0,1fr)_auto] items-start gap-3 border-b py-2 motion-reduce:animate-none"
const delay = (index: number) => ({ animationDelay: `${60 + Math.min(index, 8) * 40}ms` })

type CalculationProps = { figure: Figure; value: number | null; partial: boolean; onOpen: (id: string) => void }

function Calculation({ figure, value, partial, onOpen }: CalculationProps) {
  const { locale } = useNumberTrace()

  if (figure.type === "source") {
    return (
      <div className="mt-5">
        <Heading>Read from</Heading>
        <SourceLine source={figure.source} />
        {figure.source.excerpt && (
          <blockquote className="mt-2 rounded-xl bg-muted px-3.5 py-2.5 text-[0.8125rem]/5 text-muted-foreground">{figure.source.excerpt}</blockquote>
        )}
      </div>
    )
  }

  const result = value === null ? "Unknown" : formatFigure(figure, value, locale)
  return figure.type === "formula" ? (
    <Formula figure={figure} result={result} partial={partial} onOpen={onOpen} />
  ) : (
    <Rows figure={figure} result={result} partial={partial} />
  )
}

function Heading({ children }: { children: React.ReactNode }) {
  return <h3 className="border-b pb-2 text-[0.8125rem]/5 font-medium text-muted-foreground">{children}</h3>
}

function SourceLine({ source }: { source: FigureSource }) {
  const unchecked = source.checked === false
  return (
    <p className="py-2 text-[0.8125rem]/5 text-muted-foreground">
      {source.href ? (
        <a href={source.href} target="_blank" rel="noopener noreferrer" className={cn(textLink, "text-foreground")}>
          {source.title}
        </a>
      ) : (
        <span className="font-medium text-foreground">{source.title}</span>
      )}
      {source.detail && `, ${source.detail}`}
      {unchecked && <span className="text-attention"> (not checked)</span>}
    </p>
  )
}

function Total({ label, result, partial, index }: { label: string; result: string; partial: boolean; index: number }) {
  return (
    <div className={cn(ledger, "border-b-0 font-semibold")} style={delay(index)}>
      <span>
        {label}
        {partial && <span className="block text-xs/4.5 font-normal text-attention">Not complete or not checked</span>}
      </span>
      <span className="tabular-nums">{result}</span>
    </div>
  )
}

/** One line per input, with the operator in front, like a sum on paper. */
function Formula({ figure, result, partial, onOpen }: { figure: Figure & { type: "formula" }; result: string; partial: boolean; onOpen: (id: string) => void }) {
  const { figures, locale } = useNumberTrace()
  const lines: { before: string; id?: string; number?: number; after: string }[] = []
  let before = ""
  for (const token of readFormula(figure.formula) ?? []) {
    if (token.type === "operator") {
      const last = lines.at(-1)
      if (token.value === ")" && last) last.after += ")"
      else before += operators[token.value]
    } else {
      lines.push({ before, after: "", ...(token.type === "figure" ? { id: token.id } : { number: token.value }) })
      before = ""
    }
  }

  const closes = lines.some((line) => line.after)

  return (
    <div className="mt-5">
      <Heading>Calculation</Heading>
      {lines.length === 0 && <p className="py-2 font-mono text-[0.8125rem]/5 text-attention">{figure.formula}</p>}
      <ol>
        {lines.map((line, index) => {
          const input = figures.find((item) => item.id === line.id)
          const trace = line.id === undefined ? null : traceFigure(figures, line.id, locale)
          const problem = trace !== null && trace.problems.length > 0
          const amount =
            line.number !== undefined
              ? line.number.toLocaleString(locale, { maximumFractionDigits: 10 })
              : trace?.value == null
                ? "Unknown"
                : formatFigure(input, trace.value, locale)
          const content = (
            <>
              <span className="flex min-w-0 gap-2">
                {lines.some((item) => item.before) && (
                  <span className="w-5 shrink-0 text-right whitespace-nowrap text-muted-foreground">{line.before}</span>
                )}
                <span className="min-w-0">
                  {line.number !== undefined ? <span className="text-muted-foreground">Fixed number</span> : <span className="decoration-muted-foreground/50 underline-offset-3 group-hover:underline">{input?.label ?? line.id}</span>}
                  {problem && <span className="block text-xs/4.5 text-attention">Not checked</span>}
                </span>
              </span>
              <span className="flex items-center gap-1 tabular-nums">
                {amount}
                {/* Always takes the same space, so the amounts stay in one column. */}
                {closes && <span className="w-1.5 text-muted-foreground">{line.after}</span>}
                <ChevronRight aria-hidden className={cn("size-4 text-muted-foreground transition-colors group-hover:text-foreground", !input && "invisible")} />
              </span>
            </>
          )
          return (
            <li key={index} className="animate-agent-in motion-reduce:animate-none" style={delay(index)}>
              {input ? (
                <button type="button" onClick={() => onOpen(input.id)} className={cn(ledger, "group w-full animate-none text-left", focusRing)}>
                  {content}
                </button>
              ) : (
                <div className={cn(ledger, "animate-none")}>{content}</div>
              )}
            </li>
          )
        })}
      </ol>
      <div className={closes ? "pr-7.5" : "pr-5"}>
        <Total label="Result" result={result} partial={partial} index={lines.length} />
      </div>
    </div>
  )
}

const totals = { sum: "Total of", average: "Average of", count: "Count of", min: "Lowest of", max: "Highest of" }

function Rows({ figure, result, partial }: { figure: Figure & { type: "rows" }; result: string; partial: boolean }) {
  const { locale } = useNumberTrace()
  const { rest, how } = figure
  const counted = figure.rows.filter((row) => row.leftOut === undefined)
  const leftOut = figure.rows.filter((row) => row.leftOut !== undefined)
  // Rows without a value come first, because someone has to look at them.
  const sorted = how === "count" ? counted : [...counted.filter((row) => row.value === null), ...counted.filter((row) => row.value !== null)]
  const count = counted.length + (rest?.count ?? 0)
  const number = count.toLocaleString(locale)

  return (
    <div className="mt-5">
      <Heading>Rows</Heading>
      {figure.source && <SourceLine source={figure.source} />}
      <RowList rows={sorted} figure={figure} />
      {rest && rest.count > 0 && (
        <div className={cn(ledger, "text-muted-foreground")} style={delay(sorted.length)}>
          <span>
            {rest.count.toLocaleString(locale)} more {rest.count === 1 ? "row" : "rows"}
            {how === "min" && ", lowest"}
            {how === "max" && ", highest"}
          </span>
          {how !== "count" && (
            <span className={cn("tabular-nums", rest.value === undefined && "text-attention")}>
              {rest.value === undefined ? "Not here" : formatFigure(figure, rest.value, locale)}
            </span>
          )}
        </div>
      )}
      <Total label={`${totals[how]} ${number} ${count === 1 ? "row" : "rows"}`} result={result} partial={partial} index={sorted.length + 1} />
      {leftOut.length > 0 && (
        <div className="mt-4">
          <Heading>Left out, {plural(leftOut.length, "row")}</Heading>
          <RowList rows={leftOut} figure={figure} />
        </div>
      )}
    </div>
  )
}

const limit = 6

function RowList({ rows, figure }: { rows: FigureRow[]; figure: Figure & { type: "rows" } }) {
  const { locale } = useNumberTrace()
  const [all, setAll] = React.useState(false)
  // Never hides a single row behind a button that takes the same space.
  const cut = !all && rows.length > limit + 1

  return (
    <>
      <ul>
        {(cut ? rows.slice(0, limit) : rows).map((row, index) => {
          const missing = row.value === null && figure.how !== "count" && row.leftOut === undefined
          const note = [row.detail, row.leftOut].filter(Boolean).join(". ")
          return (
            <li key={index} className={cn(ledger, row.leftOut !== undefined && "text-muted-foreground")} style={delay(index)}>
              <span className="min-w-0 wrap-anywhere">
                {row.href ? (
                  <a href={row.href} target="_blank" rel="noopener noreferrer" className={textLink}>
                    {row.label}
                  </a>
                ) : (
                  row.label
                )}
                {note && <span className="block text-xs/4.5 text-muted-foreground">{note}</span>}
              </span>
              {(row.value !== null || missing) && (
                <span className={cn("tabular-nums", missing && "text-attention", row.leftOut !== undefined && "line-through")}>
                  {row.value === null ? "Missing" : formatFigure(figure.how === "count" ? undefined : figure, row.value, locale)}
                </span>
              )}
            </li>
          )
        })}
      </ul>
      {cut && (
        <button type="button" onClick={() => setAll(true)} className={cn(smallButton, "w-full rounded-none border-b py-2")}>
          Show all {rows.length} rows
        </button>
      )}
    </>
  )
}
