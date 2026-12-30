"use client"

import * as React from "react"
import { ArrowLeft, Ban, Check, ChevronLeft, ChevronRight, CircleStop, Columns2, Grid2x2Plus, ImageOff, MoveHorizontal, RotateCcw, SquareDashedMousePointer, TriangleAlert, ZoomIn, ZoomOut } from "lucide-react"

import {
  differentSettings,
  familyOf,
  fitImageArea,
  imageAreaBetween,
  isRunning,
  numberImages,
  pathTo,
  rowsOf,
  sameShape,
  settingsOf,
  shapeOf,
  strayChanges,
  type FamilyMember,
  type ImageArea,
  type ImagePixels,
  type ImageRound,
  type MadeImage,
  type NumberedImage,
  type StrayChanges,
} from "@/registry/default/lib/image-results"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

export type ImageChange = {
  /** What should be different. */
  text: string
  /** The marked part. Without it, the whole picture may change. */
  area?: ImageArea
}

export type ImageResultsProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  /** What the pictures are for, such as "Cover for the boat guide". */
  title: string
  /** Every request with its pictures, oldest first. Add new rounds at the end and keep the old ones, also the failed pictures. */
  rounds: ImageRound[]
  /** Makes more pictures like this one. Add a round with `kind: "variations"` and `from`. */
  onVariations?: (id: string) => void | Promise<unknown>
  /** Makes a changed copy. Add a round with `kind: "change"` and `from`. Never replace the picture itself. */
  onChangeImage?: (id: string, change: ImageChange) => void | Promise<unknown>
  /** Tries a failed or stopped picture again, in the same place. */
  onRetry?: (id: string) => void | Promise<unknown>
  /** Lets the person write a blocked request differently. */
  onReword?: (id: string) => void | Promise<unknown>
  /** Stops a round that is still being made. */
  onStop?: (roundId: string) => void | Promise<unknown>
  /** Changes the person can pick with one press, such as "Remove the background". Use a function if they depend on the picture. */
  changeIdeas?: string[] | ((image: MadeImage) => string[])
  /** More buttons for a finished picture, such as a download link. */
  actions?: (image: MadeImage) => React.ReactNode
}

type Mode = "look" | "compare" | "change"
type View = { id: string; mode: Mode; other?: string }
type Point = { x: number; y: number }

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const button = cn(
  "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium whitespace-nowrap transition-[transform,background-color,color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none [&_svg]:size-4 [&_svg]:stroke-[1.75]",
  focus
)
const primary = cn(button, "bg-primary px-3 text-primary-foreground hover:opacity-90")
const quiet = cn(button, "text-muted-foreground hover:bg-muted hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground")
const small = cn(button, "h-8 border bg-background px-2.5 text-xs text-foreground shadow-xs hover:bg-muted [&_svg]:size-3.5")
const link = cn("rounded-sm font-medium text-foreground underline decoration-border underline-offset-3 hover:decoration-foreground", focus)
const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] motion-reduce:animate-none"
const shineText = cn(shine, "bg-clip-text text-transparent")

const gap = 10
const zoomed = 2.5
const step = 0.01
/** Less than this is a press, not a drag. */
const drag = 0.012

const percent = (fraction: number) => `${fraction * 100}%`
const place = ({ x, y, width, height }: ImageArea): React.CSSProperties => ({ left: percent(x), top: percent(y), width: percent(width), height: percent(height) })
const count = (number: number, one: string, many: string) => `${number} ${number === 1 ? one : many}`
const shareText = (share: number) => (share < 0.01 ? "less than 1%" : `about ${Math.round(share * 100)}%`)
const calmly = (): ScrollBehavior => (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth")

const progressOf = ({ progress }: MadeImage) => (progress !== undefined && Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : undefined)

function statusText(image: MadeImage) {
  const progress = progressOf(image)
  if (image.status === "making") return progress === undefined ? "Making" : `Making, ${Math.round(progress * 100)}%`
  return { waiting: "Waiting", done: "", failed: "Failed", blocked: "Blocked", stopped: "Stopped" }[image.status]
}

const nameOf = ({ number }: NumberedImage) => `Picture ${number}`

/** How a picture came about, to read after its name. */
function originOf({ round }: NumberedImage, images: NumberedImage[]) {
  if (round.from === undefined) return ""
  const parent = images.find((item) => item.image.id === round.from)
  const from = parent ? `picture ${parent.number}` : "an earlier picture"
  return round.kind === "change" ? `changed from ${from}` : `a variation of ${from}`
}

/** Both pictures at the same small size, or nothing when the browser may not read them. */
async function readPixels(before: string, after: string, shape: number): Promise<ImagePixels | undefined> {
  const width = 96
  const height = Math.max(1, Math.round(width / shape))
  const read = async (src: string) => {
    const image = new Image()
    // Without this, pictures from another address can be shown but not read.
    image.crossOrigin = "anonymous"
    image.src = src
    await image.decode()
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext("2d", { willReadFrequently: true })!
    context.fillStyle = "#fff"
    context.fillRect(0, 0, width, height)
    context.imageSmoothingQuality = "high"
    context.drawImage(image, 0, 0, width, height)
    return context.getImageData(0, 0, width, height).data
  }
  try {
    const [a, b] = await Promise.all([read(before), read(after)])
    return { width, height, before: a, after: b }
  } catch {
    return undefined
  }
}

type Stray = StrayChanges | "comparing" | "unknown" | undefined

/** What changed outside the marked part. Undefined when there is nothing to compare. */
function useStray(item: NumberedImage | undefined, parent: NumberedImage | undefined): Stray {
  const area = item?.round.kind === "change" ? item.round.area : undefined
  const after = item?.image.status === "done" ? item.image.src : undefined
  const before = parent?.image.src
  const fits = !!item && !!parent && sameShape(item.image, parent.image)
  const shape = item ? shapeOf(item.image) : 1
  const key = area && after ? JSON.stringify([before, after, area, fits]) : undefined
  const [result, setResult] = React.useState<{ key: string; stray: Stray }>()

  React.useEffect(() => {
    if (!key || !area || !after) return
    if (!before || !fits) return setResult({ key, stray: "unknown" })
    let current = true
    void readPixels(before, after, shape).then((pixels) => {
      if (current) setResult({ key, stray: pixels ? strayChanges(pixels, area) : "unknown" })
    })
    return () => void (current = false)
    // The key holds everything that matters. The objects are new on every render.
  }, [key])

  return key ? (result?.key === key ? result.stray : "comparing") : undefined
}

/** Dots that light up in passing: something is being made here. */
function Working({ area }: { area?: ImageArea }) {
  return (
    <span
      aria-hidden
      data-slot="image-results-working"
      className={cn("pointer-events-none absolute", area ? "overflow-hidden rounded-md bg-card/75 backdrop-blur-sm" : "inset-0")}
      style={area && place(area)}
    >
      <span className={cn("absolute inset-0 opacity-70 [mask:radial-gradient(circle,#000_1.1px,transparent_1.7px)_0_0/9px_9px]", shine)} />
    </span>
  )
}

type LayersProps = { src?: string; alt: string; done: boolean; onBroken?: () => void }

/** Shows a picture and fades each better version in over the last one, so there is never an empty moment. */
function Layers({ src, alt, done, onBroken }: LayersProps) {
  const [layers, setLayers] = React.useState<string[]>(src ? [src] : [])
  const [ready, setReady] = React.useState<string>()
  const [broken, setBroken] = React.useState<string>()

  if (layers.at(-1) !== src) setLayers(src ? [...layers.filter((layer) => layer === ready && layer !== src), src] : [])

  React.useEffect(() => {
    if (!src || ready !== src || layers.length < 2) return
    const timer = setTimeout(() => setLayers([src]), 600)
    return () => clearTimeout(timer)
  }, [src, ready, layers.length])

  if (done && (!src || broken === src)) {
    return (
      <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-3 text-center text-xs/4.5 text-foreground [&>svg]:text-attention">
        <ImageOff aria-hidden className="size-4.5 stroke-[1.75]" />
        This picture was made, but it can’t be loaded.
      </span>
    )
  }
  return layers.map((layer, index) => {
    const last = index === layers.length - 1
    return (
      <img
        key={layer}
        // It may have loaded before React was there to hear about it.
        ref={(element) => void (element?.complete && element.naturalWidth > 0 && ready !== layer && last && setReady(layer))}
        src={layer}
        alt={last ? alt : ""}
        draggable={false}
        onLoad={() => last && setReady(layer)}
        onError={() => {
          if (!last) return
          setBroken(layer)
          onBroken?.()
        }}
        className={cn(
          "absolute inset-0 size-full object-contain transition-[opacity,filter] duration-500 ease-out motion-reduce:transition-none",
          last && ready !== layer && "opacity-0 blur-[5px]"
        )}
      />
    )
  })
}

type FrameProps = { item: NumberedImage; parent?: NumberedImage; children?: React.ReactNode }

/** A picture in its real shape, whatever state it is in. It fills the box around it. */
function Frame({ item, parent, children }: FrameProps) {
  const { image, round } = item
  const running = isRunning(image)
  const progress = progressOf(image)
  const failed = image.status === "failed" || image.status === "blocked"
  // A change starts from the picture that is already there, so only the marked part looks unfinished.
  const base = running && !image.src && round.area && parent?.image.src && sameShape(image, parent.image) ? parent.image.src : undefined
  const alt = running ? "" : image.alt || `Made from the words: ${round.prompt}`
  return (
    <>
      {!failed && (image.src || base || image.status === "done") && <Layers src={image.src ?? base} alt={alt} done={image.status === "done"} />}
      {running && (base ? <Working area={round.area} /> : !image.src && <Working />)}
      {image.status === "making" && progress !== undefined && (
        <span aria-hidden className={cn("absolute inset-x-0 bottom-0 h-0.75", image.src || base ? "bg-black/25 text-white" : "bg-border text-foreground")}>
          <span className="block h-full origin-left bg-current transition-transform duration-500 ease-out motion-reduce:transition-none" style={{ transform: `scaleX(${progress})` }} />
        </span>
      )}
      {children}
    </>
  )
}

const problems = {
  failed: { title: "Failed", icon: TriangleAlert, long: "This picture could not be made" },
  blocked: { title: "Blocked", icon: Ban, long: "This picture was blocked" },
  stopped: { title: "Stopped", icon: CircleStop, long: "Stopped before it was ready" },
}
const problemOf = ({ status }: MadeImage) => (status === "failed" || status === "blocked" || status === "stopped" ? problems[status] : undefined)
const reasonOf = (image: MadeImage) => image.reason || (image.status === "stopped" ? undefined : "The model gave no reason.")

/** Pictures an AI makes: they appear in their real shape, and a person compares them, changes them and sees where each one came from. */
export function ImageResults({
  title,
  rounds,
  onVariations,
  onChangeImage,
  onRetry,
  onReword,
  onStop,
  changeIdeas = [],
  actions,
  className,
  onKeyDown,
  ...props
}: ImageResultsProps) {
  const baseId = React.useId()
  const elements = React.useRef<Record<string, HTMLElement | null>>({})
  // Where the focus goes once it is on the page.
  const goal = React.useRef<string | undefined>(undefined)
  const [view, setView] = React.useState<View | null>(null)
  // Always the newest one, also in code that waited for something.
  const latest = React.useRef(view)
  const go = (next: View | null) => {
    latest.current = next
    setView(next)
  }
  const [near, setNear] = React.useState(false)
  const [where, setWhere] = React.useState(false)
  const [slider, setSlider] = React.useState(true)
  const [busy, setBusy] = React.useState<string>()
  const [problem, setProblem] = React.useState(false)
  // The round the person just asked for. It opens by itself, unless they went somewhere else.
  const [expected, setExpected] = React.useState<{ from: string; kind: "variations" | "change"; known: string[] }>()
  const [message, setMessage] = React.useState("")

  const images = numberImages(rounds)
  const find = (id: string | undefined) => images.find((item) => item.image.id === id)
  const open = view ? find(view.id) : undefined
  const parent = open && find(open.round.from)
  const position = open ? images.indexOf(open) : -1
  const ready = !!open && open.image.status === "done" && !!open.image.src
  const others = images.filter((item) => item !== open && item.image.status === "done" && item.image.src)
  const mode: Mode = view && ready && (view.mode !== "compare" || others.length > 0) ? view.mode : "look"
  const other = mode === "compare" && open ? (others.find((item) => item.image.id === view?.other) ?? defaultOther(open)) : undefined
  const stray = useStray(open, parent)
  const running = images.filter((item) => isRunning(item.image)).length

  function defaultOther(item: NumberedImage) {
    return others.find((entry) => entry.image.id === item.round.from) ?? others.find((entry) => entry.round === item.round) ?? others.at(-1)
  }

  const show = (id: string, next: Mode = "look", other?: string) => {
    if (id !== view?.id) setWhere(false)
    setNear(false)
    setProblem(false)
    setExpected(undefined)
    go({ id, mode: next, other })
    if (next === "compare") goal.current = "comparing"
    else if (id !== view?.id) goal.current = "heading"
  }
  const close = () => {
    if (view) goal.current = `tile:${view.id}`
    setProblem(false)
    setExpected(undefined)
    setWhere(false)
    go(null)
  }

  React.useEffect(() => {
    const element = goal.current && elements.current[goal.current]
    if (!element) return
    const isRound = goal.current?.startsWith("round:")
    goal.current = undefined
    element.focus({ preventScroll: isRound })
    // The pictures of a new round matter more than its heading.
    if (isRound) element.closest("[data-slot=image-results-round]")?.scrollIntoView?.({ block: "nearest", behavior: calmly() })
  })

  const arrived = expected && rounds.find((round) => round.from === expected.from && round.kind === expected.kind && !expected.known.includes(round.id))
  const arrivedId = arrived?.id
  React.useEffect(() => {
    if (!arrived || arrived.images.length === 0) return
    setExpected(undefined)
    setNear(false)
    setWhere(false)
    if (arrived.kind === "change") {
      goal.current = "heading"
      go({ id: arrived.images[0]!.id, mode: "look" })
    } else {
      goal.current = `round:${arrived.id}`
      go(null)
    }
  }, [arrivedId, arrived?.images.length])

  // Tells a screen reader what became ready or went wrong since the last render.
  const before = React.useRef<Record<string, MadeImage["status"]>>({})
  const statuses = images.map((item) => item.image.status).join()
  React.useEffect(() => {
    const news = images
      .filter(({ image }) => before.current[image.id] && before.current[image.id] !== image.status && !isRunning(image))
      .map((item) => `${nameOf(item)} ${{ done: "is ready", failed: "failed", blocked: "was blocked", stopped: "was stopped" }[item.image.status as "done"]}.`)
    before.current = Object.fromEntries(images.map(({ image }) => [image.id, image.status]))
    if (news.length > 0) setMessage(news.join(" "))
  }, [statuses])

  const act = async (name: string, action: () => void | Promise<unknown>) => {
    setBusy(name)
    setProblem(false)
    try {
      await action()
      return true
    } catch {
      setProblem(true)
      return false
    } finally {
      setBusy(undefined)
    }
  }
  const ask = async (kind: "variations" | "change", from: string, action: () => void | Promise<unknown>) => {
    setExpected({ from, kind, known: rounds.map((round) => round.id) })
    if (!(await act(kind, action))) return setExpected(undefined)
    // The new round may be open already, or the person may have gone somewhere else.
    if (kind === "change" && latest.current?.id === from && latest.current.mode === "change") {
      goal.current = "change"
      go({ id: from, mode: "look" })
    }
  }

  const keys = (event: React.KeyboardEvent<HTMLElement>) => {
    onKeyDown?.(event)
    if (event.defaultPrevented || !open || event.nativeEvent.isComposing) return
    const target = event.target as HTMLElement
    if (event.key === "Escape") {
      event.preventDefault()
      if (mode === "look") return close()
      goal.current = mode
      go({ id: open.image.id, mode: "look" })
      return
    }
    // Arrow keys already mean something in a field, on the slider and in a zoomed picture.
    if (mode !== "look" || near || target.closest("input, textarea, select, [role=application]") || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const next = event.key === "ArrowLeft" ? images[position - 1] : event.key === "ArrowRight" ? images[position + 1] : undefined
    if (!next) return
    event.preventDefault()
    show(next.image.id)
  }

  const fixes = (image: MadeImage) => (
    <>
      {(image.status === "failed" || image.status === "stopped") && onRetry && (
        <button type="button" disabled={busy === `retry:${image.id}`} aria-label={`Try picture ${find(image.id)?.number} again`} onClick={() => act(`retry:${image.id}`, () => onRetry(image.id))} className={small}>
          <RotateCcw aria-hidden />
          Try again
        </button>
      )}
      {image.status === "blocked" && onReword && (
        <button type="button" disabled={busy === `reword:${image.id}`} aria-label={`Change the words for picture ${find(image.id)?.number}`} onClick={() => act(`reword:${image.id}`, () => onReword(image.id))} className={small}>
          Change the words
        </button>
      )}
    </>
  )

  const failure = problem && (
    <p role="alert" className="flex gap-1.5 text-[0.8125rem]/5 text-foreground [&>svg]:text-attention">
      <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75]" />
      That did not go through. Nothing was changed.
    </p>
  )

  return (
    <section
      aria-labelledby={`${baseId}-title`}
      aria-busy={running > 0}
      data-slot="image-results"
      data-view={open ? mode : "all"}
      onKeyDown={keys}
      className={cn("@container rounded-2xl border bg-card text-sm text-card-foreground shadow-xs", className)}
      {...props}
    >
      <p role="status" className="sr-only">
        {message}
      </p>
      <header className={cn("flex min-h-13 flex-wrap items-center gap-x-4 px-4.5 py-2.5 @max-sm:px-3", open && "border-b")}>
        <h3 id={`${baseId}-title`} className={cn(open ? "sr-only" : "min-w-0 flex-1 basis-48 text-base/6 font-semibold tracking-tight")}>
          {title}
        </h3>
        {open ? (
          <>
            <button type="button" onClick={close} className={cn(quiet, "-ml-2")}>
              <ArrowLeft aria-hidden />
              All pictures
            </button>
            <h4 ref={(element) => void (elements.current.heading = element)} tabIndex={-1} className="mx-auto font-semibold outline-none">
              {nameOf(open)} <span className="font-normal text-muted-foreground">of {images.length}</span>
            </h4>
            <span className="-mr-2 flex">
              <button type="button" aria-label="Previous picture" disabled={position <= 0} onClick={() => show(images[position - 1]!.image.id)} className={cn(quiet, "min-w-9")}>
                <ChevronLeft aria-hidden />
              </button>
              <button type="button" aria-label="Next picture" disabled={position >= images.length - 1} onClick={() => show(images[position + 1]!.image.id)} className={cn(quiet, "min-w-9")}>
                <ChevronRight aria-hidden />
              </button>
            </span>
          </>
        ) : (
          <p className="text-[0.8125rem]/5 text-muted-foreground tabular-nums">
            {running > 0 ? <span className={shineText}>Making {count(running, "picture", "pictures")}</span> : count(images.length, "picture", "pictures")}
          </p>
        )}
      </header>

      {open ? (
        <Opened
          key={open.image.id}
          item={open}
          parent={parent}
          other={other}
          others={others}
          images={images}
          mode={mode}
          near={near}
          where={where}
          slider={slider}
          stray={stray}
          busy={busy}
          failure={failure}
          fixes={fixes(open.image)}
          changeIdeas={typeof changeIdeas === "function" ? changeIdeas(open.image) : changeIdeas}
          elements={elements}
          actions={ready ? actions?.(open.image) : undefined}
          onShow={show}
          onMode={(next) => {
            setNear(false)
            setProblem(false)
            goal.current = next === "look" ? mode : next === "compare" ? "comparing" : undefined
            go({ id: open.image.id, mode: next, other: view?.other })
          }}
          onOther={(id) => go({ id: open.image.id, mode: "compare", other: id })}
          onNear={() => setNear(!near)}
          onWhere={() => setWhere(!where)}
          onSlider={setSlider}
          onVariations={onVariations && (() => ask("variations", open.image.id, () => onVariations(open.image.id)))}
          onChangeImage={onChangeImage && ((change) => ask("change", open.image.id, () => onChangeImage(open.image.id, change)))}
        />
      ) : (
        <div className="px-4.5 pb-4.5 @max-sm:px-3 @max-sm:pb-3">
          {failure}
          {images.length === 0 && <p className="py-6 text-center text-[0.8125rem] text-muted-foreground">No pictures yet.</p>}
          {rounds.map((round) => (
            <Round
              key={round.id}
              round={round}
              images={images}
              elements={elements}
              fixes={fixes}
              stopping={busy === `stop:${round.id}`}
              onOpen={(id) => show(id)}
              onStop={onStop && (() => act(`stop:${round.id}`, () => onStop(round.id)))}
            />
          ))}
        </div>
      )}
    </section>
  )
}

type Elements = React.RefObject<Record<string, HTMLElement | null>>

type RoundProps = {
  round: ImageRound
  images: NumberedImage[]
  elements: Elements
  fixes: (image: MadeImage) => React.ReactNode
  stopping: boolean
  onOpen: (id: string) => void
  onStop?: () => void
}

/** One request with everything it made, also what went wrong. */
function Round({ round, images, elements, fixes, stopping, onOpen, onStop }: RoundProps) {
  const headingId = React.useId()
  const items = images.filter((item) => item.round === round)
  const parent = images.find((item) => item.image.id === round.from)
  const from = parent ? `picture ${parent.number}` : "an earlier picture"
  const running = items.some((item) => isRunning(item.image))
  const finished = items.filter((item) => item.image.status === "done").length
  const lost = items.filter((item) => problemOf(item.image)).length

  // Each picture gets its share of the row, so all of a row are equally high before anything has loaded.
  const widths = (ideal: number, most: number, least: number) => {
    const shapes = items.map((item) => shapeOf(item.image))
    const rows = rowsOf(shapes, ideal, most)
    return rows.flatMap((row) => {
      const wide = row.reduce((sum, index) => sum + shapes[index]!, 0)
      // A single small row would get far too high if it filled the whole width.
      const total = rows.length === 1 ? Math.max(wide, least) : wide
      return row.map((index) => `calc((100% - ${(row.length - 1) * gap + 0.5}px) * ${(shapes[index]! / total).toFixed(5)})`)
    })
  }
  const roomy = widths(3, 4, 2.2)
  const narrow = widths(2.4, 2, 1)

  return (
    <section aria-labelledby={headingId} data-slot="image-results-round" className="not-first-of-type:mt-6 first-of-type:mt-0.5">
      <div className="mb-2.5 flex min-h-8 items-center gap-3">
        <h4
          id={headingId}
          ref={(element) => void (elements.current[`round:${round.id}`] = element)}
          tabIndex={-1}
          className="line-clamp-2 min-w-0 flex-1 text-[0.8125rem]/5 text-pretty text-muted-foreground outline-none"
        >
          {round.kind === "variations" && round.from !== undefined ? (
            `Variations of ${from}`
          ) : round.kind === "change" && round.from !== undefined ? (
            <>
              Change to {from}: <span className="text-foreground">{round.prompt}</span>
            </>
          ) : (
            <span className="text-foreground">{round.prompt}</span>
          )}
        </h4>
        {items.length > 1 && (running || lost > 0) && (
          <span className="text-xs text-muted-foreground tabular-nums">
            {finished} of {items.length} ready
          </span>
        )}
        {running && onStop && (
          <button type="button" disabled={stopping} onClick={onStop} className={small}>
            Stop
          </button>
        )}
      </div>
      <ul className="flex flex-wrap" style={{ gap }}>
        {items.map((item, index) => {
          const { image } = item
          const trouble = problemOf(image)
          const covered = trouble && !(image.status === "stopped" && image.src)
          const status = statusText(image)
          const origin = originOf(item, images)
          return (
            <li key={image.id} className="w-(--narrow) min-w-0 animate-agent-in motion-reduce:animate-none @xl:w-(--roomy)" style={{ "--narrow": narrow[index], "--roomy": roomy[index] } as React.CSSProperties}>
              <div
                className={cn("group relative overflow-hidden rounded-lg bg-muted", image.status === "stopped" && "*:[img]:opacity-45", covered && "border border-dashed")}
                style={{ aspectRatio: shapeOf(image) }}
              >
                <Frame item={item} parent={parent} />
                <button
                  ref={(element) => void (elements.current[`tile:${image.id}`] = element)}
                  type="button"
                  aria-label={[`Open picture ${item.number}`, status, origin].filter(Boolean).join(", ")}
                  onClick={() => onOpen(image.id)}
                  className="absolute inset-0 cursor-zoom-in rounded-lg shadow-[inset_0_0_0_1px_rgb(0_0_0/0.08)] outline-none after:absolute after:inset-0 after:rounded-lg after:transition-shadow hover:after:shadow-[inset_0_0_0_2px_var(--foreground)] focus-visible:after:shadow-[inset_0_0_0_3px_var(--ring)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)]"
                />
                {covered && trouble && (
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-0.5 p-2.5 text-center text-xs/4.5 *:shrink-0 @max-xl:p-1.5">
                    <trouble.icon aria-hidden className="mb-0.5 size-4 stroke-[1.75] text-attention @max-xl:hidden" />
                    <span className="font-medium text-attention">{trouble.title}</span>
                    <span className="line-clamp-3 text-pretty text-muted-foreground @max-xl:line-clamp-2">{reasonOf(image)}</span>
                    <span className="mt-1.5 empty:hidden *:pointer-events-auto @max-xl:mt-1">{fixes(image)}</span>
                  </div>
                )}
              </div>
              {/* The line is always there, so a picture that becomes ready does not move the ones below. */}
              <p aria-hidden className="mt-1 flex h-4.5 gap-1.5 truncate px-0.5 text-xs/4.5 text-muted-foreground tabular-nums">
                <span className="text-foreground">{item.number}</span>
                {!covered && status}
                {image.status === "done" && (image.unchecked?.length ?? 0) > 0 && <span className="truncate text-attention">Not checked</span>}
              </p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

type OpenedProps = {
  item: NumberedImage
  parent?: NumberedImage
  other?: NumberedImage
  others: NumberedImage[]
  images: NumberedImage[]
  mode: Mode
  near: boolean
  where: boolean
  slider: boolean
  stray: Stray
  busy?: string
  failure: React.ReactNode
  fixes: React.ReactNode
  changeIdeas: string[]
  elements: Elements
  actions: React.ReactNode
  onShow: (id: string, mode?: Mode, other?: string) => void
  onMode: (mode: Mode) => void
  onOther: (id: string) => void
  onNear: () => void
  onWhere: () => void
  onSlider: (slider: boolean) => void
  onVariations?: () => Promise<void>
  onChangeImage?: (change: ImageChange) => Promise<void>
}

/** One large picture, with everything a person can do with it. */
function Opened(props: OpenedProps) {
  const { item, parent, other, images, mode, near, where, stray, busy, failure, elements, onShow, onMode } = props
  const { image, round } = item
  const viewer = React.useRef<HTMLDivElement>(null)
  const [text, setText] = React.useState("")
  const [area, setArea] = React.useState<ImageArea>()
  const formId = React.useId()

  React.useEffect(() => {
    const view = viewer.current
    if (near && view) view.scrollTo?.((view.scrollWidth - view.clientWidth) / 2, (view.scrollHeight - view.clientHeight) / 2)
  }, [near])

  const shape = shapeOf(image)
  const ready = image.status === "done" && !!image.src
  const trouble = problemOf(image)
  const covered = trouble && !(image.status === "stopped" && image.src)
  const strays = stray && typeof stray === "object" ? stray : undefined
  const marks = where && round.area ? <Marks area={round.area} stray={strays} /> : null
  const canCompare = ready && props.others.length > 0
  const wide = { maxWidth: `calc(min(68svh, 40rem) * ${shape.toFixed(4)})` }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (text.trim()) void props.onChangeImage?.({ text: text.trim(), ...(area && { area }) })
  }

  return (
    <>
      <div className="relative bg-muted">
        {mode === "compare" && other ? (
          <Comparison key={other.image.id} item={item} other={other} slider={props.slider} marks={marks} marksOnOther={other === parent} />
        ) : (
          <div className="mx-auto" style={wide}>
            <div
              ref={viewer}
              // A zoomed picture has to be reachable, or it can't be scrolled with the keyboard.
              {...(near && { tabIndex: 0, role: "region", "aria-label": "Zoomed picture. Scroll or use the arrow keys to look around." })}
              className={cn("relative overscroll-contain [scrollbar-width:none] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring", near ? "overflow-auto" : "overflow-hidden")}
              style={{ aspectRatio: shape }}
            >
              <div data-slot="image-results-picture" className={cn("relative", image.status === "stopped" && "*:[img]:opacity-45")} style={{ width: percent(near ? zoomed : 1), aspectRatio: shape }}>
                <Frame item={item} parent={parent}>
                  {marks}
                </Frame>
                {covered && trouble && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-6 text-center">
                    <trouble.icon aria-hidden className="mb-1 size-5 stroke-[1.75] text-attention" />
                    <p className="font-medium text-attention">{trouble.long}</p>
                    <p className="max-w-sm text-[0.8125rem]/5 text-pretty text-muted-foreground">{reasonOf(image)}</p>
                    <span className="mt-2 empty:hidden">{props.fixes}</span>
                  </div>
                )}
                {mode === "change" && <AreaPicker area={area} hint={`${formId}-hint`} onArea={setArea} onDone={() => document.getElementById(`${formId}-text`)?.focus()} />}
              </div>
            </div>
          </div>
        )}
      </div>

      {mode === "compare" && other ? (
        <CompareWith {...props} other={other} />
      ) : mode === "change" ? (
        <form onSubmit={submit} className="border-t px-4.5 py-3.5 @max-sm:px-3">
          <label htmlFor={`${formId}-text`} className="font-medium">
            What should be different?
          </label>
          <p id={`${formId}-hint`} className="text-[0.8125rem]/5 text-pretty text-muted-foreground">
            {area ? "Drag the box to move it, or its corners to resize it." : "Draw around a part of the picture, or leave it to change all of it."}
            <span className="pointer-coarse:sr-only"> With the picture selected, arrow keys move the box, Shift and arrow keys resize it, and Enter goes on.</span>
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <input
              id={`${formId}-text`}
              autoComplete="off"
              value={text}
              onChange={(event) => setText(event.target.value)}
              // Below 16px, phones zoom in on a text field.
              className="h-9 min-w-44 flex-1 rounded-lg border bg-background px-2.5 text-base outline-none focus-visible:outline-2 focus-visible:outline-ring md:text-sm"
            />
            <button type="submit" disabled={!text.trim() || busy === "change"} className={primary}>
              {area ? "Change this part" : "Change all of it"}
            </button>
            {area && (
              <button type="button" onClick={() => setArea(undefined)} className={quiet}>
                Remove the box
              </button>
            )}
            <button type="button" onClick={() => onMode("look")} className={quiet}>
              Cancel
            </button>
          </div>
          {props.changeIdeas.length > 0 && (
            <div role="group" aria-label="Ideas" className="mt-2 flex flex-wrap gap-1.5">
              {props.changeIdeas.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  aria-pressed={text === idea}
                  onClick={() => setText(idea)}
                  className={cn("h-8 rounded-lg border px-2.5 text-[0.8125rem] transition-colors hover:bg-muted aria-pressed:border-foreground/50 aria-pressed:bg-muted motion-reduce:transition-none", focus)}
                >
                  {idea}
                </button>
              ))}
            </div>
          )}
          {failure && <div className="mt-2.5">{failure}</div>}
        </form>
      ) : (
        <>
          {ready ? (
            <div role="group" aria-label={`Picture ${item.number}`} className="flex flex-wrap items-center gap-0.5 border-t px-2.5 py-1.5 @max-sm:px-1">
              {canCompare && (
                <button ref={(element) => void (elements.current.compare = element)} type="button" onClick={() => onMode("compare")} className={quiet}>
                  <Columns2 aria-hidden />
                  Compare
                </button>
              )}
              {props.onVariations && (
                <button type="button" disabled={busy === "variations"} onClick={props.onVariations} className={quiet}>
                  <Grid2x2Plus aria-hidden />
                  Variations
                </button>
              )}
              {props.onChangeImage && (
                <button ref={(element) => void (elements.current.change = element)} type="button" onClick={() => onMode("change")} className={quiet}>
                  <SquareDashedMousePointer aria-hidden />
                  Change
                </button>
              )}
              <span className="ml-auto flex items-center gap-0.5">
                {props.actions}
                <button type="button" aria-label="Zoom in" title="Zoom in" aria-pressed={near} onClick={props.onNear} className={cn(quiet, "min-w-9")}>
                  {near ? <ZoomOut aria-hidden /> : <ZoomIn aria-hidden />}
                </button>
              </span>
            </div>
          ) : (
            !covered && (
              <div className="flex min-h-12 items-center gap-3 border-t px-4.5 py-1.5 text-[0.8125rem] @max-sm:px-3">
                {trouble ? (
                  <p className={cn("mr-auto", flagged)}>
                    {trouble.long}
                    {image.reason && `. ${image.reason}`}
                  </p>
                ) : (
                  <p className={cn("mr-auto tabular-nums", shineText)}>{statusText(image)}</p>
                )}
                {props.fixes}
              </div>
            )
          )}
          {failure && <div className="px-4.5 pb-2.5 @max-sm:px-3">{failure}</div>}
          <Doubts {...props} strays={strays} />
          <div className="grid gap-x-8 gap-y-5 border-t px-4.5 py-4 @max-sm:px-3 @2xl:grid-cols-2">
            <Made item={item} parent={parent} onShow={onShow} />
            <Family item={item} images={images} onShow={onShow} />
          </div>
        </>
      )}
    </>
  )
}

/** What nobody checked about the open picture, and what changed although it should not have. */
function Doubts({ item, parent, stray, strays, where, onWhere, onShow }: OpenedProps & { strays?: StrayChanges }) {
  const { image } = item
  if (image.status !== "done") return null
  const unchecked = image.unchecked ?? []
  if (unchecked.length === 0 && !stray) return null
  const strayed = !!strays && strays.places.length > 0
  return (
    <ul data-slot="image-results-doubts" className="space-y-1.5 border-t px-4.5 py-3 text-[0.8125rem]/5 @max-sm:px-3">
      {unchecked.map((what) => (
        <li key={what} className="flex gap-1.5">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75] text-attention" />
          <span>
            <span className="font-medium text-attention">Not checked:</span> {what}
          </span>
        </li>
      ))}
      {stray && (
        <li className="flex flex-wrap items-start gap-x-3 gap-y-1">
          <span className="flex min-w-0 flex-1 basis-64 gap-1.5">
            {stray === "comparing" ? (
              <span className="text-muted-foreground">Comparing the rest with the picture before</span>
            ) : stray === "unknown" ? (
              <>
                <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75] text-attention" />
                <span>
                  <span className="font-medium text-attention">Not checked:</span> if anything changed outside the marked part.{" "}
                  {parent?.image.src && (
                    <button type="button" onClick={() => onShow(image.id, "compare", parent.image.id)} className={link}>
                      Compare them yourself
                    </button>
                  )}
                </span>
              </>
            ) : strayed ? (
              <>
                <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75] text-attention" />
                <span>
                  <span className="font-medium text-attention">More changed than you marked:</span> {shareText(strays.share)} of the rest looks different too.
                </span>
              </>
            ) : (
              <>
                <Check aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75] text-success" />
                <span className="text-muted-foreground">Outside the marked part, nothing big changed. Small differences don’t show up here.</span>
              </>
            )}
          </span>
          {strays && (
            <button type="button" aria-pressed={where} onClick={onWhere} className={cn(link, "ml-5.5 aria-pressed:decoration-foreground @md:ml-0")}>
              {where ? "Hide where" : strayed ? "Show where" : "Show the marked part"}
            </button>
          )}
        </li>
      )}
    </ul>
  )
}

/** The part that should have changed, and everything else that did. */
function Marks({ area, stray }: { area: ImageArea; stray?: StrayChanges }) {
  const id = React.useId()
  const box = ({ x, y, width, height }: ImageArea) => ({ x: percent(x), y: percent(y), width: percent(width), height: percent(height) })
  return (
    <>
      <svg aria-hidden data-slot="image-results-stray" className="pointer-events-none absolute inset-0 size-full">
        <defs>
          <pattern id={`${id}-stripes`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="7" height="7" fill="#fff" fillOpacity="0.4" />
            <rect width="2.5" height="7" fill="#101012" fillOpacity="0.65" />
          </pattern>
        </defs>
        {stray?.places.map((place, index) => (
          <rect key={index} {...box(place)} fill={`url(#${id}-stripes)`} />
        ))}
      </svg>
      <span aria-hidden className="pointer-events-none absolute rounded-md shadow-[0_0_0_3px_rgb(0_0_0/0.45)] outline-2 outline-white" style={place(area)} />
    </>
  )
}

type AreaPickerProps = { area?: ImageArea; hint: string; onArea: (area: ImageArea) => void; onDone: () => void }

/** Lies over the picture. A person draws a box with a finger, the mouse or the arrow keys. */
function AreaPicker({ area, hint, onArea, onDone }: AreaPickerProps) {
  const surface = React.useRef<HTMLDivElement>(null)
  const [spoken, setSpoken] = React.useState("")
  // `from` is the corner that stays, or where the box was grabbed.
  const gesture = React.useRef<{ kind: "draw" | "resize" | "move"; from: Point; start?: ImageArea; moved: boolean } | null>(null)
  const middle: ImageArea = { x: 0.375, y: 0.375, width: 0.25, height: 0.25 }

  React.useEffect(() => surface.current?.focus({ preventScroll: true }), [])

  const pointOf = (event: React.PointerEvent): Point => {
    const frame = surface.current!.getBoundingClientRect()
    return { x: (event.clientX - frame.left) / (frame.width || 1), y: (event.clientY - frame.top) / (frame.height || 1) }
  }
  const grab = (event: React.PointerEvent) => {
    if (event.button > 0) return
    const at = pointOf(event)
    const target = event.target as HTMLElement
    const corner = target.closest<HTMLElement>("[data-corner]")?.dataset.corner
    if (area && corner) {
      const from = { x: corner.includes("w") ? area.x + area.width : area.x, y: corner.includes("n") ? area.y + area.height : area.y }
      gesture.current = { kind: "resize", from, start: area, moved: true }
    } else if (area && target.closest("[data-box]")) gesture.current = { kind: "move", from: at, start: area, moved: false }
    else gesture.current = { kind: "draw", from: at, moved: false }
    surface.current?.setPointerCapture?.(event.pointerId)
  }
  const pull = (event: React.PointerEvent) => {
    const now = gesture.current
    if (!now) return
    const at = pointOf(event)
    if (!now.moved && Math.hypot(at.x - now.from.x, at.y - now.from.y) < drag) return
    now.moved = true
    onArea(now.kind === "move" ? fitImageArea({ ...now.start!, x: now.start!.x + at.x - now.from.x, y: now.start!.y + at.y - now.from.y }) : imageAreaBetween(now.from, at))
  }
  const drop = (event: React.PointerEvent) => {
    const now = gesture.current
    gesture.current = null
    // A short press puts a box there, which is easier than drawing with a finger.
    if (now?.kind === "draw" && !now.moved && event.type === "pointerup") onArea(fitImageArea({ ...middle, x: now.from.x - middle.width / 2, y: now.from.y - middle.height / 2 }))
  }
  const nudge = (event: React.KeyboardEvent) => {
    if (event.key === "Enter") {
      event.preventDefault()
      return onDone()
    }
    const by: Record<string, [number, number] | undefined> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    const move = by[event.key]
    if (!move) return
    event.preventDefault()
    const [x, y] = move
    const next = !area
      ? middle
      : event.shiftKey
        ? { ...area, width: Math.min(1 - area.x, area.width + x), height: Math.min(1 - area.y, area.height + y) }
        : { ...area, x: area.x + x, y: area.y + y }
    onArea(fitImageArea(next))
  }

  return (
    <div
      ref={surface}
      data-slot="image-results-area"
      // Arrow keys have to reach the box, also with a screen reader on.
      role="application"
      tabIndex={0}
      aria-label="Part to change"
      aria-describedby={hint}
      onPointerDown={grab}
      onPointerMove={pull}
      onPointerUp={drop}
      onPointerCancel={drop}
      onKeyDown={nudge}
      onKeyUp={(event) => {
        if (area && event.key.startsWith("Arrow"))
          setSpoken(
            `${Math.round(area.x * 100)}% from the left, ${Math.round(area.y * 100)}% from the top, ${Math.round(area.width * 100)}% wide, ${Math.round(area.height * 100)}% high`
          )
      }}
      className="absolute inset-0 cursor-crosshair touch-none overflow-hidden outline-none select-none after:pointer-events-none after:absolute after:inset-0 focus-visible:after:shadow-[inset_0_0_0_2px_var(--ring)]"
    >
      <span role="status" className="sr-only">
        {spoken}
      </span>
      {area && (
        <span
          data-box
          className="absolute cursor-move rounded-md shadow-[0_0_0_3px_rgb(0_0_0/0.45),0_0_0_200rem_rgb(0_0_0/0.4)] outline-2 outline-white"
          style={place(area)}
        >
          {(["nw", "ne", "sw", "se"] as const).map((corner) => (
            <span
              key={corner}
              data-corner={corner}
              className={cn(
                "absolute size-3.5 rounded-full border-2 border-neutral-900 bg-white after:absolute after:-inset-3",
                corner.includes("n") ? "-top-2" : "-bottom-2",
                corner.includes("w") ? "-left-2" : "-right-2",
                corner === "nw" || corner === "se" ? "cursor-nwse-resize" : "cursor-nesw-resize"
              )}
            />
          ))}
        </span>
      )}
    </div>
  )
}

type ComparisonProps = { item: NumberedImage; other: NumberedImage; slider: boolean; marks: React.ReactNode; marksOnOther: boolean }

/** The older picture is always on the left. */
function Comparison({ item, other, slider, marks, marksOnOther }: ComparisonProps) {
  const [left, right] = other.number < item.number ? [other, item] : [item, other]
  const changed = right.round.from === left.image.id ? right.round.area : undefined
  // Starts in the middle of what was changed, so the difference shows at once.
  const [at, setAt] = React.useState(changed ? Math.round(Math.min(0.85, Math.max(0.15, changed.x + changed.width / 2)) * 100) : 50)
  const shape = shapeOf(item.image)
  const marksFor = (which: NumberedImage) => (which === item || marksOnOther ? marks : null)

  if (slider && sameShape(item.image, other.image)) {
    return (
      <div className="mx-auto" style={{ maxWidth: `calc(min(68svh, 40rem) * ${shape.toFixed(4)})` }}>
        <div data-slot="image-results-slider" className="relative overflow-hidden" style={{ aspectRatio: shape }}>
          <div className="absolute inset-0">
            <Frame item={right}>{marksFor(right)}</Frame>
          </div>
          <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }}>
            {/* Covers the other picture where this one is see-through. */}
            <span className="absolute inset-0 bg-muted" />
            <Frame item={left}>{marksFor(left)}</Frame>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={at}
            onChange={(event) => setAt(Number(event.target.value))}
            aria-label={`How much of picture ${left.number} shows`}
            aria-valuetext={`${at}% picture ${left.number}, ${100 - at}% picture ${right.number}`}
            className="peer absolute inset-0 z-10 m-0 size-full cursor-ew-resize touch-pan-y appearance-none bg-transparent opacity-0 [&::-moz-range-thumb]:h-full [&::-moz-range-thumb]:w-px [&::-moz-range-thumb]:border-0 [&::-webkit-slider-runnable-track]:h-full [&::-webkit-slider-thumb]:h-full [&::-webkit-slider-thumb]:w-px [&::-webkit-slider-thumb]:appearance-none"
          />
          <span aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_0_1px_rgb(0_0_0/0.25)] peer-focus-visible:*:outline-3" style={{ left: `${at}%` }}>
            <span className="absolute top-1/2 left-1/2 flex size-8 -translate-1/2 items-center justify-center rounded-full bg-white text-neutral-900 shadow-[0_0_0_1px_rgb(0_0_0/0.15),0_2px_8px_rgb(0_0_0/0.25)] outline-ring">
              <MoveHorizontal className="size-4 stroke-[1.75]" />
            </span>
          </span>
        </div>
      </div>
    )
  }
  return (
    <div className="flex flex-wrap items-center justify-center gap-0.5">
      {[left, right].map((which) => {
        const own = shapeOf(which.image)
        return (
          <div
            key={which.image.id}
            data-slot="image-results-side"
            className="relative overflow-hidden"
            style={{ aspectRatio: own, flex: `${own} 1 calc(9.5rem * ${own.toFixed(4)})`, maxWidth: `calc(min(68svh, 40rem) * ${own.toFixed(4)})` }}
          >
            <Frame item={which}>{marksFor(which)}</Frame>
          </div>
        )
      })}
    </div>
  )
}

/** Below a comparison: which two, how they lie, and what was different when they were made. */
function CompareWith({ item, other, others, slider, elements, onSlider, onOther, onMode }: OpenedProps & { other: NumberedImage }) {
  const name = React.useId()
  const [left, right] = other.number < item.number ? [other, item] : [item, other]
  const fits = sameShape(item.image, other.image)
  const rows = [
    ...(left.round.prompt !== right.round.prompt ? [{ name: "Asked for", a: left.round.prompt, b: right.round.prompt }] : []),
    ...differentSettings(settingsOf(left), settingsOf(right)),
  ]
  const reported = settingsOf(left).length > 0 && settingsOf(right).length > 0
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t px-2.5 py-1.5 @max-sm:px-1.5">
        <button ref={(element) => void (elements.current.comparing = element)} type="button" onClick={() => onMode("look")} className={quiet}>
          <Check aria-hidden />
          Done
        </button>
        <p className="mr-auto px-1 text-[0.8125rem] tabular-nums">
          <span className="text-muted-foreground">Left</span> {left.number} <span className="ml-2 text-muted-foreground">Right</span> {right.number}
        </p>
        <span role="group" aria-label="How to compare" className="flex">
          <button type="button" aria-pressed={slider && fits} disabled={!fits} onClick={() => onSlider(true)} className={quiet}>
            Slider
          </button>
          <button type="button" aria-pressed={!slider || !fits} onClick={() => onSlider(false)} className={quiet}>
            Side by side
          </button>
        </span>
      </div>
      <div className="grid gap-x-8 gap-y-5 border-t px-4.5 py-4 @max-sm:px-3 @2xl:grid-cols-2">
        <fieldset className="min-w-0">
          <legend className="mb-2 text-[0.8125rem] font-semibold">Compare picture {item.number} with</legend>
          <div className="-m-1 flex gap-1.5 overflow-x-auto p-1 [scrollbar-width:thin]">
            {others.map((entry) => (
              <label key={entry.image.id} className="group shrink-0 cursor-pointer text-center text-xs/4.5 text-muted-foreground tabular-nums">
                <input type="radio" name={name} checked={entry === other} onChange={() => onOther(entry.image.id)} aria-label={`Picture ${entry.number}`} className="peer sr-only" />
                <Thumb item={entry} className="rounded-md opacity-65 outline-offset-2 transition-opacity group-hover:opacity-100 peer-checked:opacity-100 peer-checked:shadow-[0_0_0_2px_var(--card),0_0_0_4px_var(--foreground)] peer-focus-visible:outline-3 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ring" />
                <span aria-hidden className="mt-1.5 block group-has-checked:text-foreground">
                  {entry.number}
                </span>
              </label>
            ))}
          </div>
          {!fits && <p className="mt-2 text-xs/4.5 text-muted-foreground">These have different shapes, so the slider can’t lay one over the other.</p>}
        </fieldset>
        <div className="min-w-0">
          <h5 className="mb-2 text-[0.8125rem] font-semibold">What was different</h5>
          {rows.length > 0 ? (
            <table className="w-full table-fixed text-left text-[0.8125rem]/5">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="w-24 pb-1 font-normal">
                    <span className="sr-only">Setting</span>
                  </th>
                  <th className="pr-3 pb-1 font-normal">Picture {left.number}</th>
                  <th className="pb-1 font-normal">Picture {right.number}</th>
                </tr>
              </thead>
              <tbody className="align-top break-words">
                {rows.map((row) => (
                  <tr key={row.name} className="border-t">
                    <th scope="row" className="py-1.5 pr-3 font-normal text-muted-foreground">
                      {row.name}
                    </th>
                    <td className="py-1.5 pr-3">{row.a ?? <span className="text-attention">Not reported</span>}</td>
                    <td className="py-1.5">{row.b ?? <span className="text-attention">Not reported</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-[0.8125rem]/5 text-muted-foreground">
              {reported ? "Nothing. Both were made with the same words and settings." : "The model did not report the settings of both pictures."}
            </p>
          )}
        </div>
      </div>
    </>
  )
}

/** A small picture in its real shape, always equally high. */
function Thumb({ item, className }: { item: NumberedImage; className?: string }) {
  const trouble = problemOf(item.image)
  const shape = Math.min(2, Math.max(0.5, shapeOf(item.image)))
  return (
    <span className={cn("relative mx-auto flex h-11 items-center justify-center overflow-hidden bg-muted", className)} style={{ width: 44 * shape }}>
      {trouble ? (
        <trouble.icon aria-hidden className="size-4 stroke-[1.75] text-attention" />
      ) : item.image.src ? (
        <img src={item.image.src} alt="" draggable={false} className="size-full object-contain" />
      ) : (
        isRunning(item.image) && <Working />
      )}
    </span>
  )
}

/** What was asked for and with which settings. */
function Made({ item, parent, onShow }: { item: NumberedImage; parent?: NumberedImage; onShow: OpenedProps["onShow"] }) {
  const { round } = item
  const settings = settingsOf(item)
  const term = "text-muted-foreground"
  return (
    <div className="min-w-0">
      <h5 className="mb-1.5 text-[0.8125rem] font-semibold">How it was made</h5>
      <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-[0.8125rem]/5 break-words">
        <dt className={term}>{round.kind === "change" ? "Change" : "Asked for"}</dt>
        <dd className="text-pretty">{round.prompt}</dd>
        {round.from !== undefined && (
          <>
            <dt className={term}>{round.kind === "change" ? <>Changed from</> : <>Variation of</>}</dt>
            <dd>
              {parent ? (
                <button type="button" onClick={() => onShow(parent.image.id)} className={link}>
                  Picture {parent.number}
                </button>
              ) : (
                "A picture that is not here anymore"
              )}
            </dd>
          </>
        )}
        {round.kind === "change" && (
          <>
            <dt className={term}>Where</dt>
            <dd>{round.area ? "In the marked part" : "In the whole picture"}</dd>
          </>
        )}
        {settings.map((setting) => (
          <React.Fragment key={setting.name}>
            <dt className={term}>{setting.name}</dt>
            <dd>
              {setting.value}
              {setting.asked !== undefined && setting.asked !== setting.value && <span className="text-muted-foreground">, but you asked for {setting.asked}</span>}
            </dd>
          </React.Fragment>
        ))}
      </dl>
      {settings.length === 0 && <p className={cn("mt-1 text-[0.8125rem]/5", flagged)}>The model did not report its settings.</p>}
    </div>
  )
}

const cell = { width: 88, height: 72, thumb: 44 }

/** Every picture that shares a first one with this one. Going back is opening an earlier one: nothing is lost. */
function Family({ item, images, onShow }: { item: NumberedImage; images: NumberedImage[]; onShow: OpenedProps["onShow"] }) {
  const scroller = React.useRef<HTMLDivElement>(null)
  const family = familyOf(images, item.image.id)
  const path = pathTo(images, item.image.id).map((entry) => entry.image.id)
  const own = family.find((member) => member.image.id === item.image.id)
  const column = own?.column ?? 0
  const row = own?.row ?? 0

  React.useEffect(() => {
    const view = scroller.current
    // Only scrolls the tree. scrollIntoView would also move the page around it.
    view?.scrollTo?.({ left: (column + 0.5) * cell.width - view.clientWidth / 2, top: (row + 0.5) * cell.height - view.clientHeight / 2, behavior: calmly() })
  }, [column, row])

  const line = (member: FamilyMember) => {
    const from = family.find((entry) => entry.image.id === member.parent)
    if (!from) return null
    const x1 = (from.column + 0.5) * cell.width
    const y1 = from.row * cell.height + cell.thumb / 2 + 4
    const x2 = (member.column + 0.5) * cell.width
    const y2 = member.row * cell.height + cell.thumb / 2 + 4
    const bend = member.column * cell.width
    const onPath = path.includes(member.image.id)
    return (
      <path
        key={member.image.id}
        d={y1 === y2 ? `M${x1} ${y1}H${x2}` : `M${x1} ${y1}H${bend - 6}Q${bend} ${y1} ${bend} ${y1 + 6}V${y2 - 6}Q${bend} ${y2} ${bend + 6} ${y2}H${x2}`}
        className={onPath ? "stroke-foreground" : "stroke-muted-foreground/45"}
        strokeWidth={onPath ? 1.5 : 1}
      />
    )
  }
  const width = (Math.max(...family.map((member) => member.column)) + 1) * cell.width
  const height = (Math.max(...family.map((member) => member.row)) + 1) * cell.height

  return (
    <div className="min-w-0">
      <h5 className="mb-1.5 text-[0.8125rem] font-semibold">Where it came from</h5>
      {family.length < 2 ? (
        <p className="text-[0.8125rem]/5 text-pretty text-muted-foreground">
          {item.round.from === undefined ? "This is a first picture. Variations and changes will show up here." : "The picture it came from is not here anymore."}
        </p>
      ) : (
        <>
          <div ref={scroller} className="-mx-1 max-h-60 overflow-auto [scrollbar-width:thin]">
            <ol className="relative" style={{ width, height }}>
              {/* Lines that go to the path are drawn last, so they stay on top. */}
              <svg aria-hidden width={width} height={height} fill="none" className="pointer-events-none" style={{ position: "absolute", inset: 0 }}>
                {[...family].sort((a, b) => Number(path.includes(a.image.id)) - Number(path.includes(b.image.id))).map(line)}
              </svg>
              {family.map((member) => {
                const current = member.image.id === item.image.id
                const about = originOf(member, images)
                return (
                  <li key={member.image.id} className="absolute flex justify-center pt-1" style={{ left: member.column * cell.width, top: member.row * cell.height, width: cell.width, height: cell.height }}>
                    <button
                      type="button"
                      aria-current={current || undefined}
                      aria-label={[nameOf(member), statusText(member.image), about && (member.round.kind === "change" ? `${about}: ${member.round.prompt}` : about)].filter(Boolean).join(", ")}
                      title={member.round.kind === "change" ? member.round.prompt : undefined}
                      onClick={() => !current && onShow(member.image.id)}
                      className={cn("group flex max-w-15 flex-col items-center text-xs/4.5 tabular-nums outline-none", current ? "text-foreground" : "text-muted-foreground hover:text-foreground")}
                    >
                      <Thumb
                        item={member}
                        className={cn(
                          "max-w-15 rounded-md ring-4 ring-card group-hover:opacity-90 group-focus-visible:outline-3 group-focus-visible:outline-offset-2 group-focus-visible:outline-ring",
                          current && "shadow-[0_0_0_2px_var(--card),0_0_0_4px_var(--foreground)] ring-0"
                        )}
                      />
                      <span aria-hidden className="mt-1">
                        {member.number}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>
          </div>
          <p className="mt-1.5 text-xs/4.5 text-pretty text-muted-foreground">Open an earlier one to go on from there. The later ones stay.</p>
        </>
      )}
    </div>
  )
}
