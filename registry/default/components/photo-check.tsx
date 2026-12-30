"use client"

import * as React from "react"
import { Aperture, Check, ChevronLeft, ChevronRight, Eye, EyeOff, Moon, Pencil, Plus, ScanEye, Sun, TriangleAlert, X, ZoomIn, ZoomOut } from "lucide-react"

import {
  areaBetween,
  coverage,
  currentMark,
  doubtOf,
  fitArea,
  hiddenAreas,
  isOnPhoto,
  markStatus,
  openItems,
  type HiddenArea,
  type MarkDecision,
  type PhotoArea,
  type PhotoMark,
  type PhotoReview,
  type UnclearArea,
} from "@/registry/default/lib/photo-check"
import { cn } from "@/lib/utils"

export type PhotoCheckProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  /** What the photo shows, such as "Delivery 4417, dock 2". */
  title: string
  /** Size of the photo in any unit. Only the shape matters. */
  width: number
  height: number
  /** The photo itself, such as an <img> with a good alt text. It is stretched to the size above. */
  children: React.ReactNode
  /** What the agent found. While it is looking, add marks as they come in. Keep them as they are. */
  marks: PhotoMark[]
  /** Every part the agent looked at. The rest is shown as not looked at. Use one area from 0 to 1 only if it saw the whole photo. */
  looked: PhotoArea[]
  /** Parts it looked at but could not make out. */
  unclear?: UnclearArea[]
  review: PhotoReview
  onReviewChange: (review: PhotoReview) => void
  /** True while the agent is still going over the photo. */
  looking?: boolean
  /** Names the person can pick with one press when they add or correct a mark. */
  suggestions?: string[]
  /** Stops changes. Turn it on as soon as someone acts on the marks. */
  locked?: boolean
}

type Item = { id: string; area?: PhotoArea } & ({ mark: PhotoMark; hidden?: undefined } | { hidden: HiddenArea; mark?: undefined })

/** A mark that is being drawn or corrected. */
type Draft = {
  label: string
  area: PhotoArea
  /** False until the person has put the box somewhere. A new box starts in the middle, where nothing has to be. */
  placed: boolean
  /** The mark being corrected. */
  mark?: PhotoMark
  /** The hidden part the person found it in. */
  within?: string
}

type Point = { x: number; y: number }

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const button = cn(
  "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium transition-[transform,background-color,color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none [&_svg]:size-4 [&_svg]:stroke-[1.75]",
  focus
)
const primary = cn(button, "bg-primary text-primary-foreground hover:opacity-90")
const outlined = cn(button, "border bg-background shadow-xs hover:bg-muted")
const control = cn(button, "min-w-9 px-2 text-muted-foreground hover:bg-muted hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground")

const tag = "flex h-5.5 max-w-44 items-center gap-1 rounded-md px-1.5 text-xs/none font-medium whitespace-nowrap shadow-[0_0_0_1px_rgb(0_0_0/0.25)] [&_svg]:size-3 [&_svg]:shrink-0 [&_svg]:stroke-[2.25]"
const tagOpen = "bg-attention text-attention-foreground"
const tagDone = "bg-white text-neutral-900"

const reasons = {
  dark: { short: "Too dark", long: "Too dark to make out", icon: Moon },
  blurred: { short: "Blurred", long: "Too blurred to make out", icon: Aperture },
  skipped: { short: "Not looked at", long: "The agent did not look here", icon: EyeOff },
}

const zoomed = 2.5
const step = 0.01
/** Less than this is a press, not a drag. */
const drag = 0.012

const percent = (fraction: number) => `${fraction * 100}%`
const place = ({ x, y, width, height }: PhotoArea): React.CSSProperties => ({ left: percent(x), top: percent(y), width: percent(width), height: percent(height) })
const box = ({ x, y, width, height }: PhotoArea) => ({ x: percent(x), y: percent(y), width: percent(width), height: percent(height) })

const calmly = (): ScrollBehavior => (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth")

const spoken = ({ x, y, width, height }: PhotoArea) =>
  `${Math.round(x * 100)}% from the left, ${Math.round(y * 100)}% from the top, ${Math.round(width * 100)}% wide, ${Math.round(height * 100)}% high`

const count = (number: number, one: string, many: string) => `${number} ${number === 1 ? one : many}`

type TagProps = { area: PhotoArea; className: string; always: boolean; icon?: React.ReactNode; children: string }

/** The name next to a mark. It stays inside the photo. In a narrow space only the open mark shows its words. */
function Tag({ area, className, always, icon, children }: TagProps) {
  return (
    <span
      className={cn(
        "pointer-events-none absolute",
        area.x + area.width / 2 > 0.6 ? "right-0" : "left-0",
        area.y > 0.09 ? "bottom-full mb-1.5" : area.y + area.height < 0.9 ? "top-full mt-1.5" : "top-1.5 mx-1.5"
      )}
    >
      <span className={cn(tag, className)}>
        {icon}
        <span className={cn("truncate py-1", !always && icon && "@max-xl:sr-only")}>{children}</span>
      </span>
    </span>
  )
}

/** Shows what an agent found in a photo on the photo itself, and which parts it can't say anything about. A person checks, corrects and adds marks. */
export function PhotoCheck({
  title,
  width,
  height,
  children,
  marks,
  looked,
  unclear,
  review,
  onReviewChange,
  looking = false,
  suggestions = [],
  locked = false,
  className,
  ...props
}: PhotoCheckProps) {
  const baseId = React.useId()
  const viewer = React.useRef<HTMLDivElement>(null)
  const surface = React.useRef<HTMLDivElement>(null)
  const panel = React.useRef<HTMLDivElement>(null)
  const input = React.useRef<HTMLInputElement>(null)
  const addButton = React.useRef<HTMLButtonElement>(null)
  const buttons = React.useRef<Record<string, HTMLButtonElement | null>>({})
  // What a finger or the mouse is doing with the box: `from` is the corner that stays, or where the box was grabbed.
  const gesture = React.useRef<{ kind: "draw" | "resize" | "move"; from: Point; start: PhotoArea; moved: boolean } | null>(null)
  const [picked, setPicked] = React.useState<string>()
  const [draft, setDraft] = React.useState<Draft | null>(null)
  const [near, setNear] = React.useState(false)
  const [bright, setBright] = React.useState(false)
  const [bare, setBare] = React.useState(false)
  const [message, setMessage] = React.useState("")

  const findings = { marks, looked, unclear }
  const hidden = hiddenAreas(findings)
  // Until the agent is done, the parts it hasn't reached are not a problem yet.
  const shownHidden = looking ? hidden.filter((item) => item.reason !== "skipped") : hidden
  const items: Item[] = [
    ...[...marks, ...review.added].map((mark) => ({ id: mark.id, mark, area: currentMark(mark, review).area })),
    ...shownHidden.map((item) => ({ id: item.id, hidden: item, area: item.area })),
  ]
  const open = openItems(findings, review).filter((id) => items.some((item) => item.id === id))
  const activeId = looking ? undefined : (picked ?? open[0] ?? items[0]?.id)
  const active = items.find((item) => item.id === activeId) ?? (looking ? undefined : items[0])
  const position = active ? items.indexOf(active) : -1
  const canChange = !locked && !looking
  const seen = coverage(findings)

  const aim = draft?.area ?? active?.area
  const aimX = aim && isOnPhoto(aim) ? aim.x + aim.width / 2 : undefined
  const aimY = aim && isOnPhoto(aim) ? aim.y + aim.height / 2 : undefined
  React.useEffect(() => {
    const view = viewer.current
    // Under a finger the photo has to stay where it is.
    if (!view || gesture.current || aimX === undefined || aimY === undefined) return
    // Only scrolls the photo. scrollIntoView would also move the page around it.
    view.scrollTo?.({
      left: aimX * view.scrollWidth - view.clientWidth / 2,
      top: aimY * view.scrollHeight - view.clientHeight / 2,
      behavior: calmly(),
    })
  }, [aimX, aimY, near])

  const pick = (id: string | undefined, moveFocus = false) => {
    setPicked(id)
    setBare(false)
    // The pressed button is about to disappear. The mark gets focus and not its Confirm button,
    // so a held Enter key can't confirm everything.
    if (moveFocus) (id && buttons.current[id] ? buttons.current[id] : panel.current)?.focus({ preventScroll: true })
  }

  /** Saves what the person did with one item, and goes on to the next open one. */
  const save = (next: PhotoReview, id: string, what: string, goOn = true) => {
    const left = openItems(findings, next)
    const at = items.findIndex((item) => item.id === id)
    const after = items.slice(at + 1).find((item) => left.includes(item.id))?.id ?? left[0]
    onReviewChange(next)
    pick(goOn && after ? after : id, true)
    setMessage(`${what}. ${left.length > 0 ? `${left.length} left to check.` : "Nothing left to check."}`)
  }

  const decide = (mark: PhotoMark, decision: MarkDecision | undefined, what: string) => {
    const { [mark.id]: _, ...rest } = review.marks
    save({ ...review, marks: decision ? { ...rest, [mark.id]: decision } : rest }, mark.id, `${mark.label} ${what}`, decision !== undefined)
  }

  const look = (item: HiddenArea, done: boolean) =>
    save(
      { ...review, looked: done ? [...review.looked, item.id] : review.looked.filter((id) => id !== item.id) },
      item.id,
      done ? "Marked as looked at" : "Open again",
      done
    )

  const removeAdded = (mark: PhotoMark) => {
    const next = { ...review, added: review.added.filter((item) => item.id !== mark.id) }
    onReviewChange(next)
    pick(openItems(findings, next)[0])
    addButton.current?.focus({ preventScroll: true })
    setMessage(`${mark.label} removed.`)
  }

  /** A square in the middle of an area, or in the middle of what the person sees now. */
  const freshArea = (within?: PhotoArea): PhotoArea => {
    const view = viewer.current
    const middle = within
      ? { x: within.x + within.width / 2, y: within.y + within.height / 2 }
      : view && view.scrollWidth && view.scrollHeight
        ? { x: (view.scrollLeft + view.clientWidth / 2) / view.scrollWidth, y: (view.scrollTop + view.clientHeight / 2) / view.scrollHeight }
        : { x: 0.5, y: 0.5 }
    return squareAt(middle)
  }
  const squareAt = ({ x, y }: Point): PhotoArea => {
    const size = near ? 0.09 : 0.18
    const tall = size * (width / height)
    return fitArea({ x: x - size / 2, y: y - tall / 2, width: size, height: tall })
  }

  const startAdding = (within?: HiddenArea) => {
    setBare(false)
    setDraft({ label: "", area: freshArea(within?.area), placed: false, within: within?.id })
  }
  const startCorrecting = (mark: PhotoMark) => {
    const now = currentMark(mark, review)
    setDraft({ label: now.label, area: isOnPhoto(now.area) ? now.area : freshArea(), placed: true, mark })
  }
  const cancel = () => {
    setDraft(null)
    if (draft?.mark || draft?.within) pick(draft.mark?.id ?? draft.within, true)
    else addButton.current?.focus({ preventScroll: true })
  }

  const finish = () => {
    const label = draft?.label.trim()
    if (!draft?.placed || !label) return
    setDraft(null)
    const { mark, area, within } = draft
    if (!mark) {
      const numbers = review.added.map((item) => Number(item.id.split(":")[1]) || 0)
      const id = `person:${Math.max(0, ...numbers) + 1}`
      const next = { ...review, added: [...review.added, { id, label, area }], looked: within ? [...review.looked, within] : review.looked }
      onReviewChange(next)
      // The button for the new mark isn't there yet.
      setPicked(id)
      panel.current?.focus({ preventScroll: true })
      setMessage(`${label} added.`)
      return
    }
    if (review.added.some((item) => item.id === mark.id)) {
      save({ ...review, added: review.added.map((item) => (item.id === mark.id ? { ...item, label, area } : item)) }, mark.id, `${label} saved`, false)
      return
    }
    // Saving without a change is the same as confirming.
    const same = isOnPhoto(mark.area) && (["x", "y", "width", "height"] as const).every((side) => Math.abs(mark.area![side] - area[side]) < 0.002)
    decide(
      mark,
      { verdict: "confirmed", ...(label !== mark.label && { label }), ...(!same && { area }) },
      label !== mark.label ? `corrected to ${label}` : same ? "confirmed" : "moved"
    )
  }

  const drafting = draft !== null
  const draftedId = draft?.mark?.id
  React.useEffect(() => {
    if (!drafting) return
    // A wrong name is the usual reason to correct a mark. A new mark needs its place first.
    if (draftedId) {
      input.current?.focus()
      input.current?.select()
    }
    else surface.current?.querySelector<HTMLElement>("[data-slot=photo-check-box]")?.focus({ preventScroll: true })
  }, [drafting, draftedId])

  const pointOf = (event: React.PointerEvent): Point => {
    const frame = surface.current!.getBoundingClientRect()
    return { x: (event.clientX - frame.left) / (frame.width || 1), y: (event.clientY - frame.top) / (frame.height || 1) }
  }

  const grab = (event: React.PointerEvent) => {
    if (!draft || event.button > 0) return
    const at = pointOf(event)
    const target = event.target as HTMLElement
    const corner = target.closest<HTMLElement>("[data-corner]")?.dataset.corner
    const { x, y, width: w, height: h } = draft.area
    if (corner) {
      const from = { x: corner.includes("w") ? x + w : x, y: corner.includes("n") ? y + h : y }
      gesture.current = { kind: "resize", from, start: draft.area, moved: false }
    } else if (draft.placed && target.closest("[data-slot=photo-check-box]")) {
      gesture.current = { kind: "move", from: at, start: draft.area, moved: false }
    } else {
      gesture.current = { kind: "draw", from: at, start: draft.area, moved: false }
    }
    surface.current?.setPointerCapture?.(event.pointerId)
  }

  const pull = (event: React.PointerEvent) => {
    const now = gesture.current
    if (!now || !draft) return
    const at = pointOf(event)
    if (!now.moved && Math.hypot(at.x - now.from.x, at.y - now.from.y) < drag && now.kind !== "resize") return
    now.moved = true
    const area =
      now.kind === "move"
        ? fitArea({ ...now.start, x: now.start.x + at.x - now.from.x, y: now.start.y + at.y - now.from.y })
        : areaBetween(now.from, at)
    setDraft({ ...draft, area, placed: true })
  }

  const drop = () => {
    const now = gesture.current
    gesture.current = null
    // A short press puts the box there, which is easier than drawing with a finger.
    if (now?.kind === "draw" && !now.moved && draft) setDraft({ ...draft, area: squareAt(now.from), placed: true })
  }

  const nudge = (event: React.KeyboardEvent) => {
    if (!draft) return
    const by: Record<string, [number, number] | undefined> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    const [x, y] = by[event.key] ?? []
    if (event.key === "Enter") {
      setDraft({ ...draft, placed: true })
      input.current?.focus()
    } else if (x !== undefined && y !== undefined) {
      const { area } = draft
      const next = event.shiftKey
        ? { ...area, width: Math.min(1 - area.x, area.width + x), height: Math.min(1 - area.y, area.height + y) }
        : { ...area, x: area.x + x, y: area.y + y }
      setDraft({ ...draft, area: fitArea(next), placed: true })
    } else return
    event.preventDefault()
  }

  // Smaller marks lie on top, so a big one can't cover them.
  const rank = [...items].sort((a, b) => (b.area ? b.area.width * b.area.height : 0) - (a.area ? a.area.width * a.area.height : 0))
  const covered = (item: HiddenArea) => !review.looked.includes(item.id) && active?.id !== item.id
  const latest = looking ? looked.at(-1) : undefined

  const status = active?.mark && markStatus(active.mark, review)
  const now = active?.mark && currentMark(active.mark, review)
  const doubt = active?.mark && status !== "added" ? doubtOf(active.mark, hidden) : undefined
  const activeSeen = active?.hidden && review.looked.includes(active.hidden.id)
  const found = items.filter((item) => item.mark && markStatus(item.mark, review) !== "removed").length

  return (
    <section
      aria-labelledby={`${baseId}-title`}
      aria-busy={looking}
      data-slot="photo-check"
      data-open={open.length}
      className={cn("@container rounded-2xl border bg-card text-sm text-card-foreground shadow-xs", className)}
      {...props}
    >
      <header className="flex flex-wrap items-baseline gap-x-4 px-4.5 pt-3.5 pb-3 tabular-nums">
        <h3 id={`${baseId}-title`} className="min-w-0 flex-1 basis-56 text-base/6 font-semibold tracking-tight">
          {title}
        </h3>
        <p className="text-[0.8125rem]/5 text-muted-foreground">
          {looking ? (
            <span className="animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none">
              Looking at the photo
            </span>
          ) : (
            <>
              {count(found, "mark", "marks")}, {open.length > 0 ? <span className="font-medium text-attention">{open.length} to check</span> : "nothing left to check"}
            </>
          )}
        </p>
      </header>

      <div className="relative overflow-hidden border-y bg-muted" style={{ aspectRatio: `${width} / ${height}` }}>
        <div ref={viewer} className="absolute inset-0 overflow-auto overscroll-contain [scrollbar-width:none]">
          <div
            ref={surface}
            data-slot="photo-check-photo"
            role="group"
            aria-label="Photo with marks"
            className={cn("relative overflow-hidden select-none", draft && "cursor-crosshair touch-none")}
            style={{ width: percent(near ? zoomed : 1), aspectRatio: `${width} / ${height}` }}
            onPointerDown={grab}
            onPointerMove={pull}
            onPointerUp={drop}
            onPointerCancel={drop}
          >
            <div className="pointer-events-none absolute inset-0 *:block *:size-full" style={{ filter: bright ? `url(#${baseId}-light)` : undefined }}>
              {children}
            </div>

            <svg aria-hidden className={cn("pointer-events-none absolute inset-0 size-full transition-opacity motion-reduce:transition-none", bare && "opacity-0")}>
              <defs>
                {/* Lifts the shadows and leaves bright parts alone, which plain brightness does not. */}
                <filter id={`${baseId}-light`} colorInterpolationFilters="sRGB">
                  <feComponentTransfer>
                    <feFuncR type="gamma" exponent="0.42" />
                    <feFuncG type="gamma" exponent="0.42" />
                    <feFuncB type="gamma" exponent="0.42" />
                  </feComponentTransfer>
                </filter>
                <pattern id={`${baseId}-stripes`} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width="9" height="9" fill="#fff" fillOpacity="0.3" />
                  <rect width="3" height="9" fill="#101012" fillOpacity="0.5" />
                </pattern>
                <mask id={`${baseId}-looked`}>
                  <rect width="100%" height="100%" fill="#fff" />
                  {looked.filter(isOnPhoto).map((area, index) => (
                    <rect key={index} {...box(area)} fill="#000" className={cn(looking && "transition-opacity duration-500 motion-reduce:transition-none starting:opacity-0")} />
                  ))}
                  {hidden
                    .filter((item) => item.reason === "skipped" && !looking && !covered(item))
                    .map((item) => (
                      <rect key={item.id} {...box(item.area)} fill="#000" className="transition-opacity duration-300 motion-reduce:transition-none starting:opacity-0" />
                    ))}
                </mask>
              </defs>
              <rect width="100%" height="100%" fill={`url(#${baseId}-stripes)`} mask={`url(#${baseId}-looked)`} />
              {hidden
                .filter((item) => item.reason !== "skipped" && covered(item))
                .map((item) => (
                  <rect key={item.id} {...box(item.area)} fill={`url(#${baseId}-stripes)`} className="transition-opacity duration-500 motion-reduce:transition-none starting:opacity-0" />
                ))}
            </svg>

            {latest && isOnPhoto(latest) && (
              <span
                aria-hidden
                data-slot="photo-check-looking"
                className="pointer-events-none absolute rounded-md shadow-[0_0_0_1px_rgb(0_0_0/0.5),inset_0_0_0_1px_rgb(0_0_0/0.3)] outline-2 -outline-offset-2 outline-white transition-[left,top,width,height] duration-500 ease-spring motion-reduce:transition-none"
                style={place(latest)}
              />
            )}

            <div inert={drafting || bare} className={cn("transition-opacity motion-reduce:transition-none", bare ? "opacity-0" : drafting && "opacity-35")}>
              {items.map((item) => {
                if (!isOnPhoto(item.area) || item.id === draft?.mark?.id) return null
                const isActive = item === active
                const isOpen = open.includes(item.id)
                const state = item.mark && markStatus(item.mark, review)
                const removed = state === "removed"
                const name = item.mark ? currentMark(item.mark, review).label : reasons[item.hidden.reason].short
                const Icon = item.hidden && reasons[item.hidden.reason].icon
                const doubtful = isOpen && item.mark && doubtOf(item.mark, hidden)
                return (
                  <button
                    key={item.id}
                    ref={(element) => void (buttons.current[item.id] = element)}
                    type="button"
                    aria-pressed={isActive}
                    aria-label={
                      item.mark
                        ? `${name}, ${{ unchecked: "not checked", confirmed: "confirmed by you", corrected: "corrected by you", removed: "removed by you", added: "added by you" }[state!]}`
                        : `${name}${isOpen ? "" : ", you looked here"}`
                    }
                    data-status={state ?? (isOpen ? "hidden" : "looked")}
                    onClick={() => pick(item.id)}
                    style={{ ...place(item.area), zIndex: isActive ? 60 : item.mark ? 20 + Math.min(30, rank.indexOf(item)) : 10 }}
                    className={cn(
                      "group absolute rounded-md outline-2 transition-[outline-color,box-shadow,opacity] duration-200 motion-reduce:animate-none motion-reduce:transition-none",
                      // Small marks stay easy to hit with a finger.
                      item.mark && "animate-agent-in after:absolute after:-inset-2",
                      item.mark
                        ? isOpen
                          ? "shadow-[0_0_0_3px_rgb(255_255_255/0.75)] outline-attention"
                          : "shadow-[0_0_0_3px_rgb(0_0_0/0.45)] outline-white"
                        : cn("-outline-offset-2", isOpen ? "outline-attention" : "outline-white/70"),
                      (doubtful || item.hidden || removed) && "outline-dashed",
                      removed && !isActive && "opacity-55",
                      isActive && item.mark && "shadow-[0_0_0_3px_rgb(255_255_255/0.9),0_0_0_200rem_rgb(0_0_0/0.16)]",
                      "focus-visible:outline-4"
                    )}
                  >
                    {item.mark ? (
                      <Tag
                        area={item.area}
                        always={isActive}
                        className={isOpen ? tagOpen : cn(tagDone, removed && "line-through")}
                        icon={
                          isOpen ? (
                            <span className="min-w-2.5 text-center tabular-nums">{items.indexOf(item) + 1}</span>
                          ) : removed ? (
                            <X aria-hidden />
                          ) : state === "confirmed" ? (
                            <Check aria-hidden />
                          ) : (
                            <Pencil aria-hidden />
                          )
                        }
                      >
                        {name}
                      </Tag>
                    ) : (
                      !looking &&
                      Icon && (
                        <span className={cn(tag, "absolute top-1.5", item.hidden.area.x + item.hidden.area.width / 2 > 0.6 ? "right-1.5" : "left-1.5", isOpen ? tagOpen : tagDone)}>
                          {isOpen ? <Icon aria-hidden /> : <Eye aria-hidden />}
                          <span className={cn("truncate py-1", !isActive && "@max-xl:sr-only")}>{isOpen ? name : "You looked"}</span>
                        </span>
                      )
                    )}
                  </button>
                )
              })}
            </div>

            {draft && (
              <div
                data-slot="photo-check-box"
                // Arrow keys have to reach the box, also with a screen reader on.
                role="application"
                tabIndex={0}
                aria-label="Place of the mark"
                aria-describedby={`${baseId}-hint`}
                onKeyDown={(event) => (event.key === "Escape" ? cancel() : nudge(event))}
                onKeyUp={(event) => event.key.startsWith("Arrow") && setMessage(spoken(draft.area))}
                className={cn(
                  "absolute z-70 rounded-md shadow-[0_0_0_3px_rgb(0_0_0/0.45),0_0_0_200rem_rgb(0_0_0/0.18)] outline-2 outline-white focus-visible:outline-3",
                  draft.placed ? "cursor-move" : "outline-dashed"
                )}
                style={place(draft.area)}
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
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-0.5 px-3 py-1.5">
        <button type="button" aria-label="Previous" disabled={drafting || position <= 0} onClick={() => pick(items[position - 1]?.id)} className={control}>
          <ChevronLeft aria-hidden />
        </button>
        <button type="button" aria-label="Next" disabled={drafting || looking || position >= items.length - 1} onClick={() => pick(items[position + 1]?.id)} className={control}>
          <ChevronRight aria-hidden />
        </button>
        <span className="mr-auto px-1 text-[0.8125rem] whitespace-nowrap text-muted-foreground tabular-nums">
          {position >= 0 && (
            <>
              <span className="font-medium text-foreground">{position + 1}</span> / {items.length}
            </>
          )}
        </span>
        <button type="button" aria-label="Hide the marks" title="Hide the marks" aria-pressed={bare} disabled={drafting} onClick={() => setBare(!bare)} className={control}>
          {bare ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        </button>
        <button type="button" aria-label="Brighten dark parts" title="Brighten dark parts" aria-pressed={bright} onClick={() => setBright(!bright)} className={control}>
          <Sun aria-hidden />
        </button>
        <button type="button" aria-label="Zoom in" title="Zoom in" aria-pressed={near} onClick={() => setNear(!near)} className={control}>
          {near ? <ZoomOut aria-hidden /> : <ZoomIn aria-hidden />}
        </button>
        {!locked && (
          <button ref={addButton} type="button" aria-label="Add a mark" disabled={drafting || looking} onClick={() => startAdding()} className={cn(outlined, "ml-1.5")}>
            <Plus aria-hidden />
            <span className="@max-xs:hidden">
              Add<span className="@max-md:hidden"> a mark</span>
            </span>
          </button>
        )}
      </div>

      <div ref={panel} tabIndex={-1} role="group" aria-label="Selected mark" className="min-h-29 border-t px-4.5 py-3.5 text-[0.8125rem]/5 outline-none">
        {draft ? (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              finish()
            }}
            onKeyDown={(event) => {
              if (event.key !== "Escape" || event.nativeEvent.isComposing) return
              event.stopPropagation()
              cancel()
            }}
          >
            <label htmlFor={`${baseId}-label`} className="text-sm/5 font-medium">
              {draft.mark ? "What is it really?" : "What did the agent miss?"}
            </label>
            <p id={`${baseId}-hint`} className="text-muted-foreground">
              {/* The usual reason why Add can't be pressed yet. */}
              <span className={cn(!draft.placed && draft.label.trim() && "text-attention")}>
                {draft.mark ? "Drag the box if it is in the wrong place." : "Draw around it on the photo, or press on it."}
              </span>
              <span className="pointer-coarse:sr-only"> With the box selected, arrow keys move it, Shift and arrow keys resize it, and Enter goes on.</span>
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <input
                ref={input}
                id={`${baseId}-label`}
                autoComplete="off"
                placeholder="Such as a torn corner"
                value={draft.label}
                onChange={(event) => setDraft({ ...draft, label: event.target.value })}
                // Below 16px, phones zoom in on a text field.
                className="h-9 min-w-44 flex-1 rounded-lg border bg-background px-2.5 text-base text-foreground outline-none placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring md:text-sm"
              />
              <button type="submit" disabled={!draft.placed || !draft.label.trim()} className={primary}>
                {draft.mark ? "Save" : "Add"}
              </button>
              <button type="button" onClick={cancel} className={cn(button, "hover:bg-muted")}>
                Cancel
              </button>
            </div>
            {suggestions.length > 0 && (
              <div role="group" aria-label="Common names" className="mt-2 flex flex-wrap gap-1.5">
                {suggestions.map((name) => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={draft.label === name}
                    onClick={() => setDraft({ ...draft, label: name })}
                    className={cn(
                      "h-8 rounded-lg border px-2.5 text-[0.8125rem] transition-colors hover:bg-muted aria-pressed:border-foreground/50 aria-pressed:bg-muted motion-reduce:transition-none",
                      focus
                    )}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
          </form>
        ) : looking ? (
          <p className="text-muted-foreground">
            {count(marks.length, "mark", "marks")} so far. The striped part is still to come.
          </p>
        ) : !active ? (
          <p className="text-muted-foreground">The agent looked at the whole photo and marked nothing.</p>
        ) : (
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div className="min-w-0 flex-1 basis-72 text-pretty">
              {active.mark && now && status ? (
                <>
                  <p className="text-sm/5 font-medium break-words">
                    <span className={cn(status === "removed" && "text-muted-foreground line-through")}>{now.label}</span>
                    {status === "unchecked" && <span className="ml-2 text-[0.8125rem] font-normal text-attention">Not checked</span>}
                  </p>
                  {now.detail && <p className="text-muted-foreground">{now.detail}</p>}
                  {status === "unchecked" && doubt && (
                    <p className="mt-1 flex gap-1.5 text-foreground [&>svg]:text-attention">
                      <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75]" />
                      {doubt}
                    </p>
                  )}
                  {status !== "unchecked" && (
                    <p className="mt-1 flex gap-1.5 text-muted-foreground">
                      {status !== "removed" && <Check aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75] text-success" />}
                      {status === "confirmed"
                        ? "You confirmed this."
                        : status === "removed"
                          ? "You removed this."
                          : status === "added"
                            ? "You added this. The agent missed it."
                            : now.label !== active.mark.label
                              ? `You corrected this. The agent called it “${active.mark.label}”.`
                              : "You moved this mark."}
                    </p>
                  )}
                </>
              ) : active.hidden ? (
                <>
                  <p className="text-sm/5 font-medium">{reasons[active.hidden.reason].long}</p>
                  <p className="text-muted-foreground">
                    {active.hidden.detail ?? (active.hidden.reason === "skipped" ? "Nothing is known about this part." : "Something could be here that has no mark.")}
                  </p>
                  {activeSeen && (
                    <p className="mt-1 flex gap-1.5 text-muted-foreground">
                      <Check aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75] text-success" />
                      You looked at this part.
                    </p>
                  )}
                </>
              ) : null}
            </div>
            {canChange && (
              <div className="flex flex-wrap gap-2">
                {active.mark && status === "unchecked" && (
                  <>
                    <button type="button" onClick={() => decide(active.mark, { verdict: "confirmed" }, "confirmed")} className={primary}>
                      <Check aria-hidden />
                      Confirm
                    </button>
                    <button type="button" onClick={() => startCorrecting(active.mark)} className={outlined}>
                      Correct
                    </button>
                    <button type="button" onClick={() => decide(active.mark, { verdict: "removed" }, "removed")} className={outlined}>
                      Remove
                    </button>
                  </>
                )}
                {active.mark && status !== "unchecked" && (
                  <>
                    {status !== "removed" && (
                      <button type="button" onClick={() => startCorrecting(active.mark)} className={outlined}>
                        Correct
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => (status === "added" ? removeAdded(active.mark) : decide(active.mark, undefined, "is open again"))}
                      className={outlined}
                    >
                      {status === "added" ? "Remove" : "Undo"}
                    </button>
                  </>
                )}
                {active.hidden &&
                  (activeSeen ? (
                    <button type="button" onClick={() => look(active.hidden, false)} className={outlined}>
                      Undo
                    </button>
                  ) : (
                    <>
                      {active.hidden.reason === "dark" && !bright && (
                        <button
                          type="button"
                          onClick={() => {
                            setBright(true)
                            panel.current?.focus({ preventScroll: true })
                            setMessage("Dark parts are brighter now.")
                          }}
                          className={primary}
                        >
                          <Sun aria-hidden />
                          Brighten
                        </button>
                      )}
                      <button type="button" onClick={() => look(active.hidden, true)} className={active.hidden.reason === "dark" && !bright ? outlined : primary}>
                        <Eye aria-hidden />
                        Nothing here
                      </button>
                      <button type="button" onClick={() => startAdding(active.hidden)} className={outlined}>
                        Mark something
                      </button>
                    </>
                  ))}
              </div>
            )}
          </div>
        )}
      </div>

      {!looking && (
        <p className="flex items-center gap-2 border-t px-4.5 py-2.5 text-xs/4.5 text-muted-foreground tabular-nums">
          <ScanEye aria-hidden className="size-4 shrink-0 stroke-[1.75]" />
          {/* Rounded down, so it never says 100% while a part is missing. */}
          {hidden.length === 0 ? "The agent looked at the whole photo." : `The agent could make out ${Math.floor(seen * 100)}% of the photo. ${
                hidden.every((item) => review.looked.includes(item.id)) ? "You looked at the rest." : "In the striped parts it can’t tell if there is anything."
              }`}
        </p>
      )}
      <div role="status" className="sr-only">
        {message}
      </div>
    </section>
  )
}
