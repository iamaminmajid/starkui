"use client"

import * as React from "react"
import { ArrowUp, Check, ChevronDown, Search, TriangleAlert, X } from "lucide-react"

import {
  AUTO,
  findModels,
  fitOf,
  formatSeconds,
  largest,
  levelFor,
  levelsOf,
  readingOf,
  type KnownReading,
  type Measure,
  type ModelChoice,
  type PickerModel,
  type RequestNeed,
  type ThinkingLevel,
} from "@/registry/default/lib/model-picker"
import { cn } from "@/lib/utils"

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const shine =
  "animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none"

/** Under this width the list opens as a sheet at the bottom. */
const phoneWidth = 640
const gap = 8

export type AutoChoice = {
  /** What it goes by, such as "Picks the cheapest one that can do it". */
  description?: string
  /** True while it is choosing for the current request. */
  choosing?: boolean
  /** What the last answer used. Pass it without a model if the server didn't say. */
  used?: { model?: string; thinking?: string; why?: string }
}

export type ModelPickerProps = Omit<React.ComponentProps<"button">, "value" | "children" | "onClick"> & {
  models: PickerModel[]
  value: ModelChoice
  onValueChange: (value: ModelChoice) => void
  /** Adds "Auto" at the top. */
  auto?: AutoChoice
  /** Every thinking level any model has, from the least to the most. */
  levels?: ThinkingLevel[]
  /** What this request needs, such as reading an attached picture. */
  needs?: RequestNeed[]
  /** Called when someone picks a model their plan doesn't have. Without it, those can't be picked. */
  onNeedsPlan?: (model: PickerModel) => void
  formatCost?: (cost: number) => string
  /** What the numbers are for. */
  basis?: string
  /** Shows the search field from this many models on. */
  searchFrom?: number
}

type Format = Record<Measure, (value: number) => string>

/** One half of the pair of bars. Both grow from the line in the middle, so a short pair is fast and cheap. */
function Half({ measure, reading, max, format }: { measure: Measure; reading: KnownReading | null; max: number; format: Format }) {
  const left = measure === "time"
  return (
    <span className={cn("flex w-1/2 flex-col gap-1", left ? "items-end pr-2" : "items-start pl-2")}>
      <span className="sr-only">{left ? "Time: " : "Cost: "}</span>
      <span className={cn("text-xs/4 whitespace-nowrap", reading ? "text-foreground" : "text-muted-foreground")}>
        {reading ? (
          <>
            {reading.estimated && <span aria-hidden>~</span>}
            {format[measure](reading.value)}
            <span className="sr-only">{reading.estimated ? ", estimated. " : ". "}</span>
          </>
        ) : (
          <>Not known<span className="sr-only">. </span></>
        )}
      </span>
      {reading ? (
        <span
          data-slot="model-bar"
          data-estimated={reading.estimated || undefined}
          aria-hidden
          className={cn(
            "h-1.5 min-w-0.5 transition-[width] duration-500 ease-out motion-reduce:transition-none",
            left ? "-mr-2 rounded-l-full" : "-ml-2 rounded-r-full",
            reading.estimated ? "border border-foreground/60" : "bg-foreground/75"
          )}
          style={{ width: `calc((100% + 0.5rem) * ${max > 0 ? reading.value / max : 0})` }}
        />
      ) : (
        <span aria-hidden className="h-1.5" />
      )}
    </span>
  )
}

type RowProps = {
  id: string
  title: string
  name: string
  notes?: React.ReactNode
  active: boolean
  selected: boolean
  disabled?: boolean
  onPoint: () => void
  onPick: () => void
  children: React.ReactNode
}

function Row({ id, title, name, notes, active, selected, disabled, onPoint, onPick, children }: RowProps) {
  return (
    <div
      id={id}
      role="option"
      aria-selected={selected}
      aria-disabled={disabled || undefined}
      data-active={active || undefined}
      onPointerMove={active ? undefined : onPoint}
      onClick={disabled ? undefined : onPick}
      className={cn("relative flex scroll-mt-12 scroll-mb-2 items-stretch gap-2 rounded-xl px-2.5 transition-colors", active && "bg-muted dark:bg-foreground/6", disabled ? "cursor-default" : "cursor-pointer")}
    >
      <span aria-hidden className="w-4 shrink-0 pt-2.5">{selected && <Check className="size-4" />}</span>
      <span className="min-w-0 flex-1 py-2">
        <span className={cn("block text-sm/5 font-medium wrap-anywhere", disabled && "text-muted-foreground")}>{title}<span className="sr-only">. </span></span>
        <span className="block text-[0.8125rem]/5 text-muted-foreground wrap-anywhere">{name}<span className="sr-only">. </span></span>
        {notes}
      </span>
      {children}
    </div>
  )
}

const pairWidth = "w-36 shrink-0 sm:w-44"

/** Chooses a model by what it is good for, how long it takes and what it costs. Small enough to sit in a prompt box. */
export function ModelPicker({
  models,
  value,
  onValueChange,
  auto,
  levels = [],
  needs = [],
  onNeedsPlan,
  formatCost = (cost) => cost.toLocaleString("en", { maximumSignificantDigits: 3 }),
  basis = "For a typical answer",
  searchFrom = 8,
  disabled,
  className,
  ref,
  ...props
}: ModelPickerProps) {
  const id = React.useId()
  const button = React.useRef<HTMLButtonElement>(null)
  const panel = React.useRef<HTMLDivElement>(null)
  const list = React.useRef<HTMLDivElement>(null)
  const field = React.useRef<HTMLInputElement>(null)
  const [open, setOpen] = React.useState(false)
  const [place, setPlace] = React.useState<React.CSSProperties>({})
  const [search, setSearch] = React.useState("")
  const [goodAt, setGoodAt] = React.useState<string | null>(null)
  const [sort, setSort] = React.useState<Measure | null>(null)
  const [activeId, setActiveId] = React.useState<string | null>(null)
  // What the person asked for last. It comes back after a visit to a model without that level.
  const [wanted, setWanted] = React.useState(value.thinking)

  React.useImperativeHandle(ref, () => button.current!)
  React.useEffect(() => {
    if (value.thinking !== undefined) setWanted(value.thinking)
  }, [value.thinking])

  const isAuto = value.model === AUTO && auto !== undefined
  const chosen = isAuto ? undefined : models.find((model) => model.id === value.model)
  const chosenFit = chosen && fitOf(chosen, needs)
  const chosenLevels = chosen ? levelsOf(chosen, levels) : []
  const chosenLevel = chosen && levelFor(chosen, value.thinking, levels)
  const warnings = chosenFit ? [...chosenFit.problems, ...chosenFit.unknowns] : []

  const nameOf = (modelId: string) => models.find((model) => model.id === modelId)?.name ?? modelId
  const labelOf = (level: string | undefined) => levels.find((entry) => entry.id === level)?.label

  const format: Format = { time: formatSeconds, cost: formatCost }
  const shownLevel = (model: PickerModel) => levelFor(model, model.id === chosen?.id ? chosenLevel : wanted, levels)
  // From all models, so searching and filtering don't change the bars.
  const max = { time: largest(models, "time", shownLevel), cost: largest(models, "cost", shownLevel) }
  const hasEstimates = models.some((model) => (["time", "cost"] as const).some((measure) => readingOf(model, measure, shownLevel(model))?.estimated))

  const subjects = [...new Set(models.flatMap((model) => model.goodAt ?? []))]
  const found = findModels(models, { search, goodAt, sort, wanted, levels }).map((model) => ({ model, fit: fitOf(model, needs) }))
  const groups = [
    { state: "ready", label: "Can do this", entries: found.filter(({ fit }) => fit.state === "ready") },
    { state: "plan", label: "On another plan", entries: found.filter(({ fit }) => fit.state === "plan") },
    { state: "blocked", label: "Can’t be used now", entries: found.filter(({ fit }) => fit.state === "blocked") },
  ].filter((group) => group.entries.length > 0)
  const showAuto = auto !== undefined && !search.trim() && !goodAt
  const order = [...(showAuto ? [AUTO] : []), ...groups.flatMap((group) => group.entries.map(({ model }) => model.id))]
  const active = activeId !== null && order.includes(activeId) ? activeId : order[0]
  const optionId = (modelId: string) => `${id}-option-${modelId}`
  const withSearch = models.length >= searchFrom

  const show = () => {
    setSearch("")
    setGoodAt(null)
    // A choice that no longer fits is not the place to start.
    setActiveId(chosenFit?.state === "blocked" ? null : value.model)
    setOpen(true)
  }
  const close = React.useCallback((focusButton: boolean) => {
    setOpen(false)
    if (focusButton) button.current?.focus()
  }, [])

  // The browser's top layer keeps the list whole inside a prompt box that hides what sticks out.
  React.useLayoutEffect(() => {
    if (!open) return
    panel.current?.showPopover?.()
    const update = () => {
      const from = button.current?.getBoundingClientRect()
      if (!from) return
      const view = window.visualViewport
      const [width, height, top, left] = [view?.width ?? window.innerWidth, view?.height ?? window.innerHeight, view?.offsetTop ?? 0, view?.offsetLeft ?? 0]
      if (width < phoneWidth) {
        // Above the keyboard, if one is open.
        setPlace({ left: left + gap, width: width - 2 * gap, bottom: window.innerHeight - top - height + gap, maxHeight: Math.min(height - 2 * gap, 640) })
        return
      }
      const panelWidth = Math.min(544, width - 2 * gap)
      const above = from.top - top - 2 * gap
      const below = top + height - from.bottom - 2 * gap
      const up = above > below
      setPlace({
        left: Math.max(left + gap, Math.min(from.left, left + width - panelWidth - gap)),
        width: panelWidth,
        maxHeight: Math.max(200, Math.min(576, up ? above : below)),
        ...(up ? { bottom: window.innerHeight - from.top + gap } : { top: from.bottom + gap }),
      })
    }
    update()
    window.addEventListener("resize", update)
    window.addEventListener("scroll", update, true)
    window.visualViewport?.addEventListener("resize", update)
    return () => {
      window.removeEventListener("resize", update)
      window.removeEventListener("scroll", update, true)
      window.visualViewport?.removeEventListener("resize", update)
    }
  }, [open])

  React.useEffect(() => {
    if (!open) return
    // On a touch screen the search field would bring up the keyboard and cover the list.
    const touch = window.matchMedia?.("(pointer: coarse)").matches
    const target = field.current && !touch ? field.current : list.current
    target?.focus({ preventScroll: true })
    list.current?.querySelector("[data-active]")?.scrollIntoView?.({ block: "nearest" })

    const onDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (!panel.current?.contains(target) && !button.current?.contains(target)) close(false)
    }
    document.addEventListener("pointerdown", onDown)
    return () => document.removeEventListener("pointerdown", onDown)
  }, [open, close])

  const canPick = (entry: { model: PickerModel; fit: ReturnType<typeof fitOf> }) =>
    entry.fit.state === "ready" || (entry.fit.state === "plan" && onNeedsPlan !== undefined)

  const pick = (modelId: string) => {
    if (modelId === AUTO && showAuto) {
      onValueChange({ model: AUTO })
      close(true)
      return
    }
    const entry = found.find(({ model }) => model.id === modelId)
    if (!entry || !canPick(entry)) return
    if (entry.fit.state === "plan") onNeedsPlan?.(entry.model)
    else {
      const thinking = levelFor(entry.model, wanted, levels)
      onValueChange(thinking === undefined ? { model: modelId } : { model: modelId, thinking })
    }
    close(true)
  }

  const onListKey = (event: React.KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return
    const inField = event.currentTarget === field.current
    const at = active === undefined ? -1 : order.indexOf(active)
    let next: number | null = null
    if (event.key === "ArrowDown") next = (at + 1) % order.length
    else if (event.key === "ArrowUp") next = (at - 1 + order.length) % order.length
    else if (event.key === "Home" && !inField) next = 0
    else if (event.key === "End" && !inField) next = order.length - 1
    else if (event.key === "Enter" || (event.key === " " && !inField)) {
      event.preventDefault()
      if (active !== undefined) pick(active)
      return
    }
    const target = next === null ? undefined : order[next]
    if (target === undefined) return
    event.preventDefault()
    setActiveId(target)
    document.getElementById(optionId(target))?.scrollIntoView?.({ block: "nearest" })
  }

  const usedText = !auto?.used
    ? "Says which one it used after each answer."
    : auto.used.model === undefined
      ? "The last answer didn’t say which model it used."
      : `Last used ${[nameOf(auto.used.model), labelOf(auto.used.thinking)].filter(Boolean).join(", ")}${auto.used.why ? `: ${auto.used.why}` : "."}`

  const listProps = {
    "aria-activedescendant": active === undefined ? undefined : optionId(active),
    "aria-controls": `${id}-list`,
    onKeyDown: onListKey,
  }

  return (
    <>
      <button
        type="button"
        {...props}
        ref={button}
        data-slot="model-picker"
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => (open ? close(true) : show())}
        className={cn(
          "inline-flex h-8 w-fit max-w-full min-w-0 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-50 aria-expanded:bg-muted dark:hover:bg-foreground/8 dark:aria-expanded:bg-foreground/8",
          focusRing,
          className
        )}
      >
        <span className="sr-only">Model: </span>
        {warnings.length > 0 && <TriangleAlert aria-hidden className="size-3.5 shrink-0 text-attention" />}
        {isAuto ? (
          <>
            <span className="shrink-0">Auto</span>
            {auto.choosing ? (
              <span className={cn("truncate font-normal", shine)}>choosing</span>
            ) : (
              auto.used && (
                <span className={cn("truncate font-normal", auto.used.model === undefined ? "text-attention" : "text-muted-foreground")}>
                  {auto.used.model === undefined ? "model not named" : `used ${nameOf(auto.used.model)}`}
                </span>
              )
            )}
          </>
        ) : chosen ? (
          <>
            <span className="truncate">{chosen.name}</span>
            {chosenLevel && <span className="shrink-0 font-normal text-muted-foreground"><span className="sr-only">, thinking: </span>{labelOf(chosenLevel)}</span>}
          </>
        ) : (
          <span className="truncate text-attention">Choose a model</span>
        )}
        {warnings.length > 0 && <span className="sr-only">. {warnings.join(". ")}</span>}
        <ChevronDown aria-hidden className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", open && "rotate-180")} />
      </button>

      {open && (
        <div
          ref={panel}
          // Without support the attribute could only hide it. It then stays a normal fixed panel.
          popover={"showPopover" in HTMLElement.prototype ? "manual" : undefined}
          role="dialog"
          aria-label="Choose a model"
          data-slot="model-picker-panel"
          onKeyDown={(event) => {
            // The prompt box around it must not react to keys meant for the list.
            event.stopPropagation()
            if (event.key === "Escape" && !event.nativeEvent.isComposing) {
              event.preventDefault()
              close(true)
            }
          }}
          onBlur={(event) => {
            const to = event.relatedTarget as Node | null
            if (to && !event.currentTarget.contains(to) && !button.current?.contains(to)) close(false)
          }}
          // Every side by name: a side that goes missing falls back to the browser's own 0 for popovers.
          style={{ position: "fixed", top: "auto", right: "auto", bottom: "auto", left: "auto", margin: 0, ...place }}
          className="flex animate-agent-in flex-col overflow-hidden rounded-2xl border bg-card p-0 text-left text-sm font-normal text-card-foreground shadow-lift motion-reduce:animate-none max-sm:backdrop:bg-black/30"
        >
          <div className="flex items-center gap-2 border-b px-4">
            {withSearch ? (
              <>
                <Search aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                <input
                  ref={field}
                  type="text"
                  role="combobox"
                  aria-expanded
                  aria-autocomplete="list"
                  aria-label="Search models"
                  placeholder="What do you need it for?"
                  autoComplete="off"
                  spellCheck={false}
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value)
                    setActiveId(null)
                  }}
                  {...listProps}
                  className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground max-sm:text-base"
                />
              </>
            ) : (
              <p className="flex h-11 flex-1 items-center font-medium">Choose a model</p>
            )}
            <button type="button" aria-label="Close" onClick={() => close(true)} className={cn("-mr-2 grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground sm:hidden", focusRing)}>
              <X aria-hidden className="size-4" />
            </button>
          </div>

          {subjects.length > 1 && (
            <div role="group" aria-label="Good at" className="flex shrink-0 gap-1.5 overflow-x-auto px-4 pt-3 pb-1 [scrollbar-width:none]">
              {subjects.map((subject) => (
                <button
                  key={subject}
                  type="button"
                  aria-pressed={goodAt === subject}
                  onClick={() => {
                    setGoodAt(goodAt === subject ? null : subject)
                    setActiveId(null)
                  }}
                  className={cn(
                    "h-7 shrink-0 rounded-md border px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground aria-pressed:border-transparent aria-pressed:bg-primary aria-pressed:text-primary-foreground max-sm:h-9",
                    focusRing
                  )}
                >
                  {subject}
                </button>
              ))}
            </div>
          )}

          {/* The column names scroll along with the list, so they stay above their bars next to a wide scrollbar. */}
          <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="sticky top-0 z-10 flex items-end justify-between gap-2 bg-card px-4 pt-2 pb-1 text-xs/5 text-muted-foreground">
              <p>{basis}.{hasEstimates && " ~ is estimated."}</p>
              <div role="group" aria-label="Sort by" className={cn("flex", pairWidth)}>
                {(["time", "cost"] as const).map((measure) => (
                  <span key={measure} className={cn("flex w-1/2", measure === "time" && "justify-end")}>
                    <button
                      type="button"
                      aria-pressed={sort === measure}
                      aria-label={measure === "time" ? "Fastest first" : "Cheapest first"}
                      onClick={() => {
                        setSort(sort === measure ? null : measure)
                        setActiveId(null)
                      }}
                      className={cn("flex h-6 items-center gap-1 rounded-md px-2 font-medium hover:text-foreground aria-pressed:text-foreground max-sm:h-9", focusRing)}
                    >
                      {measure === "time" ? "Time" : "Cost"}
                      {sort === measure && <ArrowUp aria-hidden className="size-3" />}
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <div
              ref={list}
              id={`${id}-list`}
              role="listbox"
              aria-label="Models"
              tabIndex={withSearch ? -1 : 0}
              {...listProps}
              aria-controls={undefined}
              className="px-1.5 pb-1.5 outline-none"
            >
              {showAuto && (
                <Row
                  id={optionId(AUTO)}
                  title={auto.description ?? "Picks a model for each request"}
                  name="Auto"
                  notes={<span className={cn("block text-[0.8125rem]/5", auto.used && auto.used.model === undefined ? "text-attention" : "text-muted-foreground")}>{usedText}</span>}
                  active={active === AUTO}
                  selected={isAuto}
                  onPoint={() => setActiveId(AUTO)}
                  onPick={() => pick(AUTO)}
                >
                  <span className={cn("self-center text-center text-xs text-muted-foreground", pairWidth)}>Varies</span>
                </Row>
              )}
              {groups.map((group) => {
                const rows = group.entries.map((entry) => {
                  const { model, fit } = entry
                  const level = shownLevel(model)
                  const usable = canPick(entry)
                  return (
                    <Row
                      key={model.id}
                      id={optionId(model.id)}
                      title={model.goodFor}
                      name={[model.name, model.maker].filter(Boolean).join(", ")}
                      notes={[...fit.problems, ...fit.unknowns].map((text) => (
                        <span key={text} className={cn("block text-[0.8125rem]/5", fit.unknowns.includes(text) ? "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden" : "text-foreground")}>
                          {text}
                          {fit.state === "plan" && usable && fit.problems.includes(text) && <>. <span className="underline decoration-foreground/30 underline-offset-3">See plans</span></>}
                          <span className="sr-only">. </span>
                        </span>
                      ))}
                      active={active === model.id}
                      selected={chosen?.id === model.id}
                      disabled={!usable}
                      onPoint={() => setActiveId(model.id)}
                      onPick={() => pick(model.id)}
                    >
                      <span className={cn("relative flex items-center py-2", pairWidth, group.state === "blocked" && "opacity-50")}>
                        <span aria-hidden className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-foreground/20" />
                        <Half measure="time" reading={readingOf(model, "time", level)} max={max.time} format={format} />
                        <Half measure="cost" reading={readingOf(model, "cost", level)} max={max.cost} format={format} />
                      </span>
                    </Row>
                  )
                })
                // One group needs no heading, unless it is about models that can't be used.
                if (groups.length === 1 && group.state === "ready") return <React.Fragment key={group.state}>{rows}</React.Fragment>
                return (
                  <div key={group.state} role="group" aria-labelledby={`${id}-${group.state}`}>
                    <p id={`${id}-${group.state}`} className="px-2.5 pt-3 pb-1 text-xs/5 font-medium text-muted-foreground">{group.label}</p>
                    {rows}
                  </div>
                )
              })}
            </div>
            {found.length === 0 && (
              <div className="px-4 pt-1 pb-5 text-center text-muted-foreground">
                <p className="wrap-anywhere">No model matches{search.trim() ? ` “${search.trim()}”` : " this"}{goodAt && search.trim() ? ` in ${goodAt}` : ""}.</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch("")
                    setGoodAt(null)
                    ;(field.current ?? list.current)?.focus()
                  }}
                  className={cn("mt-2 h-8 rounded-lg border px-3 text-[0.8125rem] font-medium text-foreground hover:bg-muted", focusRing)}
                >
                  Show all
                </button>
              </div>
            )}
          </div>
          <p role="status" className="sr-only">{found.length === 1 ? "1 model" : `${found.length} models`}</p>

          {levels.length > 0 && (chosen || isAuto) && (
            <div className="shrink-0 border-t px-4 py-3">
              {chosen && chosenLevels.length > 0 ? (
                <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <legend className="contents">
                    <span className="min-w-0 flex-1 text-[0.8125rem]/5 font-medium">How much {chosen.name} thinks</span>
                  </legend>
                  <div className="grid h-9 auto-cols-fr grid-flow-col rounded-lg bg-muted p-0.5 max-sm:h-11 max-sm:w-full dark:bg-foreground/6">
                    {levels.map((level) => (
                      <label
                        key={level.id}
                        className={cn(
                          "grid cursor-pointer place-items-center rounded-md border border-transparent px-3 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:text-foreground has-checked:border-border has-checked:bg-background has-checked:text-foreground has-checked:shadow-xs has-focus-visible:outline-2 has-focus-visible:outline-ring has-disabled:cursor-default has-disabled:line-through has-disabled:opacity-50 dark:has-checked:bg-foreground/12"
                        )}
                      >
                        <input
                          type="radio"
                          name={`${id}-thinking`}
                          value={level.id}
                          checked={level.id === chosenLevel}
                          disabled={!chosenLevels.includes(level)}
                          onChange={() => onValueChange({ model: chosen.id, thinking: level.id })}
                          className="sr-only"
                        />
                        {level.label}
                      </label>
                    ))}
                  </div>
                  {/* On its own line, so a longer text doesn't move the control. */}
                  <p className="w-full text-[0.8125rem]/5 text-muted-foreground">{levels.find((level) => level.id === chosenLevel)?.description}</p>
                </fieldset>
              ) : (
                <p className="text-[0.8125rem]/5 text-muted-foreground">{chosen ? `${chosen.name} has no setting for how much it thinks.` : "Auto also decides how much to think."}</p>
              )}
            </div>
          )}
        </div>
      )}
    </>
  )
}
