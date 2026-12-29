import { lazy, Suspense } from "react"

import { ordered } from "@/docs/catalog"
import { CopyButton, ManagerProvider } from "@/docs/command"
import { pathTo } from "@/docs/router"
import { installCommand, site } from "@/docs/site"
import { BreakIt } from "@/site/break-it"
import { ChangeIt } from "@/site/change-it"
import { KeepIt } from "@/site/keep-it"
import { Logo, LogoInView } from "@/site/logo"
import { ThemeButton } from "@/site/theme"
import { useCalm, useSmall } from "@/site/use-screen"
import { World } from "@/site/world"
import "./site.css"

const Rails = lazy(async () => ({ default: (await import("@/site/rails")).Rails }))

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const navLink = `flex h-9 items-center rounded-lg px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-foreground/4 hover:text-foreground sm:px-3 ${focus}`
const wide = "mx-auto w-full max-w-322 px-4 sm:px-10"

function Header() {
  return (
    <header className={`${wide} flex h-15 items-center gap-0.5`}>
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

function Install() {
  const command = installCommand("npm", "all")
  return (
    <div className="flex min-w-0 items-center rounded-xl border bg-background py-1 pr-1 pl-4 shadow-xs">
      <code tabIndex={0} aria-label="Install command" className="min-w-0 flex-1 overflow-x-auto font-mono text-[0.8125rem] outline-ring max-sm:py-1.5 sm:whitespace-nowrap [scrollbar-width:none]">
        {command}
      </code>
      <CopyButton text={command} label="Copy the install command" />
    </div>
  )
}

export function FrontPage() {
  const calm = useCalm()
  const small = useSmall()
  const size = small ? "small" : "wide"
  return (
    <ManagerProvider>
      <Header />
      <main>
        <div className={`${wide} grid items-end gap-x-12 gap-y-6 pt-6 pb-6 sm:pt-8 lg:grid-cols-[minmax(0,1fr)_27rem]`}>
          <h1 className="text-[clamp(2.75rem,6vw,5.25rem)]/[0.94] font-semibold tracking-[-0.05em]">
            <span className="block">A whole AI product.</span> <span className="block">In {ordered.length} free parts.</span>
          </h1>
          <div className="min-w-0 pb-1.5">
            <p className="mb-4 text-[0.9375rem]/6 text-muted-foreground sm:text-base/6.5">
              {site.name} is a set of React components for AI products, built on shadcn and Tailwind. Run them, break them, and keep the code.
            </p>
            <Install />
          </div>
        </div>
        {calm ? (
          <>
            <World key={`product-${size}`} scene="product" size={size} />
            {!small && <World scene="wall" size="wide" />}
          </>
        ) : (
          <World key={size} scene="scroll" size={size} />
        )}
        {small && (
          <Suspense fallback={<div className="h-screen" />}>
            <Rails />
          </Suspense>
        )}
        <BreakIt />
        <ChangeIt />
        <KeepIt />
      </main>
      <footer className={`${wide} pb-8`}>
        <LogoInView className="mb-10 size-16 sm:size-20" />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t pt-6 text-sm text-muted-foreground">
          <p className="mr-auto">All people, companies and numbers in the examples are made up.</p>
          <a href="/license.txt" className={`rounded-sm hover:text-foreground ${focus}`}>
            MIT license
          </a>
          <a href="https://github.com/iamaminmajid/starkui" className={`rounded-sm hover:text-foreground ${focus}`}>
            GitHub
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
