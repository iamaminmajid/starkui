"use client"

import * as React from "react"
import { ArrowRight, Check, ChevronRight, LoaderCircle, Trash2, X } from "lucide-react"

import {
  canConnect,
  endingName,
  kindOf,
  missingIn,
  nextAt,
  stepAt,
  START,
  verdictOn,
  waysOf,
  type Effect,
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
} from "@/registry/pro/flow-studio/flow"
import { field, focusRing, mainButton, plainButton, plural, quietButton, Sample, small } from "@/registry/pro/flow-studio/parts"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

const Title = ({ children }: { children: React.ReactNode }) => <h4 className="text-xs font-medium text-muted-foreground">{children}</h4>

/* Results */

export function GroupRow({ group, open, verdicts, picked, stepName, onOpen, onPick, onVerdict }: {
  group: ResultGroup
  open: boolean
  verdicts: Verdicts
  picked: string | null
  stepName?: string
  onOpen: () => void
  onPick: (id: string) => void
  onVerdict: (results: Result[], right: boolean | null) => void
}) {
  const id = React.useId()
  const untested = group.state === "untested"
  const said = group.results.map((result) => verdictOn(result, verdicts))
  const left = said.filter((verdict) => !verdict).length
  const wrong = said.filter((verdict) => verdict && !verdict.right).length
  return (
    <li>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={onOpen} className={cn("flex w-full items-start gap-2.5 px-4 py-2.5 text-left transition-colors hover:bg-muted sm:px-5", focusRing, "focus-visible:-outline-offset-2")}>
        <span className="flex h-5 items-center">
          <Sample look={untested ? "untested" : "different"} />
        </span>
        <span className={cn("w-6 shrink-0 text-right text-sm/5 font-semibold", untested && "text-attention")}>{group.results.length}</span>
        <span className="min-w-0 flex-1 text-sm/5">
          {group.state === "different" && group.from !== group.to ? (
            <>
              <span className="text-muted-foreground">{group.from}</span> <ArrowRight aria-label="becomes" className="inline size-3.5 text-muted-foreground" /> <span className="font-medium">{group.to}</span>
            </>
          ) : (
            <span className="text-pretty">
              {stepName && <span className="font-medium">{stepName}. </span>}
              {group.title}
            </span>
          )}
          {!untested && (left < group.results.length || wrong > 0) && (
            <span className="block text-[0.8125rem]/5 text-muted-foreground">{wrong > 0 ? `${wrong} marked wrong` : left > 0 ? `${left} still to look at` : "All looked at"}</span>
          )}
        </span>
        <ChevronRight aria-hidden className={cn("mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", open && "rotate-90")} />
      </button>
      <div id={id} hidden={!open} className="pb-2">
        <ul>
          {group.results.map((result, index) => {
            const verdict = said[index]
            return (
              <li key={result.item.id}>
                <button
                  type="button"
                  aria-current={picked === result.item.id ? "true" : undefined}
                  onClick={() => onPick(result.item.id)}
                  className={cn("flex w-full items-center gap-2 py-1.5 pr-4 pl-10 text-left text-[0.8125rem]/5 hover:bg-muted sm:pr-5 sm:pl-11 pointer-coarse:py-2.5", picked === result.item.id && "bg-muted", focusRing, "focus-visible:-outline-offset-2")}
                >
                  <span className="min-w-0 truncate">{result.item.label}</span>
                  {verdict && (verdict.right ? <Check aria-label="Right" className="size-3.5 shrink-0 text-success" /> : <X aria-label="Wrong" className="size-3.5 shrink-0 text-attention" />)}
                  <span className="ml-auto shrink-0 text-muted-foreground">{result.item.detail}</span>
                </button>
              </li>
            )
          })}
        </ul>
        {!untested && (
          <div className="flex gap-1.5 pt-1.5 pl-10 sm:pl-11">
            {left > 0 && (
              <button type="button" onClick={() => onVerdict(group.results.filter((result) => !verdictOn(result, verdicts)), true)} className={plainButton}>
                <Check aria-hidden /> {left === 1 ? "This is right" : `These ${left} are right`}
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  )
}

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
        <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
          {setting.label}
        </label>
        <output htmlFor={id} className="text-xl/7 font-semibold tracking-tight">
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
        {past.length > 0 && <span>Each mark is one from the past{outside > 0 && `, ${outside} off the scale`}</span>}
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
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-muted-foreground">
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

export function StepPane({ flow, kinds, step, results, edit, untried, onSetting, onRename, onRemove, onConnect, onPick }: {
  flow: Flow
  kinds: StepKind[]
  step: Step
  results: Result[]
  edit?: FlowEdit
  untried: boolean
  onSetting: (setting: string, value: Value) => void
  onRename: (name: string) => void
  onRemove: () => void
  onConnect: (spot: Spot, to: string | null) => void
  onPick: (id: string) => void
}) {
  const kind = kindOf(kinds, step)
  const missing = missingIn(kinds, step)
  const nameId = React.useId()
  const here = results.flatMap((result) => {
    const hop = result.after.hops.find((one) => one.stepId === step.id)
    if (hop) return [{ result, data: hop.data, way: hop.way, note: hop.note, doubt: hop.doubt, open: false }]
    const { end } = result.after
    return end.type !== "done" && end.stepId === step.id ? [{ result, data: end.data, way: undefined, note: end.why, doubt: undefined, open: end.type !== "failed" }] : []
  })
  const ways = waysOf(kinds, step)
  return (
    <div className="grid gap-x-8 gap-y-6 p-4 sm:p-5 @2xl:grid-cols-2">
      <div className="min-w-0 space-y-5">
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <label htmlFor={nameId} className="sr-only">
              Name of this step
            </label>
            <input id={nameId} value={step.name} onChange={(event) => onRename(event.target.value)} onBlur={() => !step.name.trim() && onRename(kind?.label ?? step.id)} className={cn("-ml-2 w-full rounded-lg border border-transparent bg-transparent px-2 py-0.5 text-base font-semibold hover:border-input", focusRing)} />
            <p className={cn(small, "text-pretty text-muted-foreground")}>{kind?.about}</p>
          </div>
          <button type="button" aria-label={`Remove ${step.name}`} onClick={onRemove} className={quietButton}>
            <Trash2 aria-hidden />
          </button>
        </div>
        {missing.length > 0 && <p className={cn(small, flagged)}>Still to fill in: {missing.join(", ")}.</p>}
        {(kind?.settings ?? [])
          .filter((setting) => setting.show?.(step.settings) !== false)
          .map((setting) => (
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
        {ways.length > 0 && (
          <div className="space-y-2">
            <Title>Then go to</Title>
            {ways.map((way) => (
              <Goes key={way.id} flow={flow} spot={{ from: step.id, way: way.id }} label={way.label} onConnect={onConnect} />
            ))}
          </div>
        )}
        {edit && edit.details.length > 0 && (
          <div>
            <Title>What you changed</Title>
            <ul className={cn(small, "mt-1")}>
              {edit.details.map((text) => (
                <li key={text} className="wrap-anywhere">
                  {text}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="min-w-0 space-y-4">
        {(kind?.blind || untried) && (
          <div className={cn(small, "space-y-1 rounded-lg bg-attention-soft px-3 py-2 text-pretty text-foreground")}>
            {untried && <p className={flagged}>No past work got through this step, so the test says nothing about it.</p>}
            {kind?.blind && <p><span className="font-medium text-attention">Can’t be tested:</span> {kind.blind}</p>}
          </div>
        )}
        <div>
          <Title>{here.length === 0 ? "No past work came here" : `${here.length} of ${results.length} came here`}</Title>
          <ul className="-mx-2 mt-1 max-h-80 overflow-y-auto">
            {here.map(({ result, way, note, doubt, open }) => (
              <li key={result.item.id}>
                <button type="button" onClick={() => onPick(result.item.id)} className={cn("block w-full rounded-lg px-2 py-1.5 text-left hover:bg-muted", small, focusRing, "focus-visible:-outline-offset-2")}>
                  <span className="flex gap-3">
                    <span className="min-w-0 truncate">{result.item.label}</span>
                    <span className="ml-auto shrink-0 font-medium">{open ? <span className="text-attention">Not tested</span> : (ways.find((one) => one.id === way)?.label ?? result.item.detail)}</span>
                  </span>
                  {(note || doubt) && <span className={cn("block truncate", doubt ? flagged : "text-muted-foreground")}>{doubt ?? note}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}

function Goes({ flow, spot, label, onConnect }: { flow: Flow; spot: Spot; label?: string; onConnect: (spot: Spot, to: string | null) => void }) {
  const id = React.useId()
  return (
    <div className="flex items-center gap-3">
      <label htmlFor={id} className={cn("w-28 shrink-0 truncate text-sm", !label && "sr-only")}>
        {label ?? "Next step"}
      </label>
      <select id={id} value={nextAt(flow, spot) ?? ""} onChange={(event) => onConnect(spot, event.target.value || null)} className={cn(field, "h-9 pointer-coarse:h-11")}>
        <option value="">Nowhere, it ends here</option>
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
  const step = stepAt(flow, spot.from)
  const way = step && waysOf(kinds, step).find((one) => one.id === spot.way)
  const from = spot.from === START ? flow.trigger : (step?.name ?? "")
  const to = stepAt(flow, nextAt(flow, spot))
  return (
    <div className="p-4 sm:p-5">
      <h3 className="text-base font-semibold text-balance">
        {to ? `Add a step between ${from}${way?.label ? `, ${way.label},` : ""} and ${to.name}` : `Add a step after ${from}${way?.label ? `, ${way.label}` : ""}`}
      </h3>
      <ul className="mt-4 grid gap-2 @lg:grid-cols-2">
        {kinds.map((kind) => (
          <li key={kind.id}>
            <button type="button" onClick={() => onAdd(kind)} className={cn("flex h-full w-full gap-2.5 rounded-xl border bg-card px-3 py-2.5 text-left transition-[background-color,transform] hover:bg-muted active:scale-99 motion-reduce:transition-none", focusRing)}>
              <span className="flex h-5 shrink-0 items-center text-muted-foreground [&_svg]:size-4 [&_svg]:stroke-[1.75]">{icons[kind.id]}</span>
              <span className="min-w-0">
                <span className="block text-sm/5 font-medium">{kind.label}</span>
                <span className={cn(small, "block text-pretty text-muted-foreground")}>{kind.about}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-5 grid gap-4 @lg:grid-cols-2">
        <div>
          <Title>Or lead it to a step you have</Title>
          <div className="mt-1.5">
            <Goes flow={flow} spot={spot} onConnect={onConnect} />
          </div>
        </div>
        {moving.length > 0 && (
          <div>
            <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Or move a step here
            </label>
            <select id={id} value="" onChange={(event) => event.target.value && onMove(event.target.value)} className={cn(field, "h-9 pointer-coarse:h-11")}>
              <option value="">Choose a step</option>
              {moving.map((one) => (
                <option key={one.id} value={one.id}>
                  {one.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </div>
  )
}

/* One piece of past work */

function Route({ title, flow, kinds, trace, other }: { title: string; flow: Flow; kinds: StepKind[]; trace: Trace; other: Trace }) {
  const same = (effect: Effect) => other.did.some((one) => one.text === effect.text)
  const { end } = trace
  return (
    <div className="min-w-0">
      <Title>{title}</Title>
      <ol className="mt-2 space-y-2.5">
        {trace.hops.map((hop) => {
          const step = stepAt(flow, hop.stepId)!
          const way = waysOf(kinds, step).find((one) => one.id === hop.way)?.label
          return (
            <li key={hop.stepId} className={cn(small, "border-l-2 pl-3", hop.does.length ? "border-foreground" : "border-foreground/20")}>
              <p>
                {step.name}
                {way && <span className="ml-2 font-medium">{way}</span>}
              </p>
              {hop.note && <p className="text-pretty text-muted-foreground">{hop.note}</p>}
              {hop.doubt && <p className="text-pretty"><span className="font-medium text-attention">Not checked:</span> {hop.doubt}</p>}
              {hop.does.map((effect) => (
                <p key={effect.text} className={cn("wrap-anywhere", same(effect) ? "text-muted-foreground" : "font-medium")}>
                  {effect.text}
                </p>
              ))}
            </li>
          )
        })}
        {end.type !== "done" && (
          <li className={cn(small, "border-l-2 pl-3 text-pretty", end.type === "failed" ? "border-foreground" : "border-attention text-foreground")}>
            <p className={cn("font-medium", end.type !== "failed" && "text-attention")}>
              {stepAt(flow, end.stepId)?.name}: {end.type === "failed" ? "stops with an error" : "not tested"}
            </p>
            <p>{end.why}</p>
          </li>
        )}
        {end.type === "done" && trace.did.length === 0 && <li className={cn(small, "text-muted-foreground")}>Ends without doing anything.</li>}
      </ol>
    </div>
  )
}

export function WorkPane({ published, draft, kinds, result, verdicts, onVerdict, renderWork }: {
  published: Flow
  draft: Flow
  kinds: StepKind[]
  result: Result
  verdicts: Verdicts
  onVerdict: (right: boolean | null) => void
  renderWork?: (result: Result["item"]) => React.ReactNode
}) {
  const verdict = verdictOn(result, verdicts)
  const { item, state } = result
  const say = { same: "Ends the same", different: "Ends differently", untested: "Could not be tested", failed: "Would stop with an error" }[state]
  return (
    <div className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <div className="mr-auto min-w-0">
          <h3 className="text-base font-semibold">
            {item.label} <span className="font-normal text-muted-foreground">{item.detail}</span>
          </h3>
          <p className={cn("flex items-center gap-2 text-sm", state === "untested" ? "text-attention" : "text-muted-foreground")}>
            <Sample look={state === "failed" ? "different" : state} /> {say}
          </p>
        </div>
        {(state === "different" || state === "failed") && (
          <div role="group" aria-label="Is this what you want?" className="flex gap-1.5">
            {([true, false] as const).map((right) => {
              const on = verdict?.right === right
              return (
                <button key={String(right)} type="button" aria-pressed={on} onClick={() => onVerdict(on ? null : right)} className={on ? mainButton : plainButton}>
                  {right ? <Check aria-hidden /> : <X aria-hidden />} {right ? "This is right" : "This is wrong"}
                </button>
              )
            })}
          </div>
        )}
      </div>
      {verdict && !verdict.right && <p className={cn(small, "mt-2 text-pretty", flagged)}>You can’t publish until this ends in another way.</p>}
      {renderWork && <div className="mt-4">{renderWork(item)}</div>}
      <div className="mt-5 grid gap-x-8 gap-y-6 @lg:grid-cols-2">
        <Route title="Published version" flow={published} kinds={kinds} trace={result.before} other={result.after} />
        <Route title="Your version" flow={draft} kinds={kinds} trace={result.after} other={result.before} />
      </div>
      {result.offRecord && (
        <div className={cn(small, "mt-5 rounded-lg bg-attention-soft px-3 py-2 text-pretty text-foreground")}>
          <p className="font-medium text-attention">The test is not reliable here.</p>
          <p>
            Even for the published version it says “{endingName(result.before)}”. What really happened: {item.past?.did?.length ? item.past.did.join(", ") : "nothing"}.
          </p>
        </div>
      )}
    </div>
  )
}

/* Publish */

export type OpenPoint = { key: string; text: string; count?: number; pick?: () => void }

export function PublishPane({ edits, points, blockers, busy, failed, canPublish, onPublish, onCancel }: {
  edits: FlowEdit[]
  /** What the test could not show. */
  points: OpenPoint[]
  /** What has to be solved first. */
  blockers: OpenPoint[]
  busy: boolean
  failed: string | null
  canPublish: boolean
  onPublish: () => void
  onCancel: () => void
}) {
  const row = (point: OpenPoint) => (
    <li key={point.key} className={flagged}>
      {point.pick ? (
        <button type="button" onClick={point.pick} className={cn("rounded-sm text-left underline decoration-current/40 underline-offset-3 hover:decoration-current", focusRing)}>
          {point.text}
        </button>
      ) : (
        point.text
      )}
    </li>
  )
  return (
    <div className="p-4 sm:p-5">
      <h3 className="text-base font-semibold">{edits.length ? "Publish your version" : "Nothing to publish"}</h3>
      {edits.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">Your version is the same as the published one.</p>
      ) : (
        <>
          <div className="mt-4 grid gap-x-8 gap-y-6 @lg:grid-cols-2">
            <div className="min-w-0">
              <Title>What changes</Title>
              <ul className={cn(small, "mt-2 space-y-2")}>
                {edits.map((edit) => (
                  <li key={edit.stepId}>
                    <span className="font-medium">{edit.name}</span> <span className="text-muted-foreground">{edit.what}</span>
                    {edit.details.map((text) => (
                      <span key={text} className="block wrap-anywhere text-muted-foreground">
                        {text}
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
            </div>
            <div className="min-w-0 space-y-5">
              {blockers.length > 0 && (
                <div>
                  <Title>Solve this first</Title>
                  <ul className={cn(small, "mt-2 space-y-1.5 text-pretty")}>{blockers.map(row)}</ul>
                </div>
              )}
              <div>
                <Title>What the test couldn’t check</Title>
                <ul className={cn(small, "mt-2 space-y-1.5 text-pretty")}>{points.map(row)}</ul>
                {points.length === 0 && <p className={cn(small, "mt-2 text-muted-foreground")}>Nothing was left open.</p>}
              </div>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            {/* Not `disabled` while busy: that would drop keyboard focus. */}
            <button type="button" disabled={blockers.length > 0 || !canPublish} aria-disabled={busy} onClick={() => !busy && onPublish()} className={mainButton}>
              {busy && <LoaderCircle aria-hidden className="animate-spin" />}
              {busy ? "Publishing" : points.length ? `Publish with ${plural(points.length, "open point")}` : "Publish"}
            </button>
            <button type="button" onClick={onCancel} className={quietButton}>
              Keep editing
            </button>
            <span role="status" className={cn(small, "basis-full")}>
              {failed}
            </span>
          </div>
        </>
      )}
    </div>
  )
}
