"use client"

import * as React from "react"
import { Check, Copy } from "lucide-react"
import { lexer } from "marked"
import Markdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"
import remend, { isWithinCodeBlock } from "remend"

import { SourceTag } from "@/registry/default/components/sources"
import { cn } from "@/lib/utils"

export type StreamingAnswerProps = Omit<React.ComponentProps<"div">, "children"> & {
  /**
   * Everything received so far, as Markdown.
   * Write [[source-id]] after a claim to place a source tag there.
   */
  text: string
  /** True while more text is coming. Screen readers wait until it turns false. */
  streaming?: boolean
  /** Replace how single Markdown elements look. Define it outside your component so finished blocks don't re-render. */
  components?: Components
  /**
   * Changes the finished elements of one block, for example to mark words. `offset` is where the block starts in `text`.
   * Words, spaces and source tags carry their own position in `data`. Keep the function the same between renders.
   */
  decorate?: (block: HtmlNode, offset: number) => void
}

/** Hides a source marker that has only partly arrived, such as "[[ema". Leaves code alone. */
function dropPartialMarker(text: string) {
  return isWithinCodeBlock(text, text.length) ? text : text.replace(/\[(?:\[[^[\]]*\]?)?$/, "")
}

/** Tidies the block that is still growing, so "**bol" shows as bold text and not as two stars. */
function closeOpenMarkdown(type: string, text: string) {
  // A table is only recognised at its second line. Wait for that instead of showing pipes.
  if (type === "paragraph" && /^\s*\|/.test(text)) return ""
  if (type !== "code") {
    // A single backtick may still become a code block or inline code.
    if ((text.match(/`/g)?.length ?? 0) % 2 === 1) text = text.replace(/`$/, "")
    text = text.replace(/(^|\n)``$/, "$1").replace(/(^|\s)~$/, "$1")
    // "- [x]" is a checkbox and "[text]" is most likely a link whose address comes next.
    text = text.replace(/\[[ x]\]\s*$/i, "").replace(/(\[[^[\]]+\])$/, "$1(")
  }
  return remend(text, { katex: false, pendingInlineMarkers: true })
}

/** Splits an answer into blocks, so only the block that is still growing renders again. */
function toBlocks(text: string, streaming: boolean) {
  let end = 0
  const tokens = lexer(streaming ? dropPartialMarker(text) : text)
    .map((token) => ({ type: token.type, raw: token.raw, offset: (end += token.raw.length) - token.raw.length }))
    .filter((token) => token.type !== "space")
  return tokens.map(({ type, raw, offset }, index) => ({
    source: streaming && index === tokens.length - 1 ? closeOpenMarkdown(type, raw) : raw,
    offset,
  }))
}

export type HtmlNode = {
  type: string
  tagName?: string
  value?: string
  properties?: Record<string, unknown>
  children?: HtmlNode[]
  position?: { start: { offset?: number }; end: { offset?: number } }
  /** Where a word, space or source tag is in the Markdown of its block. */
  data?: { start: number; end: number }
}

const textNode = (value: string, data?: HtmlNode["data"]): HtmlNode => ({ type: "text", value, data })

/**
 * Wraps each word so it can fade in, and turns [[id]] into a source tag.
 * A tag stays with the word before it, so it never starts a line alone.
 */
function splitText({ value = "", position }: HtmlNode, markdown: string): HtmlNode[] {
  const nodes: HtmlNode[] = []
  let word: HtmlNode | null = null
  let end = position?.start.offset ?? 0

  for (const [token, sourceId] of value.matchAll(/\[\[([^[\]]+)\]\]|\s+|(?:(?!\[\[[^[\]]+\]\])\S)+/g)) {
    // Escaped characters look different in the Markdown. Then the position is a close guess.
    const found = markdown.indexOf(token, end)
    const start = found === -1 || found > (position?.end.offset ?? 0) ? end : found
    end = start + token.length
    const data = { start, end }
    if (sourceId !== undefined) {
      const tag: HtmlNode = { type: "element", tagName: "source-tag", properties: { sourceId }, children: [], data }
      const afterSpace = nodes.at(-1)?.value?.trim() === ""
      if (word) {
        if (afterSpace) nodes.pop()
        word.children!.push(textNode(" "), tag)
        word.properties!.className += " whitespace-nowrap"
        word = null
      } else {
        if (!afterSpace) nodes.push(textNode(" "))
        nodes.push(tag)
      }
    } else if (token.trim() === "") {
      nodes.push(textNode(token, data))
    } else {
      word = {
        type: "element",
        tagName: "span",
        properties: { className: "animate-agent-word motion-reduce:animate-none" },
        children: [textNode(token)],
        data,
      }
      nodes.push(word)
    }
  }
  return nodes
}

function rehypeWords(decorate?: StreamingAnswerProps["decorate"], offset = 0) {
  const visit = (node: HtmlNode, markdown: string) => {
    if (node.tagName === "code" || node.tagName === "pre") return
    node.children = node.children?.flatMap((child) => {
      if (child.type === "text") return child.value?.trim() ? splitText(child, markdown) : [child]
      visit(child, markdown)
      return [child]
    })
  }
  return (tree: HtmlNode, file: { toString(): string }) => {
    visit(tree, String(file))
    decorate?.(tree, offset)
  }
}

function CodeBlock({ children }: { children?: React.ReactNode }) {
  const code = React.useRef<HTMLPreElement>(null)
  const [copied, setCopied] = React.useState(false)

  React.useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code.current?.textContent ?? "")
      setCopied(true)
    } catch {
      // The browser refused. The icon stays the same, so it never claims a copy that didn't happen.
    }
  }

  return (
    <div className="relative rounded-xl border bg-muted">
      <pre
        ref={code}
        className="overflow-x-auto p-3.5 pr-12 font-mono text-[0.8125rem]/6 [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-[length:inherit]"
      >
        {children}
      </pre>
      <button
        type="button"
        aria-label={copied ? "Copied" : "Copy code"}
        onClick={copy}
        className="absolute top-2 right-2 grid size-8 place-items-center rounded-lg bg-muted text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
      </button>
    </div>
  )
}

const link = "font-medium underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current"
const title = "mt-5 font-semibold tracking-tight first:mt-0"

const elements = {
  "source-tag": ({ sourceId }: { sourceId: string }) => <SourceTag sourceId={sourceId} />,
  // An answer sits inside a page that has its own h1 and h2, so its headings start at h3.
  h1: ({ children }) => <h3 className={cn(title, "text-lg/7")}>{children}</h3>,
  h2: ({ children }) => <h3 className={cn(title, "text-lg/7")}>{children}</h3>,
  h3: ({ children }) => <h4 className={cn(title, "text-base/7")}>{children}</h4>,
  h4: ({ children }) => <h5 className={cn(title, "text-base/7")}>{children}</h5>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  // The address is empty while a link is still arriving, and when it was unsafe. Then it is not clickable.
  a: ({ href, children }) => (
    <a href={href || undefined} title={href || undefined} target="_blank" rel="noopener noreferrer" className={link}>
      {children}
    </a>
  ),
  // Never loads images by itself: a tricked model can leak data through an image address.
  img: ({ src, alt }) => (
    <a href={(typeof src === "string" && src) || undefined} target="_blank" rel="noopener noreferrer" className={link}>
      {alt || "Open image"}
    </a>
  ),
  ul: ({ children, className }) => (
    <ul
      className={cn(
        "space-y-1 marker:text-muted-foreground",
        className?.includes("contains-task-list") ? "list-none" : "list-disc pl-5"
      )}
    >
      {children}
    </ul>
  ),
  ol: ({ children, start }) => (
    <ol start={start} className="list-decimal space-y-1 pl-6 marker:text-muted-foreground">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="[&>ol]:mt-1 [&>p+p]:mt-2 [&>ul]:mt-1">{children}</li>,
  input: ({ checked }) => (
    <input type="checkbox" checked={checked ?? false} disabled className="mr-2 size-3.5 align-[-1px] accent-primary" />
  ),
  blockquote: ({ children }) => (
    <blockquote className="space-y-3 rounded-xl bg-muted px-4 py-3 text-muted-foreground">{children}</blockquote>
  ),
  code: ({ children }) => <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[0.86em]">{children}</code>,
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  hr: () => <hr className="my-5" />,
  table: ({ children }) => (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">{children}</table>
    </div>
  ),
  th: ({ children, style }) => (
    <th style={style} className="border-b bg-muted px-3.5 py-2 text-left font-medium text-muted-foreground">
      {children}
    </th>
  ),
  td: ({ children, style }) => (
    <td style={style} className="border-b px-3.5 py-2 align-top tabular-nums [tr:last-child>&]:border-b-0">
      {children}
    </td>
  ),
} as Components

const remarkPlugins = [remarkGfm]

type BlockProps = { source: string; offset: number; components: Components; decorate: StreamingAnswerProps["decorate"] }

const Block = React.memo(function Block({ source, offset, components, decorate }: BlockProps) {
  return (
    <Markdown remarkPlugins={remarkPlugins} rehypePlugins={[() => rehypeWords(decorate, offset)]} components={components}>
      {source}
    </Markdown>
  )
})

export function StreamingAnswer({ text, streaming = false, components, decorate, className, ...props }: StreamingAnswerProps) {
  const blocks = React.useMemo(() => toBlocks(text, streaming), [text, streaming])
  const merged = React.useMemo(() => (components ? { ...elements, ...components } : elements), [components])

  return (
    <div
      data-slot="streaming-answer"
      aria-live="polite"
      aria-busy={streaming}
      className={cn("space-y-3 text-[0.96875rem]/7 wrap-break-word", className)}
      {...props}
    >
      {blocks.map(({ source, offset }, index) => (
        <Block key={index} source={source} offset={decorate ? offset : 0} components={merged} decorate={decorate} />
      ))}
    </div>
  )
}
