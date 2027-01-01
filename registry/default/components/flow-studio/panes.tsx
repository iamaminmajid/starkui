"use client"

import * as React from "react"
import { ArrowRight, Check, ChevronLeft, ChevronRight, Info, LoaderCircle, Trash2, X } from "lucide-react"

import {
  canConnect,
  endingName,
  kindOf,
  missingIn,
  nextAt,
  stepAt,
  verdictOn,
  waysOf,
  type Flow,
  type FlowEdit,
  type Result,
  type ResultGroup,
  type Setting,
  type Spot,
  type Step,
  type StepKind,
  type Trace,
  type Value,
  type Verdicts,
} from "@/registry/default/lib/flow-studio/flow"
import { DoubtMark, field, flagged, focusRing, mainButton, plainButton, plural, quietButton, Sample, shine, small } from "@/registry/default/components/flow-studio/parts"
import { cn } from "@/lib/utils"

const Title = ({ children }: { children: React.ReactNode }) => <h4 className="text-xs text-muted-foreground">{children}</h4>
const rowButton = cn("-mx-1.5 block w-[calc(100%+0.75rem)] rounded-lg px-1.5 py-1 text-left text-xs/4.5 transition-colors hover:bg-muted pointer-coarse:py-2", focusRing, "focus-visible:-outline-offset-2")
const list = "-mx-1.5 max-h-48 overflow-x-hidden overflow-y-auto px-1.5 [scrollbar-width:thin]"
const iconButton = cn(quietButton, "size-8 px-0 pointer-coarse:w-10")

/* Work that ended in the same way */

/** One mark for each piece of work. Filled once somebody said it is right. */
const Looked = ({ results, verdicts }: { results: Result[]; verdicts: Verdicts }) => (
  <span aria-hidden className="flex h-5 max-w-20 flex-wrap items-center justify-end gap-1 overflow-hidden">
    {results.map((result) => {
      const verdict = verdictOn(result, verdicts)
      return <span key={result.item.id} className={cn("h-4 w-1 rounded-full", verdict?.right ? "bg-foreground/25" : verdict ? "bg-attention" : "bg-foreground")} />
    })}
  </span>
)

export function GroupPane({ group, full, verdicts, stepName, asking, notAnswered, waiting, onOpen, onPick, onRight, onAsk, onStop }: {
  group: ResultGroup
  full: boolean
  verdicts: Verdicts
  stepName?: string
  asking: boolean
  notAnswered: number
  /** How many can still be asked. */
  waiting: number
  onOpen: () => void
  onPick: (id: string) => void
  onRight: (results: Result[]) => void
  onAsk: () => void
  onStop: () => void
}) {
  const untested = group.state === "untested"
  const count = group.results.length
  const left = group.results.filter((result) => !verdictOn(result, verdicts))
  const changed = group.state === "different" && group.from !== group.to
  const word = untested ? "not tested" : group.state === "failed" ? (count === 1 ? "error" : "errors") : count === 1 ? "ends differently" : "end differently"
  const top = changed ? (
    <>
      {group.from} <ArrowRight aria-label="becomes" className="mb-px inline size-3" /> <span className="text-foreground">{group.to}</span>
    </>
  ) : (
    (stepName ?? group.title)
  )
  return (
    <>
      <button type="button" aria-expanded={full} onClick={onOpen} className={cn("block w-full rounded-lg text-left", focusRing)}>
        <span className="block truncate text-xs/4 text-muted-foreground">{top}</span>
        <span className="mt-1.5 flex h-7 items-center gap-2">
          {untested && <span aria-hidden className="size-2 shrink-0 rounded-full bg-attention" />}
          <span className="text-2xl/7 font-semibold tracking-tight">{count}</span>
          <span className="mr-auto text-[0.8125rem] font-medium">{word}</span>
          {!untested && <Looked results={group.results} verdicts={verdicts} />}
        </span>
      </button>
      {full && (untested || !changed) && <p className="mt-2 text-xs/4.5 text-pretty text-muted-foreground">{group.title}</p>}
      {(untested ? waiting > 0 || asking : left.length > 0) && (
        <div className="mt-2.5 flex items-center gap-2">
          {untested ? (
            <Ask asking={asking} notAnswered={notAnswered} onAsk={onAsk} onStop={onStop} />
          ) : (
            <button type="button" onClick={() => onRight(left)} className={plainButton}>
              <Check aria-hidden /> {left.length === 1 ? "Right" : "All right"}
            </button>
          )}
        </div>
      )}
      {full && (
        <ul aria-label="Past work" className={cn(list, "mt-2.5 border-t pt-1.5")}>
          {group.results.map((result) => {
            const verdict = verdictOn(result, verdicts)
            return (
              <li key={result.item.id}>
                <button type="button" onClick={() => onPick(result.item.id)} className={rowButton}>
                  <span className="flex items-center gap-2">
                    <span className="min-w-0 truncate">{result.item.label}</span>
                    {verdict && (verdict.right ? <Check aria-label="Right" className="size-3.5 shrink-0" /> : <X aria-label="Wrong" className="size-3.5 shrink-0 text-attention" />)}
                    <span className="ml-auto shrink-0 text-muted-foreground">{result.item.detail}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

/** Asks the AI about work whose question changed. */
const Ask = ({ asking, notAnswered, onAsk, onStop }: { asking: boolean; notAnswered: number; onAsk: () => void; onStop: () => void }) => (
  <>
    <button type="button" onClick={asking ? onStop : onAsk} className={plainButton}>
      {asking ? "Stop" : "Ask again"}
    </button>
    {asking ? <span className={cn("text-[0.8125rem] font-medium", shine)}>Asking</span> : notAnswered > 0 && <span className={cn("text-xs", flagged)}>{notAnswered} got no answer</span>}
  </>
)

/* One step */

function NumberField({ setting, step, past, onChange }: { setting: Extract<Setting, { type: "number" }>; step: Step; past: { value: number; result: Result }[]; onChange: (value: Value) => void }) {
  const id = React.useId()
  const { min, max, step: by = 1 } = setting.range(step.settings)
  const value = step.settings[setting.id]
  const now = typeof value === "number" ? value : min
  const show = (number: number) => setting.format?.(number, step.settings) ?? String(number)
  // The browser keeps the round handle inside the track, so the marks have to stay inside by the same amount.
  const place = (number: number) => `calc(${Math.min(1, Math.max(0, (number - min) / (max - min || 1)))} * (100% - 16px) + 8px)`
  const stacks = new Map<string, number>()
  const outside = past.filter((one) => one.value > max || one.value < min).length
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-xs text-muted-foreground">
          {setting.label}
        </label>
        <output htmlFor={id} className="text-2xl/7 font-semibold tracking-tight">
          {show(now)}
        </output>
      </div>
      {past.length > 0 && (
        <div aria-hidden className="relative mt-1 h-14">
          {past.map(({ value: number, result }) => {
            const slot = String(Math.round(((number - min) / (max - min || 1)) * 60))
            const level = stacks.get(slot) ?? 0
            stacks.set(slot, level + 1)
            return (
              <span
                key={result.item.id}
                title={`${result.item.label}, ${show(number)}`}
                className={cn("absolute h-2 w-[3px] -translate-x-1/2 rounded-full transition-colors", result.state === "untested" ? "bg-attention" : result.state === "same" ? "bg-foreground/25" : "bg-foreground")}
                style={{ left: place(number), bottom: 2 + Math.min(level, 4) * 10 }}
              />
            )
          })}
          <span className="absolute inset-y-0 w-px bg-foreground" style={{ left: place(now) }} />
        </div>
      )}
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={by}
        value={now}
        aria-valuetext={show(now)}
        onChange={(event) => onChange(Number(event.target.value))}
        className={cn(
          "block h-4 w-full cursor-pointer appearance-none rounded-full bg-transparent pointer-coarse:h-8",
          "[&::-webkit-slider-runnable-track]:h-1 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-foreground/15 [&::-moz-range-track]:h-1 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-foreground/15",
          "[&::-webkit-slider-thumb]:-mt-1.5 [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-foreground [&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-foreground",
          focusRing
        )}
      />
      <div className="mt-1 flex justify-between text-xs text-muted-foreground">
        <span>{show(min)}</span>
        {outside > 0 && <span>{outside} off the scale</span>}
        <span>{show(max)}</span>
      </div>
    </div>
  )
}

function SettingField({ setting, step, past, onChange }: { setting: Setting; step: Step; past: { value: number; result: Result }[]; onChange: (value: Value) => void }) {
  const id = React.useId()
  if (setting.type === "number") return <NumberField setting={setting} step={step} past={past} onChange={onChange} />
  const value = String(step.settings[setting.id] ?? "")
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs text-muted-foreground">
        {setting.label}
      </label>
      {setting.type === "choice" ? (
        <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className={cn(field, "h-9 pointer-coarse:h-11")}>
          {!setting.options.some((option) => option.value === value) && <option value={value}>Choose one</option>}
          {setting.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : setting.long ? (
        <textarea id={id} rows={3} value={value} onChange={(event) => onChange(event.target.value)} className={cn(field, "block resize-y py-2")} />
      ) : (
        <input id={id} value={value} onChange={(event) => onChange(event.target.value)} className={cn(field, "h-9 pointer-coarse:h-11")} />
      )}
      {setting.type === "text" && setting.hint && <p className="mt-1 text-xs text-pretty text-muted-foreground">{setting.hint}</p>}
    </div>
  )
}

export function StepPane({ flow, kinds, step, results, edit, untried, waiting, asking, notAnswered, onAsk, onStop, onSetting, onRename, onRemove, onConnect, onPick }: {
  flow: Flow
  kinds: StepKind[]
  step: Step
  results: Result[]
  edit?: FlowEdit
  untried: boolean
  /** How much past work waits here to be asked again. */
  waiting: number
  asking: boolean
  notAnswered: number
  onAsk: () => void
  onStop: () => void
  onSetting: (setting: string, value: Value) => void
  onRename: (name: string) => void
  onRemove: () => void
  onConnect: (spot: Spot, to: string | null) => void
  onPick: (id: string) => void
}) {
  const kind = kindOf(kinds, step)
  const missing = missingIn(kinds, step)
  const nameId = React.useId()
  const moreId = React.useId()
  const [more, setMore] = React.useState<"about" | "here" | "ways" | "edits" | null>(null)
  const here = results.flatMap((result) => {
    const hop = result.after.hops.find((one) => one.stepId === step.id)
    if (hop) return [{ result, data: hop.data, way: hop.way, note: hop.note, doubt: hop.doubt, open: false }]
    const { end } = result.after
    return end.type !== "done" && end.stepId === step.id ? [{ result, data: end.data, way: undefined, note: end.why, doubt: undefined, open: end.type !== "failed" }] : []
  })
  const ways = waysOf(kinds, step)
  const settings = (kind?.settings ?? []).filter((setting) => setting.show?.(step.settings) !== false)
  const tab = (id: NonNullable<typeof more>, label: React.ReactNode) => (
    <button type="button" aria-expanded={more === id} aria-controls={moreId} onClick={() => setMore(more === id ? null : id)} className={cn(quietButton, "h-7 px-2 text-xs", more === id && "bg-foreground/6 text-foreground")}>
      {label}
    </button>
  )
  return (
    <>
      <div className="flex items-center">
        <label htmlFor={nameId} className="sr-only">
          Name of this step
        </label>
        <input
          id={nameId}
          value={step.name}
          onChange={(event) => onRename(event.target.value)}
          onBlur={() => !step.name.trim() && onRename(kind?.label ?? step.id)}
          className={cn("-ml-1.5 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-semibold hover:border-input pointer-coarse:text-base", focusRing)}
        />
        <button type="button" aria-label="About this step" aria-expanded={more === "about"} aria-controls={moreId} onClick={() => setMore(more === "about" ? null : "about")} className={iconButton}>
          <Info aria-hidden />
        </button>
        <button type="button" aria-label={`Remove ${step.name}`} onClick={onRemove} className={cn(iconButton, "-mr-1.5")}>
          <Trash2 aria-hidden />
        </button>
      </div>
      {settings.length > 0 && (
        <div className="mt-2 space-y-3">
          {settings.map((setting) => (
            <SettingField
              key={setting.id}
              setting={setting}
              step={step}
              onChange={(value) => onSetting(setting.id, value)}
              past={
                setting.type === "number"
                  ? here.flatMap(({ data, result }) => {
                      const value = setting.reads?.(data, step.settings)
                      return value === undefined ? [] : [{ value, result }]
                    })
                  : []
              }
            />
          ))}
        </div>
      )}
      {(missing.length > 0 || untried || kind?.blind) && (
        <ul className="mt-3 space-y-1 text-xs/4.5">
          {missing.length > 0 && <li className={flagged}>Still to fill in: {missing.join(", ")}</li>}
          {untried && <li className="flex gap-1.5"><DoubtMark /> No past work got through here</li>}
          {kind?.blind && <li className="flex gap-1.5"><DoubtMark /><span><span className="sr-only">Can’t be tested: </span>{kind.blind}</span></li>}
        </ul>
      )}
      {waiting > 0 && (
        <div className="mt-3 flex items-center gap-2">
          <span className={cn("mr-auto text-[0.8125rem]", flagged)}>
            <span className="font-semibold">{waiting}</span> not tested
          </span>
          <Ask asking={asking} notAnswered={notAnswered} onAsk={onAsk} onStop={onStop} />
        </div>
      )}
      <div className="mt-3 -mb-1 flex gap-0.5 border-t pt-2">
        {tab("here", `${here.length} came here`)}
        {ways.length > 0 && tab("ways", "Leads to")}
        {edit && edit.details.length > 0 && tab("edits", plural(edit.details.length, "edit"))}
      </div>
      <div id={moreId} hidden={more === null} className="pt-2">
        {more === "about" && <p className="text-xs/4.5 text-pretty text-muted-foreground">{kind?.about}</p>}
        {more === "ways" && (
          <div className="space-y-1.5">
            {ways.map((way) => (
              <Goes key={way.id} flow={flow} spot={{ from: step.id, way: way.id }} label={way.label} onConnect={onConnect} />
            ))}
          </div>
        )}
        {more === "edits" && (
          <ul className="space-y-1 text-xs/4.5">
            {edit?.details.map((text) => (
              <li key={text} className="wrap-anywhere">
                {text}
              </li>
            ))}
          </ul>
        )}
        {more === "here" && (
          <ul aria-label="Past work" className={list}>
            {here.map(({ result, way, note, doubt, open }) => (
              <li key={result.item.id}>
                <button type="button" title={doubt ?? note} onClick={() => onPick(result.item.id)} className={rowButton}>
                  <span className="flex items-center gap-2">
                    <span className="min-w-0 truncate">{result.item.label}</span>
                    {(open || doubt) && <DoubtMark className="size-3.5" />}
                    <span className="ml-auto shrink-0 text-muted-foreground">{open ? "Not tested" : (ways.find((one) => one.id === way)?.label ?? result.item.detail)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}

function Goes({ flow, spot, label, onConnect }: { flow: Flow; spot: Spot; label?: string; onConnect: (spot: Spot, to: string | null) => void }) {
  const id = React.useId()
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className={cn("w-24 shrink-0 truncate text-[0.8125rem]", !label && "sr-only")}>
        {label ?? "Next step"}
      </label>
      <select id={id} value={nextAt(flow, spot) ?? ""} onChange={(event) => onConnect(spot, event.target.value || null)} className={cn(field, "h-9 pointer-coarse:h-11")}>
        <option value="">Ends here</option>
        {flow.steps
          .filter((step) => nextAt(flow, spot) === step.id || canConnect(flow, spot, step.id))
          .map((step) => (
            <option key={step.id} value={step.id}>
              {step.name}
            </option>
          ))}
      </select>
    </div>
  )
}

/* A place between two steps */

export function WayPane({ flow, kinds, spot, moving, icons = {}, onAdd, onConnect, onMove }: {
  flow: Flow
  kinds: StepKind[]
  spot: Spot
  /** The steps that can move here. */
  moving: Step[]
  icons?: Record<string, React.ReactNode>
  onAdd: (kind: StepKind) => void
  onConnect: (spot: Spot, to: string | null) => void
  onMove: (id: string) => void
}) {
  const id = React.useId()
  const [about, setAbout] = React.useState<string | null>(null)
  const step = stepAt(flow, spot.from)
  const way = step && waysOf(kinds, step).find((one) => one.id === spot.way)?.label
  return (
    <>
      <h3 className="text-sm font-semibold">Add a step</h3>
      <ul className="-mx-1.5 mt-1.5 grid grid-cols-2 gap-x-1">
        {kinds.map((kind) => (
          <li key={kind.id}>
            <button
              type="button"
              aria-description={kind.about}
              onClick={() => onAdd(kind)}
              onFocus={() => setAbout(kind.about)}
              onPointerEnter={() => setAbout(kind.about)}
              className={cn("flex h-9 w-full items-center gap-2 rounded-lg px-1.5 text-left text-[0.8125rem] font-medium transition-colors hover:bg-muted pointer-coarse:h-11 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:stroke-[1.75] [&_svg]:text-muted-foreground", focusRing, "focus-visible:-outline-offset-2")}
            >
              {icons[kind.id]}
              <span className="truncate">{kind.label}</span>
            </button>
          </li>
        ))}
      </ul>
      {/* Always two lines high, so nothing jumps while the pointer moves over the steps. */}
      <p aria-hidden className="mt-1.5 line-clamp-2 h-9 text-xs/4.5 text-muted-foreground">
        {about ?? `After ${step?.name ?? flow.trigger}${way ? `, ${way}` : ""}`}
      </p>
      <div className="mt-2 space-y-1.5 border-t pt-3">
        <Goes flow={flow} spot={spot} label="Or lead to" onConnect={onConnect} />
        {moving.length > 0 && (
          <div className="flex items-center gap-2">
            <label htmlFor={id} className="w-24 shrink-0 text-[0.8125rem]">
              Or move here
            </label>
            <select id={id} value="" onChange={(event) => event.target.value && onMove(event.target.value)} className={cn(field, "h-9 pointer-coarse:h-11")}>
              <option value="">Choose</option>
              {moving.map((one) => (
                <option key={one.id} value={one.id}>
                  {one.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </>
  )
}

/* One piece of past work */

/** What a version does with it. The reasons and the exact words only show when asked for. */
function Route({ title, look, flow, kinds, trace, shared, why }: { title: string; look: React.ReactNode; flow: Flow; kinds: StepKind[]; trace: Trace; shared: number; why: boolean }) {
  const { end } = trace
  return (
    <div className="min-w-0">
      <h4 className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {look} {title}
      </h4>
      <ol className="mt-1.5 space-y-1 text-xs/4.5">
        {trace.hops.slice(why ? 0 : shared).map((hop) => {
          const step = stepAt(flow, hop.stepId)!
          const way = waysOf(kinds, step).find((one) => one.id === hop.way)?.label
          return (
            <li key={hop.stepId}>
              <span className={cn(hop.does.length > 0 && "font-medium")}>{step.name}</span> {way && <span className="font-medium">{way}</span>}
              {hop.doubt && !why && <DoubtMark className="ml-1 size-3.5 align-[-2px]" title={hop.doubt} />}
              {why && hop.note && <span className="block text-muted-foreground">{hop.note}</span>}
              {why && hop.doubt && (
                <span className="flex gap-1.5">
                  <DoubtMark className="mt-px size-3.5" />
                  <span>{hop.doubt}</span>
                </span>
              )}
              {why && hop.does.map((effect) => <span key={effect.text} className="block wrap-anywhere text-muted-foreground">{effect.text}</span>)}
            </li>
          )
        })}
        {end.type !== "done" && (
          <li>
            <span className={cn("font-medium", end.type !== "failed" && flagged)}>
              {stepAt(flow, end.stepId)?.name} {end.type === "failed" ? "fails" : "not tested"}
            </span>
            {(why || end.type === "failed") && <span className="block text-muted-foreground">{end.why}</span>}
          </li>
        )}
        {end.type === "done" && trace.hops.length <= shared && !why && <li>{endingName(trace)}</li>}
      </ol>
    </div>
  )
}

export function WorkPane({ published, draft, kinds, result, verdicts, onVerdict, onBack, renderWork }: {
  published: Flow
  draft: Flow
  kinds: StepKind[]
  result: Result
  verdicts: Verdicts
  onVerdict: (right: boolean | null) => void
  onBack?: () => void
  renderWork?: (result: Result["item"]) => React.ReactNode
}) {
  const [why, setWhy] = React.useState(false)
  const verdict = verdictOn(result, verdicts)
  const { item, state, before, after } = result
  const say = { same: "Ends the same", different: "Ends differently", untested: "Not tested", failed: "Would fail" }[state]
  let shared = 0
  while (shared < before.hops.length && before.hops[shared]!.stepId === after.hops[shared]?.stepId && before.hops[shared]!.way === after.hops[shared]?.way) shared++
  return (
    <>
      <div className="flex items-center gap-1">
        {onBack && (
          <button type="button" aria-label="Back" onClick={onBack} className={cn(iconButton, "-ml-2")}>
            <ChevronLeft aria-hidden />
          </button>
        )}
        <h3 className="mr-auto flex min-w-0 items-center gap-2 text-sm font-semibold">
          <span className="truncate">{item.label}</span> <span className="shrink-0 text-xs font-normal text-muted-foreground">{say}</span>
        </h3>
        <span className="shrink-0 text-[0.8125rem]">{item.detail}</span>
      </div>
      {renderWork && <div className="mt-2">{renderWork(item)}</div>}
      <div className="mt-3 grid grid-cols-2 gap-4">
        <Route title="Live" look={<LiveLine />} flow={published} kinds={kinds} trace={before} shared={state === "same" ? 0 : shared} why={why} />
        <Route title="Yours" look={<Sample look={state === "failed" ? "different" : state} />} flow={draft} kinds={kinds} trace={after} shared={state === "same" ? 0 : shared} why={why} />
      </div>
      {result.offRecord && (
        <p className="mt-3 flex gap-1.5 text-xs/4.5">
          <DoubtMark className="mt-px" />
          <span>
            Really happened: {item.past?.did?.length ? item.past.did.join(", ") : "nothing"}
            {why && <span className="block text-muted-foreground">Even for the live version, the test says something else. Don’t rely on it here.</span>}
          </span>
        </p>
      )}
      <div className="mt-3 flex items-center gap-1.5 border-t pt-3">
        {(state === "different" || state === "failed") && (
          <div role="group" aria-label="Is this what you want?" className="flex gap-1.5">
            {([true, false] as const).map((right) => {
              const on = verdict?.right === right
              return (
                <button key={String(right)} type="button" aria-pressed={on} onClick={() => onVerdict(on ? null : right)} className={on ? mainButton : plainButton}>
                  {right ? <Check aria-hidden /> : <X aria-hidden />} {right ? "Right" : "Wrong"}
                </button>
              )
            })}
          </div>
        )}
        <button type="button" aria-expanded={why} onClick={() => setWhy(!why)} className={cn(quietButton, "ml-auto", why && "bg-foreground/6 text-foreground")}>
          Why
        </button>
      </div>
      {verdict && !verdict.right && <p className={cn("mt-2 text-xs/4.5", flagged)}>Blocks publishing until it ends another way</p>}
    </>
  )
}

/** Looks like the line of the live version on the canvas. */
const LiveLine = () => (
  <svg aria-hidden viewBox="0 0 20 8" className="h-2 w-5 shrink-0">
    <path d="M1 4H14" fill="none" strokeWidth={2} strokeDasharray="0.5 3.5" strokeLinecap="round" className="stroke-foreground" />
    <circle cx={16.5} cy={4} r={2.4} strokeWidth={1.4} fill="none" className="stroke-foreground" />
  </svg>
)

/* What the test left open, and publishing */

export type OpenPoint = {
  key: string
  /** A short name. */
  label: string
  /** The full sentence. */
  text: string
  count?: number
  pick?: () => void
}

export function PointList({ points, label }: { points: OpenPoint[]; label: string }) {
  const [open, setOpen] = React.useState<string | null>(null)
  return (
    <ul aria-label={label}>
      {points.map((point) => (
        <li key={point.key} className="flex items-start">
          <button type="button" aria-expanded={open === point.key} onClick={() => setOpen(open === point.key ? null : point.key)} className={cn(rowButton, "min-w-0 flex-1")}>
            <span className="flex gap-2">
              <span className="w-5 shrink-0 text-right font-semibold">{point.count}</span>
              <span className={cn("min-w-0", open !== point.key && "truncate")}>{open === point.key ? point.text : point.label}</span>
            </span>
          </button>
          {point.pick && (
            <button type="button" aria-label={`Show ${point.label}`} onClick={point.pick} className={cn(quietButton, "-mr-1.5 ml-1 h-6.5 w-7 px-0 pointer-coarse:h-9")}>
              <ChevronRight aria-hidden />
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}

export function PublishPane({ edits, points, blockers, busy, failed, onPublish }: {
  edits: FlowEdit[]
  /** What the test could not show. */
  points: OpenPoint[]
  /** What has to be solved first. */
  blockers: OpenPoint[]
  busy: boolean
  failed: string | null
  onPublish: () => void
}) {
  return (
    <>
      <h3 className="text-sm font-semibold">{edits.length ? plural(edits.length, "changed step") : "Nothing to publish"}</h3>
      {edits.length > 0 && (
        <>
          <ul className={cn(list, "mt-2 space-y-1.5 text-xs/4.5")}>
            {edits.map((edit) => (
              <li key={edit.stepId}>
                <span className="font-medium">{edit.name}</span> {edit.what !== "changed" && <span className="text-muted-foreground">{edit.what}</span>}
                {edit.details.map((text) => (
                  <span key={text} className="block wrap-anywhere text-muted-foreground">
                    {text}
                  </span>
                ))}
              </li>
            ))}
          </ul>
          {blockers.length > 0 && (
            <div className="mt-3 border-t pt-2.5">
              <Title>
                <span className={flagged}>Solve first</span>
              </Title>
              <PointList points={blockers} label="Solve first" />
            </div>
          )}
          {points.length > 0 && (
            <div className="mt-3 border-t pt-2.5">
              <h4 className="flex items-center gap-1.5 text-xs">
                <DoubtMark /> Not checked
              </h4>
              <div className="mt-1">
                <PointList points={points} label="Not checked" />
              </div>
            </div>
          )}
          {/* Not `disabled` while busy: that would drop keyboard focus. */}
          <button type="button" disabled={blockers.length > 0} aria-disabled={busy} onClick={() => !busy && onPublish()} className={cn(mainButton, "mt-3 w-full")}>
            {busy && <LoaderCircle aria-hidden className="animate-spin" />}
            {busy ? "Publishing" : points.length ? "Publish anyway" : "Publish"}
          </button>
          <p role="status" className={cn(small, "text-pretty", failed && "mt-2")}>
            {failed}
          </p>
        </>
      )}
    </>
  )
}
