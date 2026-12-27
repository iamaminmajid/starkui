"use client"

import * as React from "react"
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, ChevronRight, GripVertical, Paperclip, RotateCcw, TriangleAlert, X } from "lucide-react"

import {
  attachmentStatus,
  checkFiles,
  countOf,
  countParts,
  describeParts,
  describeRules,
  fileEnding,
  formatSize,
  isAllowed,
  needsAttention,
  readCoverage,
  type Attachment,
  type AttachmentStatus,
  type FileRules,
  type RefusedFile,
} from "@/registry/default/lib/file-attachments"
import { cn } from "@/lib/utils"

export type FileAttachmentsProps = Omit<React.ComponentProps<"div">, "onProgress"> & {
  /** Every file as it is now. Your app uploads them and reports what it knows. */
  files: Attachment[]
  /** Called with new files that passed the rules. Add them to `files`, then start the upload. */
  onAdd: (files: File[]) => void
  /** Remove it from `files`, stop its upload and delete it from your server. */
  onRemove: (id: string) => void
  /** Shows "Try again" when the upload or the reading failed. */
  onRetry?: (id: string, step: "upload" | "reading") => void
  /** Called with all ids in the new order. Leave it out if the order means nothing to the AI. */
  onOrderChange?: (ids: string[]) => void
  /** What people may add. Checked before anything is sent. */
  rules?: FileRules
  /** Stops changes. Turn it on once the message is sent. */
  locked?: boolean
}

type Refused = RefusedFile & { key: number }

type Shared = Pick<FileAttachmentsProps, "files" | "onRetry" | "onOrderChange"> & {
  rules: FileRules
  locked: boolean
  /** How many files a person holds over it. 0 when the browser doesn't tell, null when there are none. */
  dragged: number | null
  refused: Refused[]
  onRemove: (id: string) => void
  dismiss: (keys: number[]) => void
  addAnyway: (refused: Refused) => void
  choose: () => void
  registerArea: () => () => void
}

const SharedContext = React.createContext<Shared | null>(null)

function useShared(part: string): Shared {
  const shared = React.useContext(SharedContext)
  if (!shared) throw new Error(`<${part}> has to be inside <FileAttachments>.`)
  return shared
}

const small =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color] active:scale-97 aria-disabled:pointer-events-none aria-disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none pointer-coarse:h-10 [&_svg]:size-3.5 [&_svg]:stroke-[1.75]"

const iconButton =
  "relative grid size-7 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors before:absolute before:-inset-1 hover:bg-foreground/6 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:before:-inset-2 [&_svg]:size-4 [&_svg]:stroke-[1.75]"

const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none motion-reduce:bg-none motion-reduce:text-muted-foreground"

const isCalm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** Known share of the upload, from 0 to 1. Undefined when nobody measured it. */
function sentShare({ upload, size }: Attachment): number | undefined {
  if (upload.state === "done") return 1
  if (upload.state !== "uploading" || upload.sent === undefined || !size) return undefined
  return Math.min(1, Math.max(0, upload.sent / size))
}

function uploadLabel(file: Attachment): string {
  const share = sentShare(file)
  switch (file.upload.state) {
    case "waiting":
      return "Waiting to upload"
    case "failed":
      return "Not uploaded"
    case "done":
      return "Uploaded"
    case "uploading":
      // Everything is sent, but the server hasn't confirmed it.
      return share === undefined ? "Uploading" : share === 1 ? "Finishing the upload" : `Uploading, ${Math.floor(share * 100)}%`
  }
}

/** Undefined while there is nothing to say about reading. */
function readingLabel(file: Attachment): string | undefined {
  if (!file.reading) return undefined
  const { readCount, total, unit } = readCoverage(file.reading)
  switch (attachmentStatus(file)) {
    case "unread":
      return "Waiting to be read"
    case "reading":
      return total ? `Reading, ${readCount} of ${countOf(total, unit)}` : readCount > 0 ? `Reading, ${countOf(readCount, unit)} so far` : "Reading"
    case "reading-failed":
      return "Could not be read"
    case "read":
      return total && total > 1 ? `Read, all ${countOf(total, unit)}` : "Read"
    case "partly":
      return total && readCount < total ? `Read ${readCount.toLocaleString("en")} of ${countOf(total, unit)}` : "Partly read"
    case "nothing":
      return "Nothing could be read"
    case "unclear":
      return readCount > 0 ? `Read ${countOf(readCount, unit)}, length unknown` : "Not known how much was read"
    default:
      return undefined
  }
}

const shortLabel = (file: Attachment) => (file.upload.state === "done" && readingLabel(file)) || uploadLabel(file)

type Gap = { where?: string; reason?: string }

/** What was not read, with places that share a reason in one line. */
function gapsOf(file: Attachment): Gap[] {
  if (!file.reading) return []
  const { gaps, notes, unit } = readCoverage(file.reading)
  const reasons = [...new Set(gaps.map((gap) => gap.reason))]
  return [
    ...reasons.map((reason) => ({ where: capital(describeParts(gaps.filter((gap) => gap.reason === reason), unit)), reason })),
    ...notes.map((reason) => ({ reason })),
  ]
}

/** What went wrong, in one or two sentences. Undefined when nothing did. */
function problemOf(file: Attachment): string | undefined {
  const status = attachmentStatus(file)
  if (status === "upload-failed") return (file.upload as { reason?: string }).reason ?? "The upload stopped. The AI doesn’t have this file."
  if (status === "reading-failed") return (file.reading as { reason?: string }).reason ?? "Something went wrong while it was being read."
  if (status === "unclear") return "Nobody reported how much of it the AI read."
  if (status !== "partly" && status !== "nothing") return undefined
  const { gaps, unit } = readCoverage(file.reading!)
  const reasons = gapsOf(file).flatMap(({ reason }) => reason ?? [])
  const lead =
    status === "partly" && gaps.length > 0
      ? `${capital(describeParts(gaps, unit))} ${countParts(gaps) === 1 ? "was" : "were"} not read.`
      : reasons.length === 0 && "The AI found nothing in it that it can read."
  // Several reasons need their own places, and those are in the details.
  return [lead, ...(reasons.length < 2 || !lead ? reasons : [])].filter(Boolean).join(" ")
}

/** Shows chosen pictures. The browser keeps the address until it is given back. */
function usePicture({ file, preview }: Attachment): React.ReactNode {
  const [url, setUrl] = React.useState<string | null>(null)
  const picture = !preview && file && isAllowed(file, { pictures: "image/*" }) ? file : undefined
  React.useEffect(() => {
    if (!picture || !URL.createObjectURL) return
    const made = URL.createObjectURL(picture)
    setUrl(made)
    return () => {
      setUrl(null)
      URL.revokeObjectURL(made)
    }
  }, [picture])
  // Some browsers can't show every kind of picture, such as HEIC.
  return preview ?? (url && <img src={url} alt="" draggable={false} onError={() => setUrl(null)} />)
}

/** A small sheet. Its color comes in with the upload, and light passes over it while it is being read. */
function Sheet({ file, className }: { file: Attachment; className?: string }) {
  const picture = usePicture(file)
  const status = attachmentStatus(file)
  const share = sentShare(file) ?? 0
  const content = (
    <span className="absolute inset-0 grid place-items-center overflow-hidden rounded-[inherit]">
      {picture ? (
        <span className="absolute inset-0 bg-white *:block *:size-full *:object-cover">{picture}</span>
      ) : (
        <span className="text-[0.5625rem]/3 font-semibold text-muted-foreground">{fileEnding(file.name) || "File"}</span>
      )}
    </span>
  )
  return (
    <span aria-hidden inert className={cn("pointer-events-none relative block shrink-0 rounded-[5px] border bg-card shadow-xs", className)}>
      {status !== "read" && share < 1 && <span className="absolute inset-0 opacity-35 grayscale">{content}</span>}
      {/* The part that is known to be sent. Without a known share the sheet stays pale. */}
      <span className="absolute inset-0 transition-[clip-path] duration-300 ease-out motion-reduce:transition-none" style={{ clipPath: `inset(${(1 - share) * 100}% -1px -1px)` }}>
        {content}
      </span>
      {status === "reading" && (
        <span className="absolute inset-0 animate-agent-shine rounded-[inherit] bg-[linear-gradient(100deg,transparent_38%,rgb(0_0_0/0.28)_50%,transparent_62%)] bg-[length:250%_100%] motion-reduce:hidden dark:mix-blend-hard-light" />
      )}
    </span>
  )
}

const track = "relative block h-[3px] overflow-hidden rounded-full bg-foreground/10"

function UploadTrack({ file, className }: { file: Attachment; className?: string }) {
  const share = sentShare(file)
  const failed = file.upload.state === "failed"
  const running = file.upload.state === "uploading"
  return (
    <span
      {...(running && {
        role: "progressbar",
        "aria-label": `Uploading ${file.name}`,
        "aria-valuemin": 0,
        "aria-valuemax": 100,
        "aria-valuenow": share === undefined ? undefined : Math.floor(share * 100),
      })}
      className={cn(track, failed && "bg-attention/35", className)}
    >
      <span
        className="absolute inset-y-0 left-0 rounded-full bg-foreground/55 transition-[width] duration-300 ease-out motion-reduce:transition-none"
        style={{ width: `${(share ?? 0) * 100}%` }}
      />
    </span>
  )
}

/** The file from its first to its last page, drawn to scale. Orange parts were not read. */
function ReadingTrack({ file, className }: { file: Attachment; className?: string }) {
  const status = attachmentStatus(file)
  const { read, gaps, total } = readCoverage(file.reading ?? { state: "waiting" })
  const place = ({ from, to }: { from: number; to: number }) => ({ left: `${((from - 1) / total!) * 100}%`, width: `${((to - from + 1) / total!) * 100}%` })
  return (
    <span aria-hidden data-slot="reading-track" className={cn(track, needsAttention(status) && status !== "upload-failed" && (status !== "partly" || !total) && "bg-attention/35", className)}>
      {total && status !== "nothing" ? (
        <>
          {read.map((part) => (
            <span key={part.from} className="absolute inset-y-0 min-w-px bg-foreground/55 transition-[width] duration-300 ease-out motion-reduce:transition-none" style={place(part)} />
          ))}
          {status === "partly" && gaps.map((part) => <span key={part.from} className="absolute inset-y-0 min-w-[3px] bg-attention" style={place(part)} />)}
        </>
      ) : (
        status === "read" && <span className="absolute inset-0 bg-foreground/55" />
      )}
    </span>
  )
}

const working: AttachmentStatus[] = ["uploading", "reading"]

function StatusText({ children, active, alert }: { children: React.ReactNode; active: boolean; alert: boolean }) {
  return <span className={cn("block truncate", active ? shine : alert ? "font-medium text-attention" : "text-muted-foreground")}>{children}</span>
}

function Retry({ file, className }: { file: Attachment; className?: string }) {
  const { onRetry, locked } = useShared("Retry")
  const status = attachmentStatus(file)
  const step = status === "upload-failed" ? "upload" : status === "reading-failed" ? "reading" : null
  if (!step || !onRetry || locked) return null
  return (
    <button type="button" aria-label={`Try again: ${file.name}`} onClick={() => onRetry(file.id, step)} className={cn(small, "border bg-card hover:bg-muted", className)}>
      <RotateCcw aria-hidden />
      Try again
    </button>
  )
}

type MoveProps = { file: Attachment; order: Order; sideways?: boolean }

/** The way to reorder without dragging. */
function MoveButtons({ file, order, sideways = false }: MoveProps) {
  if (!order.enabled) return null
  const index = order.files.indexOf(file)
  const [Before, After] = sideways ? [ArrowLeft, ArrowRight] : [ArrowUp, ArrowDown]
  return (
    <>
      <button type="button" data-move="-1" aria-disabled={index === 0} onClick={() => order.move(file.id, -1, "button")} className={cn(small, "hover:bg-foreground/6")}>
        <Before aria-hidden />
        Earlier
      </button>
      <button
        type="button"
        data-move="1"
        aria-disabled={index === order.files.length - 1}
        onClick={() => order.move(file.id, 1, "button")}
        className={cn(small, "hover:bg-foreground/6")}
      >
        <After aria-hidden />
        Later
      </button>
    </>
  )
}

/** The preview, and upload and reading each in full. */
function Details({ file, children }: { file: Attachment; children?: React.ReactNode }) {
  const picture = usePicture(file)
  const status = attachmentStatus(file)
  const reading = file.reading && readCoverage(file.reading)
  const gaps = status === "partly" || status === "nothing" ? gapsOf(file) : []
  const reason = status === "upload-failed" || status === "reading-failed" || status === "unclear" ? problemOf(file) : undefined
  const done = file.upload.state === "done"
  const readWords =
    reading && reading.readCount > 0
      ? reading.readCount === reading.total
        ? `All ${countOf(reading.total, reading.unit)}`
        : reading.total
          ? `${reading.readCount.toLocaleString("en")} of ${reading.total.toLocaleString("en")}: ${describeParts(reading.read, reading.unit)}`
          : capital(describeParts(reading.read, reading.unit))
      : status === "read"
        ? "All of it"
        : status === "nothing"
          ? "Nothing"
          : readingLabel(file)

  return (
    <div className="flex flex-wrap gap-x-5 gap-y-3 text-[0.8125rem]/5">
      {picture && (
        <div
          role="group"
          aria-label={`Preview of ${file.name}`}
          onDragStart={(event) => event.preventDefault()}
          className="w-36 shrink-0 self-start overflow-hidden rounded-md border bg-white shadow-xs *:block *:h-auto *:w-full"
        >
          {picture}
        </div>
      )}
      <div className="flex min-w-48 flex-1 flex-col gap-3">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 [&_dt]:text-muted-foreground">
          <dt>File</dt>
          <dd className="wrap-anywhere">{file.name}</dd>
          <dt>Upload</dt>
          <dd>
            {uploadLabel(file)}
            {file.size !== undefined && `, ${formatSize(file.size)}`}
          </dd>
          {done && readWords && (
            <>
              <dt>Read by the AI</dt>
              <dd>{readWords}</dd>
            </>
          )}
          {gaps.length > 0 && (
            <>
              <dt className="text-attention!">Not read</dt>
              <dd className="space-y-1.5">
                {gaps.map(({ where, reason }, index) => (
                  <div key={index}>
                    {where && <div className="font-medium">{where}</div>}
                    {reason && <div className={cn(where && "text-muted-foreground")}>{reason}</div>}
                  </div>
                ))}
              </dd>
            </>
          )}
          {reason && (
            <>
              <dt className="text-attention!">Problem</dt>
              <dd>{reason}</dd>
            </>
          )}
        </dl>
        {children && <div className="-ml-2.5 flex flex-wrap items-center gap-1 empty:hidden">{children}</div>}
      </div>
    </div>
  )
}

function RefusedFiles({ className }: { className?: string }) {
  const { refused, dismiss, addAnyway } = useShared("RefusedFiles")
  const [all, setAll] = React.useState(false)
  if (refused.length === 0) return null
  const shown = all || refused.length <= 4 ? refused : refused.slice(0, 3)
  return (
    <div role="group" aria-label="Not added" data-slot="refused-files" className={cn("animate-agent-in rounded-xl bg-attention-soft px-3 py-2 text-[0.8125rem]/5 motion-reduce:animate-none", className)}>
      <div className="flex items-center gap-2">
        <TriangleAlert aria-hidden className="size-4 shrink-0 stroke-[1.75] text-attention" />
        <span className="mr-auto font-medium text-attention">{refused.length === 1 ? "Not added" : `${refused.length} files not added`}</span>
        <button type="button" aria-label="Dismiss" onClick={() => dismiss(refused.map((entry) => entry.key))} className={cn(iconButton, "-mr-1")}>
          <X aria-hidden />
        </button>
      </div>
      <ul className="space-y-1.5 pr-2 pb-1 pl-6">
        {shown.map((entry) => (
          <li key={entry.key}>
            <span className="font-medium wrap-anywhere">{entry.name}</span> <span className="text-foreground/75">{entry.reason}</span>
            {entry.file && (
              <button
                type="button"
                onClick={() => addAnyway(entry)}
                className="ml-1.5 rounded-sm font-medium underline decoration-foreground/40 underline-offset-3 hover:decoration-current focus-visible:outline-2 focus-visible:outline-ring"
              >
                Add it anyway
              </button>
            )}
          </li>
        ))}
      </ul>
      {shown.length < refused.length && (
        <button type="button" onClick={() => setAll(true)} className={cn(small, "ml-3.5 hover:bg-foreground/6")}>
          Show {refused.length - shown.length} more
        </button>
      )}
    </div>
  )
}

type Order = {
  enabled: boolean
  files: Attachment[]
  draggedId: string | null
  list: React.RefObject<HTMLUListElement | null>
  move: (id: string, by: number, focus: "grip" | "button") => void
  start: (event: React.PointerEvent, id: string) => void
  /** True once after a drag, because the browser still sends a click. */
  wasDragged: () => boolean
}

/** Dragging and moving, for a list or a row. The order is only reported when the person lets go. */
function useOrder(sideways: boolean, say: (text: string) => void): Order {
  const { files, onOrderChange, locked } = useShared("AttachmentList")
  const list = React.useRef<HTMLUListElement>(null)
  const places = React.useRef(new Map<string, { x: number; y: number }>())
  const refocus = React.useRef<{ id: string; selector: string } | null>(null)
  const dragged = React.useRef(false)
  const stop = React.useRef<(() => void) | null>(null)
  const [drag, setDrag] = React.useState<{ id: string; ids: string[] } | null>(null)

  const enabled = !!onOrderChange && !locked && files.length > 1
  const byId = new Map(files.map((file) => [file.id, file]))
  // Files can come and go during a drag.
  const shown = drag ? [...drag.ids.flatMap((id) => byId.get(id) ?? []), ...files.filter((file) => !drag.ids.includes(file.id))] : files
  const ids = shown.map((file) => file.id)
  const key = ids.join("\n")

  const latest = React.useRef({ ids, onOrderChange, files })
  React.useLayoutEffect(() => {
    latest.current = { ids, onOrderChange, files }
  })
  React.useEffect(() => () => stop.current?.(), [])

  const items = () => [...(list.current?.children ?? [])] as HTMLElement[]
  const itemOf = (id: string) => items().find((item) => item.dataset.id === id)

  // Slides everything to its new place, and gives back the focus that moving an element takes away.
  React.useLayoutEffect(() => {
    const before = places.current
    places.current = new Map(items().map((item) => [item.dataset.id!, { x: item.offsetLeft, y: item.offsetTop }]))
    for (const item of items()) {
      const old = before.get(item.dataset.id!)
      const now = places.current.get(item.dataset.id!)!
      if (!old || isCalm() || !item.animate || (old.x === now.x && old.y === now.y)) continue
      item.animate([{ transform: `translate(${old.x - now.x}px, ${old.y - now.y}px)` }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" })
    }
    const target = refocus.current
    refocus.current = null
    if (!target) return
    // The buttons of a row are in a panel below it, outside the list.
    const place = itemOf(target.id)?.querySelector<HTMLElement>(target.selector) ?? list.current?.parentElement?.querySelector<HTMLElement>(target.selector)
    place?.focus({ preventScroll: true })
    itemOf(target.id)?.scrollIntoView?.({ block: "nearest", inline: "nearest" })
  }, [key])

  const placed = (id: string, next: string[]) => say(`${byId.get(id)?.name ?? "File"} is now ${next.indexOf(id) + 1} of ${next.length}.`)

  const move: Order["move"] = (id, by, focus) => {
    const from = ids.indexOf(id)
    const to = from + by
    if (!enabled || from < 0 || to < 0 || to >= ids.length) return
    const next = ids.filter((entry) => entry !== id)
    next.splice(to, 0, id)
    refocus.current = { id, selector: focus === "grip" ? "[data-grip]" : `[data-move="${by}"]` }
    onOrderChange!(next)
    placed(id, next)
  }

  const start: Order["start"] = (event, id) => {
    if (!enabled || event.button !== 0 || stop.current) return
    dragged.current = false
    const origin = { x: event.clientX, y: event.clientY }
    const pointer = event.pointerId
    let active = false

    const follow = (event: PointerEvent) => {
      if (event.pointerId !== pointer || !list.current) return
      if (!active && Math.hypot(event.clientX - origin.x, event.clientY - origin.y) < 5) return
      active = true
      event.preventDefault()
      const box = list.current.getBoundingClientRect()
      const x = event.clientX - box.left + list.current.scrollLeft
      const y = event.clientY - box.top + list.current.scrollTop
      // Places on the page, not on the screen, so a running slide doesn't count.
      const others = items().filter((item) => item.dataset.id !== id)
      const isBefore = ({ offsetLeft: left, offsetTop: top, offsetWidth: width, offsetHeight: height }: HTMLElement) =>
        // Cards can wrap into several lines.
        sideways ? top + height < y || (top <= y && left + width / 2 < x) : top + height / 2 < y
      const index = others.filter(isBefore).length
      const next = others.map((item) => item.dataset.id!)
      next.splice(index, 0, id)
      setDrag((now) => (now && now.ids.join("\n") === next.join("\n") ? now : { id, ids: next }))
    }
    const finish = (keep: boolean) => {
      stop.current?.()
      if (!active) return
      dragged.current = true
      setTimeout(() => (dragged.current = false))
      const { ids: next, onOrderChange: report, files: now } = latest.current
      setDrag(null)
      if (!keep || next.join("\n") === now.map((file) => file.id).join("\n")) return
      report?.(next)
      placed(id, next)
    }
    const up = (event: PointerEvent) => event.pointerId === pointer && finish(true)
    const cancel = (event: PointerEvent) => event.pointerId === pointer && finish(false)
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !active) return
      event.preventDefault()
      event.stopPropagation()
      finish(false)
    }
    // On the window, because moving an element in the page ends its hold on the pointer.
    window.addEventListener("pointermove", follow)
    window.addEventListener("pointerup", up)
    window.addEventListener("pointercancel", cancel)
    window.addEventListener("keydown", escape, true)
    stop.current = () => {
      window.removeEventListener("pointermove", follow)
      window.removeEventListener("pointerup", up)
      window.removeEventListener("pointercancel", cancel)
      window.removeEventListener("keydown", escape, true)
      stop.current = null
    }
  }

  return { enabled, files: shown, draggedId: drag?.id ?? null, list, move, start, wasDragged: () => dragged.current }
}

/** Speaks to screen readers. The same words twice in a row are said twice. */
function useSay() {
  const [said, setSaid] = React.useState({ text: "", count: 0 })
  const say = React.useCallback((text: string) => setSaid(({ count }) => ({ text, count: count + 1 })), [])
  const status = (
    <span role="status" className="sr-only">
      <span key={said.count}>{said.text}</span>
    </span>
  )
  return { say, status }
}

export type FileDropAreaProps = Omit<React.ComponentProps<"button">, "children" | "type">

/** A large place to drop files. Gets smaller once there are files. Pasting then works anywhere on the page. */
export function FileDropArea({ className, onClick, ...props }: FileDropAreaProps) {
  const { files, rules, locked, dragged, choose, registerArea } = useShared("FileDropArea")
  React.useEffect(registerArea, [registerArea])
  if (locked) return null
  const over = dragged !== null
  const slim = files.length > 0
  const limits = describeRules(rules)

  return (
    <button
      type="button"
      data-attach
      data-slot="file-drop-area"
      data-over={over || undefined}
      onClick={(event) => {
        onClick?.(event)
        if (!event.defaultPrevented) choose()
      }}
      className={cn(
        "group flex w-full items-center rounded-2xl border bg-muted text-sm inset-shadow-2xs transition-[background-color,border-color,box-shadow] duration-200 hover:border-foreground/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none",
        slim ? "gap-3.5 px-4 py-3 text-left" : "flex-col justify-center gap-5 px-6 py-10 text-center",
        over && "border-foreground/60 bg-card shadow-lift",
        className
      )}
      {...props}
    >
      <span aria-hidden className={cn("relative block shrink-0", slim ? "h-9 w-10" : "h-18 w-28")}>
        {[-1, 1, 0].map((side) => (
          <span
            key={side}
            style={{ "--side": side } as React.CSSProperties}
            className={cn(
              "absolute left-1/2 grid content-start rounded-[5px] border bg-card shadow-xs transition-transform duration-350 ease-spring motion-reduce:transition-none",
              "translate-x-[calc(-50%+var(--side)*var(--spread))] translate-y-[calc(var(--side)*var(--side)*var(--drop)-var(--lift,0px))] rotate-[calc(var(--side)*var(--turn))]",
              slim
                ? "h-8 w-6 gap-0.5 p-1 [--drop:2px] [--spread:6px] [--turn:8deg]"
                : "h-16 w-12 gap-1.5 p-2 pt-2.5 [--drop:5px] [--spread:20px] [--turn:9deg] group-hover:[--spread:25px]",
              over && (slim ? "[--lift:3px] [--spread:9px]" : "[--lift:7px] [--spread:33px] [--turn:14deg] group-hover:[--spread:33px]")
            )}
          >
            <span className="h-[2px] w-2/3 rounded-full bg-foreground/25" />
            <span className="h-[2px] rounded-full bg-foreground/12" />
            <span className="h-[2px] rounded-full bg-foreground/12" />
            {!slim && <span className="h-[2px] w-4/5 rounded-full bg-foreground/12" />}
          </span>
        ))}
      </span>
      <span className="min-w-0">
        <span className="block font-medium">
          {over ? (
            dragged ? `Drop ${dragged === 1 ? "the file" : `${dragged} files`} to add ${dragged === 1 ? "it" : "them"}` : "Drop to add"
          ) : (
            <>
              <span className="pointer-coarse:hidden">
                {slim ? "Drop or paste more files, or " : "Drop or paste files here, or "}
                <span className="underline decoration-foreground/35 underline-offset-4 group-hover:decoration-current">choose them</span>
              </span>
              <span className="hidden pointer-coarse:inline">{slim ? "Choose more files" : "Choose files"}</span>
            </>
          )}
        </span>
        {limits && <span className={cn("block text-[0.8125rem]/5 text-balance text-muted-foreground", !slim && "mt-1")}>{limits}</span>}
      </span>
    </button>
  )
}

export type AttachButtonProps = React.ComponentProps<"button">

/** Opens the file picker, for the toolbar of a prompt box. */
export function AttachButton({ className, children, onClick, disabled, ...props }: AttachButtonProps) {
  const { locked, choose } = useShared("AttachButton")
  return (
    <button
      type="button"
      data-attach
      data-slot="attach-button"
      aria-label={children ? undefined : "Add files"}
      title={children ? undefined : "Add files"}
      disabled={disabled || locked}
      onClick={(event) => {
        onClick?.(event)
        if (!event.defaultPrevented) choose()
      }}
      className={cn(
        "inline-flex h-9 min-w-9 items-center justify-center gap-2 rounded-lg px-2 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:h-11 pointer-coarse:min-w-11 [&_svg]:size-4.5 [&_svg]:stroke-[1.75]",
        className
      )}
      {...props}
    >
      {children ?? <Paperclip aria-hidden />}
    </button>
  )
}

export type AttachmentListProps = Omit<React.ComponentProps<"div">, "children">

/** Every file on its own line, with upload and reading next to each other. */
export function AttachmentList({ className, ...props }: AttachmentListProps) {
  const { files, locked, onRemove } = useShared("AttachmentList")
  const baseId = React.useId()
  const { say, status } = useSay()
  const order = useOrder(false, say)
  const [openId, setOpenId] = React.useState<string | null>(null)

  return (
    <div data-slot="attachment-list" className={cn("@container text-sm", className)} {...props}>
      {status}
      <RefusedFiles className={cn(files.length > 0 && "mb-2")} />
      <ul ref={order.list} aria-label="Files" className={cn("relative divide-y overflow-hidden rounded-2xl border bg-card text-card-foreground", files.length === 0 && "hidden")}>
        {order.files.map((file, index) => {
          const state = attachmentStatus(file)
          const open = openId === file.id
          const problem = problemOf(file)
          const reading = readingLabel(file)
          const panelId = `${baseId}-${file.id}`
          return (
            <li
              key={file.id}
              data-id={file.id}
              data-status={state}
              className={cn("animate-agent-in bg-card transition-shadow motion-reduce:animate-none", order.draggedId === file.id && "relative z-10 shadow-lift")}
            >
              <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 px-3 py-3 @2xl:grid-cols-[auto_minmax(0,1fr)_minmax(0,8.5rem)_minmax(0,12rem)_auto] @2xl:gap-x-5">
                <div className="flex items-center gap-1.5">
                  {order.enabled && (
                    <button
                      type="button"
                      data-grip
                      aria-label={`Move ${file.name}, ${index + 1} of ${files.length}. Use the arrow keys.`}
                      onPointerDown={(event) => order.start(event, file.id)}
                      onKeyDown={(event) => {
                        const by = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0
                        if (!by) return
                        event.preventDefault()
                        order.move(file.id, by, "grip")
                      }}
                      className={cn(iconButton, "-ml-1.5 w-5 cursor-grab touch-none select-none active:cursor-grabbing")}
                    >
                      <GripVertical aria-hidden />
                    </button>
                  )}
                  <Sheet file={file} className="h-11 w-8.5" />
                </div>
                <button
                  type="button"
                  data-toggle
                  aria-expanded={open}
                  aria-controls={panelId}
                  onClick={() => setOpenId(open ? null : file.id)}
                  className="group/name min-w-0 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="flex items-center gap-1">
                    <span className="truncate font-medium">{file.name}</span>
                    <ChevronRight aria-hidden className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform duration-250 motion-reduce:transition-none", open && "rotate-90")} />
                  </span>
                  {file.size !== undefined && <span className="block text-xs/4.5 text-muted-foreground">{formatSize(file.size)}</span>}
                </button>
                <div className="flex items-center gap-1 @2xl:order-last">
                  {!locked && (
                    <button type="button" aria-label={`Remove ${file.name}`} title="Remove" onClick={() => onRemove(file.id)} className={iconButton}>
                      <X aria-hidden />
                    </button>
                  )}
                </div>
                {/* Two facts, never one: a file can be uploaded and still be unread. */}
                <div className="col-span-full grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-3 text-xs/4.5 @2xl:contents">
                  <div className="space-y-1.5">
                    <StatusText active={state === "uploading"} alert={state === "upload-failed"}>
                      {state !== "uploading" && file.upload.state === "done" && <Check aria-hidden className="mr-1 inline size-3 align-[-1.5px]" />}
                      {uploadLabel(file)}
                    </StatusText>
                    <UploadTrack file={file} />
                  </div>
                  <div className="space-y-1.5">
                    {file.upload.state === "done" && reading && (
                      <>
                        <StatusText active={state === "reading"} alert={needsAttention(state)}>
                          {state === "read" && <Check aria-hidden className="mr-1 inline size-3 align-[-1.5px]" />}
                          {reading}
                        </StatusText>
                        <ReadingTrack file={file} />
                      </>
                    )}
                  </div>
                </div>
                {problem && !open && (
                  <div className="col-span-full -mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-2 @2xl:order-last @2xl:col-start-2">
                    <p className="min-w-0 flex-1 basis-56 text-[0.8125rem]/5 text-muted-foreground">{problem}</p>
                    <Retry file={file} />
                  </div>
                )}
              </div>
              <div
                id={panelId}
                inert={!open}
                className={cn("grid transition-[grid-template-rows] duration-350 ease-out motion-reduce:transition-none", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}
              >
                <div className="min-h-0 overflow-hidden">
                  {open && (
                    <div className="border-t bg-muted/60 px-4 py-4">
                      <Details file={file}>
                        <MoveButtons file={file} order={order} />
                        <Retry file={file} className="ml-2.5" />
                      </Details>
                    </div>
                  )}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export type AttachmentRowProps = Omit<React.ComponentProps<"div">, "children">

/** The same files as small cards in one row, for inside a prompt box. A press opens the details below. */
export function AttachmentRow({ className, ...props }: AttachmentRowProps) {
  const { files, locked, refused, onRemove } = useShared("AttachmentRow")
  const panelId = React.useId()
  const { say, status } = useSay()
  const order = useOrder(true, say)
  const [openId, setOpenId] = React.useState<string | null>(null)
  const open = files.find((file) => file.id === openId)
  // Cards can be out of sight at the end of the row, so a problem also shows below it.
  const problems = files.filter((file) => needsAttention(attachmentStatus(file)))
  const [first] = problems

  return (
    <div data-slot="attachment-row" className={cn("@container min-w-0 space-y-2.5 text-sm", files.length === 0 && refused.length === 0 && "hidden", className)} {...props}>
      {status}
      <RefusedFiles />
      {files.length > 0 && (
        <>
          <ul ref={order.list} aria-label="Files" className="relative -mx-1 -mt-1 flex snap-x scroll-px-1 gap-2 overflow-x-auto overscroll-x-contain p-1 [scrollbar-width:thin] @lg:grid @lg:max-h-50 @lg:snap-none @lg:grid-cols-[repeat(auto-fill,minmax(14.5rem,1fr))] @lg:overflow-x-hidden @lg:overflow-y-auto dark:scheme-dark">
            {order.files.map((file) => {
              const state = attachmentStatus(file)
              const isOpen = open?.id === file.id
              return (
                <li
                  key={file.id}
                  data-id={file.id}
                  data-status={state}
                  onPointerDown={(event) => {
                    // A finger scrolls the row. The details have buttons for moving.
                    if (event.pointerType === "mouse" && !(event.target as Element).closest("[data-remove]")) order.start(event, file.id)
                  }}
                  className={cn(
                    "relative flex w-56 shrink-0 @lg:w-auto animate-agent-in snap-start items-center rounded-xl border bg-card pr-1.5 text-card-foreground transition-[background-color,box-shadow,border-color] motion-reduce:animate-none",
                    isOpen && "border-foreground/30",
                    order.draggedId === file.id && "z-10 cursor-grabbing shadow-lift"
                  )}
                >
                  <button
                    type="button"
                    data-toggle
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => !order.wasDragged() && setOpenId(isOpen ? null : file.id)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-2 text-left select-none focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <Sheet file={file} className="h-10 w-7.5" />
                    <span className="min-w-0 flex-1 text-xs/4">
                      <span className="block truncate text-[0.8125rem]/4.5 font-medium">{file.name}</span>
                      <StatusText active={working.includes(state)} alert={needsAttention(state)}>
                        {shortLabel(file)}
                      </StatusText>
                      {/* The short part is the upload, the long one is the reading. */}
                      <span className="mt-1 flex gap-1">
                        <UploadTrack file={file} className="h-[2px] w-1/4" />
                        <ReadingTrack file={file} className={cn("h-[2px] flex-1", state === "uploaded" && "opacity-0")} />
                      </span>
                    </span>
                  </button>
                  {!locked && (
                    <button type="button" data-remove aria-label={`Remove ${file.name}`} title="Remove" onClick={() => onRemove(file.id)} className={cn(iconButton, "size-6")}>
                      <X aria-hidden className="size-3.5!" />
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
          <div id={panelId} data-slot="attachment-panel">
            {open ? (
              <div className="max-h-[50dvh] animate-agent-in overflow-y-auto rounded-xl border bg-muted p-3.5 motion-reduce:animate-none dark:scheme-dark">
                <Details key={open.id} file={open}>
                  <MoveButtons file={open} order={order} sideways />
                  <Retry file={open} className="ml-2.5" />
                </Details>
              </div>
            ) : (
              first && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenId(first.id)
                    order.list.current?.querySelector(`[data-id="${CSS.escape(first.id)}"]`)?.scrollIntoView?.({ block: "nearest", inline: "nearest" })
                  }}
                  className="flex w-full items-start gap-2 rounded-lg px-1 py-0.5 text-left text-[0.8125rem]/5 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75] text-attention" />
                  <span className="min-w-0">
                    {problems.length === 1 ? (
                      <>
                        <span className="font-medium wrap-anywhere">{first.name}:</span> <span className="text-muted-foreground">{problemOf(first)}</span>
                      </>
                    ) : (
                      <>
                        <span className="font-medium">{problems.length} files are missing or not fully read.</span>{" "}
                        <span className="text-muted-foreground">Open them to see what the AI doesn’t have.</span>
                      </>
                    )}
                  </span>
                </button>
              )
            )}
          </div>
        </>
      )}
    </div>
  )
}

const isEditable = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || target.matches("textarea, select, input:not([type=button], [type=checkbox], [type=radio], [type=submit], [type=file])"))

/** Files on the clipboard. Empty when the person most likely meant the text, as with cells copied from a spreadsheet. */
function pastedFiles(data: DataTransfer | null, target: EventTarget | null): File[] {
  const files = [...(data?.files ?? [])]
  const text = data?.getData("text/plain").trim()
  if (!text || !isEditable(target)) return files
  // A file copied in Finder comes with its name as text.
  const names = files.map((file) => file.name)
  return text.split(/\r?\n/).every((line) => names.some((name) => line.endsWith(name))) ? files : []
}

const hasFiles = (event: { dataTransfer: DataTransfer | null }) => event.dataTransfer?.types.includes("Files") ?? false

const heldFiles = ({ items }: DataTransfer) => [...(items ?? [])].filter((item) => item.kind === "file").length

/**
 * Takes files that are chosen, dropped or pasted, and shows how far each one is.
 * Without children it is a large drop area with a list. Wrap a prompt box in it to drop and paste there instead.
 */
export function FileAttachments({
  files,
  onAdd,
  onRemove,
  onRetry,
  onOrderChange,
  rules = {},
  locked = false,
  className,
  children,
  onPaste,
  ...props
}: FileAttachmentsProps) {
  const root = React.useRef<HTMLDivElement>(null)
  const input = React.useRef<HTMLInputElement>(null)
  const mounted = React.useRef(true)
  const queue = React.useRef(Promise.resolve())
  const keys = React.useRef(0)
  const removing = React.useRef<{ id: string; next?: string } | null>(null)
  const [dragged, setDragged] = React.useState<number | null>(null)
  const [refused, setRefused] = React.useState<Refused[]>([])
  const [areas, setAreas] = React.useState(0)
  const { say, status } = useSay()

  const latest = React.useRef({ files, rules, locked, onAdd })
  React.useLayoutEffect(() => {
    latest.current = { files, rules, locked, onAdd }
  })
  React.useEffect(() => {
    mounted.current = true
    return () => void (mounted.current = false)
  }, [])

  const refuse = (more: RefusedFile[]) => {
    if (more.length === 0) return
    setRefused((all) => [...all, ...more.map((entry) => ({ ...entry, key: ++keys.current }))])
    say(`Not added. ${more.slice(0, 3).map((entry) => `${entry.name}: ${entry.reason}`).join(" ")}${more.length > 3 ? ` And ${more.length - 3} more.` : ""}`)
  }

  /** One batch after the other, so a double in a second quick drop is found too. */
  const add = (incoming: File[], certain = false) => {
    if (locked || incoming.length === 0) return
    queue.current = queue.current.then(async () => {
      const now = latest.current
      // Without its name, a file from earlier can't look like a double.
      const present = certain ? now.files.map((file) => (file.file ? file : { ...file, name: "" })) : now.files
      const result = await checkFiles(incoming, present, now.rules)
      if (!mounted.current || latest.current.locked) return
      if (result.accepted.length > 0) latest.current.onAdd(result.accepted)
      refuse(result.refused)
      // Lets the app put them in `files` before the next batch is compared.
      await new Promise((resolve) => setTimeout(resolve))
    })
  }

  const take = (incoming: File[], folders: string[] = []) => {
    if (locked || incoming.length + folders.length === 0) return
    setRefused([])
    refuse(folders.map((name) => ({ name, problem: "folder", reason: "This is a folder. Open it and add the files inside." })))
    add(incoming)
  }

  const takeRef = React.useRef(take)
  React.useLayoutEffect(() => {
    takeRef.current = take
  })

  // A file dropped next to the area would replace the whole page, and with it everything the person wrote.
  React.useEffect(() => {
    const guard = (event: DragEvent) => {
      const own = event.target instanceof Node && root.current?.contains(event.target)
      if (event.type === "drop" || !own) setDragged(null)
      if (event.defaultPrevented || !hasFiles(event) || (event.target as Element | null)?.matches?.("input[type=file]")) return
      event.preventDefault()
      event.dataTransfer!.dropEffect = "none"
    }
    window.addEventListener("dragover", guard)
    window.addEventListener("drop", guard)
    return () => {
      window.removeEventListener("dragover", guard)
      window.removeEventListener("drop", guard)
    }
  }, [])

  const hasArea = areas > 0
  React.useEffect(() => {
    if (!hasArea) return
    const paste = (event: ClipboardEvent) => {
      const target = event.target
      if (event.defaultPrevented || isEditable(target) || (target instanceof Node && root.current?.contains(target))) return
      const pasted = pastedFiles(event.clipboardData, target)
      if (pasted.length === 0 || latest.current.locked) return
      event.preventDefault()
      takeRef.current(pasted)
    }
    document.addEventListener("paste", paste)
    return () => document.removeEventListener("paste", paste)
  }, [hasArea])

  // Says what changed, but not every percent.
  const statuses = React.useRef(new Map<string, AttachmentStatus>())
  React.useEffect(() => {
    const before = statuses.current
    statuses.current = new Map(files.map((file) => [file.id, attachmentStatus(file)]))
    const news = files.flatMap((file) => {
      const now = attachmentStatus(file)
      if (!before.has(file.id) || before.get(file.id) === now || now === "unread" || now === "waiting") return []
      return `${file.name}: ${shortLabel(file)}. ${needsAttention(now) ? (problemOf(file) ?? "") : ""}`.trim()
    })
    if (news.length > 0) say(news.join(" "))
  }, [files, say])

  // The pressed button is gone with its file. The next file gets the focus, or else the button that adds files.
  React.useLayoutEffect(() => {
    const target = removing.current
    if (!target || files.some((file) => file.id === target.id)) return
    removing.current = null
    if (document.activeElement && document.activeElement !== document.body) return
    const next = target.next && root.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(target.next)}"] [data-toggle]`)
    ;(next || root.current?.querySelector<HTMLElement>("[data-attach]") || root.current)?.focus({ preventScroll: true })
  }, [files])

  const shared: Shared = {
    files,
    onRetry,
    onOrderChange,
    rules,
    locked,
    dragged,
    refused,
    onRemove: (id) => {
      const index = files.findIndex((file) => file.id === id)
      removing.current = { id, next: (files[index + 1] ?? files[index - 1])?.id }
      say(`${files[index]?.name ?? "File"} removed.`)
      // It may have been the reason, such as too many files.
      setRefused([])
      onRemove(id)
    },
    dismiss: (gone) => setRefused((all) => all.filter((entry) => !gone.includes(entry.key))),
    addAnyway: (entry) => {
      setRefused((all) => all.filter((other) => other.key !== entry.key))
      add([entry.file!], true)
    },
    choose: () => input.current?.click(),
    registerArea: React.useCallback(() => {
      setAreas((count) => count + 1)
      return () => setAreas((count) => count - 1)
    }, []),
  }

  const drop = {
    onDragOver: (event: React.DragEvent) => {
      if (locked || event.defaultPrevented || !hasFiles(event)) return
      event.preventDefault()
      event.dataTransfer.dropEffect = "copy"
      const count = heldFiles(event.dataTransfer)
      if (count !== dragged) setDragged(count)
    },
    onDragLeave: (event: React.DragEvent) => {
      if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setDragged(null)
    },
    onDrop: (event: React.DragEvent) => {
      setDragged(null)
      if (locked || event.defaultPrevented || !hasFiles(event)) return
      event.preventDefault()
      const { items, files: plain } = event.dataTransfer
      const folders: string[] = []
      const dropped = [...(items ?? [])].flatMap((item) => {
        if (item.kind !== "file") return []
        const entry = item.webkitGetAsEntry?.()
        if (!entry?.isDirectory) return item.getAsFile() ?? []
        folders.push(entry.name)
        return []
      })
      take(items?.length ? dropped : [...plain], folders)
    },
  }

  const limits = describeRules(rules)

  return (
    <SharedContext value={shared}>
      <div
        ref={root}
        tabIndex={-1}
        data-slot="file-attachments"
        className={cn("relative outline-none", className)}
        onPaste={(event) => {
          onPaste?.(event)
          if (event.defaultPrevented || locked) return
          const pasted = pastedFiles(event.clipboardData, event.target)
          if (pasted.length === 0) return
          event.preventDefault()
          take(pasted)
        }}
        {...drop}
        {...props}
      >
        {status}
        <input
          ref={input}
          type="file"
          hidden
          multiple={rules.maxFiles !== 1}
          accept={rules.types && Object.values(rules.types).join(",")}
          onChange={(event) => {
            const chosen = [...(event.target.files ?? [])]
            // So the same file can be chosen again after it was removed.
            event.target.value = ""
            take(chosen)
          }}
        />
        {children ?? (
          <div className="space-y-3">
            <FileDropArea />
            <AttachmentList />
          </div>
        )}
        {dragged !== null && !hasArea && (
          <div
            aria-hidden
            data-slot="file-drop-cover"
            className="pointer-events-none absolute inset-0 z-20 grid animate-agent-in place-content-center rounded-[inherit] bg-card/93 px-4 text-center text-sm outline-2 -outline-offset-2 outline-foreground/60 motion-reduce:animate-none"
          >
            <span className="font-medium">{dragged > 0 ? `Drop to add ${countOf(dragged, "file")}` : "Drop to add"}</span>
            {limits && <span className="text-[0.8125rem]/5 text-balance text-muted-foreground">{limits}</span>}
          </div>
        )}
      </div>
    </SharedContext>
  )
}
