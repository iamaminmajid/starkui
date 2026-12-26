import { lazy, Suspense, useState, type ComponentType } from "react"
import { RotateCcw } from "lucide-react"
import reference from "virtual:docs-reference"

import { readExample } from "@/docs/example-files"
import { findGuide } from "@/docs/guide"
import { Command, iconButton } from "@/docs/command"
import { Code, link, PageTitle, Section, Text } from "@/docs/parts"
import { Functions, Props, Types } from "@/docs/reference"
import { PageLink } from "@/docs/router"
import { findItem, type RegistryItem } from "@/docs/site"
import { cn } from "@/lib/utils"

const examples = import.meta.glob<{ default: ComponentType }>("./examples/*.tsx")

// Kept outside the page, because a lazy component must stay the same between renders.
const lazyExamples = Object.fromEntries(Object.entries(examples).map(([path, load]) => [path, lazy(load)]))

function Preview({ item }: { item: RegistryItem }) {
  const [view, setView] = useState<"preview" | "code">("preview")
  const [replays, setReplays] = useState(0)
  const Example = lazyExamples[`./examples/${item.name}.tsx`]
  if (!Example) return <p className="text-sm text-muted-foreground">There is no example yet.</p>

  return (
    <div className="min-w-0">
      <div className="mb-2.5 flex items-center gap-1">
        <div role="group" aria-label="Show" className="flex gap-0.5 rounded-lg bg-muted p-0.5">
          {(["preview", "code"] as const).map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={view === name}
              onClick={() => setView(name)}
              className={cn(
                "h-7 rounded-md px-3 text-[0.8125rem] font-medium text-muted-foreground capitalize transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
                view === name && "bg-background text-foreground shadow-xs dark:bg-foreground/10"
              )}
            >
              {name}
            </button>
          ))}
        </div>
        {view === "preview" && (
          <button type="button" aria-label="Start the example again" title="Start again" onClick={() => setReplays(replays + 1)} className={cn(iconButton, "ml-auto")}>
            <RotateCcw aria-hidden />
          </button>
        )}
      </div>
      {/* Hidden instead of removed, so what you did in the example is still there after a look at the code. */}
      <div data-preview className={cn("min-h-40 rounded-2xl border bg-sidebar/60 px-3 py-6 sm:p-7", view !== "preview" && "hidden")}>
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the example</p>}>
          <Example key={replays} />
        </Suspense>
      </div>
      {view === "preview" && <p className="mt-2.5 text-[0.8125rem]/5 text-muted-foreground">Everything in this example is made up, and nothing is sent.</p>}
      {view === "code" && <Code code={readExample(item.name)?.code ?? ""} className="[&_pre]:max-h-150" />}
    </div>
  )
}

/** The imports the usage code needs. The README leaves them out to stay short. */
export function findImports(name: string, code: string) {
  const uses = (word: string) => new RegExp(`(?<![\\w."/@-])${word}\\b(?!["\\w:-])`).test(code)
  const lines: string[] = []
  const add = (names: string[], from: string) => {
    if (names.length > 0) lines.push(`import { ${[...new Set(names)].join(", ")} } from "@/${from}"`)
  }
  for (const [other, entry] of Object.entries(reference)) {
    const isOwn = other === name
    const parts = entry.components.map((part) => part.name).filter((part) => new RegExp(`<${part}\\b`).test(code))
    const helpers = isOwn ? entry.functions.filter((part) => !part.isLib && uses(part.name)).map((part) => part.name) : []
    add([...parts, ...helpers], `components/${other}`)
    if (!isOwn) continue
    const lib = findItem(other)?.files.find((file) => file.path.includes("/lib/"))?.path.match(/lib\/[\w-]+/)?.[0]
    const functions = entry.functions.filter((part) => part.isLib && uses(part.name)).map((part) => part.name)
    const types = entry.types.filter((part) => part.isLib && new RegExp(`[<:] ?${part.name}\\b`).test(code) && !parts.includes(part.name))
    if (lib) add([...functions, ...types.map((part) => `type ${part.name}`)], lib)
  }
  return lines.join("\n")
}

const fileName = (path: string) => path.replace("registry/default/", "")

function Installed({ item, words }: { item: RegistryItem; words: string }) {
  const others = (item.registryDependencies ?? []).map((name) => name.replace(/^@[^/]+\//, ""))
  const rows = [
    { label: "Files", value: item.files.map((file) => <code key={file.path} className="font-mono">{fileName(file.path)}</code>) },
    {
      label: "Also adds",
      value: others.map((name) =>
        findItem(name)?.type === "registry:component" ? (
          <PageLink key={name} to={`components/${name}`} className={link}>
            {name}
          </PageLink>
        ) : (
          <PageLink key={name} to="theming" className={link}>
            {name}
          </PageLink>
        )
      ),
    },
    { label: "Packages", value: (item.dependencies ?? []).map((name) => <code key={name} className="font-mono">{name}</code>) },
  ].filter((row) => row.value.length > 0)

  return (
    <>
      <dl className="space-y-1.5 text-[0.8125rem]/5.5">
        {rows.map((row) => (
          <div key={row.label} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="flex flex-wrap gap-x-4">{row.value}</dd>
          </div>
        ))}
      </dl>
      {/server/.test(words) && (
        <p className="text-[0.8125rem]/5.5 text-muted-foreground">
          The file in <code className="font-mono">lib</code> has no React in it, so your server can use the same rules.
        </p>
      )}
    </>
  )
}

export function ComponentPage({ item }: { item: RegistryItem }) {
  const guide = findGuide(item.name)
  const own = reference[item.name]
  const usage = guide?.code ?? []

  return (
    <>
      <PageTitle title={item.title}>{item.description}</PageTitle>
      <Preview item={item} />
      {guide?.about && <Text className="mt-6">{guide.about}</Text>}
      <Section id="installation" title="Installation">
        <Command add={item.name} />
        <p className="text-[0.8125rem]/5.5 text-muted-foreground">
          First time in this project?{" "}
          <PageLink to="installation" className={link}>
            Add the address
          </PageLink>{" "}
          before this, or it fails.
        </p>
        <Installed item={item} words={guide?.installs ?? ""} />
      </Section>
      {usage.length > 0 && (
        <Section id="usage" title="Usage">
          <Code code={findImports(item.name, usage.map((block) => block.code).join("\n"))} />
          {usage.map((block) => (
            <Code key={block.code} code={block.code} language={block.language} />
          ))}
        </Section>
      )}
      {guide?.notes && (
        <Section id="good-to-know" title="Good to know">
          <Text>{guide.notes}</Text>
        </Section>
      )}
      {own && own.components.length > 0 && (
        <Section id="props" title="Props">
          <Props reference={own} />
        </Section>
      )}
      {own && own.types.length > 0 && (
        <Section id="types" title="Types">
          <Types reference={own} />
        </Section>
      )}
      {own && own.functions.length > 0 && (
        <Section id="functions" title="Functions">
          <Functions reference={own} />
        </Section>
      )}
    </>
  )
}
