"use client"

import * as React from "react"
import { Check, ChevronDown, LoaderCircle, Search, TriangleAlert } from "lucide-react"

import { SourceList, SourcesProvider } from "@/registry/default/components/sources"
import {
  findDependents,
  findProblem,
  groupMemories,
  openDoubts,
  searchMemories,
  type BlockedMemory,
  type DateValue,
  type Memory,
  type MemorySource,
} from "@/registry/default/lib/agent-memory"
import { cn } from "@/lib/utils"

/** For a sentence that needs a person. The dot has the color, so the words stay easy to read. */
const flagged =
  "text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden"

const button =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium transition-[transform,background-color,opacity] active:scale-97 aria-disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none [&_svg]:size-3.5"
const outlined = "border bg-background shadow-xs hover:bg-muted"
const filled = "bg-primary text-primary-foreground shadow-xs hover:opacity-90"

const count = (amount: number, one: string, many = `${one}s`) => `${amount.toLocaleString("en")} ${amount === 1 ? one : many}`

function formatDay(value: DateValue | undefined) {
  const date = new Date(value ?? NaN)
  if (Number.isNaN(date.getTime())) return null
  const thisYear = date.getFullYear() === new Date().getFullYear()
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", ...(!thisYear && { year: "numeric" }) }).format(date)
}

function describeOrigin({ learned, by, sources }: Memory) {
  switch (learned) {
    case "told":
      return by ? `${by} said so` : "Someone said so"
    case "read":
      return sources?.[0] ? `Read in ${sources[0].title}` : "Read somewhere"
    case "guess":
      return "The agent’s own guess"
    case "person":
      return by ? `Written by ${by}` : "Written by a person"
  }
}

function describeProblem(memory: Memory) {
  switch (findProblem(memory)) {
    case "doubt":
      return openDoubts(memory)[0]!.text
    case "changed":
      return `Not the text ${memory.checked!.by} checked`
    case "guess":
      return "A guess. Not checked"
    case "no-source":
      return memory.sources?.length ? "The source could not be checked" : "No source. Not checked"
    case null:
      return null
  }
}

function describeUse({ used }: Memory) {
  if (!used) return null
  return used.runs > 0 ? `Used in ${count(used.runs, "run")}` : "Not used yet"
}

/** Runs one save at a time, and remembers if it failed. */
function useSave() {
  const [status, setStatus] = React.useState<"idle" | "saving" | "failed">("idle")
  const running = React.useRef(false)
  const save = async (action: () => void | Promise<unknown>, onSaved?: () => void) => {
    if (running.current) return
    running.current = true
    setStatus("saving")
    try {
      await action()
      setStatus("idle")
      onSaved?.()
    } catch {
      setStatus("failed")
    } finally {
      running.current = false
    }
  }
  return { status, saving: status === "saving", save, reset: () => setStatus("idle") }
}

function Fact({ label, unknown, children }: { label: string; unknown?: boolean; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-3 py-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("wrap-anywhere", unknown && "text-muted-foreground")}>{children}</dd>
    </div>
  )
}

/** A list of passages. The first one is open. */
function Passages({ sources }: { sources: MemorySource[] }) {
  const [activeId, setActiveId] = React.useState<string | null>(sources[0]?.id ?? null)
  return (
    <SourcesProvider sources={sources} activeId={activeId} onActiveIdChange={setActiveId}>
      {/* Already inside a raised card, so the open one only gets a border. */}
      <SourceList className="-mx-1 mt-1.5 [&>li]:bg-transparent [&>li]:shadow-none" />
    </SourcesProvider>
  )
}

type FixFormProps = {
  memory: Memory
  onFix: (text: string) => void | Promise<unknown>
  onSaved: () => void
  onCancel: () => void
}

function FixForm({ memory, onFix, onSaved, onCancel }: FixFormProps) {
  const id = React.useId()
  const [text, setText] = React.useState(memory.text)
  const { status, saving, save } = useSave()
  const ready = text.trim() !== "" && text.trim() !== memory.text.trim()
  const runs = memory.used?.runs ?? 0

  return (
    <form
      aria-label="Fix this memory"
      onSubmit={(event) => {
        event.preventDefault()
        if (ready) void save(() => onFix(text.trim()), onSaved)
      }}
    >
      <label htmlFor={id} className="font-medium">
        What should the agent remember instead?
      </label>
      <textarea
        id={id}
        autoFocus
        rows={2}
        value={text}
        readOnly={saving}
        onFocus={({ currentTarget: field }) => field.setSelectionRange(field.value.length, field.value.length)}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || event.nativeEvent.isComposing || saving) return
          event.stopPropagation()
          onCancel()
        }}
        // 16px on phones, or iOS zooms the page when the field gets focus.
        className="mt-1.5 block field-sizing-content min-h-16 w-full resize-none rounded-lg border bg-background px-2.5 py-2 text-base/6 focus-visible:outline-2 focus-visible:outline-ring md:text-sm/5.5"
      />
      {runs > 0 && (
        <p className="mt-2 text-muted-foreground">{count(runs, "run")} already used the old text. That work stays as it is.</p>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        <span role="status" className="mr-auto text-attention">
          {status === "failed" && "Not saved. Try again."}
        </span>
        <button type="button" aria-disabled={saving} className={cn(button, "hover:bg-muted")} onClick={() => !saving && onCancel()}>
          Cancel
        </button>
        <button type="submit" aria-disabled={!ready || saving} className={cn(button, filled)}>
          {saving && <LoaderCircle aria-hidden className="animate-spin" />}
          Save
        </button>
      </div>
    </form>
  )
}

type DeleteFormProps = {
  dependents: Memory[]
  canBlock: boolean
  saving: boolean
  onDelete: (block: boolean) => void
  onCancel: () => void
}

function DeleteForm({ dependents, canBlock, saving, onDelete, onCancel }: DeleteFormProps) {
  const [block, setBlock] = React.useState(false)
  const id = React.useId()

  return (
    <div
      role="group"
      aria-labelledby={id}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || saving) return
        event.stopPropagation()
        onCancel()
      }}
    >
      <p id={id} className="font-medium">
        Delete this memory?
      </p>
      <p className="text-muted-foreground">Can’t be undone. The source and finished work stay as they are.</p>
      {dependents.length > 0 && (
        <p className={cn("mt-1.5", flagged)}>
          {count(dependents.length, "other memory is", "other memories are")} based on it. {dependents.length === 1 ? "It stays, and needs" : "They stay, and need"} a
          new check.
        </p>
      )}
      {canBlock && (
        <label className="mt-3 flex w-fit cursor-pointer gap-2.5">
          <input
            type="checkbox"
            checked={block}
            disabled={saving}
            onChange={(event) => setBlock(event.target.checked)}
            className="mt-0.5 size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
          <span>
            Don’t learn this again
            <span className="block text-muted-foreground">Keeps the sentence on a list, so the agent knows what to skip.</span>
          </span>
        </label>
      )}
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" autoFocus aria-disabled={saving} className={cn(button, "hover:bg-muted")} onClick={() => !saving && onCancel()}>
          Keep
        </button>
        <button type="button" aria-disabled={saving} className={cn(button, filled)} onClick={() => onDelete(block)}>
          {saving && <LoaderCircle aria-hidden className="animate-spin" />}
          Delete
        </button>
      </div>
    </div>
  )
}

type Change = "confirmed" | "fixed" | "deleted"

type RowProps = Pick<MemoryReviewProps, "onConfirm" | "onFix" | "onDelete"> & {
  memory: Memory
  memories: Memory[]
  canBlock: boolean
  /** Says what it is about, in lists that are not grouped by that. */
  showAbout?: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  toggleRef: (node: HTMLButtonElement | null) => void
  onChanged: (change: Change) => void
}

function Row({ memory, memories, canBlock, showAbout, open, onOpenChange, toggleRef, onConfirm, onFix, onDelete, onChanged }: RowProps) {
  const id = React.useId()
  const [mode, setMode] = React.useState<"view" | "fix" | "delete">("view")
  const confirming = useSave()
  const deleting = useSave()
  const actions = React.useRef<HTMLDivElement>(null)

  const problem = describeProblem(memory)
  const doubts = openDoubts(memory)
  const learned = formatDay(memory.learnedAt)
  const use = describeUse(memory)
  const against = doubts.flatMap((doubt) => doubt.source ?? [])
  const lastUse = formatDay(memory.used?.lastAt)
  const checked = memory.checked?.text === memory.text ? memory.checked : undefined
  const checkedDay = formatDay(checked?.at)
  const bases = memories.filter((item) => memory.basedOn?.includes(item.id))
  const mayRemain = deleting.status === "failed"

  const cancel = (from: "fix" | "delete") => {
    setMode("view")
    // The buttons come back in the next frame. Return focus to the one that was pressed.
    requestAnimationFrame(() => actions.current?.querySelector<HTMLElement>(`[data-action=${from}]`)?.focus({ preventScroll: true }))
  }

  return (
    <li
      data-slot="memory"
      className={cn(
        "animate-agent-in rounded-xl border border-transparent transition-[background-color,border-color,box-shadow] duration-200 motion-reduce:animate-none motion-reduce:transition-none",
        open && "my-1 border-border bg-card text-card-foreground shadow-lift"
      )}
    >
      <button
        ref={toggleRef}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          setMode("view")
          onOpenChange(!open)
        }}
        className={cn(
          "flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring",
          !open && "hover:bg-muted"
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-pretty wrap-anywhere">{memory.text}</span>
          {(mayRemain || problem) && (
            <span className={cn("block text-[0.8125rem]/5", flagged)}>
              {mayRemain ? "Not confirmed as deleted. The agent may still remember it." : problem}
            </span>
          )}
          <span className="block text-[0.8125rem]/5 text-muted-foreground">
            {[showAbout ? memory.about : describeOrigin(memory), checked && !problem && memory.learned !== "person" && `Checked by ${checked.by}`, use].filter(Boolean).join(" · ")}
          </span>
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            "mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform duration-250 motion-reduce:transition-none",
            open && "rotate-180"
          )}
        />
      </button>
      <div
        id={id}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows] duration-400 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="space-y-3.5 px-3 pt-1.5 pb-3.5 text-[0.8125rem]/5">
            {/* The row already shows the newest one. */}
            {doubts.length > 1 && (
              <ul aria-label="More that speaks against it">
                {doubts.slice(1).map((doubt, index) => (
                  <li key={index} className={flagged}>{doubt.text}</li>
                ))}
              </ul>
            )}
            {against.length > 0 && (
              <section aria-label="What speaks against it" className="border-t pt-3">
                <h4 className="font-medium text-attention">What speaks against it</h4>
                <Passages key={against.map((source) => source.id).join()} sources={against} />
              </section>
            )}
            {memory.sources && memory.sources.length > 0 ? (
              <section aria-label="Where it learned this" className="border-t pt-3">
                <h4 className="font-medium text-muted-foreground">Where it learned this</h4>
                <Passages key={memory.sources.map((source) => source.id).join()} sources={memory.sources} />
              </section>
            ) : (
              memory.learned !== "person" && (
                <p className="flex gap-2 border-t pt-3 text-foreground [&>svg]:text-attention">
                  <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75]" />
                  Nobody can see where it learned this. No source was saved.
                </p>
              )
            )}
            <dl className="border-t pt-2.5">
              <Fact label="Learned">
                {describeOrigin(memory)}
                {learned ? `, ${learned}` : ", date not known"}
              </Fact>
              {bases.length > 0 && (
                <Fact label="Based on">
                  {bases.map((base) => (
                    <span key={base.id} className="block">
                      “{base.text}”
                    </span>
                  ))}
                </Fact>
              )}
              {checked && (
                <Fact label="Checked">
                  By {checked.by}
                  {checkedDay && `, ${checkedDay}`}
                  {doubts.length > 0 && ", before this came up"}
                </Fact>
              )}
              <Fact label="Used" unknown={!memory.used}>
                {!memory.used
                  ? "Not recorded"
                  : memory.used.runs === 0
                    ? "Not yet"
                    : `In ${count(memory.used.runs, "run")}${lastUse ? `, last on ${lastUse}` : ""}`}
              </Fact>
            </dl>
            {mode === "fix" && onFix ? (
              <div className="border-t pt-3.5">
                <FixForm memory={memory} onFix={(text) => onFix(memory, text)} onSaved={() => onChanged("fixed")} onCancel={() => cancel("fix")} />
              </div>
            ) : mode === "delete" && onDelete ? (
              <div className="border-t pt-3.5">
                <DeleteForm
                  dependents={findDependents(memories, memory.id)}
                  canBlock={canBlock}
                  saving={deleting.saving}
                  onDelete={(block) => void deleting.save(() => onDelete(memory, { block }), () => onChanged("deleted"))}
                  onCancel={() => cancel("delete")}
                />
                <div role="status" className={cn("mt-2", flagged)}>
                  {mayRemain && "No answer. Try again, it is safe to delete twice."}
                </div>
              </div>
            ) : (
              (onFix || onDelete || (problem && onConfirm)) && (
                <div ref={actions} className="flex flex-wrap items-center gap-2 border-t pt-3.5">
                  {problem && onConfirm && (
                    <button
                      type="button"
                      aria-disabled={confirming.saving}
                      className={cn(button, outlined)}
                      onClick={() => void confirming.save(() => onConfirm(memory), () => onChanged("confirmed"))}
                    >
                      {confirming.saving ? <LoaderCircle aria-hidden className="animate-spin" /> : <Check aria-hidden />}
                      It’s right
                    </button>
                  )}
                  {onFix && (
                    <button type="button" data-action="fix" className={cn(button, outlined)} onClick={() => !confirming.saving && setMode("fix")}>
                      Fix
                    </button>
                  )}
                  {onDelete && (
                    <button
                      type="button"
                      data-action="delete"
                      className={cn(button, "text-muted-foreground hover:bg-muted hover:text-foreground")}
                      onClick={() => !confirming.saving && setMode("delete")}
                    >
                      Delete
                    </button>
                  )}
                  <span role="status" className="text-attention">
                    {confirming.status === "failed" && "Not saved. Try again."}
                  </span>
                </div>
              )
            )}
          </div>
        </div>
      </div>
    </li>
  )
}

function Blocked({ item, onAllow, onAllowed }: { item: BlockedMemory; onAllow?: () => void | Promise<unknown>; onAllowed: () => void }) {
  const { status, saving, save } = useSave()
  return (
    <li className="flex animate-agent-in flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 motion-reduce:animate-none">
      <span className="min-w-0 flex-1 basis-52 text-muted-foreground wrap-anywhere">{item.text}</span>
      <span role="status" className="text-[0.8125rem] text-attention">
        {status === "failed" && "Not saved. Try again."}
      </span>
      {onAllow && (
        <button
          type="button"
          aria-label={`Allow again: ${item.text}`}
          aria-disabled={saving}
          className={cn(button, "-mx-3 hover:bg-muted")}
          onClick={() => void save(onAllow, onAllowed)}
        >
          {saving && <LoaderCircle aria-hidden className="animate-spin" />}
          Allow again
        </button>
      )}
    </li>
  )
}

const heading = "mb-1 border-b px-3 pb-2 text-[0.8125rem] font-medium text-muted-foreground"

export type MemoryReviewProps = Omit<React.ComponentProps<"div">, "children"> & {
  memories: Memory[]
  /** A person says the text is right. Store who and when in `checked`. `confirmMemory()` does this. */
  onConfirm?: (memory: Memory) => void | Promise<unknown>
  /** Store the new text. `fixMemory()` does this, and marks what was built on the old text. */
  onFix?: (memory: Memory, text: string) => void | Promise<unknown>
  /** Remove it everywhere the agent looks. If it rejects, the row says that the agent may still remember it. */
  onDelete?: (memory: Memory, options: { block: boolean }) => void | Promise<unknown>
  /** What the agent must not learn again. Leave it out if your agent can't do that; the option is then hidden. */
  blocked?: BlockedMemory[]
  onAllow?: (item: BlockedMemory) => void | Promise<unknown>
  /** The memory that is open at the start. */
  defaultOpenId?: string
}

/** What an agent remembers, where it learned it, and a way to fix or delete it. */
export function MemoryReview({
  memories,
  onConfirm,
  onFix,
  onDelete,
  blocked,
  onAllow,
  defaultOpenId,
  className,
  ...props
}: MemoryReviewProps) {
  const baseId = React.useId()
  const [openId, setOpenId] = React.useState<string | null>(defaultOpenId ?? null)
  const [query, setQuery] = React.useState("")
  const [message, setMessage] = React.useState("")
  // Where focus goes after a row moved or disappeared. No id means the summary.
  const [focus, setFocus] = React.useState<{ id: string | null } | null>(null)
  const toggles = React.useRef(new Map<string, HTMLButtonElement>())
  const summary = React.useRef<HTMLParagraphElement>(null)

  const all = memories.filter((memory) => findProblem(memory))
  const usedUnchecked = all.filter((memory) => (memory.used?.runs ?? 0) > 0).length
  const found = searchMemories(memories, query)
  const open = found.filter((memory) => findProblem(memory))
  const groups = groupMemories(found.filter((memory) => !findProblem(memory)))

  React.useEffect(() => {
    if (!focus) return
    const target = (focus.id && toggles.current.get(focus.id)) || summary.current
    target?.focus({ preventScroll: true })
    target?.scrollIntoView?.({ block: "nearest" })
    setFocus(null)
  }, [focus])

  const row = (memory: Memory, siblings: Memory[], showAbout?: boolean) => (
    <Row
      key={memory.id}
      memory={memory}
      memories={memories}
      canBlock={blocked !== undefined}
      showAbout={showAbout}
      open={openId === memory.id}
      onOpenChange={(next) => setOpenId(next ? memory.id : null)}
      toggleRef={(node) => {
        if (node) toggles.current.set(memory.id, node)
        else toggles.current.delete(memory.id)
      }}
      onConfirm={onConfirm}
      onFix={onFix}
      onDelete={onDelete}
      onChanged={(change) => {
        const index = siblings.indexOf(memory)
        const next = siblings[index + 1] ?? siblings[index - 1]
        const checking = findProblem(memory) !== null
        setMessage(change === "deleted" ? "Memory deleted" : change === "fixed" ? "Memory fixed" : "Memory confirmed")
        // While going through what is not checked, the next one opens by itself.
        setOpenId(checking ? (next?.id ?? null) : change === "deleted" ? null : memory.id)
        setFocus({ id: checking || change === "deleted" ? (next?.id ?? null) : memory.id })
      }}
    />
  )

  return (
    <div data-slot="memory-review" className={cn("relative text-sm", className)} {...props}>
      <div className="mb-5 px-3">
        <p ref={summary} tabIndex={-1} className="text-lg/7 font-semibold tracking-tight text-balance outline-none">
          The agent remembers {count(memories.length, "thing")}
        </p>
        {all.length > 0 ? (
          <p className={cn("text-[0.8125rem]/5", flagged)}>
            {all.length === memories.length && all.length > 1 ? "None of them are checked" : `${all.length} not checked`}
            {usedUnchecked > 0 && `, and ${usedUnchecked === all.length ? "already used" : `${usedUnchecked} of those already used`} in its work`}.
          </p>
        ) : (
          memories.length > 0 && (
            <p className="text-[0.8125rem]/5 text-muted-foreground">Each one has a source or was confirmed by a person.</p>
          )
        )}
      </div>

      {memories.length > 0 && (
        <label className="mb-6 flex h-9 items-center gap-2 rounded-lg border bg-background px-3 has-focus-visible:outline-2 has-focus-visible:outline-ring">
          <Search aria-hidden className="size-4 shrink-0 stroke-[1.75] text-muted-foreground" />
          <input
            type="search"
            aria-label="Search memories"
            placeholder="What does it know about…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-[0.8125rem]"
          />
        </label>
      )}
      {memories.length > 0 && found.length === 0 && (
        <p className="border-y px-3 py-10 text-muted-foreground">The agent remembers nothing that matches “{query.trim()}”.</p>
      )}

      <div className="space-y-6">
        {open.length > 0 && (
          <section aria-labelledby={`${baseId}-open`}>
            <h3 id={`${baseId}-open`} className={cn(heading, "text-attention")}>
              Not checked
            </h3>
            <ul>{open.map((memory) => row(memory, open, true))}</ul>
          </section>
        )}
        {groups.map((group, index) => (
          <section key={group.about} aria-labelledby={`${baseId}-${index}`}>
            <h3 id={`${baseId}-${index}`} className={heading}>
              {group.about}
            </h3>
            <ul>{group.memories.map((memory) => row(memory, group.memories))}</ul>
          </section>
        ))}
        {blocked && blocked.length > 0 && (
          <section aria-labelledby={`${baseId}-blocked`}>
            <h3 id={`${baseId}-blocked`} className={heading}>
              Must not learn again
            </h3>
            <ul>
              {blocked.map((item) => (
                <Blocked
                  key={item.id}
                  item={item}
                  onAllow={onAllow && (() => onAllow(item))}
                  onAllowed={() => {
                    setMessage("The agent may learn this again")
                    setFocus({ id: null })
                  }}
                />
              ))}
            </ul>
          </section>
        )}
      </div>
      <div role="status" className="sr-only">
        {message}
      </div>
    </div>
  )
}
