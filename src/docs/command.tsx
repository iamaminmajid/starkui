import { createContext, use, useEffect, useRef, useState, type ReactNode } from "react"
import { Check, Copy } from "lucide-react"

import { installCommand, managers, shadcn, type Manager } from "@/docs/site"
import { cn } from "@/lib/utils"

export const iconButton =
  "grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring [&_svg]:size-4 [&_svg]:stroke-[1.75]"

export function CopyButton({ text, label = "Copy", className }: { text: string; label?: string; className?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle")
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setState("copied")
    } catch {
      setState("failed")
    }
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setState("idle"), 2000)
  }

  return (
    <>
      <button type="button" onClick={copy} aria-label={label} title={state === "failed" ? "Copying didn’t work" : label} className={cn(iconButton, className)}>
        {state === "copied" ? <Check aria-hidden /> : <Copy aria-hidden />}
      </button>
      <span role="status" className="sr-only">
        {state === "copied" ? "Copied" : state === "failed" ? "Copying didn’t work. Select the text instead." : ""}
      </span>
    </>
  )
}

const ManagerContext = createContext<[Manager, (manager: Manager) => void]>(["npm", () => {}])

/** Remembers which package manager the reader uses, for every command on every page. */
export function ManagerProvider({ children }: { children: ReactNode }) {
  const state = useState<Manager>("npm")
  return <ManagerContext value={state}>{children}</ManagerContext>
}

/** A shadcn command. Pass `add` for a component of this library, or `run` for anything else. */
export function Command(props: { add: string } | { run: string }) {
  const [manager, setManager] = use(ManagerContext)
  const command = "add" in props ? installCommand(manager, props.add) : shadcn(manager, props.run)
  return (
    <figure className="relative min-w-0 rounded-xl border bg-muted/60">
      <div role="group" aria-label="Package manager" className="flex gap-1 border-b px-2 py-1.5">
        {managers.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={name === manager}
            onClick={() => setManager(name)}
            className={cn(
              "h-7 rounded-md border border-transparent px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
              name === manager && "border-border bg-background text-foreground shadow-xs"
            )}
          >
            {name}
          </button>
        ))}
        <CopyButton text={command} label="Copy command" className="-my-0.5 ml-auto" />
      </div>
      <pre tabIndex={0} className="overflow-x-auto rounded-b-xl px-4 py-3.5 font-mono text-[0.8125rem]/5.5 focus-visible:outline-2 focus-visible:outline-ring">
        <code>{command}</code>
      </pre>
    </figure>
  )
}
