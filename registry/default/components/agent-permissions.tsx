"use client"

import * as React from "react"
import { ArrowRight, Check, LoaderCircle, Lock, TriangleAlert } from "lucide-react"

import {
  describeRule,
  findChanges,
  type PermissionAction,
  type PermissionLimit,
  type PermissionMode,
  type PermissionRule,
  type PermissionRules,
} from "@/registry/default/lib/agent-permissions"
import { cn } from "@/lib/utils"

const modes: { value: PermissionMode; label: string }[] = [
  { value: "allow", label: "Alone" },
  { value: "ask", label: "Ask first" },
  { value: "never", label: "Never" },
]

type ModePickerProps = {
  label: string
  value: PermissionMode
  disabled?: boolean
  onChange: (mode: PermissionMode) => void
}

function ModePicker({ label, value, disabled, onChange }: ModePickerProps) {
  const name = React.useId()
  const index = modes.findIndex((mode) => mode.value === value)

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("relative grid h-9 w-full grid-cols-3 rounded-lg bg-muted p-0.5 sm:w-66", disabled && "opacity-60")}
    >
      <span
        aria-hidden
        className="absolute inset-y-0.5 left-0.5 w-[calc((100%-4px)/3)] rounded-md border bg-background shadow-xs transition-transform duration-250 ease-spring motion-reduce:transition-none dark:bg-foreground/12"
        style={{ transform: `translateX(${index * 100}%)` }}
      />
      {modes.map((mode) => (
        <label
          key={mode.value}
          className={cn(
            "relative grid cursor-pointer place-items-center rounded-md text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:text-foreground has-focus-visible:outline-2 has-focus-visible:outline-ring has-disabled:cursor-default",
            mode.value === value && (value === "ask" ? "text-attention hover:text-attention" : "text-foreground")
          )}
        >
          <input
            type="radio"
            name={name}
            value={mode.value}
            checked={mode.value === value}
            disabled={disabled}
            onChange={() => onChange(mode.value)}
            className="sr-only"
          />
          {mode.label}
        </label>
      ))}
    </div>
  )
}

type LimitFieldProps = {
  label: string
  limit: PermissionLimit
  value: number | undefined
  disabled?: boolean
  onChange: (value: number) => void
}

function LimitField({ label, limit, value, disabled, onChange }: LimitFieldProps) {
  // What is being typed. Anything that isn't a valid amount is never passed on, and is undone on leaving the field.
  const [draft, setDraft] = React.useState<{ text: string; valid: boolean } | null>(null)

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] text-muted-foreground">
      Up to
      <span
        className={cn(
          "inline-flex h-8 items-center gap-0.5 rounded-lg border bg-background px-2.5 text-foreground has-focus-visible:outline-2 has-focus-visible:outline-ring",
          draft && !draft.valid && "border-attention"
        )}
      >
        {limit.prefix}
        <input
          type="number"
          inputMode="decimal"
          aria-label={`Limit for: ${label}`}
          aria-invalid={draft ? !draft.valid : undefined}
          min={0}
          max={limit.max}
          step={limit.step ?? 1}
          required
          disabled={disabled}
          value={draft?.text ?? value ?? ""}
          onChange={(event) => {
            const { value: text, validity, valueAsNumber } = event.target
            const valid = validity.valid && Number.isFinite(valueAsNumber)
            setDraft({ text, valid })
            if (valid) onChange(valueAsNumber)
          }}
          onBlur={() => setDraft(null)}
          onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
          // Scrolling the page over a focused number field would change the limit unnoticed.
          onWheel={(event) => event.currentTarget.blur()}
          className="field-sizing-content min-w-6 bg-transparent tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        />
        {limit.suffix}
      </span>
      {draft && !draft.valid ? (
        <span className="text-attention">
          {limit.max === undefined ? "Enter an amount" : `Enter an amount up to ${limit.max}`}
        </span>
      ) : (
        "and asks above that"
      )}
    </div>
  )
}

export type PermissionGroup = {
  label: string
  actions: (PermissionAction & {
    icon?: React.ReactNode
    /** A fact that helps to decide, such as "You approved 38 of 40 last month". */
    note?: string
  })[]
}

export type AgentPermissionsProps = Omit<React.ComponentProps<"div">, "children"> & {
  groups: PermissionGroup[]
  /** An action without a rule shows as "Never". */
  rules: PermissionRules
  onRulesChange: (rules: PermissionRules) => void
  disabled?: boolean
}

/** Sets what an agent may do alone, what it has to ask for, and what it never does. */
export function AgentPermissions({ groups, rules, onRulesChange, disabled, className, ...props }: AgentPermissionsProps) {
  const baseId = React.useId()
  const setRule = (id: string, rule: PermissionRule) => onRulesChange({ ...rules, [id]: rule })

  return (
    <div data-slot="agent-permissions" className={cn("space-y-8 text-sm", className)} {...props}>
      {groups.map((group, groupIndex) => (
        <section key={group.label} aria-labelledby={`${baseId}-${groupIndex}`}>
          <h2 id={`${baseId}-${groupIndex}`} className="border-b pb-2 text-[0.8125rem] font-medium text-muted-foreground">
            {group.label}
          </h2>
          <ul className="divide-y">
            {group.actions.map((action) => {
              const rule = rules[action.id] ?? { mode: "never" }
              const showLimit = action.limit !== undefined && rule.mode === "allow"
              return (
                <li key={action.id} className="py-4">
                  <div className="flex flex-wrap items-start gap-x-6 gap-y-3 sm:flex-nowrap">
                    <div className="flex min-w-0 flex-1 basis-full gap-3 sm:basis-auto">
                      {action.icon && (
                        <span aria-hidden className="mt-0.5 text-muted-foreground [&_svg]:size-4 [&_svg]:stroke-[1.75]">
                          {action.icon}
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="font-medium">{action.label}</div>
                        {action.description && (
                          <div className="text-[0.8125rem]/5 text-muted-foreground">{action.description}</div>
                        )}
                        {action.note && <div className="mt-0.5 text-[0.8125rem]/5">{action.note}</div>}
                      </div>
                    </div>
                    {action.locked ? (
                      <div className="flex min-h-9 items-center gap-2 text-[0.8125rem] text-muted-foreground max-sm:pl-7 sm:w-66">
                        <Lock aria-hidden className="size-3.5 shrink-0" />
                        <span>
                          <span className="font-medium text-foreground">{describeRule(action, rule)}.</span> {action.locked}
                        </span>
                      </div>
                    ) : (
                      <div className="w-full shrink-0 sm:w-66">
                        <ModePicker
                          label={action.label}
                          value={rule.mode}
                          disabled={disabled}
                          onChange={(mode) =>
                            // Keeps the limit while switching around, so going back to "Alone" restores it.
                            setRule(action.id, { mode, ...(action.limit && { limit: rule.limit ?? action.limit.default }) })
                          }
                        />
                        {action.limit && (
                          <div
                            inert={!showLimit}
                            className={cn(
                              "grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none",
                              showLimit ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0"
                            )}
                          >
                            <div className="-mx-1 min-h-0 overflow-hidden px-1">
                              <div className="pt-2.5 pb-1">
                                <LimitField
                                  label={action.label}
                                  limit={action.limit}
                                  value={rule.limit}
                                  disabled={disabled}
                                  onChange={(limit) => setRule(action.id, { mode: "allow", limit })}
                                />
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}

const button =
  "inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-[transform,background-color,opacity] active:scale-97 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"

export type PermissionChangesProps = Omit<React.ComponentProps<"div">, "children"> & {
  groups: PermissionGroup[]
  saved: PermissionRules
  rules: PermissionRules
  /** Store the rules, then pass them back as `saved`. If it rejects, the changes stay and the person can try again. */
  onSave: (rules: PermissionRules) => void | Promise<unknown>
  onDiscard: () => void
}

/** Shows what is about to change before it is saved, and points out where the agent gets more freedom. */
export function PermissionChanges({ groups, saved, rules, onSave, onDiscard, className, ...props }: PermissionChangesProps) {
  const [status, setStatus] = React.useState<"idle" | "saving" | "saved" | "failed">("idle")
  const changes = findChanges(groups.flatMap((group) => group.actions), saved, rules)
  const freer = changes.filter((change) => change.freer).length
  const saving = status === "saving"

  React.useEffect(() => {
    if (status !== "saved") return
    const timer = setTimeout(() => setStatus("idle"), 2500)
    return () => clearTimeout(timer)
  }, [status])

  const save = async () => {
    setStatus("saving")
    try {
      await onSave(rules)
      setStatus("saved")
    } catch {
      setStatus("failed")
    }
  }

  const showSaved = changes.length === 0 && status === "saved"

  return (
    <>
      <div role="status" className="sr-only">
        {showSaved ? "Permissions saved" : status === "failed" ? "Permissions were not saved" : ""}
      </div>
      {(changes.length > 0 || showSaved) && (
        <div
          data-slot="permission-changes"
          className={cn(
            "animate-agent-rise rounded-2xl border bg-card p-3.5 pl-4.5 text-sm text-card-foreground shadow-lift motion-reduce:animate-none",
            className
          )}
          {...props}
        >
          {showSaved ? (
            <div className="flex h-9 items-center gap-2 font-medium">
              <Check aria-hidden className="size-4 stroke-[2.5] text-success" /> Saved
            </div>
          ) : (
            <>
              <ul className="mb-3 max-h-40 space-y-1.5 overflow-y-auto border-b pb-3">
                {changes.map(({ action, from, to, freer: more }) => (
                  <li key={action.id} className="flex flex-wrap items-center gap-x-2 text-[0.8125rem]/5">
                    <span className="font-medium">{action.label}</span>
                    <span className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
                      {describeRule(action, from)}
                      <ArrowRight aria-label="to" className="size-3.5" />
                      <span className={more ? "text-attention" : "text-foreground"}>{describeRule(action, to)}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center gap-2">
                <div className="mr-auto min-w-0">
                  <div className="text-base/6 font-semibold tracking-tight">
                    {changes.length} {changes.length === 1 ? "change" : "changes"}
                  </div>
                  <div className={cn("text-[0.8125rem]/5", freer > 0 || status === "failed" ? "text-attention" : "text-muted-foreground")}>
                    {status === "failed" ? (
                      <span className="flex items-center gap-1.5">
                        <TriangleAlert aria-hidden className="size-3.5" /> Not saved. Try again.
                      </span>
                    ) : freer > 0 ? (
                      "Agents get more freedom"
                    ) : (
                      "Agents get less freedom"
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  className={cn(button, "hover:bg-muted")}
                  onClick={() => {
                    setStatus("idle")
                    onDiscard()
                  }}
                >
                  Discard
                </button>
                <button
                  type="button"
                  disabled={saving}
                  className={cn(button, "bg-primary text-primary-foreground shadow-xs hover:opacity-90")}
                  onClick={save}
                >
                  {saving && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
                  Save
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </>
  )
}
