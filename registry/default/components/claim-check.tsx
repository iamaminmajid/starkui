"use client"

import * as React from "react"
import { ArrowRight, Check, CircleDashed, UserRoundCheck, X } from "lucide-react"
import type { Components } from "react-markdown"

import { useSources } from "@/registry/default/components/sources"
import { StreamingAnswer, type HtmlNode, type StreamingAnswerProps } from "@/registry/default/components/streaming-answer"
import {
  canCorrect,
  claimWords,
  correctClaim,
  readClaims,
  settleClaim,
  settledBy,
  undoClaim,
  verdictText,
  whyUnchecked,
  type CheckedText,
  type Claim,
  type ClaimReading,
  type ClaimStatus,
  type ReadClaim,
} from "@/registry/default/lib/claims"
import { cn } from "@/lib/utils"

export type ClaimCheckProps = Omit<StreamingAnswerProps, "onChange" | "decorate"> & {
  /** What the checker found. Text that no claim covers shows as not checked. */
  claims: Claim[]
  /** True while claims are still coming in. Text without a verdict stays gray until it turns false. */
  checking?: boolean
  /** Full text of each source by id. With it, every quote is looked up instead of trusted. */
  sourceTexts?: Record<string, string>
  /** Called when a person corrects, keeps or checks a claim. Store both. Leave it out for a read-only view. */
  onChange?: (next: CheckedText) => void
  /** Who is looking at this, for "Checked by Lea". */
  person?: string
}

type ShownStatus = ClaimStatus | "waiting"

type ClaimsContextValue = {
  claims: ReadClaim[]
  open: ReadClaim[]
  text: string
  activeId: string | null
  baseId: string
  person?: string
  show: (id: string | null, focus?: boolean) => void
  change?: (next: CheckedText, id: string) => void
  allClaims: Claim[]
}

const ClaimsContext = React.createContext<ClaimsContextValue | null>(null)

const button =
  "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium transition-[transform,background-color,opacity] active:scale-97 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-3.5"

const statusIcons = { supported: Check, contradicted: X, unchecked: CircleDashed, settled: UserRoundCheck }

/** Contradicted is a solid line and not checked is dotted, so they differ without color too. */
const wordStyles: Record<ShownStatus, string> = {
  supported: "",
  settled: "",
  waiting: "text-muted-foreground",
  contradicted: "underline decoration-attention decoration-wavy decoration-[1.5px] underline-offset-4",
  unchecked: "underline decoration-attention decoration-dotted decoration-[1.5px] underline-offset-4",
}

/** Marks the words of every claim and puts its tag and its note into the block. */
function decorateBlock(block: HtmlNode, offset: number, claims: ReadClaim[], waiting: boolean) {
  const statusOf = (claim: ReadClaim): ShownStatus => (waiting && claim.reason === "skipped" ? "waiting" : claim.status)
  const lastWords = new Map<ReadClaim, HtmlNode[]>()

  const claimsAt = (start: number, end: number) =>
    claims.filter((claim) => claim.start < end + offset && claim.end > start + offset)

  const mark = (node: HtmlNode, claim: ReadClaim) => {
    const className = [node.properties?.className, "transition-colors duration-500", wordStyles[statusOf(claim)]].filter(Boolean).join(" ")
    node.properties = { ...node.properties, className, ...(statusOf(claim) !== "waiting" && { dataClaim: claim.id }) }
  }

  const visit = (node: HtmlNode, path: HtmlNode[]) => {
    const here = [...path, node]
    node.children = node.children?.flatMap((child) => {
      const start = child.data?.start ?? child.position?.start.offset
      const end = child.data?.end ?? child.position?.end.offset
      const isWord = child.tagName === "span" && child.data !== undefined
      const isCode = child.tagName === "code"

      if (child.tagName === "source-tag") return isReplaced(child) ? [] : [child]
      if (start === undefined || end === undefined || !(isWord || isCode || child.type === "text" || child.type === "raw")) {
        visit(child, here)
        return [child]
      }
      const found = claimsAt(start, end)
      const first = found[0]
      if (!first) return [child]
      if (child.type === "text") {
        // Only a space between two words of the same claim is part of it. A tag of its own keeps the words' React keys.
        if (first.start >= start + offset || first.end <= end + offset || child.value?.includes("\n\n")) return [child]
        const space: HtmlNode = { type: "element", tagName: "claim-space", children: [child] }
        mark(space, first)
        return [space]
      }
      const marked: HtmlNode = isCode ? { type: "element", tagName: "claim-code", children: [child] } : child
      if (isWord) {
        // The claim's own tag takes the place of the source tags behind it.
        const kept = child.children!.filter((part) => part.tagName !== "source-tag" || !isReplaced(part))
        while (kept.length > 1 && kept.at(-1)!.value === " ") kept.pop()
        child.children = kept
      }
      if (child.type !== "raw") mark(marked, found.find((claim) => claim.status === "contradicted") ?? first)
      for (const claim of found) lastWords.set(claim, [...here, marked])
      return [marked]
    })
  }

  const isReplaced = (tag: HtmlNode) => {
    const at = (tag.data?.start ?? 0) + offset
    return claims.some((claim) => statusOf(claim) !== "waiting" && at >= claim.start && at < claim.markersEnd)
  }

  visit(block, [])

  for (const [claim, path] of [...lastWords].reverse()) {
    if (statusOf(claim) === "waiting") continue
    const word = path.at(-1)!
    const tag: HtmlNode = { type: "element", tagName: "claim-tag", properties: { claimId: claim.id }, children: [] }
    const note: HtmlNode = { type: "element", tagName: "claim-note", properties: { claimId: claim.id }, children: [] }
    const insertAfter = (node: HtmlNode, ...added: HtmlNode[]) => {
      const siblings = path[path.indexOf(node) - 1]!.children!
      siblings.splice(siblings.indexOf(node) + 1, 0, ...added)
    }

    // A button inside a link would not work, so the tag goes behind the link.
    const link = path.find((node) => node.tagName === "a")
    if (link || word.tagName !== "span") insertAfter(link ?? word, { type: "text", value: " " }, tag)
    else {
      // Set apart with a margin, because a space would be underlined too.
      tag.properties!.spaced = true
      word.children!.splice(1, 0, tag)
      word.properties!.className += " whitespace-nowrap"
    }

    const table = path.find((node) => node.tagName === "table")
    const holder = table ?? path.findLast((node) => /^(?:p|h[1-6]|li)$/.test(node.tagName ?? ""))
    if (holder?.tagName === "li") {
      const nested = holder.children!.findIndex((node) => node.tagName === "ul" || node.tagName === "ol")
      holder.children!.splice(nested === -1 ? holder.children!.length : nested, 0, note)
    } else insertAfter(holder ?? path[1] ?? word, note)
  }
}

type WordProps = React.ComponentProps<"span"> & { "data-claim"?: string; node?: unknown }

function ClaimWords({ node: _, className, ...props }: WordProps) {
  const id = props["data-claim"]
  // Words outside a claim don't listen, so opening a claim only redraws the marked words.
  const active = id !== undefined && React.use(ClaimsContext)?.activeId === id
  return <span className={cn(className, id !== undefined && "cursor-pointer", active && "bg-foreground/8")} {...props} />
}

function useClaim(id: string) {
  const context = React.useContext(ClaimsContext)!
  return { ...context, claim: context.claims.find((item) => item.id === id) }
}

type ClaimTagProps = { claimId: string; spaced?: boolean }

function ClaimTag({ claimId, spaced }: ClaimTagProps) {
  const { claim, activeId, baseId, show } = useClaim(claimId)
  const { sources } = useSources()
  if (!claim) return null

  const { status } = claim
  const active = activeId === claimId
  const Icon = statusIcons[status]
  const titles = sources
    .filter((source) => source.checked !== false && claim.evidence?.some((item) => item.sourceId === source.id))
    .map((source) => source.title)
  const more = titles.length > 1 ? ` +${titles.length - 1}` : ""
  const label = status === "settled" ? settledBy(claim) : status === "supported" ? `${titles[0]}${more}` : verdictText[status]

  return (
    <button
      type="button"
      data-slot="claim-tag"
      data-claim-tag={claimId}
      data-status={status}
      aria-label={status === "supported" ? `Backed up: ${titles.join(", ")}` : label}
      aria-expanded={active}
      aria-controls={active ? `${baseId}-note` : undefined}
      onClick={() => show(active ? null : claimId)}
      className={cn(
        "inline-flex h-5.5 max-w-44 animate-agent-in items-center gap-1 rounded-md px-1.5 align-[1.5px] text-xs leading-none font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:animate-none [td_&]:-my-1",
        spaced && "ml-1.5",
        status === "contradicted"
          ? "bg-attention text-attention-foreground"
          : status === "unchecked"
            ? "bg-attention-soft text-attention"
            : "bg-muted text-muted-foreground inset-ring inset-ring-border",
        active && (status === "contradicted" || status === "unchecked" ? "ring-2 ring-attention/40" : "bg-primary text-primary-foreground")
      )}
    >
      <Icon aria-hidden className={cn("size-3 shrink-0 stroke-[2.5]", status === "supported" && !active && "text-success")} />
      <span className="truncate py-0.5">{label}</span>
    </button>
  )
}

/** Makes the words stand out inside a passage, if they are really in it. */
function Passage({ text, words }: { text: string; words?: string }) {
  const at = words ? text.toLowerCase().indexOf(words.toLowerCase()) : -1
  if (at === -1) return text
  return (
    <>
      {text.slice(0, at)}
      <strong className="font-medium text-foreground">{text.slice(at, at + words!.length)}</strong>
      {text.slice(at + words!.length)}
    </>
  )
}

function ClaimNote({ claimId }: { claimId: string }) {
  const { claim, activeId, baseId, open, text, allClaims, person, show, change } = useClaim(claimId)
  const { sources } = useSources()
  if (!claim || activeId !== claimId) return null

  const { status, correction, settled } = claim
  const Icon = statusIcons[status]
  const isOpen = status === "contradicted" || status === "unchecked"
  const correctable = status === "contradicted" && canCorrect(text, claim)
  const now = { text, claims: allClaims }
  const evidence = (claim.evidence ?? []).flatMap((item) => {
    const source = sources.find(({ id }) => id === item.sourceId)
    return source ? [{ ...item, source }] : []
  })
  const others = claim.cited.flatMap((id) => sources.find((source) => source.id === id && !evidence.some((item) => item.source === source)) ?? [])
  const after = open.find((item) => item.start > claim.start) ?? open.find((item) => item.id !== claimId)
  const why = status === "unchecked" ? whyUnchecked(claim) : undefined

  return (
    <div
      id={`${baseId}-note`}
      role="group"
      aria-label={status === "settled" ? settledBy(claim) : verdictText[status]}
      data-slot="claim-note"
      onKeyDown={(event) => event.key === "Escape" && show(claimId === activeId ? null : activeId, true)}
      className="animate-agent-in rounded-xl border bg-card p-3.5 text-sm/5.5 font-normal tracking-normal text-card-foreground shadow-lift motion-reduce:animate-none [li>&]:my-2"
    >
      <div className={cn("flex items-center gap-2 font-medium", isOpen && "text-attention")}>
        <Icon aria-hidden className="size-4 shrink-0 stroke-2" />
        <span className="mr-auto">{status === "settled" ? settledBy(claim) : verdictText[status]}</span>
        <button
          type="button"
          aria-label="Close"
          onClick={() => show(null, true)}
          className="-m-1.5 grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <X className="size-4 stroke-[1.75]" />
        </button>
      </div>

      {status === "contradicted" && correction && (
        <p className="mt-1.5">
          The text says <strong className="font-medium">{correction.from}</strong>. The source says{" "}
          <strong className="font-medium">{correction.to}</strong>.
        </p>
      )}
      {settled?.before !== undefined && (
        <p className="mt-1.5 text-muted-foreground">
          The agent wrote: <span className="line-through">{claimWords(settled.before)}</span>
        </p>
      )}
      {settled?.how === "kept" && <p className="mt-1.5">A source says something else.</p>}
      {why && <p className="mt-1.5">{why}</p>}
      {claim.note && claim.note !== why && <p className="mt-1.5 text-muted-foreground">{claim.note}</p>}

      {evidence.map(({ source, quote }, index) => (
        <figure key={index} className="mt-2.5 rounded-lg bg-foreground/4 px-3 py-2 text-[0.8125rem]/5 text-muted-foreground">
          <figcaption className="font-medium text-foreground">
            {source.title}
            {source.checked === false ? (
              <span className="text-attention"> (not checked)</span>
            ) : (
              source.meta && <span className="font-normal text-muted-foreground">, {source.meta}</span>
            )}
          </figcaption>
          {quote ? (
            <blockquote>
              “<Passage text={quote} words={correction?.to} />”
              {claim.reason === "wrong-quote" && claim.reasonSource?.id === source.id && (
                <span className="text-attention"> Not found there.</span>
              )}
            </blockquote>
          ) : (
            <div className="[&_strong]:font-medium [&_strong]:text-foreground">{source.excerpt}</div>
          )}
        </figure>
      ))}
      {others.length > 0 && (
        <p className="mt-2.5 text-[0.8125rem]/5 text-muted-foreground">
          The text itself points to {others.map((source) => source.title).join(", ")}.
        </p>
      )}

      {((change && (isOpen || settled)) || after) && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {change && correctable && (
            <button
              type="button"
              className={cn(button, "bg-primary text-primary-foreground shadow-xs hover:opacity-90")}
              onClick={() => change(correctClaim(now, claim, person), claimId)}
            >
              Change to “{correction!.to}”
            </button>
          )}
          {change && isOpen && (
            <button type="button" className={cn(button, "border hover:bg-muted")} onClick={() => change(settleClaim(now, claim, person), claimId)}>
              {status === "contradicted" ? "Keep the text" : "I checked this"}
            </button>
          )}
          {change && settled && (
            <button type="button" className={cn(button, "border hover:bg-muted")} onClick={() => change(undoClaim(now, claim), claimId)}>
              Undo
            </button>
          )}
          {after && (
            <button
              type="button"
              className={cn(button, "ml-auto text-muted-foreground hover:bg-muted hover:text-foreground")}
              onClick={() => show(after.id, true)}
            >
              Next <ArrowRight aria-hidden />
            </button>
          )}
        </div>
      )}
    </div>
  )
}

const barStyles: Record<ShownStatus, string> = {
  supported: "bg-foreground/25",
  settled: "bg-foreground/25",
  waiting: "bg-foreground/8",
  contradicted: "bg-attention",
  unchecked: "bg-attention-soft inset-ring inset-ring-attention",
}

type SummaryProps = { reading: ClaimReading; checking: boolean; onNext: () => void }

/** The whole text as one line, a piece for each claim, and how many of each there are. */
function ClaimSummary({ reading, checking, onNext }: SummaryProps) {
  const statusOf = (claim: ReadClaim): ShownStatus => (checking && claim.reason === "skipped" ? "waiting" : claim.status)
  const count = (status: ShownStatus) => reading.claims.filter((claim) => statusOf(claim) === status).length
  const counts = [
    { status: "contradicted", label: "contradicted" },
    { status: "unchecked", label: "not checked" },
    { status: "supported", label: "backed up" },
    { status: "settled", label: "decided by a person" },
  ] as const
  const shown = counts.map((item) => ({ ...item, count: count(item.status) })).filter((item) => item.count > 0)
  const done = reading.claims.length - count("waiting")
  const words = shown.map((item) => `${item.count} ${item.label}`).join(", ")

  return (
    <div data-slot="claim-summary" className="mb-5 text-[0.8125rem]/5">
      <div aria-hidden className="mb-2.5 flex h-1.5 gap-px overflow-hidden rounded-full">
        {reading.claims.map((claim) => (
          <span
            key={claim.start}
            style={{ flexGrow: claim.end - claim.start }}
            className={cn("min-w-0.5 basis-0 transition-colors duration-500", barStyles[statusOf(claim)])}
          />
        ))}
      </div>
      <div className="flex min-h-8 flex-wrap items-center gap-x-4 gap-y-1">
        {checking && (
          <span className="animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text font-medium text-transparent motion-reduce:animate-none">
            Checking {done} of {reading.claims.length}
          </span>
        )}
        {shown.map(({ status, label, count }) => {
          const Icon = statusIcons[status]
          const problem = status === "contradicted" || status === "unchecked"
          return (
            <span key={status} className={cn("flex items-center gap-1.5", problem ? "font-medium text-attention" : "text-muted-foreground")}>
              <Icon aria-hidden className={cn("size-3.5 stroke-[2.25]", status === "supported" && "text-success")} />
              {count} {label}
            </span>
          )
        })}
        {!checking && reading.open.length > 0 && (
          <button type="button" className={cn(button, "ml-auto border hover:bg-muted")} onClick={onNext}>
            Review {reading.open.length} <ArrowRight aria-hidden />
          </button>
        )}
      </div>
      <div role="status" className="sr-only">
        {checking ? "Checking the claims" : words}
      </div>
    </div>
  )
}

const noDecoration = () => {}

/** An AI-written text with a verdict on every claim. Needs a <SourcesProvider> around it. */
export function ClaimCheck({
  text: rawText,
  claims,
  checking = false,
  streaming = false,
  sourceTexts,
  onChange,
  person,
  components,
  onClick,
  className,
  ...props
}: ClaimCheckProps) {
  const baseId = React.useId()
  const root = React.useRef<HTMLDivElement>(null)
  const { sources, setActiveId: openSource } = useSources()
  const [activeId, setActiveId] = React.useState<string | null>(null)
  const [focus, setFocus] = React.useState<{ id: string } | null>(null)

  // Markdown treats both line endings the same. With only one of them, every position fits.
  const text = React.useMemo(() => rawText.replace(/\r\n?/g, "\n"), [rawText])
  const reading = React.useMemo(() => readClaims({ text, claims }, { sources, sourceTexts }), [text, claims, sources, sourceTexts])

  const decorate = React.useCallback(
    (block: HtmlNode, offset: number) => decorateBlock(block, offset, reading.claims, checking || streaming),
    [reading, checking, streaming]
  )
  const merged = React.useMemo(
    () =>
      ({
        ...components,
        span: ClaimWords,
        "claim-space": ClaimWords,
        "claim-code": ClaimWords,
        "claim-tag": ({ claimId, spaced }: ClaimTagProps) => <ClaimTag claimId={claimId} spaced={spaced} />,
        "claim-note": ({ claimId }: { claimId: string }) => <ClaimNote claimId={claimId} />,
      }) as Components,
    [components]
  )

  const show = (id: string | null, moveFocus = false) => {
    setActiveId(id)
    if (moveFocus) setFocus({ id: id ?? activeId ?? "" })
    const source = reading.claims.find((claim) => claim.id === id)?.evidence?.[0]?.sourceId
    if (source) openSource(source)
  }

  // Runs after the tag is on the page, also when the pressed button has just disappeared.
  React.useEffect(() => {
    if (!focus) return
    const tag = [...(root.current?.querySelectorAll<HTMLElement>("[data-claim-tag]") ?? [])].find((item) => item.dataset.claimTag === focus.id)
    tag?.focus({ preventScroll: true })
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    tag?.scrollIntoView?.({ block: "center", behavior: calm ? "auto" : "smooth" })
  }, [focus])

  const context: ClaimsContextValue = {
    claims: reading.claims,
    open: reading.open,
    allClaims: claims,
    text,
    activeId,
    baseId,
    person,
    show,
    // While claims still come in, a decision could be lost to the next one that arrives.
    change:
      onChange && !checking && !streaming
        ? (next, id) => {
            onChange(next)
            setFocus({ id })
          }
        : undefined,
  }

  return (
    <ClaimsContext value={context}>
      <div ref={root} data-slot="claim-check" className={className}>
        {!streaming && reading.claims.length > 0 && (
          <ClaimSummary reading={reading} checking={checking} onNext={() => show(reading.open[0]!.id, true)} />
        )}
        <StreamingAnswer
          text={text}
          streaming={streaming}
          components={merged}
          decorate={streaming && claims.length === 0 ? noDecoration : decorate}
          // Opening a claim adds text here. Only the answer itself should be read out, not every change in it.
          aria-live={streaming ? "polite" : "off"}
          onClick={(event) => {
            onClick?.(event)
            const target = event.target as HTMLElement
            if (target.closest("button, a") || window.getSelection()?.toString()) return
            const id = target.closest<HTMLElement>("[data-claim]")?.dataset.claim
            if (id) show(id === activeId ? null : id)
          }}
          {...props}
        />
        {!checking && !streaming && reading.missing.length > 0 && (
          <div data-slot="claim-missing" className="mt-5 border-t pt-3 text-[0.8125rem]/5 text-muted-foreground">
            Checked, but these words are not in the text:
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {reading.missing.map((claim) => (
                <li key={claim.id}>{claimWords(claim.text)}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </ClaimsContext>
  )
}
