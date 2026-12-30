"use client"

import * as React from "react"
import { X } from "lucide-react"

import { claimWords, settledBy, whyUnchecked, type Claim, type ReadClaim } from "@/registry/default/lib/claims"
import {
  fallsWithout,
  readEvidence,
  type EvidenceLink,
  type EvidencePassage,
  type EvidenceProblem,
  type Footing,
  type MapClaim,
  type MapSource,
  type Origin,
} from "@/registry/default/lib/evidence-map"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export type EvidenceMapProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  title?: string
  /** The answer, as Markdown. Parts that no claim covers show as gaps. */
  text: string
  /** What the checker found. The same claims as for <ClaimCheck>. */
  claims: Claim[]
  sources: MapSource[]
  /** Full text of each source by id. With it, every quote is looked up instead of trusted. */
  sourceTexts?: Record<string, string>
  /** True while claims are still coming in. */
  checking?: boolean
  /** Adds a button that opens the claim somewhere else, such as in the text. */
  onOpenClaim?: (claimId: string) => void
}

type Picked = { type: "claim" | "origin"; id: string } | { type: "footing"; id: Footing } | null

type Spot = { top: number; height: number }
type Measured = { width: number; height: number; from: number; to: number; spots: Record<string, Spot> }

const small =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color] active:scale-97 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
const outlined = "border bg-background shadow-xs hover:bg-muted dark:bg-foreground/5 dark:hover:bg-foreground/10"
const calm = "motion-reduce:transition-none motion-reduce:animate-none"

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`

const list = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`)

const filters: { footing: Footing; label: string; many?: string; open?: boolean }[] = [
  { footing: "against", label: "contradicted", open: true },
  { footing: "none", label: "with nothing behind it", many: "with nothing behind them", open: true },
  { footing: "single", label: "on a single source" },
  { footing: "shared", label: "on several" },
  { footing: "settled", label: "decided by a person" },
]

const problemText: Record<EvidenceProblem, string> = {
  unsure: "The checker could not tell if this backs the claim up.",
  "unchecked-source": "This source was not checked.",
  "no-quote": "No exact words were given.",
  "wrong-quote": "These words are not in the source.",
}

function shortReason({ reason, reasonSource }: ReadClaim) {
  switch (reason) {
    case "skipped":
      return "The checker skipped this"
    case "no-source":
      return "No source given"
    case "unchecked-source":
      return `${reasonSource?.title} was not checked`
    case "no-quote":
      return `No exact words from ${reasonSource?.title}`
    case "wrong-quote":
      return `Quote is not in ${reasonSource?.title}`
    default:
      return "Nothing behind this"
  }
}

const counting = (links: EvidenceLink[], kind: EvidenceLink["kind"]) => links.filter((link) => link.kind === kind)
const goodSources = (links: EvidenceLink[]) => links.flatMap((link) => link.passages.filter((passage) => !passage.problem).map(({ source }) => source))

/** Places everything by its layout size, so running animations don't shift the lines. */
function measure(root: HTMLElement): Measured {
  const spots: Record<string, Spot> = {}
  let from = 0
  let to = root.offsetWidth
  for (const element of root.querySelectorAll<HTMLElement>("[data-spot]")) {
    spots[element.dataset.spot!] = { top: element.offsetTop, height: element.offsetHeight }
    if (element.dataset.spot!.startsWith("claim:")) from = element.offsetLeft + element.offsetWidth
    else to = element.offsetLeft
  }
  return { width: root.offsetWidth, height: root.offsetHeight, from, to, spots }
}

const findSpot = (root: HTMLElement | null, id: string) =>
  [...(root?.querySelectorAll<HTMLElement>("[data-spot]") ?? [])].find((element) => element.dataset.spot === id)

function useMeasured() {
  const ref = React.useRef<HTMLDivElement>(null)
  const [measured, setMeasured] = React.useState<Measured | null>(null)
  const update = React.useCallback(() => {
    if (!ref.current) return
    const next = measure(ref.current)
    setMeasured((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next))
  }, [])
  // Runs after every render, because any change of words can move what is below it.
  React.useLayoutEffect(update)
  React.useEffect(() => {
    if (!ref.current || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(update)
    observer.observe(ref.current)
    for (const column of ref.current.querySelectorAll("ul")) observer.observe(column)
    return () => observer.disconnect()
  }, [update])
  return [ref, measured] as const
}

type LineProps = { d: string; kind: EvidenceLink["kind"]; strong: boolean; lit: boolean; dim: boolean; out: boolean; draw: boolean }

function Line({ d, kind, strong, lit, dim, out, draw }: LineProps) {
  // Only lines that appear while you watch draw themselves.
  const [drawn] = React.useState(draw)
  const drawing = drawn && kind !== "broken" && !out
  return (
    <path
      d={d}
      data-slot="evidence-line"
      data-kind={kind}
      pathLength={drawing ? 100 : undefined}
      strokeDasharray={drawing ? 100 : kind === "broken" ? "1 5" : out ? "3 5" : undefined}
      strokeLinecap="round"
      strokeWidth={kind === "holds" && !strong ? 1.25 : 2}
      className={cn(
        "transition-[opacity,stroke] duration-300",
        kind !== "holds" ? "stroke-attention" : strong || lit ? "stroke-foreground" : "stroke-muted-foreground/50",
        drawing && "animate-agent-countdown [animation-duration:0.7s]",
        (dim || out) && "opacity-15",
        calm
      )}
    />
  )
}

/** A line that leads nowhere. */
function LooseEnd({ x, y, length, open, dim }: { x: number; y: number; length: number; open: boolean; dim: boolean }) {
  return (
    <g
      data-slot="evidence-gap"
      className={cn("transition-opacity duration-300", open ? "stroke-attention" : "stroke-foreground", dim && "opacity-15", calm)}
    >
      <path d={`M${x} ${y}h${length}`} strokeWidth={2} strokeDasharray="1 5" strokeLinecap="round" />
      <circle cx={x + length + 6} cy={y} r={4.5} strokeWidth={1.5} strokeDasharray="2.5 2.2" className="fill-card" />
    </g>
  )
}

function Passage({ passage: { source, quote, problem }, against }: { passage: EvidencePassage; against: boolean }) {
  return (
    <figure className="rounded-lg bg-foreground/4 px-3 py-2 text-[0.8125rem]/5 text-muted-foreground">
      <figcaption className="font-medium text-foreground">
        {source.title}
        {source.meta && <span className="font-normal text-muted-foreground">, {source.meta}</span>}
        {against && !problem && <span className="text-attention"> says something else</span>}
      </figcaption>
      {quote && <blockquote>“{quote}”</blockquote>}
      {problem && <p className={flagged}>{problemText[problem]}</p>}
    </figure>
  )
}

/** The whole answer at once: which source holds up which claim, and where nothing does. */
export function EvidenceMap({
  title = "What this answer rests on",
  text: rawText,
  claims: given,
  sources,
  sourceTexts,
  checking = false,
  onOpenClaim,
  className,
  onKeyDown,
  ...props
}: EvidenceMapProps) {
  const panelId = React.useId()
  const [ref, measured] = useMeasured()
  const [picked, setPicked] = React.useState<Picked>(null)
  const [hovered, setHovered] = React.useState<Picked>(null)
  const [leftOut, setLeftOut] = React.useState<string[]>([])

  const reading = React.useMemo(
    () => readEvidence({ text: rawText.replace(/\r\n?/g, "\n"), claims: given }, { sources, sourceTexts }),
    [rawText, given, sources, sourceTexts]
  )
  const { claims, origins, missing, notLookedUp } = reading
  const originOf = new Map(origins.map((origin) => [origin.key, origin]))
  const without = leftOut.filter((key) => originOf.has(key))
  const fallen = without.length > 0 ? fallsWithout(reading, without) : []

  const isWaiting = ({ claim }: MapClaim) => checking && claim.reason === "skipped"
  const settledClaims = claims.filter((item) => !isWaiting(item))
  const count = (footing: Footing) => settledClaims.filter((item) => item.footing === footing).length

  // What was picked can disappear while you look at it.
  const pickedClaim = picked?.type === "claim" ? claims.find(({ claim }) => claim.id === picked.id) : undefined
  const pickedOrigin = picked?.type === "origin" ? originOf.get(picked.id) : undefined
  const pickedFooting = picked?.type === "footing" && count(picked.id) > 0 ? picked.id : undefined
  const shown = hovered ?? (pickedClaim || pickedOrigin || pickedFooting ? picked : null)

  const isLit = ({ claim, footing, links }: MapClaim) => {
    if (!shown) return true
    if (shown.type === "claim") return claim.id === shown.id
    if (shown.type === "origin") return links.some((link) => link.origin === shown.id)
    return footing === shown.id
  }
  const isLineLit = (item: MapClaim, link: EvidenceLink) => isLit(item) && (shown?.type !== "origin" || link.origin === shown.id)
  const isOriginLit = (origin: Origin) =>
    !shown ||
    (shown.type === "origin" && shown.id === origin.key) ||
    (shown.type !== "origin" && claims.some((item) => isLit(item) && item.links.some((link) => link.origin === origin.key)))

  const toggle = (next: NonNullable<Picked>) => {
    setHovered(null)
    setPicked((now) => (now?.type === next.type && now.id === next.id ? null : next))
  }
  const hover = (next: NonNullable<Picked>) => ({
    onPointerEnter: (event: React.PointerEvent) => event.pointerType === "mouse" && setHovered(next),
    onPointerLeave: () => setHovered(null),
  })

  /** What still backs a claim up without the sources that were left out. */
  const left = ({ links }: MapClaim) => counting(links, "holds").filter((link) => !without.includes(link.origin))

  const label = (item: MapClaim): { text: string; tone?: "open" | "strong" } => {
    const { claim, footing, links } = item
    if (fallen.includes(claim.id)) return { text: "Nothing left", tone: "strong" }
    switch (footing) {
      case "settled":
        return { text: settledBy(claim) }
      case "against":
        return { text: `${list(goodSources(counting(links, "against")).map((source) => source.title))} says otherwise`, tone: "open" }
      case "none":
        return { text: shortReason(claim), tone: "open" }
      case "single": {
        const good = goodSources(counting(links, "holds"))
        return { text: good.length > 1 ? `${good.length} sources, one origin` : `Only ${good[0]!.title}`, tone: "strong" }
      }
      case "shared": {
        const still = left(item)
        return still.length === 1
          ? { text: `Only ${originOf.get(still[0]!.origin)!.title} left`, tone: "strong" }
          : { text: `${still.length} independent sources` }
      }
    }
  }

  // Lines arrive at a source in the order of the claims, so they don't cross right before it.
  const arrivals = new Map(origins.map(({ key }) => [key, claims.filter((item) => item.links.some((link) => link.origin === key))]))
  const portOf = (key: string, item: MapClaim) => {
    const spot = measured?.spots[`origin:${key}`]
    const all = arrivals.get(key)!
    return spot ? spot.top + (spot.height * (all.indexOf(item) + 1)) / (all.length + 1) : 0
  }
  const middle = (id: string) => {
    const spot = measured?.spots[`claim:${id}`]
    return spot ? spot.top + spot.height / 2 : 0
  }
  const from = (measured?.from ?? 0) + 7
  const to = measured?.to ?? 0
  const bend = (to - from) / 2

  const pickedSpot = pickedClaim ? `claim:${pickedClaim.claim.id}` : pickedOrigin ? `origin:${pickedOrigin.key}` : null
  const focusSpot = (id: string) => findSpot(ref.current, id)?.querySelector("button")?.focus({ preventScroll: true })

  const leave = (key: string) => {
    setLeftOut((now) => (now.includes(key) ? now.filter((item) => item !== key) : [...now, key]))
    // Closes the details, so the whole map shows what changed.
    close()
  }
  /** Goes back to what was picked, so the keyboard doesn't lose its place. */
  const close = () => {
    if (pickedSpot) focusSpot(pickedSpot)
    setPicked(null)
    setHovered(null)
  }

  // The details can cover what was just picked, mostly on a phone.
  React.useEffect(() => {
    if (!pickedSpot) return
    const spot = findSpot(ref.current, pickedSpot)
    const panel = document.getElementById(panelId)
    if (!spot || !panel || spot.getBoundingClientRect().bottom <= panel.getBoundingClientRect().top) return
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    spot.scrollIntoView?.({ block: "center", behavior: still ? "auto" : "smooth" })
  }, [pickedSpot, panelId, ref])

  const details = () => {
    if (pickedClaim) {
      const { claim, footing, links } = pickedClaim
      const holds = counting(links, "holds")
      const good = goodSources(holds)
      return {
        heading: claimWords(claim.text),
        body: (
          <>
            {isWaiting(pickedClaim) ? (
              <p className="text-muted-foreground">Still looking for sources.</p>
            ) : footing === "none" ? (
              <p className={flagged}>{whyUnchecked(claim)}</p>
            ) : footing === "single" ? (
              <p className="text-muted-foreground">
                {good.length > 1
                  ? `${plural(good.length, "source")} say this, but all of them go back to “${originOf.get(holds[0]!.origin)!.title}”. That counts as one.`
                  : "Nothing else backs this up. If this source is wrong, so is the claim."}
              </p>
            ) : footing === "settled" ? (
              <p className="text-muted-foreground">{settledBy(claim)}.</p>
            ) : null}
            {claim.note && (footing !== "none" || whyUnchecked(claim) !== claim.note) && <p className="text-muted-foreground">{claim.note}</p>}
            {links.length > 0 && (
              <div className="mt-2.5 grid gap-2 @2xl:grid-cols-2">
                {links.flatMap((link) =>
                  link.passages.map((passage, index) => (
                    <Passage key={`${link.origin}/${index}`} passage={passage} against={link.kind === "against"} />
                  ))
                )}
              </div>
            )}
          </>
        ),
        action: onOpenClaim && (
          <button type="button" className={cn(small, outlined)} onClick={() => onOpenClaim(claim.id)}>
            Open the claim
          </button>
        ),
      }
    }
    if (pickedOrigin) {
      const { key, title: name, sources: own, backs, alone, checked } = pickedOrigin
      const out = without.includes(key)
      const against = claims.filter(({ links }) => links.some((link) => link.origin === key && link.kind === "against")).length
      return {
        heading: name,
        body: (
          <>
            {own.length > 1 && (
              <p className="text-muted-foreground">
                {list(own.map((source) => source.title))} go back to the same thing, so they count as one source.
              </p>
            )}
            {own.some((source) => source.checked === false) && (
              <p className={flagged}>{list(own.filter((source) => source.checked === false).map((source) => source.title))} could not be checked.</p>
            )}
            {against > 0 && <p className={flagged}>It says something else than {plural(against, "claim")}.</p>}
            {(backs.length > 0 || (checked && against === 0)) && (
              <p className="text-muted-foreground">
                {backs.length === 0
                  ? "It backs up nothing in this answer."
                  : `It backs up ${plural(backs.length, "claim")}. ${
                      alone.length === 0
                        ? "Each of them has another source too."
                        : `${alone.length === backs.length ? (backs.length === 1 ? "It has" : "They have") : alone.length === 1 ? "One of them has" : `${alone.length} of them have`} no other source.`
                    }`}
              </p>
            )}
          </>
        ),
        action: backs.length > 0 && (
          <button type="button" className={cn(small, outlined)} onClick={() => leave(key)}>
            {out ? "Put it back" : "See the answer without it"}
          </button>
        ),
      }
    }
    return null
  }
  const detail = details()

  return (
    <section
      aria-label={title}
      data-slot="evidence-map"
      className={cn("@container relative rounded-2xl border bg-card text-sm text-card-foreground shadow-xs", className)}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (event.key === "Escape" && picked) close()
      }}
      {...props}
    >
      <header className="border-b px-4.5 py-3 @max-2xl:px-3.5">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h2 className="font-semibold">{title}</h2>
          <div role="status" className="text-xs/5 text-muted-foreground">
            {checking ? `Checking ${settledClaims.length} of ${plural(claims.length, "claim")}` : plural(claims.length, "claim")}
          </div>
        </div>
        <div role="group" aria-label="Show only" className="-mx-1.5 mt-1 flex flex-wrap gap-x-1 gap-y-0.5">
          {filters.map(({ footing, label: one, many = one, open }) => {
            const total = count(footing)
            if (total === 0) return null
            const active = pickedFooting === footing
            return (
              <button
                key={footing}
                type="button"
                aria-pressed={active}
                onClick={() => toggle({ type: "footing", id: footing })}
                className={cn(
                  small,
                  "h-7 px-1.5 hover:bg-muted",
                  open ? "text-attention" : footing === "single" ? "text-foreground" : "font-normal text-muted-foreground",
                  active && (open ? "bg-attention-soft hover:bg-attention-soft" : "bg-foreground/8 hover:bg-foreground/8")
                )}
              >
                {total} {total === 1 ? one : many}
              </button>
            )
          })}
        </div>
      </header>

      {without.length > 0 && (
        <div className="flex animate-agent-in flex-wrap items-center gap-x-3 gap-y-1.5 border-b bg-muted px-4.5 py-2 motion-reduce:animate-none @max-2xl:px-3.5">
          <p role="status" className="min-w-0 flex-1 basis-60 text-[0.8125rem]/5">
            Without <span className="font-medium">{list(without.map((key) => originOf.get(key)!.title))}</span>,{" "}
            {fallen.length === 0 ? "every claim still has something behind it." : `${plural(fallen.length, "more claim")} would have nothing behind ${fallen.length === 1 ? "it" : "them"}.`}
          </p>
          <button type="button" className={cn(small, outlined)} onClick={() => {
              focusSpot(`origin:${without[0]}`)
              setLeftOut([])
            }}>
            Put back
          </button>
        </div>
      )}

      <div className="px-4.5 py-5 @max-2xl:px-3.5">
        <div
          ref={ref}
          className="relative grid grid-cols-[minmax(0,1.4fr)_2.75rem_minmax(0,1fr)] @2xl:grid-cols-[minmax(0,1.5fr)_minmax(6rem,0.65fr)_minmax(0,1fr)]"
        >
          <svg
            aria-hidden
            fill="none"
            width={measured?.width ?? 0}
            height={measured?.height ?? 0}
            className="pointer-events-none absolute inset-0 z-1 overflow-visible"
            // Its height is measured from the map. If it took up room, the map would grow with every measurement and React would stop.
            // So this holds even when the styles are missing or the page overrides them.
            style={{ position: "absolute" }}
          >
            {claims.map((item) => {
              const { claim, footing, links } = item
              const y = middle(claim.id)
              const dim = !isLit(item)
              const waiting = isWaiting(item)
              const open = footing === "none" || footing === "against"
              const strong = footing === "single" || (footing === "shared" && left(item).length === 1)
              return (
                <g key={claim.id}>
                  {links.map((link) => {
                    const end = portOf(link.origin, item)
                    const lineLit = isLineLit(item, link)
                    const out = link.kind === "holds" && without.includes(link.origin)
                    return (
                      <React.Fragment key={link.origin}>
                        <Line
                          d={`M${from} ${y}C${from + bend} ${y} ${to - bend} ${end} ${to} ${end}`}
                          kind={link.kind}
                          strong={strong}
                          lit={shown !== null && lineLit}
                          dim={!lineLit}
                          out={out}
                          draw={checking}
                        />
                        {link.kind !== "broken" && (
                          <circle
                            cx={to}
                            cy={end}
                            r={3}
                            className={cn(
                              "transition-opacity duration-300",
                              link.kind === "against" ? "fill-attention" : strong ? "fill-foreground" : "fill-muted-foreground",
                              (!lineLit || out) && "opacity-0",
                              calm
                            )}
                          />
                        )}
                      </React.Fragment>
                    )
                  })}
                  <circle
                    cx={from - 1}
                    cy={y}
                    r={3}
                    className={cn(
                      "transition-opacity duration-300",
                      waiting ? "fill-muted-foreground/40" : open ? "fill-attention" : strong ? "fill-foreground" : "fill-muted-foreground",
                      dim && "opacity-15",
                      calm
                    )}
                  />
                </g>
              )
            })}
            {/* Drawn last, so no line hides a gap. */}
            {claims.map((item) => {
              const fell = fallen.includes(item.claim.id)
              if (isWaiting(item) || !(fell || (item.footing === "none" && item.links.length === 0))) return null
              return (
                <LooseEnd key={item.claim.id} x={from} y={middle(item.claim.id)} length={Math.max(8, bend * 0.6)} open={!fell} dim={!isLit(item)} />
              )
            })}
          </svg>

          <ul aria-label="Claims" className="col-start-1 flex min-w-0 flex-col justify-around gap-1">
            {claims.map((item) => {
              const { claim, footing, links } = item
              const waiting = isWaiting(item)
              const { text, tone } = label(item)
              const active = pickedClaim === item
              const behind = goodSources(counting(links, "holds")).map((source) => source.title)
              return (
                <li key={claim.id} data-spot={`claim:${claim.id}`}>
                  <button
                    type="button"
                    data-slot="evidence-claim"
                    data-footing={waiting ? "waiting" : footing}
                    aria-expanded={active}
                    aria-controls={active ? panelId : undefined}
                    onClick={() => toggle({ type: "claim", id: claim.id })}
                    {...hover({ type: "claim", id: claim.id })}
                    className={cn(
                      "relative -ml-2 block w-[calc(100%+0.5rem)] rounded-lg px-2 py-1.5 text-left wrap-anywhere transition-[opacity,background-color] duration-300 focus-visible:outline-2 focus-visible:outline-ring",
                      active && "bg-foreground/6",
                      !isLit(item) && "opacity-35",
                      calm
                    )}
                  >
                    <span className={cn("block text-[0.8125rem]/4.5 @2xl:text-sm/5", waiting && "text-muted-foreground")}>{claimWords(claim.text)}</span>
                    <span
                      className={cn(
                        "mt-0.5 block text-xs/4",
                        tone === "open" ? "font-medium text-attention" : tone === "strong" ? "font-medium" : "text-muted-foreground"
                      )}
                    >
                      {waiting ? (
                        <span className="animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text font-normal text-transparent motion-reduce:animate-none">
                          Looking for sources
                        </span>
                      ) : (
                        text
                      )}
                    </span>
                    {behind.length > 1 && <span className="sr-only">Backed up by {list(behind)}</span>}
                  </button>
                </li>
              )
            })}
          </ul>

          <ul aria-label="Sources" className="col-start-3 flex min-w-0 flex-col justify-around gap-2.5">
            {origins.map((origin) => {
              const { key, sources: own, backs, alone, checked } = origin
              const lines = arrivals.get(key)!
              const out = without.includes(key)
              const active = pickedOrigin?.key === key
              const isGroup = own.length > 1 || own[0]!.id !== key
              return (
                <li key={key} data-spot={`origin:${key}`} className="grid" style={{ minHeight: lines.length * 13 + 13 }}>
                  <button
                    type="button"
                    data-slot="evidence-source"
                    data-left-out={out || undefined}
                    aria-expanded={active}
                    aria-controls={active ? panelId : undefined}
                    onClick={() => toggle({ type: "origin", id: key })}
                    {...hover({ type: "origin", id: key })}
                    className={cn(
                      "relative flex min-w-0 flex-col justify-center gap-1 rounded-xl border bg-card px-3 py-2 text-left text-xs/4 wrap-anywhere transition-[opacity,background-color,border-color,box-shadow] duration-300 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring @max-2xl:px-2",
                      !checked && "border-dashed border-attention/60",
                      out && "border-dashed",
                      active && "shadow-lift",
                      !isOriginLit(origin) && "opacity-35",
                      calm
                    )}
                  >
                    {own.map((source) => (
                      <span key={source.id} className={cn("block", out && "text-muted-foreground line-through")}>
                        <span className="text-[0.8125rem]/4.5 font-medium">{source.title}</span>
                        {source.meta && <span className="text-muted-foreground @max-2xl:hidden"> {source.meta}</span>}
                        {source.checked === false && <span className="block text-attention">Not checked</span>}
                      </span>
                    ))}
                    {isGroup && <span className="border-t pt-1 text-muted-foreground">Same origin{own.some((source) => source.id === key) ? "" : `: ${origin.title}`}</span>}
                    {checked && (
                      <span className="text-muted-foreground">
                        {out ? (
                          "Left out"
                        ) : backs.length === 0 ? (
                          lines.length > 0 || checking ? null : "Not used"
                        ) : (
                          <>
                            {alone.length < backs.length && `${plural(backs.length, "claim")}${alone.length > 0 ? ", " : ""}`}
                            {alone.length > 0 && (
                              <span className="font-medium text-foreground">
                                {alone.length < backs.length ? "only" : "Only"} source for {alone.length === backs.length ? plural(alone.length, "claim") : alone.length}
                              </span>
                            )}
                          </>
                        )}
                      </span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </div>

      <footer className="space-y-1 border-t px-4.5 py-3 text-xs/4.5 text-muted-foreground @max-2xl:px-3.5">
        <p>One line for each independent source. Sources count as independent unless they name the same origin.</p>
        {notLookedUp.length > 0 && (
          <p className="text-foreground">
            <strong className="font-semibold text-attention">Not checked:</strong> the quotes from {list(notLookedUp.map((source) => source.title))}, because the full text is missing.
          </p>
        )}
        {!checking && missing.length > 0 && (
          <p className={flagged}>Not on the map, because the words are not in the answer: {missing.map((claim) => `“${claimWords(claim.text)}”`).join(", ")}</p>
        )}
      </footer>

      {/* Stays in view while the map is taller than the screen. */}
      {detail && (
        <div
          id={panelId}
          role="group"
          aria-label={detail.heading}
          data-slot="evidence-details"
          className="sticky bottom-0 z-2 max-h-[45vh] overflow-auto rounded-2xl border-t bg-card shadow-lift"
        >
          <div key={`${picked!.type}/${picked!.id}`} className="animate-agent-in px-4.5 py-3.5 text-[0.8125rem]/5 wrap-anywhere motion-reduce:animate-none @max-2xl:px-3.5">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1 pt-1 text-sm/5 font-semibold">{detail.heading}</div>
              <button
                type="button"
                aria-label="Close"
                onClick={close}
                className={cn(small, "-mr-2 w-8 justify-center px-0 text-muted-foreground hover:bg-muted hover:text-foreground")}
              >
                <X aria-hidden className="size-4 stroke-[1.75]" />
              </button>
            </div>
            {detail.body}
            {detail.action && <div className="mt-3">{detail.action}</div>}
          </div>
        </div>
      )}
    </section>
  )
}
