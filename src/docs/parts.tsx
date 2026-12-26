import { createContext, use, useEffect, useRef, useState, type ReactNode } from "react"
import { Check, Copy } from "lucide-react"
import Markdown, { type Components } from "react-markdown"

import { byName } from "@/docs/catalog"
import { PageLink } from "@/docs/router"
import { installCommand, managers, shadcn, type Manager } from "@/docs/site"
import { cn } from "@/lib/utils"

export const link =
  "font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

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

const tokens = /(\/\*[\s\S]*?\*\/|(?<![:\w])\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`)|(<\/?[A-Z][\w.]*|\b(?:import|export|from|const|return|function|type|default|async|await|new|if|for|throw|null|true|false)\b)/g

/** Comments step back and names of components stand out. No colors, because orange has a meaning here. */
function paint(code: string) {
  const parts: ReactNode[] = []
  let end = 0
  for (const match of code.matchAll(tokens)) {
    parts.push(code.slice(end, match.index))
    const [text, comment, string] = match
    parts.push(
      <span key={match.index} className={comment ? "text-muted-foreground italic" : string ? "text-foreground/70" : "font-semibold"}>
        {text}
      </span>
    )
    end = match.index + text.length
  }
  parts.push(code.slice(end))
  return parts
}

export function Code({ code, language = "tsx", title, className }: { code: string; language?: string; title?: string; className?: string }) {
  return (
    <figure className={cn("relative min-w-0 rounded-xl border bg-muted/60", className)}>
      {title && <figcaption className="border-b py-2 pr-12 pl-4 text-xs/5 text-muted-foreground">{title}</figcaption>}
      <CopyButton text={code} label="Copy code" className="absolute top-1 right-1 z-1 bg-muted" />
      <pre tabIndex={0} className="overflow-x-auto rounded-xl py-3.5 pr-12 pl-4 font-mono text-[0.8125rem]/5.5 focus-visible:outline-2 focus-visible:outline-ring">
        <code>{language === "bash" ? code : paint(code)}</code>
      </pre>
    </figure>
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

/** "approval-bar" and "ApprovalBar" both become a link to its page. */
function findPage(text: string) {
  const name = text.replace(/[<>/]/g, "").replace(/(?<=[a-z])(?=[A-Z])/g, "-").toLowerCase()
  return byName.has(name) ? name : undefined
}

const codeText = "rounded-md bg-muted px-1.5 py-0.5 font-mono text-[0.86em] wrap-break-word"

const elements: Components = {
  p: ({ children }) => <p>{children}</p>,
  ul: ({ children }) => <ul className="list-disc space-y-2.5 pl-4.5 marker:text-muted-foreground/60">{children}</ul>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  a: ({ children, href }) => (
    <a href={href} className={link}>
      {children}
    </a>
  ),
  code: ({ children }) => {
    const page = findPage(String(children))
    return page ? (
      <PageLink to={`components/${page}`} className={cn(codeText, "underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current")}>
        {children}
      </PageLink>
    ) : (
      <code className={codeText}>{children}</code>
    )
  },
}

export function Text({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn("space-y-3 text-[0.9375rem]/6.5", className)}>
      <Markdown components={elements}>{children}</Markdown>
    </div>
  )
}

/** A part of a page. The list at the side finds it by `data-section`. */
export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-11">
      <h2 id={id} data-section={title} className="mb-4 scroll-mt-18 text-lg font-semibold tracking-tight">
        <a href={`#${id}`} className="hover:underline decoration-muted-foreground/50 underline-offset-4">
          {title}
        </a>
      </h2>
      <div className="space-y-4">{children}</div>
    </section>
  )
}

export function PageTitle({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="mb-8">
      <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
        {title}
      </h1>
      <p className="mt-2 max-w-150 text-base/6.5 text-muted-foreground">{children}</p>
    </header>
  )
}
