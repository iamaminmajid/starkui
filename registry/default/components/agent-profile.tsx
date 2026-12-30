"use client"

import * as React from "react"
import { ArrowRight, CircleHelp, Eye, EyeOff, LoaderCircle, Lock, PencilLine } from "lucide-react"

import type { PermissionGroup } from "@/registry/default/components/agent-permissions"
import { describeRule, type PermissionMode, type PermissionRules } from "@/registry/default/lib/agent-permissions"
import {
  cleanRecord,
  isTooFree,
  openMistakes,
  rateRecord,
  sumRecords,
  type AccessLevel,
  type AgentAccess,
  type DateValue,
  type ProfileMistake,
  type RecordLimits,
  type RecordPeriod,
  type TrackRecord,
} from "@/registry/default/lib/agent-profile"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

const count = (amount: number, one: string, many = `${one}s`) => `${amount.toLocaleString("en")} ${amount === 1 ? one : many}`

function formatDay(value: DateValue, timeZone?: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short" }).format(date)
}

const link =
  "rounded-sm font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current focus-visible:outline-2 focus-visible:outline-ring"

/** What each part of a bar means. The stripes keep "not checked" apart without relying on color. */
const parts = [
  { key: "corrected", label: "Corrected", className: "bg-foreground" },
  { key: "right", label: "Checked, nothing to correct", className: "bg-foreground/22" },
  {
    key: "unchecked",
    label: "Not checked",
    className: "bg-attention-soft bg-[repeating-linear-gradient(135deg,var(--attention)_0_1px,transparent_1px_4px)]",
  },
] as const

function split(record: TrackRecord) {
  const { total, checked, corrected } = cleanRecord(record)
  return { corrected, right: checked - corrected, unchecked: total - checked }
}

type SectionProps = { title: string; action?: string; onAction?: () => void; children: React.ReactNode }

function Section({ title, action, onAction, children }: SectionProps) {
  const id = React.useId()
  return (
    <section aria-labelledby={id}>
      <div className="flex min-h-8 items-center justify-between gap-x-3 border-b pb-2">
        <h3 id={id} className="text-base/6 font-semibold tracking-tight">
          {title}
        </h3>
        {onAction && (
          <button
            type="button"
            onClick={onAction}
            className="-mr-2.5 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            {action} <ArrowRight aria-hidden className="size-3.5" />
          </button>
        )}
      </div>
      {children}
    </section>
  )
}

function Fact({ label, unknown, children }: { label: string; unknown?: boolean; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 py-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn(unknown && "text-attention")}>{children}</dd>
    </div>
  )
}

/** The line and bar next to an action: how often people had to correct it. */
function ActionRecord({ record, limits }: { record: TrackRecord | undefined; limits: RecordLimits }) {
  const state = rateRecord(record, limits)
  if (!record || state === "unknown") return <div className="text-attention">Corrections not recorded</div>
  if (state === "unused") return <div className="text-muted-foreground">Not done in this time</div>

  const { total, checked, corrected } = cleanRecord(record)
  const amounts = split(record)
  return (
    <>
      <div className={cn(state === "unchecked" && "text-attention")}>
        {state === "unchecked" ? "Nobody checked this" : `Corrected ${corrected} of ${checked.toLocaleString("en")} checked`}
      </div>
      <div aria-hidden className="my-1 flex h-1.5 gap-0.5">
        {parts.map(
          ({ key, className }) =>
            amounts[key] > 0 && <span key={key} className={cn("min-w-1 rounded-xs", className)} style={{ flexGrow: amounts[key], flexBasis: 0 }} />
        )}
      </div>
      <div className="text-xs/5 text-muted-foreground">
        Done {count(total, "time")}
        {state === "few" && ", too few checks"}
        {state !== "few" && checked > 0 && checked < total && `, ${total - checked} not checked`}
      </div>
    </>
  )
}

const modeGroups: { mode: PermissionMode; label: string }[] = [
  { mode: "allow", label: "Alone" },
  { mode: "ask", label: "Asks first" },
  { mode: "never", label: "Never" },
]

const levels: Record<AccessLevel, { label: string; icon: React.ReactNode }> = {
  unknown: { label: "Not known", icon: <CircleHelp /> },
  change: { label: "Read and change", icon: <PencilLine /> },
  read: { label: "Read only", icon: <Eye /> },
  none: { label: "Can’t see", icon: <EyeOff /> },
}
const levelOrder = Object.keys(levels) as AccessLevel[]

/** One column for each period. Pointing at one, or moving to it with Tab, shows its numbers below. */
function RecordChart({ periods, timeZone }: { periods: RecordPeriod[]; timeZone?: string }) {
  const [active, setActive] = React.useState<number | null>(null)
  const highest = Math.max(1, ...periods.map((period) => cleanRecord(period).total))

  const describe = (period: RecordPeriod) => {
    const { total, checked, corrected } = cleanRecord(period)
    const from = formatDay(period.from, timeZone) ?? "Date not known"
    const to = period.to !== undefined ? formatDay(period.to, timeZone) : null
    return `${from}${to ? ` to ${to}` : ""}: ${count(total, "run")}, ${corrected} corrected, ${total - checked} not checked`
  }
  const shown = active === null ? undefined : periods[active]

  return (
    <div className="pt-4">
      <div role="group" aria-label="Runs over time" className="flex border-b" onPointerLeave={() => setActive(null)}>
        {periods.map((period, index) => {
          const amounts = split(period)
          const total = cleanRecord(period).total
          return (
            <button
              key={index}
              type="button"
              aria-label={describe(period)}
              onPointerEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
              onClick={() => setActive(index)}
              className={cn(
                "flex h-28 min-w-0 flex-1 cursor-default flex-col items-center justify-end rounded-t-lg transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                active === index && "bg-muted"
              )}
            >
              <span
                className="flex w-6 max-w-[70%] animate-agent-in flex-col-reverse gap-0.5 motion-reduce:animate-none"
                style={{ height: `${(total / highest) * 88}%`, animationDelay: `${index * 50}ms` }}
              >
                {parts.map(
                  ({ key, className }) =>
                    amounts[key] > 0 && (
                      <span key={key} className={cn("min-h-0.5 last:rounded-t-sm", className)} style={{ flexGrow: amounts[key], flexBasis: 0 }} />
                    )
                )}
              </span>
            </button>
          )
        })}
      </div>
      <div aria-hidden className="flex pt-1.5 text-xs text-muted-foreground">
        {periods.map((period, index) => (
          <span key={index} className={cn("min-w-0 flex-1 truncate text-center", active === index && "text-foreground")}>
            {formatDay(period.from, timeZone) ?? "?"}
          </span>
        ))}
      </div>
      <div aria-hidden className="mt-3 flex min-h-10 flex-wrap content-start gap-x-4 gap-y-1 text-xs/5 text-muted-foreground sm:min-h-5">
        {shown ? (
          <span className="text-foreground">{describe(shown)}</span>
        ) : (
          parts.map(({ key, label, className }) => (
            <span key={key} className="flex items-center gap-1.5">
              <span className={cn("size-2.5 rounded-xs", className)} /> {label}
            </span>
          ))
        )}
      </div>
    </div>
  )
}

function describeMistake({ state, runs, runsSinceFix }: ProfileMistake) {
  if (state === "back") return `Came back in ${count(runsSinceFix, "run")} after the fix`
  if (state === "maybe-back") return "May be back after the fix. Not checked"
  if (state === "untested") return "Fixed, but not checked since"
  return `In ${count(runs, "run")}, and no fix yet`
}

export type AgentProfileProps = Omit<React.ComponentProps<"div">, "children"> &
  RecordLimits & {
    name: string
    /** What it is for, in one or two sentences. */
    purpose: string
    /** The person who answers for this agent. If it is missing, the profile says that nobody does. */
    owner?: string
    /** More facts, such as the model or where it works. */
    details?: { label: string; value: React.ReactNode }[]
    /** What it is doing right now. Leave it out while it does nothing. */
    workingOn?: string
    /** The last change to how it works. Older corrections may not describe the agent as it is today. */
    lastChange?: {
      at: DateValue
      text: string
      /** How many runs a person checked since then. */
      checkedSince?: number
    }
    /** The same groups and rules as in `AgentPermissions`. The profile only shows them. */
    groups: PermissionGroup[]
    rules: PermissionRules
    /** How each action went, by action id. Use null for actions with nothing to correct, such as reading. */
    records?: Record<string, TrackRecord | null>
    access: AgentAccess[]
    /** All its runs, split into equal stretches of time, oldest first. Leave it out if nothing was recorded. */
    periods?: RecordPeriod[]
    /** How the whole time reads in a sentence, such as "in the last 30 days". */
    periodLabel?: string
    /** Takes the results of `summarizeMistakes` from the corrections log. */
    mistakes?: ProfileMistake[]
    /** Opens the permissions. Gets the action if a person picked one. */
    onOpenPermissions?: (actionId?: string) => void
    /** Opens the corrections log. Gets the mistake if a person picked one. */
    onOpenCorrections?: (mistakeId?: string) => void
    /** Such as "Europe/Berlin". Defaults to the time zone of the person looking. */
    timeZone?: string
  }

/** Who an agent is: what it may do, what it can reach, and how often people had to correct it. */
export function AgentProfile({
  name,
  purpose,
  owner,
  details = [],
  workingOn,
  lastChange,
  groups,
  rules,
  records = {},
  access,
  periods = [],
  periodLabel,
  mistakes = [],
  onOpenPermissions,
  onOpenCorrections,
  oftenFrom,
  minChecked,
  timeZone,
  className,
  ...props
}: AgentProfileProps) {
  const baseId = React.useId()
  const limits = { oftenFrom, minChecked }
  const actions = groups.flatMap((group) => group.actions)
  const sum = sumRecords(periods)
  const notChecked = sum.total - sum.checked
  const period = periodLabel ? ` ${periodLabel}` : ""
  const open = openMistakes(mistakes)
  const topMistakes = open.slice(0, 3)
  const sortedAccess = [...access].sort((a, b) => levelOrder.indexOf(a.level) - levelOrder.indexOf(b.level))

  return (
    <div data-slot="agent-profile" className={cn("@container space-y-10 text-sm", className)} {...props}>
      <header>
        <h2 className="text-2xl/8 font-semibold tracking-tight">{name}</h2>
        <p className="mt-1 max-w-prose text-pretty text-muted-foreground">{purpose}</p>
        {workingOn && (
          <p className="mt-3 flex items-start gap-2 font-medium">
            <LoaderCircle aria-hidden className="mt-0.5 size-4 shrink-0 animate-spin text-muted-foreground" />
            <span className="animate-agent-shine bg-[linear-gradient(90deg,var(--muted-foreground)_35%,var(--foreground)_50%,var(--muted-foreground)_65%)] bg-[length:250%_100%] bg-clip-text text-transparent motion-reduce:animate-none">
              Working on: {workingOn}
            </span>
          </p>
        )}
        <dl className="mt-4 text-[0.8125rem]/5">
          <Fact label="Responsible" unknown={!owner}>
            {owner ?? "Nobody is named"}
          </Fact>
          {details.map((detail) => (
            <Fact key={detail.label} label={detail.label}>
              {detail.value}
            </Fact>
          ))}
          {lastChange && (
            <Fact label="Last changed">
              {formatDay(lastChange.at, timeZone) ?? "Date not known"}: {lastChange.text}{" "}
              {lastChange.checkedSince ? (
                <span className="text-muted-foreground">{count(lastChange.checkedSince, "run")} checked since.</span>
              ) : (
                <span className={flagged}>
                  {lastChange.checkedSince === 0 ? "Nobody has checked a run since." : "Not known if anyone checked a run since."}
                </span>
              )}
            </Fact>
          )}
        </dl>
      </header>

      <Section title="What it may do" action="Permissions" onAction={onOpenPermissions && (() => onOpenPermissions())}>
        {modeGroups.map(({ mode, label }) => {
          const own = actions.filter((action) => (rules[action.id]?.mode ?? "never") === mode)
          if (own.length === 0) return null
          return (
            <div key={mode} className="border-b py-4 last:border-b-0 @xl:grid @xl:grid-cols-[7rem_minmax(0,1fr)] @xl:gap-x-3">
              <h4 id={`${baseId}-${mode}`} className="text-[0.8125rem]/5 text-muted-foreground max-@xl:mb-2">
                {label}
              </h4>
              <ul aria-labelledby={`${baseId}-${mode}`} className={mode === "never" ? "space-y-1.5" : "space-y-4"}>
                {own.map((action) => {
                  const rule = rules[action.id]
                  const record = records[action.id]
                  const tooFree = isTooFree(rule, rateRecord(record ?? undefined, limits))
                  return (
                    <li key={action.id} data-slot="agent-profile-action" className="grid gap-x-6 gap-y-1 @lg:grid-cols-[minmax(0,1fr)_12.5rem]">
                      <div className="min-w-0">
                        <span className="font-medium">{action.label}</span>
                        {rule?.mode === "allow" && rule.limit !== undefined && (
                          <span className="text-muted-foreground">{describeRule(action, rule).replace(/^Alone/, "")}</span>
                        )}
                        {action.locked && (
                          <span className="ml-2 inline-flex items-center gap-1 text-[0.8125rem]/5 text-muted-foreground">
                            <Lock aria-hidden className="size-3" /> {action.locked}
                          </span>
                        )}
                        {tooFree && (
                          <div className={cn("text-[0.8125rem]/5", flagged)}>
                            Often corrected, and still acts alone.{" "}
                            {onOpenPermissions && !action.locked && (
                              <button
                                type="button"
                                aria-label={`Change permission: ${action.label}`}
                                onClick={() => onOpenPermissions(action.id)}
                                className={link}
                              >
                                Change
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      {mode !== "never" && record !== null && (
                        <div className="text-[0.8125rem]/5">
                          <ActionRecord record={record} limits={limits} />
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
        {actions.length === 0 && <p className="py-4 text-muted-foreground">No actions are set up.</p>}
      </Section>

      <Section title="What it can reach">
        <ul className="divide-y">
          {sortedAccess.map((item) => {
            const level = levels[item.level]
            const unknown = item.level === "unknown"
            const used = item.lastUsed ? formatDay(item.lastUsed, timeZone) : null
            return (
              <li
                key={item.id}
                data-slot="agent-profile-access"
                className="grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3 gap-y-1 py-3 @lg:grid-cols-[1rem_minmax(0,1fr)_12.5rem]"
              >
                <span aria-hidden className={cn("flex h-5 items-center [&_svg]:size-4 [&_svg]:stroke-[1.75]", unknown ? "text-attention" : "text-muted-foreground")}>
                  {level.icon}
                </span>
                <div className="min-w-0">
                  <div className="font-medium">{item.label}</div>
                  {item.detail && <div className="text-[0.8125rem]/5 text-pretty text-muted-foreground">{item.detail}</div>}
                  {item.personalData && (
                    <div className="text-[0.8125rem]/5 text-muted-foreground">Personal data: {item.personalData}</div>
                  )}
                </div>
                <div className="col-start-2 flex flex-wrap items-baseline gap-x-3 text-[0.8125rem]/5 @lg:col-start-3 @lg:block">
                  <div className={cn(unknown && "text-attention")}>{level.label}</div>
                  {item.level !== "none" && item.lastUsed !== undefined && (
                    <div className="text-xs/5 text-muted-foreground">
                      {item.lastUsed === null ? "Never used" : used ? `Last used ${used}` : "Last use not known"}
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
        {access.length === 0 && <p className={cn("py-4", flagged)}>No access was recorded. That does not mean it has none.</p>}
      </Section>

      <Section title="Corrected by people" action="Corrections" onAction={onOpenCorrections && (() => onOpenCorrections())}>
        {sum.total === 0 ? (
          <p className={cn("py-4", periods.length === 0 ? flagged : "text-muted-foreground")}>
            {periods.length === 0 ? "No runs were recorded, so nobody can tell." : `No runs${period}.`}
          </p>
        ) : (
          <>
            <p className="pt-4 text-pretty">
              {sum.checked > 0 && (
                <>
                  <span className="font-medium">
                    Corrected in {sum.corrected.toLocaleString("en")} of {count(sum.checked, "checked run")}
                  </span>
                  {period}.{" "}
                </>
              )}
              {notChecked > 0 && (
                <span className={flagged}>
                  {sum.checked > 0
                    ? `Nobody checked the other ${notChecked.toLocaleString("en")}, so mistakes in them are not counted.`
                    : `Nobody checked any of its ${count(notChecked, "run")}${period}.`}
                </span>
              )}
            </p>
            {periods.length > 1 && <RecordChart periods={periods} timeZone={timeZone} />}
          </>
        )}
        {topMistakes.length > 0 && (
          <div className="mt-6">
            <h4 id={`${baseId}-mistakes`} className="border-b pb-2 text-[0.8125rem] font-medium text-muted-foreground">
              Mistakes that still need you
            </h4>
            <ul aria-labelledby={`${baseId}-mistakes`} className="divide-y">
              {topMistakes.map((item) => {
                const text = (
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{item.mistake.label}</span>
                    <span className="block text-[0.8125rem]/5 text-attention">{describeMistake(item)}</span>
                  </span>
                )
                return (
                  <li key={item.mistake.id}>
                    {onOpenCorrections ? (
                      <button
                        type="button"
                        onClick={() => onOpenCorrections(item.mistake.id)}
                        className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-4 rounded-lg px-2 py-3 text-left transition-colors hover:bg-foreground/3 focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        {text}
                        <ArrowRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                      </button>
                    ) : (
                      <div className="flex py-3">{text}</div>
                    )}
                  </li>
                )
              })}
            </ul>
            {open.length > topMistakes.length && (
              <p className="border-t pt-3 text-[0.8125rem]/5 text-muted-foreground">And {open.length - topMistakes.length} more.</p>
            )}
          </div>
        )}
      </Section>
    </div>
  )
}
