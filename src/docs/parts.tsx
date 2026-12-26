import type { ReactNode } from "react"
import Markdown, { type Components } from "react-markdown"

import { byName } from "@/docs/catalog"
import { CopyButton } from "@/docs/command"
import { PageLink } from "@/docs/router"
import { cn } from "@/lib/utils"

export const link =
  "font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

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
      <h1 tabIndex={-1} className="text-3xl font-semibold tracking-tight outline-none">
        {title}
      </h1>
      <p className="mt-2 max-w-150 text-base/6.5 text-muted-foreground">{children}</p>
    </header>
  )
}
