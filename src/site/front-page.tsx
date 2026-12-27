import { lazy, useState, type ReactNode } from "react"
import { ArrowRight } from "lucide-react"

import { byName, groups, ordered } from "@/docs/catalog"
import { Command, ManagerProvider } from "@/docs/command"
import { pathTo } from "@/docs/router"
import { registryCommand, site } from "@/docs/site"
import { Hero } from "@/site/hero"
import { Logo } from "@/site/logo"
import { Stage } from "@/site/stage"
import { ThemeButton } from "@/site/theme"

const Autonomy = lazy(async () => {
  const { AutonomyDemo, startAutonomy, startExceptions } = await import("@/demo/autonomy")
  return {
    default: function Autonomy() {
      const [level, setLevel] = useState(startAutonomy)
      return <AutonomyDemo saved={level} exceptions={startExceptions} onSaved={setLevel} />
    },
  }
})
const Images = lazy(async () => ({ default: (await import("@/demo/images")).ImagesDemo }))
const Timeline = lazy(async () => ({ default: (await import("@/demo/timeline")).TimelineDemo }))
const Trail = lazy(async () => ({ default: (await import("@/demo/search-trail")).SearchTrailDemo }))
const Draft = lazy(() => import("@/docs/examples/draft-review"))
const Sorting = lazy(async () => ({ default: (await import("@/demo/sorting")).SortingDemo }))
const Fleet = lazy(async () => ({ default: (await import("@/demo/fleet")).FleetDemo }))
const Replay = lazy(async () => ({ default: (await import("@/demo/replay")).ReplayDemo }))

/** The component each group shows live. The height keeps the page steady while it loads. */
const shown: Record<string, { name: string; content: ReactNode; height: number }> = {
  basics: { name: "image-results", content: <Images />, height: 640 },
  working: { name: "run-timeline", content: <Timeline />, height: 520 },
  together: { name: "fleet-overview", content: <Fleet />, height: 540 },
  answers: { name: "search-trail", content: <Trail />, height: 440 },
  approving: { name: "draft-review", content: <Draft />, height: 360 },
  overview: { name: "request-sorting", content: <Sorting />, height: 620 },
  history: { name: "screen-replay", content: <Replay />, height: 620 },
  settings: { name: "autonomy-setting", content: <Autonomy />, height: 620 },
}

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const navLink = `flex h-9 items-center rounded-lg px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-foreground/4 hover:text-foreground sm:px-3 ${focus}`
const textLink = `font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current ${focus}`
const wide = "mx-auto w-full max-w-310 px-3 sm:px-6"

function Header() {
  return (
    <header className={`${wide} flex h-16 items-center gap-0.5`}>
      <a href="/" className={`mr-auto flex items-center gap-2.5 rounded-md text-sm font-semibold ${focus}`}>
        <Logo />
        {site.name}
      </a>
      <nav aria-label="Main" className="flex">
        <a href={pathTo("components")} className={navLink}>
          Components
        </a>
        <a href={pathTo("")} className={navLink}>
          Docs
        </a>
        <a href="/demo/" className={navLink}>
          Demo
        </a>
      </nav>
      <ThemeButton
        className={`grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-foreground/4 hover:text-foreground [&_svg]:size-4 [&_svg]:stroke-[1.75] ${focus}`}
      />
    </header>
  )
}

export function FrontPage() {
  return (
    <ManagerProvider>
      <Header />
      <main>
        <div className={`${wide} pt-10 pb-9 sm:pt-16 sm:pb-11`}>
          <h1 className="text-4xl/[1.08] font-semibold tracking-[-0.03em] sm:text-5xl/[1.06] lg:text-6xl/[1.04]">
            <span className="block">Build AI products</span> <span className="block">people can follow.</span>
          </h1>
          <div className="mt-6 flex flex-wrap items-end justify-between gap-x-10 gap-y-7">
            <p className="max-w-140 text-base/6.5 text-muted-foreground sm:text-lg/7.5">
              {site.name} is {ordered.length} free React components for AI products: everyday parts, agents at work, teams of agents, answers with
              sources, approvals, history and settings.
            </p>
            <div className="flex flex-wrap gap-2.5 text-sm font-medium">
              <a href={pathTo("installation")} className={`flex h-10 items-center rounded-lg bg-primary px-4 text-primary-foreground transition-opacity hover:opacity-90 ${focus}`}>
                Install it
              </a>
              <a href="/demo/" className={`flex h-10 items-center rounded-lg border bg-background px-4 shadow-xs transition-colors hover:bg-muted ${focus}`}>
                Open the demo
              </a>
            </div>
          </div>
        </div>

        <div className="mx-auto max-w-310 px-2 sm:px-6">
          <Hero />
        </div>

        {groups.map((group) => {
          const live = shown[group.id]
          const item = live && byName.get(live.name)
          return (
            <section key={group.id} aria-labelledby={group.id} className="mx-auto grid max-w-310 gap-x-10 gap-y-6 px-2 pt-20 sm:px-6 sm:pt-28 lg:grid-cols-[15rem_minmax(0,1fr)]">
              <div className="self-start px-2 sm:px-0 lg:sticky lg:top-8">
                <h2 id={group.id} className="text-2xl/7.5 font-semibold tracking-tight">
                  {group.label}
                </h2>
                <p className="mt-2 text-[0.9375rem]/6 text-muted-foreground">{group.about}</p>
                <ul aria-label={`${group.label}: components`} className="mt-5 flex flex-wrap gap-x-4 text-sm lg:block">
                  {group.names.map((name) => (
                    <li key={name}>
                      <a
                        href={pathTo(`components/${name}`)}
                        className={`inline-block rounded-sm py-1 text-muted-foreground decoration-muted-foreground/50 underline-offset-3 transition-colors hover:text-foreground hover:underline ${focus}`}
                      >
                        {byName.get(name)?.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
              {live && item && (
                <div className="min-w-0 self-start rounded-2xl border bg-background shadow-xs">
                  <div className="flex min-h-13 items-center gap-4 border-b py-2 pr-3 pl-4 sm:pl-6">
                    <h3 className="mr-auto text-sm font-semibold">{item.title}</h3>
                    <a
                      href={pathTo(`components/${live.name}`)}
                      aria-label={`${item.title}: documentation`}
                      className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground ${focus}`}
                    >
                      Docs <ArrowRight aria-hidden className="size-4 stroke-[1.75]" />
                    </a>
                  </div>
                  <div className="px-2 py-4 sm:p-6">
                    <Stage minHeight={live.height}>{live.content}</Stage>
                  </div>
                </div>
              )}
            </section>
          )
        })}

        <section aria-labelledby="install" className={`${wide} grid gap-x-10 gap-y-6 pt-24 pb-20 sm:pt-32 lg:grid-cols-[15rem_minmax(0,1fr)]`}>
          <div>
            <h2 id="install" className="text-2xl/7.5 font-semibold tracking-tight">
              Put it in your project
            </h2>
            <p className="mt-2 text-[0.9375rem]/6 text-muted-foreground">You need React 19, Tailwind v4 and shadcn.</p>
          </div>
          <div className="min-w-0 space-y-5 rounded-2xl border bg-background p-4 shadow-xs sm:p-6">
            <div>
              <h3 className="mb-2.5 text-sm font-medium">Add the address, once per project</h3>
              <Command run={registryCommand} />
            </div>
            <div>
              <h3 className="mb-2.5 text-sm font-medium">Add a component</h3>
              <Command add="approval-bar" />
            </div>
            <div className="max-w-155 space-y-3 pt-2 text-[0.9375rem]/6.5 text-muted-foreground">
              <p>
                <span className="font-medium text-foreground">The code is then yours.</span> shadcn copies the files into your project, and you
                change what you like, under the MIT license.
              </p>
              <p>
                <span className="font-medium text-foreground">Orange has one job.</span> It marks what needs a person or what nobody checked.
                Everything else is gray, in light and dark, so it fits next to your own design.
              </p>
              <p>
                <span className="font-medium text-foreground">These are screens, not a safety net.</span> They don’t run a model or an agent, and
                they can’t protect anything. Your server still has to enforce approvals, access and limits.{" "}
                <a href={pathTo("your-part")} className={textLink}>
                  Your server’s part
                </a>
              </p>
            </div>
          </div>
        </section>
      </main>
      <footer className={`${wide} pb-8`}>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t pt-6 text-sm text-muted-foreground">
          <p className="mr-auto">All people, companies and numbers in the examples are made up.</p>
          <a href="/license.txt" className={`rounded-sm hover:text-foreground ${focus}`}>
            MIT license
          </a>
          <a href={pathTo("")} className={`rounded-sm hover:text-foreground ${focus}`}>
            Docs
          </a>
          <a href="/demo/" className={`rounded-sm hover:text-foreground ${focus}`}>
            Demo
          </a>
        </div>
      </footer>
    </ManagerProvider>
  )
}
