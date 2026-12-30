"use client"

import * as React from "react"
import { ArrowDown, Check, ChevronRight, Pencil, TriangleAlert, ZoomIn, ZoomOut } from "lucide-react"

import {
  fieldStatus,
  hasSpot,
  openFields,
  type DocumentAnswers,
  type DocumentField,
  type DocumentSpot,
} from "@/registry/default/lib/document-check"
import { cn } from "@/lib/utils"

export type DocumentPage = {
  /** Size of the page in any unit. Only the shape matters. */
  width: number
  height: number
  /** The page itself, such as an <img>, <svg> or <canvas>. It is stretched to fill the page. */
  content: React.ReactNode
}

export type DocumentCheckProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  /** Name of the document, such as "Invoice NP-2231.pdf". */
  title: string
  pages: DocumentPage[]
  /** What the agent read. While it is reading, add fields as they come in. Keep the values as they are. */
  fields: DocumentField[]
  answers: DocumentAnswers
  onAnswersChange: (answers: DocumentAnswers) => void
  /** True while the agent is still reading. The page then follows the newest field. */
  reading?: boolean
  /** Stops changes. Turn it on as soon as the person approves. */
  locked?: boolean
}

const small =
  "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-3.5 [&_svg]:stroke-[1.75]"

const primary = "bg-primary text-primary-foreground hover:opacity-90"

const pageContent = "absolute inset-0 *:block *:size-full"

const zooms = [1, 1.5, 2]

const percent = (fraction: number) => `${fraction * 100}%`

const calmly = (): ScrollBehavior =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"

/** A little room around the words, so the frame doesn't touch them. */
function frame({ x, y, width, height }: DocumentSpot): React.CSSProperties {
  return {
    left: `calc(${percent(x)} - 5px)`,
    top: `calc(${percent(y)} - 3px)`,
    width: `calc(${percent(width)} + 10px)`,
    height: `calc(${percent(height)} + 6px)`,
  }
}

type CropProps = { page: DocumentPage; spot: DocumentSpot; open: boolean }

/** The part of the page around one spot, for when the whole page isn't next to the fields. */
function Crop({ page, spot, open }: CropProps) {
  const scale = Math.min(2.3, Math.max(1, 0.85 / spot.width))
  const left = Math.min(0, Math.max(1 - scale, 0.5 - scale * (spot.x + spot.width / 2)))

  return (
    <span aria-hidden inert className="relative block h-24 overflow-hidden rounded-lg border bg-white">
      <span
        className="absolute top-1/2 block"
        style={{
          width: percent(scale),
          left: percent(left),
          aspectRatio: `${page.width} / ${page.height}`,
          transform: `translateY(${percent(-(spot.y + spot.height / 2))})`,
        }}
      >
        <span className={pageContent}>{page.content}</span>
        <span className={cn("absolute rounded-sm outline-2", open ? "outline-attention" : "outline-black/70")} style={frame(spot)} />
      </span>
    </span>
  )
}

type EditorProps = {
  field: DocumentField
  value: string | null
  onSave: (value: string | null) => void
  onCancel?: () => void
}

function Editor({ field, value, onSave, onCancel }: EditorProps) {
  const [text, setText] = React.useState(value ?? "")
  const empty = !text.trim()

  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (!(empty && field.required)) onSave(empty ? null : text.trim())
      }}
    >
      <input
        // Opened by a press on "Change", so the person expects to type. A missing value never takes focus by itself.
        autoFocus={onCancel !== undefined}
        aria-label={field.label}
        autoComplete="off"
        placeholder={field.required ? "Needed" : "Type the value"}
        value={text}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || event.nativeEvent.isComposing || !onCancel) return
          event.stopPropagation()
          onCancel()
        }}
        // Below 16px, phones zoom in on a text field.
        className="h-8 min-w-40 flex-1 rounded-lg border bg-background px-2.5 text-base text-foreground outline-none placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring md:text-sm"
      />
      <button type="submit" disabled={empty && field.required} className={cn(small, empty ? "border hover:bg-muted" : primary)}>
        {empty && !field.required ? "Leave empty" : "Save"}
      </button>
      {onCancel && (
        <button type="button" className={cn(small, "hover:bg-muted")} onClick={onCancel}>
          Cancel
        </button>
      )}
    </form>
  )
}

/** Shows what an agent read in a document next to where it read it. The person checks what the agent wasn't sure of. */
export function DocumentCheck({
  title,
  pages,
  fields,
  answers,
  onAnswersChange,
  reading = false,
  locked = false,
  className,
  ...props
}: DocumentCheckProps) {
  const baseId = React.useId()
  const viewer = React.useRef<HTMLDivElement>(null)
  const pageRefs = React.useRef<(HTMLDivElement | null)[]>([])
  const toggles = React.useRef<Record<string, HTMLButtonElement | null>>({})
  // undefined: the person picked nothing yet. null: they closed the open field.
  const [picked, setPicked] = React.useState<string | null>()
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [zoom, setZoom] = React.useState(0)
  const [message, setMessage] = React.useState("")

  const open = openFields(fields, answers)
  const following = reading && picked === undefined
  const activeId = picked !== undefined ? picked : reading ? fields.at(-1)?.id : open[0]?.id
  const active = fields.find((field) => field.id === activeId)
  const spot = active && hasSpot(active) && pages[active.spot!.page - 1] ? active.spot! : null
  const { page: spotPage, x, y, width, height } = spot ?? {}

  React.useEffect(() => {
    const box = viewer.current
    const page = spotPage ? pageRefs.current[spotPage - 1] : null
    if (!box || !page || x === undefined || y === undefined) return
    // Only scrolls the document. scrollIntoView would also move the page around it.
    box.scrollTo?.({
      left: page.offsetLeft + (x + width! / 2) * page.offsetWidth - box.clientWidth / 2,
      top: page.offsetTop + (y + height! / 2) * page.offsetHeight - box.clientHeight / 2,
      behavior: calmly(),
    })
  }, [spotPage, x, y, width, height, zoom])

  const pick = (id: string | null) => {
    setPicked(id)
    setEditingId(null)
  }

  const decide = (field: DocumentField, value: string | null | undefined) => {
    const { [field.id]: _, ...rest } = answers
    // Saving a clear value without changing it is not a decision.
    const same = value === field.value && fieldStatus(field, {}) === "read"
    const next = value === undefined || same ? rest : { ...rest, [field.id]: value }
    const left = openFields(fields, next)
    const wasOpen = open.includes(field)
    const after = left.find((item) => fields.indexOf(item) > fields.indexOf(field)) ?? left[0]
    const target = value !== undefined && wasOpen && after ? after : field

    onAnswersChange(next)
    pick(target.id)
    // The pressed button is about to disappear. The name of the next field gets focus,
    // and not its Confirm button, so a held Enter key can't confirm everything.
    toggles.current[target.id]?.focus()
    setMessage(
      `${field.label} ${value === undefined ? "is back to what the agent read" : value === null ? "left empty" : "saved"}. ${
        left.length > 0 ? `${left.length} left to check.` : "Nothing left to check."
      }`
    )
  }

  const showNext = () => {
    const at = fields.findIndex((field) => field.id === activeId)
    const next = open.find((field) => fields.indexOf(field) > at) ?? open[0]
    if (!next) return
    pick(next.id)
    toggles.current[next.id]?.focus()
  }

  return (
    <section
      aria-label={title}
      aria-busy={reading}
      data-slot="document-check"
      data-open={open.length}
      className={cn("@container flex min-h-0 flex-col text-sm", className)}
      {...props}
    >
      <div className="flex min-h-0 flex-1 flex-col @max-3xl:overflow-y-auto dark:scheme-dark @3xl:grid @3xl:grid-cols-[minmax(0,1fr)_minmax(21rem,26rem)]">
        <div className="relative flex min-h-0 flex-col bg-muted @max-3xl:order-last @max-3xl:shrink-0 @max-3xl:border-t @3xl:border-r">
          <div
            ref={viewer}
            role="region"
            aria-label="Document"
            tabIndex={0}
            className="relative min-h-0 flex-1 overflow-auto overscroll-contain p-3 dark:scheme-dark focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring @max-3xl:h-[70dvh] @max-3xl:flex-none @3xl:p-5"
          >
            <div className="mx-auto min-w-150 space-y-3 @3xl:min-w-110 @3xl:space-y-5" style={{ width: percent(zooms[zoom]!) }}>
              {pages.map((page, index) => (
                <div
                  key={index}
                  ref={(element) => void (pageRefs.current[index] = element)}
                  role="group"
                  aria-label={`Page ${index + 1} of ${pages.length}`}
                  className="relative overflow-hidden rounded-sm bg-white shadow-lift"
                  style={{ aspectRatio: `${page.width} / ${page.height}` }}
                >
                  <div className={pageContent}>{page.content}</div>
                  {/* A shortcut for the mouse. The list has the same fields for keyboards and screen readers. */}
                  <div aria-hidden>
                    {fields.map((field) => {
                      if (!hasSpot(field) || field.spot!.page !== index + 1) return null
                      const isOpen = open.includes(field)
                      return (
                        <button
                          key={field.id}
                          type="button"
                          tabIndex={-1}
                          title={field.label}
                          onClick={() => {
                            pick(field.id)
                            toggles.current[field.id]?.scrollIntoView?.({ block: "nearest", behavior: calmly() })
                          }}
                          className={cn(
                            "absolute animate-agent-in rounded-sm mix-blend-multiply transition-colors motion-reduce:animate-none",
                            isOpen ? "bg-attention/20 hover:bg-attention/30" : "hover:bg-black/8"
                          )}
                          style={frame(field.spot!)}
                        />
                      )
                    })}
                    {spot?.page === index + 1 && (
                      <span
                        data-slot="document-spot"
                        className={cn(
                          "pointer-events-none absolute animate-agent-in rounded-sm shadow-[0_0_0_200rem_rgb(0_0_0/0.05)] outline-2 transition-[left,top,width,height,outline-color] duration-400 ease-spring motion-reduce:animate-none motion-reduce:transition-none",
                          open.includes(active!) ? "outline-attention" : "outline-black/70"
                        )}
                        style={frame(spot)}
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="absolute right-3 bottom-3 flex rounded-lg border bg-card p-0.5 text-card-foreground shadow-lift">
            <button
              type="button"
              aria-label="Zoom out"
              disabled={zoom === 0}
              onClick={() => setZoom(zoom - 1)}
              className={cn(small, "px-2 hover:bg-muted")}
            >
              <ZoomOut aria-hidden />
            </button>
            <button
              type="button"
              aria-label="Zoom in"
              disabled={zoom === zooms.length - 1}
              onClick={() => setZoom(zoom + 1)}
              className={cn(small, "px-2 hover:bg-muted")}
            >
              <ZoomIn aria-hidden />
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-col @max-3xl:shrink-0">
          <header className="flex min-h-15 items-center gap-2 border-b py-2.5 pr-3 pl-4.5">
            <div className="mr-auto min-w-0">
              <div className="truncate font-semibold">{title}</div>
              <div className="text-xs/4.5 text-muted-foreground tabular-nums">
                {reading ? (
                  <span className="animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none">
                    Reading the document
                  </span>
                ) : (
                  <>
                    {fields.length} {fields.length === 1 ? "field" : "fields"},{" "}
                    {open.length > 0 ? (
                      <span className="font-medium text-attention">{open.length} to check</span>
                    ) : (
                      "nothing left to check"
                    )}
                  </>
                )}
              </div>
            </div>
            {!reading && !locked && open.length > 0 && (
              <button type="button" className={cn(small, "border hover:bg-muted")} onClick={showNext}>
                Next
                <ArrowDown aria-hidden />
              </button>
            )}
          </header>

          <ul className="min-h-0 flex-1 p-2 dark:scheme-dark @3xl:overflow-auto">
            {fields.map((field) => {
              const status = fieldStatus(field, answers)
              const isOpen = open.includes(field)
              const isActive = field.id === activeId
              const expanded = isActive && !following
              const decided = status === "confirmed" || status === "changed"
              const value = decided ? answers[field.id]! : field.value
              const page = hasSpot(field) ? pages[field.spot!.page - 1] : undefined
              const editing = !locked && (editingId === field.id || status === "missing")
              const panelId = `${baseId}-${field.id}`

              return (
                <li
                  key={field.id}
                  data-status={status}
                  className={cn(
                    "scroll-my-3 animate-agent-in rounded-xl border border-transparent transition-[background-color,border-color,box-shadow] duration-200 motion-reduce:animate-none",
                    isActive && "border-border bg-card text-card-foreground",
                    expanded && "shadow-lift"
                  )}
                >
                  <button
                    ref={(element) => void (toggles.current[field.id] = element)}
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    onClick={() => pick(expanded ? null : field.id)}
                    className="flex w-full items-start gap-3 rounded-xl px-2.5 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <span className="w-24 shrink-0 text-[0.8125rem]/5 text-muted-foreground">{field.label}</span>
                    {/* "Not checked" moves below a long value instead of squeezing it. */}
                    <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-3">
                      <span className="min-w-0 font-medium wrap-anywhere tabular-nums">
                        {status === "changed" && field.value && (
                          <del className="mr-1.5 font-normal text-muted-foreground">
                            <span className="sr-only">The agent read: </span>
                            {field.value}
                          </del>
                        )}
                        {status === "missing" ? (
                          <span className="text-attention">Not found</span>
                        ) : (
                          (value ?? <span className="font-normal text-muted-foreground">Left empty</span>)
                        )}
                      </span>
                      {status === "unchecked" && <span className="shrink-0 text-xs/5 text-attention">Not checked</span>}
                    </span>
                    {decided && (
                      <span className="mt-0.5 shrink-0 text-muted-foreground [&_svg]:size-4 [&_svg]:stroke-[1.75]">
                        {status === "changed" ? <Pencil aria-hidden /> : <Check aria-hidden />}
                        <span className="sr-only">{status === "changed" ? "Changed by you" : "Checked by you"}</span>
                      </span>
                    )}
                    <ChevronRight
                      aria-hidden
                      className={cn(
                        "mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform duration-250 motion-reduce:transition-none",
                        expanded && "rotate-90"
                      )}
                    />
                  </button>
                  <div
                    id={panelId}
                    inert={!expanded}
                    className={cn(
                      "grid transition-[grid-template-rows] duration-400 ease-out motion-reduce:transition-none",
                      expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                    )}
                  >
                    <div className="min-h-0 overflow-hidden">
                      {expanded && (
                        <div className="space-y-2.5 px-2.5 pt-0.5 pb-3 text-[0.8125rem]/5 text-muted-foreground">
                          {page && (
                            <button
                              type="button"
                              aria-label={`Show ${field.label} on page ${field.spot!.page}`}
                              onClick={() => viewer.current?.scrollIntoView({ block: "center", behavior: calmly() })}
                              className="block w-full rounded-lg focus-visible:outline-2 focus-visible:outline-ring @3xl:hidden"
                            >
                              <Crop page={page} spot={field.spot!} open={isOpen} />
                            </button>
                          )}
                          {isOpen && (
                            <div className="flex gap-2 text-foreground">
                              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75] text-attention" />
                              <div className="min-w-0">
                                {field.doubt ??
                                  (status === "missing"
                                    ? "The agent did not find this in the document."
                                    : "The agent could not show where it read this.")}
                              </div>
                            </div>
                          )}
                          {field.spot && hasSpot(field) && (
                            <div>
                              {page ? `Page ${field.spot.page}` : `Read on page ${field.spot.page}, which is not shown here`}
                              {field.quote && (
                                <>
                                  : <q className="text-foreground">{field.quote}</q>
                                </>
                              )}
                            </div>
                          )}
                          {locked ? null : editing ? (
                            <Editor
                              field={field}
                              value={value}
                              onSave={(next) => decide(field, next)}
                              onCancel={
                                status === "missing"
                                  ? undefined
                                  : () => {
                                      setEditingId(null)
                                      toggles.current[field.id]?.focus()
                                    }
                              }
                            />
                          ) : (
                            <div className="flex gap-2 text-foreground">
                              {status === "unchecked" && (
                                <button type="button" className={cn(small, primary)} onClick={() => decide(field, field.value)}>
                                  <Check aria-hidden />
                                  Confirm
                                </button>
                              )}
                              <button type="button" className={cn(small, "border hover:bg-muted")} onClick={() => setEditingId(field.id)}>
                                Change
                              </button>
                              {decided && (
                                <button type="button" className={cn(small, "hover:bg-muted")} onClick={() => decide(field, undefined)}>
                                  Undo
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
      <div role="status" className="sr-only">
        {message}
      </div>
    </section>
  )
}
