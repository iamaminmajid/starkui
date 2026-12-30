"use client"

import * as React from "react"
import { ChevronDown, Search, TriangleAlert } from "lucide-react"

import {
  countAffected,
  decideAffected,
  findExceptions,
  needsLook,
  stateOf,
  unlistedIn,
  type AffectedCheck,
  type AffectedDecisions,
  type AffectedException,
  type AffectedGroup,
  type AffectedItem,
  type AffectedState,
} from "@/registry/default/lib/affected"
import { cn } from "@/lib/utils"

export type AffectedListProps = Omit<React.ComponentProps<"section">, "title" | "children"> & {
  title?: string
  groups: AffectedGroup[]
  /** Start with an empty object. The unusual ones stay open until the person decides. */
  decisions: AffectedDecisions
  onDecisionsChange: (decisions: AffectedDecisions) => void
  /** What the agent looked for to find the unusual ones. Without it, the screen says that nobody looked. */
  checks?: AffectedCheck[]
  /** Stops changing decisions. Turn it on as soon as the person approves, so nothing changes after that. */
  locked?: boolean
}

const small =
  "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-[transform,background-color,color] active:scale-97 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-4 [&_svg]:stroke-[1.75]"
const quiet = "text-muted-foreground hover:bg-muted hover:text-foreground"

const number = (value: number) => value.toLocaleString("en-US")

/** Fewer marks say nothing the list doesn't. More turn into noise, and slow the page down. */
const FEWEST_MARKS = 10
const MOST_MARKS = 300
const FIRST_ROWS = 8
const MORE_ROWS = 20

const stateText: Record<AffectedState, string> = { included: "Included", "left-out": "Left out", open: "Not decided" }

function NotChecked({ children, muted = false }: { children: React.ReactNode; muted?: boolean }) {
  return (
    <div className={cn("flex gap-1.5 text-[0.8125rem]/5", muted ? "text-muted-foreground" : "text-foreground [&>svg]:text-attention")}>
      <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75]" />
      <span className="min-w-0 wrap-anywhere">
        <span className={cn("font-medium", !muted && "text-attention")}>Not checked.</span> {children}
      </span>
    </div>
  )
}

type ExceptionProps = {
  exception: AffectedException
  states: AffectedState[]
  locked: boolean
  onDecide: (included: boolean) => void
}

function Exception({ exception, states, locked, onDecide }: ExceptionProps) {
  const { group, items, unusual, unchecked } = exception
  const [all, setAll] = React.useState(false)
  const reasonId = React.useId()
  const several = items.length > 1 ? ` ${items.length}` : ""
  const shown = all || items.length <= 4 ? items : items.slice(0, 3)
  // Undefined when the person decided differently for some of them in the full list.
  const state = states.every((entry) => entry === states[0]) ? states[0] : undefined
  const kept = states.filter((entry) => entry === "included").length
  const out = states.filter((entry) => entry === "left-out").length
  const open = states.length - kept - out
  const mixed = [kept && `${kept} included`, out && `${out} left out`, open && `${open} not decided`].filter(Boolean).join(", ")

  const option = (included: boolean, label: string) => {
    const pressed = state === (included ? "included" : "left-out")
    return (
      <button
        type="button"
        aria-pressed={pressed}
        aria-describedby={reasonId}
        onClick={() => onDecide(included)}
        className={cn(
          small,
          "border @max-lg:h-9 @max-lg:flex-1",
          !pressed && quiet,
          pressed && (included ? "border-transparent bg-primary text-primary-foreground" : "border-transparent bg-foreground/12")
        )}
      >
        {label}
      </button>
    )
  }

  return (
    <li data-state={state ?? "mixed"} className="flex flex-col gap-x-4 gap-y-2.5 px-4.5 py-3.5 @lg:flex-row @lg:items-start">
      <div className="min-w-0 flex-1 space-y-1">
        <div id={reasonId} className="space-y-1">
          {unusual && <div className="font-medium wrap-anywhere">{unusual}</div>}
          {unchecked && <NotChecked muted={state === "left-out"}>{unchecked}</NotChecked>}
        </div>
        <ul aria-label={group.label} className="text-[0.8125rem]/5.5 text-muted-foreground">
          {shown.map((item) => (
            <li key={item.id} className="wrap-anywhere">
              <span className="text-foreground">{item.name}</span>
              {item.detail && <span>, {item.detail}</span>}
              {item.effect && <span className="tabular-nums">, {item.effect}</span>}
            </li>
          ))}
        </ul>
        {items.length > 4 && (
          <button
            type="button"
            aria-expanded={all}
            onClick={() => setAll(!all)}
            className="rounded-sm text-[0.8125rem]/5 font-medium underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current focus-visible:outline-2 focus-visible:outline-ring"
          >
            {all ? "Show fewer" : `Show ${items.length - 3} more`}
          </button>
        )}
      </div>
      <div className="shrink-0 @lg:text-right">
        {locked ? (
          <span className="text-[0.8125rem]/6 text-muted-foreground">{state ? stateText[state] : mixed}</span>
        ) : (
          <>
            <div role="group" aria-label={items.length === 1 ? items[0]!.name : `${items.length} in ${group.label}`} className="flex gap-1.5 @lg:justify-end">
              {group.allOrNothing ? (
                option(true, state === "included" ? "Seen" : "Mark as seen")
              ) : (
                <>
                  {option(false, `Leave out${several}`)}
                  {option(true, `Include${several}`)}
                </>
              )}
            </div>
            {!state && <div className="mt-1.5 text-xs text-muted-foreground">{mixed}</div>}
          </>
        )}
        {group.allOrNothing && <div className="mt-1.5 text-xs text-muted-foreground">Can’t be left out</div>}
      </div>
    </li>
  )
}

/** One mark for each person or record. The unusual ones come first and stand apart. */
function Marks({ group, decisions, locked }: Pick<GroupProps, "group" | "decisions" | "locked">) {
  if (group.items.length < FEWEST_MARKS || group.items.length > MOST_MARKS) return null
  const part = (items: AffectedItem[]) =>
    items.length > 0 && (
      <span className="flex flex-wrap gap-0.75">
        {items.map((item) => {
          const state = stateOf(group, item, decisions)
          return (
            <span
              key={item.id}
              data-mark={state}
              className={cn(
                "size-1.5 rounded-[2px] border transition-colors duration-300 motion-reduce:transition-none",
                state === "open" && (locked ? "border-dashed border-muted-foreground" : "border-transparent bg-attention"),
                state === "left-out" && "border-muted-foreground/60",
                state === "included" && (needsLook(item) ? "border-transparent bg-foreground" : "border-transparent bg-foreground/22")
              )}
            />
          )
        })}
      </span>
    )
  return (
    <span aria-hidden className="mt-2.5 block space-y-1.5">
      {part(group.items.filter(needsLook))}
      {part(group.items.filter((item) => !needsLook(item)))}
    </span>
  )
}

type GroupProps = {
  group: AffectedGroup
  decisions: AffectedDecisions
  locked: boolean
  onDecide: (item: AffectedItem, included: boolean) => void
}

function Group({ group, decisions, locked, onDecide }: GroupProps) {
  const listId = React.useId()
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const [limit, setLimit] = React.useState(FIRST_ROWS)
  const unlisted = unlistedIn(group)
  const leftOut = group.items.filter((item) => stateOf(group, item, decisions) === "left-out").length
  const total = unlisted === null ? null : group.items.length + unlisted
  const wanted = query.trim().toLowerCase()
  const found = wanted ? group.items.filter((item) => `${item.name} ${item.detail ?? ""}`.toLowerCase().includes(wanted)) : group.items

  const head = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{group.label}</span>
        <span className="block text-[0.8125rem]/5 text-muted-foreground">{group.effect}</span>
      </span>
      <span className="shrink-0 text-base/5 font-semibold tracking-tight tabular-nums">
        {total === null ? (
          <span className="text-sm/5 font-medium text-attention">{group.items.length > 0 ? `${number(group.items.length)} or more` : "Not known"}</span>
        ) : leftOut > 0 ? (
          <>
            {number(total - leftOut)} <span className="text-[0.8125rem] font-normal tracking-normal text-muted-foreground">of {number(total)}</span>
          </>
        ) : (
          number(total)
        )}
      </span>
    </>
  )

  return (
    <li data-group={group.id}>
      {group.items.length > 0 ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          onClick={() => setOpen(!open)}
          className="block w-full px-4.5 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <span className="flex items-start gap-2.5">
            {head}
            <ChevronDown
              aria-hidden
              className={cn(
                "mt-0.5 size-4 shrink-0 stroke-[1.75] text-muted-foreground transition-transform duration-200 motion-reduce:transition-none",
                open && "rotate-180"
              )}
            />
          </span>
          <Marks group={group} decisions={decisions} locked={locked} />
        </button>
      ) : (
        <div className="flex items-start gap-2.5 px-4.5 py-3">{head}</div>
      )}
      {unlisted !== 0 && (
        <div className="px-4.5 pb-3">
          <NotChecked>
            {unlisted === null
              ? "Nobody could count these, so there may be more than you see here."
              : `${number(unlisted)} ${unlisted === 1 ? "is" : "are"} not in this list, so you can’t see who they are.`}
          </NotChecked>
        </div>
      )}
      {open && (
        <div id={listId} className="animate-agent-in border-t bg-muted/60 px-4.5 py-2 motion-reduce:animate-none">
          {group.items.length > FIRST_ROWS && (
            <label className="mb-1 flex h-9 items-center gap-2 rounded-lg border bg-card px-2.5 focus-within:outline-2 focus-within:outline-ring">
              <Search aria-hidden className="size-4 shrink-0 stroke-[1.75] text-muted-foreground" />
              <input
                type="search"
                value={query}
                aria-label={`Search ${group.label}`}
                placeholder="Search"
                onChange={(event) => {
                  setQuery(event.target.value)
                  setLimit(FIRST_ROWS)
                }}
                className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-[0.8125rem]"
              />
            </label>
          )}
          <ul aria-label={group.label} className="divide-y">
            {found.slice(0, limit).map((item) => {
              const state = stateOf(group, item, decisions)
              return (
                <li key={item.id} data-item={item.id} data-state={state} className="flex min-h-11 items-center gap-3 py-1.5">
                  <div className="min-w-0 flex-1 text-[0.8125rem]/5 wrap-anywhere">
                    <span className={cn("font-medium", state === "left-out" && "text-muted-foreground line-through")}>{item.name}</span>
                    {item.detail && <span className="text-muted-foreground">, {item.detail}</span>}
                    {item.effect && <span className="block text-muted-foreground tabular-nums">{item.effect}</span>}
                    {state === "open" && <span className={cn("block", locked ? "text-muted-foreground" : "text-attention")}>{locked ? "Not decided" : "To decide"}</span>}
                  </div>
                  {locked || group.allOrNothing ? (
                    state === "left-out" && <span className="text-[0.8125rem] text-muted-foreground">Left out</span>
                  ) : (
                    <button
                      type="button"
                      aria-label={`${state === "left-out" ? "Include" : "Leave out"}: ${item.name}`}
                      onClick={() => onDecide(item, state === "left-out")}
                      className={cn(small, "text-muted-foreground hover:bg-foreground/6 hover:text-foreground")}
                    >
                      {state === "left-out" ? "Include" : "Leave out"}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
          {found.length === 0 && (
            <p className="py-2.5 text-[0.8125rem]/5 text-muted-foreground">
              Not in this list.{unlisted !== 0 && " They could still be among the ones that aren’t shown."}
            </p>
          )}
          {found.length > limit && (
            <button type="button" className={cn(small, "my-1 -ml-2.5", quiet)} onClick={() => setLimit(limit + MORE_ROWS)}>
              Show {Math.min(MORE_ROWS, found.length - limit)} more of {number(found.length - limit)}
            </button>
          )}
        </div>
      )}
    </li>
  )
}

/** Shows who and what an action touches before a person approves it. The unusual ones come first and need a decision. */
export function AffectedList({
  title = "Who this affects",
  groups,
  decisions,
  onDecisionsChange,
  checks = [],
  locked = false,
  className,
  ...props
}: AffectedListProps) {
  const headingId = React.useId()
  const count = countAffected(groups, decisions)
  const exceptions = findExceptions(groups)
  const looked = checks.filter((check) => !check.unchecked)
  const failed = checks.filter((check) => check.unchecked)

  const decide = (group: AffectedGroup, items: AffectedItem[], included: boolean) => {
    const next = { ...decisions }
    for (const item of items) next[item.id] = decideAffected(group, item, included)
    onDecisionsChange(next)
  }

  const decideException = ({ group, items }: AffectedException, included: boolean) => {
    // Pressing the same button again takes the decision back.
    const wanted = included ? "included" : "left-out"
    if (!items.every((item) => stateOf(group, item, decisions) === wanted)) return decide(group, items, included)
    const next = { ...decisions }
    for (const item of items) delete next[item.id]
    onDecisionsChange(next)
  }

  return (
    <section
      aria-label={title}
      data-slot="affected-list"
      data-open={count.open}
      className={cn(
        "@container animate-agent-in overflow-hidden rounded-2xl border bg-card text-sm text-card-foreground shadow-xs motion-reduce:animate-none",
        className
      )}
      {...props}
    >
      <header className="px-4.5 py-3">
        <div className="font-semibold">{title}</div>
        <div role="status" className="text-xs/4.5 text-muted-foreground tabular-nums">
          {count.open > 0 ? (
            locked ? (
              `${number(count.open)} not decided`
            ) : (
              <span className="font-medium text-attention">{number(count.open)} to decide</span>
            )
          ) : count.leftOut > 0 ? (
            `${number(count.leftOut)} left out`
          ) : exceptions.length > 0 ? (
            "You looked at every unusual one"
          ) : (
            "Nobody left out"
          )}
        </div>
      </header>
      {exceptions.length > 0 && (
        <section aria-labelledby={headingId} className="border-t">
          <h3 id={headingId} className="border-b bg-muted/60 px-4.5 py-2 text-[0.8125rem]/5 font-medium">
            Different from the rest
          </h3>
          <ul className="divide-y">
            {exceptions.map((exception) => (
              <Exception
                key={exception.key}
                exception={exception}
                states={exception.items.map((item) => stateOf(exception.group, item, decisions))}
                locked={locked}
                onDecide={(included) => decideException(exception, included)}
              />
            ))}
          </ul>
        </section>
      )}
      <section aria-label="Everyone and everything" className="border-t">
        {exceptions.length > 0 && (
          <h3 className="border-b bg-muted/60 px-4.5 py-2 text-[0.8125rem]/5 font-medium">Everything it touches</h3>
        )}
        <ul className="divide-y">
          {groups.map((group) => (
            <Group
              key={group.id}
              group={group}
              decisions={decisions}
              locked={locked}
              onDecide={(item, included) => decide(group, [item], included)}
            />
          ))}
        </ul>
      </section>
      <footer className="space-y-1.5 border-t px-4.5 py-3 text-[0.8125rem]/5 text-muted-foreground">
        {looked.length > 0 && (
          <p>
            <span className="font-medium text-foreground">Looked for:</span> {looked.map((check) => check.label).join(", ")}.
          </p>
        )}
        {failed.map((check) => (
          <NotChecked key={check.label}>
            {check.label}: {check.unchecked}
          </NotChecked>
        ))}
        {checks.length === 0 && <NotChecked>Nobody looked for unusual ones in this list.</NotChecked>}
      </footer>
    </section>
  )
}
