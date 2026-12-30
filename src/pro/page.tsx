// The pro components, on the dev server only: `npm run dev`, then /pro/. No built page contains them.
// A component shows up here by itself once src/pro/<name>/demo.tsx exists. That file exports:
//   default   the demo screen. It gets the full width below the top bar, and brings its own padding.
//   title     its name, such as "Living Sheet"
//   summary   one sentence for the list (optional)
//   useWhen   who needs it and in which situation, as the end of a sentence that starts with "Use it when" (optional)
import { Component, useEffect, useState, type ComponentType, type ReactNode } from "react"
import { ArrowLeft, ArrowRight } from "lucide-react"

import { Logo } from "@/site/logo"
import { ThemeButton } from "@/site/theme"

export type ProDemo = { default: ComponentType; title: string; summary?: string; useWhen?: string }
type Found = { name: string; demo?: ProDemo; problem?: string }

const files = import.meta.glob<ProDemo>("./*/demo.tsx")
export const demos = Object.fromEntries(Object.entries(files).map(([path, load]) => [path.split("/")[1]!, load]))

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const iconButton = `grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground [&_svg]:size-4.5 [&_svg]:stroke-[1.75] ${focus}`

/** Several people build these at once, so one broken demo must not take the others down. */
async function read(name: string, load: () => Promise<ProDemo>): Promise<Found> {
  try {
    const demo = await load()
    return demo.default ? { name, demo } : { name, problem: "demo.tsx has no default export." }
  } catch (error) {
    return { name, problem: String(error) }
  }
}

class Catch extends Component<{ children: ReactNode }, { problem?: string }> {
  state: { problem?: string } = {}
  static getDerivedStateFromError = (error: unknown) => ({ problem: String(error) })
  render = () => (this.state.problem ? <Problem text={this.state.problem} /> : this.props.children)
}

const Problem = ({ text }: { text: string }) => (
  <p role="alert" className="p-6 text-sm wrap-anywhere text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden">
    This demo doesn’t open. {text}
  </p>
)

export function ProPage({ open }: { open: string | null }) {
  const [found, setFound] = useState<Found[] | null>(null)

  useEffect(() => {
    let here = true
    const wanted = Object.entries(demos).filter(([name]) => open === null || name === open)
    void Promise.all(wanted.map(([name, load]) => read(name, load))).then((all) => here && setFound(all))
    return () => void (here = false)
  }, [open])

  const one = open === null ? undefined : found?.[0]
  const title = one?.demo?.title ?? open
  useEffect(() => void (document.title = title ? `${title} – StarkUI Pro` : "StarkUI Pro"), [title])

  if (open !== null) {
    const Demo = one?.demo?.default
    return (
      <div className="flex min-h-dvh flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-3 sm:px-5">
          <a href="/pro/" aria-label="All pro components" className={iconButton}>
            <ArrowLeft aria-hidden />
          </a>
          <h1 className="mr-auto truncate text-sm font-semibold">{title}</h1>
          <ThemeButton className={iconButton} />
        </header>
        <main className="flex min-w-0 flex-1 flex-col">
          {Demo ? (
            <Catch>
              <Demo />
            </Catch>
          ) : (
            found && <Problem text={one?.problem ?? `There is no src/pro/${open}/demo.tsx.`} />
          )}
        </main>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-4 sm:px-6 sm:py-8">
      <header className="flex items-center gap-2.5">
        <Logo className="h-6 w-auto" />
        <span className="mr-auto font-semibold tracking-tight">StarkUI Pro</span>
        <ThemeButton className={iconButton} />
      </header>
      <main>
        <h1 className="mt-12 text-3xl font-semibold tracking-tight sm:mt-16">Pro components</h1>
        <p className="mt-2 text-pretty text-muted-foreground">Only on this computer. They are not on the website, and nobody can install them.</p>
        <ul className="mt-8 divide-y overflow-hidden rounded-2xl border bg-card shadow-lift">
          {found?.map(({ name, demo, problem }) => (
            <li key={name}>
              <a href={`/pro/?open=${name}`} className={`group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-muted ${focus} focus-visible:-outline-offset-2`}>
                <span className="mr-auto min-w-0">
                  <span className="block font-medium">{demo?.title ?? name}</span>
                  {problem ? (
                    <span className="block text-sm text-attention">Doesn’t open right now</span>
                  ) : (
                    <>
                      {demo?.summary && <span className="block text-sm text-pretty text-muted-foreground">{demo.summary}</span>}
                      {demo?.useWhen && (
                        <span className="mt-1.5 block text-sm text-pretty">
                          <span className="font-medium">Use it when</span> {demo.useWhen}
                        </span>
                      )}
                    </>
                  )}
                </span>
                <ArrowRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
              </a>
            </li>
          ))}
          {found?.length === 0 && <li className="px-5 py-4 text-sm text-muted-foreground">None are finished yet.</li>}
        </ul>
      </main>
    </div>
  )
}
