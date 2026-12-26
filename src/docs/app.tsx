import { useEffect, useRef, useState } from "react"
import { ArrowLeft, ArrowRight, Menu, Moon, Search, Sun, X } from "lucide-react"

import { groups, byName, ordered, searchComponents } from "@/docs/catalog"
import { ComponentPage } from "@/docs/component-page"
import { AllComponents, Installation, Introduction, Theming, YourPart } from "@/docs/pages"
import { iconButton, link, ManagerProvider, PageTitle } from "@/docs/parts"
import { go, PageLink, usePath } from "@/docs/router"
import { site } from "@/docs/site"
import { cn } from "@/lib/utils"

type Page = { path: string; title: string; content: () => React.ReactNode }

const guides: Page[] = [
  { path: "", title: "Introduction", content: () => <Introduction /> },
  { path: "installation", title: "Installation", content: () => <Installation /> },
  { path: "theming", title: "Theming", content: () => <Theming /> },
  { path: "your-part", title: "Your server’s part", content: () => <YourPart /> },
  { path: "components", title: "All components", content: () => <AllComponents /> },
]

/** Every page in reading order. */
export const pages: Page[] = [
  ...guides,
  ...ordered.map((item) => ({ path: `components/${item.name}`, title: item.title, content: () => <ComponentPage item={item} /> })),
]

const menuLink =
  "block rounded-lg border border-transparent px-2.5 py-1.5 text-sm transition-colors hover:bg-foreground/4 focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-ring"

function MenuLink({ path, title, current, onOpen }: { path: string; title: string; current: string; onOpen: () => void }) {
  const active = path === current
  return (
    <li>
      <PageLink
        to={path}
        aria-current={active ? "page" : undefined}
        onClick={onOpen}
        className={cn(menuLink, active && "border-border bg-background font-medium shadow-xs hover:bg-background")}
      >
        {title}
      </PageLink>
    </li>
  )
}

function SidebarMenu({ path, onOpen }: { path: string; onOpen: () => void }) {
  const [query, setQuery] = useState("")
  const field = useRef<HTMLInputElement>(null)
  const nav = useRef<HTMLElement>(null)
  const searching = query.trim() !== ""
  const found = searching ? searchComponents(query) : []

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const isSlash = event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey
      const isK = event.key === "k" && (event.metaKey || event.ctrlKey)
      if (!isSlash && !isK) return
      if (isSlash && (event.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]")) return
      // On a phone the field is hidden until the menu is open.
      if (!field.current?.checkVisibility?.()) return
      event.preventDefault()
      field.current.focus()
      field.current.select()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  // The menu is long, so bring the open page into view.
  useEffect(() => {
    nav.current?.querySelector("[aria-current=page]")?.scrollIntoView?.({ block: "nearest" })
  }, [path])

  const open = () => {
    setQuery("")
    onOpen()
  }

  return (
    <>
      <div className="relative mb-4">
        <Search aria-hidden className="pointer-events-none absolute top-2.5 left-2.5 size-4 stroke-[1.75] text-muted-foreground" />
        <input
          ref={field}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setQuery("")
            if (event.key === "Enter" && found[0]) {
              go(`components/${found[0].name}`)
              open()
              event.currentTarget.blur()
            }
          }}
          aria-label="Search components"
          placeholder="Search components"
          className="h-9 w-full rounded-lg border bg-background pr-8 pl-8.5 text-base shadow-xs outline-none placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring md:text-sm [&::-webkit-search-cancel-button]:hidden"
        />
        {!searching && (
          <kbd aria-hidden className="absolute top-2 right-2 rounded border px-1.5 font-sans text-xs/4.5 text-muted-foreground max-md:hidden">
            /
          </kbd>
        )}
        <span role="status" className="sr-only">
          {searching && `${found.length} found`}
        </span>
      </div>
      <nav ref={nav} aria-label="Documentation" className="space-y-4.5">
        {searching ? (
          found.length > 0 ? (
            <ul>
              {found.map((item) => (
                <MenuLink key={item.name} path={`components/${item.name}`} title={item.title} current={path} onOpen={open} />
              ))}
            </ul>
          ) : (
            <p className="px-2.5 text-sm text-muted-foreground">No component matches “{query.trim()}”.</p>
          )
        ) : (
          <>
            <ul>
              {guides.map((page) => (
                <MenuLink key={page.path} {...page} current={path} onOpen={open} />
              ))}
            </ul>
            {groups.map((group) => (
              <section key={group.id} aria-labelledby={`menu-${group.id}`}>
                <h2 id={`menu-${group.id}`} className="mb-1 px-2.5 text-xs font-medium text-muted-foreground">
                  {group.label}
                </h2>
                <ul>
                  {group.names.map((name) => {
                    const item = byName.get(name)
                    return item && <MenuLink key={name} path={`components/${name}`} title={item.title} current={path} onOpen={open} />
                  })}
                </ul>
              </section>
            ))}
          </>
        )}
      </nav>
    </>
  )
}

/** The headings of the open page, with the one you are reading marked. */
function OnThisPage({ path, scroller }: { path: string; scroller: React.RefObject<HTMLElement | null> }) {
  const [sections, setSections] = useState<{ id: string; title: string }[]>([])
  const [activeId, setActiveId] = useState<string>()

  useEffect(() => {
    const root = scroller.current
    if (!root) return
    const headings = [...root.querySelectorAll<HTMLElement>("[data-section]")]
    setSections(headings.map((heading) => ({ id: heading.id, title: heading.dataset.section! })))
    const update = () => {
      const top = root.getBoundingClientRect().top + 120
      const passed = headings.filter((heading) => heading.getBoundingClientRect().top < top)
      const atEnd = root.scrollTop > 0 && root.scrollTop + root.clientHeight >= root.scrollHeight - 4
      setActiveId((atEnd ? headings : passed).at(-1)?.id)
    }
    update()
    root.addEventListener("scroll", update, { passive: true })
    return () => root.removeEventListener("scroll", update)
  }, [path, scroller])

  if (sections.length < 2) return null
  return (
    <nav aria-label="On this page" className="sticky top-0 pt-1.5 text-[0.8125rem]/5">
      <h2 className="mb-2 font-medium">On this page</h2>
      <ul className="border-l">
        {sections.map((section) => (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              aria-current={section.id === activeId ? "location" : undefined}
              className={cn(
                "-ml-px block border-l border-transparent py-1 pl-3 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
                section.id === activeId && "border-foreground text-foreground"
              )}
            >
              {section.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function ThemeButton() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"))
  return (
    <button
      type="button"
      className={iconButton}
      aria-label={dark ? "Use light mode" : "Use dark mode"}
      onClick={() => {
        document.documentElement.classList.toggle("dark", !dark)
        setDark(!dark)
        try {
          localStorage.setItem("docs-theme", dark ? "light" : "dark")
        } catch {
          // Private windows can refuse this. The choice then lasts until the page closes.
        }
      }}
    >
      {dark ? <Sun aria-hidden /> : <Moon aria-hidden />}
    </button>
  )
}

export function Docs() {
  const path = usePath()
  const [menuOpen, setMenuOpen] = useState(false)
  const main = useRef<HTMLElement>(null)
  const lastPath = useRef(path)
  const index = pages.findIndex((page) => page.path === path)
  const page = pages[index]
  const previous = pages[index - 1]
  const next = index < 0 ? undefined : pages[index + 1]
  const title = page?.title ?? "Page not found"

  useEffect(() => {
    document.title = path === "" ? `${site.name} documentation` : `${title} – ${site.name}`
    const target = location.hash && document.getElementById(location.hash.slice(1))
    if (target) target.scrollIntoView()
    else if (lastPath.current !== path) {
      main.current?.scrollTo?.(0, 0)
      window.scrollTo?.(0, 0)
      // Tells screen readers that a new page opened.
      main.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true })
    }
    lastPath.current = path
  }, [path, title])

  return (
    <ManagerProvider>
      <div className="md:grid md:h-dvh md:grid-cols-[15.5rem_minmax(0,1fr)]">
        <a href="#content" className="sr-only z-20 rounded-lg bg-background px-3 py-2 text-sm focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:border focus:shadow-lift">
          Skip to the page
        </a>
        <aside
          className={cn(
            "p-2.5 md:relative md:overflow-auto md:pt-4.5",
            "max-md:sticky max-md:top-0 max-md:z-10 max-md:bg-sidebar",
            menuOpen && "max-md:h-dvh max-md:overflow-auto"
          )}
        >
          <div className="flex items-center gap-2.5 px-2.5 text-sm font-semibold md:mb-5">
            <PageLink to="" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              <span aria-hidden className="grid size-5 place-items-center rounded-md bg-foreground">
                <span className="size-2 rounded-full bg-background" />
              </span>
              {site.name}
            </PageLink>
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-controls="menu"
              aria-label={menuOpen ? "Close the menu" : "Open the menu"}
              onClick={() => setMenuOpen(!menuOpen)}
              className={cn(iconButton, "-mr-1 ml-auto md:hidden")}
            >
              {menuOpen ? <X aria-hidden /> : <Menu aria-hidden />}
            </button>
          </div>
          <div id="menu" className={cn("max-md:mt-3", !menuOpen && "max-md:hidden")}>
            <SidebarMenu path={path} onOpen={() => setMenuOpen(false)} />
          </div>
        </aside>
        <div className="m-2 flex min-w-0 flex-col rounded-2xl border bg-background shadow-xs max-md:mt-0 md:ml-0 md:overflow-hidden">
          <header className="flex h-13 shrink-0 items-center gap-1 border-b pr-3 pl-5.5">
            <p className="mr-auto truncate text-sm font-semibold">{title}</p>
            <a href="/" className="flex h-8 items-center rounded-lg px-2.5 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
              Demo
            </a>
            <ThemeButton />
          </header>
          <main ref={main} id="content" tabIndex={-1} className="relative min-h-0 flex-1 px-4 py-8 outline-none md:overflow-auto md:px-8 md:py-10">
            <div className="mx-auto grid max-w-180 gap-x-12 xl:max-w-245 xl:grid-cols-[minmax(0,1fr)_11rem]">
              <article key={path} className="min-w-0">
                {page ? (
                  page.content()
                ) : (
                  <>
                    <PageTitle title="Page not found">There is no page at this address.</PageTitle>
                    <PageLink to="components" className={cn(link, "text-sm")}>
                      See all components
                    </PageLink>
                  </>
                )}
                {(previous || next) && (
                  <nav aria-label="Next pages" className="mt-14 flex justify-between gap-4 border-t pt-5 text-sm">
                    {previous && (
                      <PageLink to={previous.path} className="flex items-center gap-2 rounded-md font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
                        <ArrowLeft aria-hidden className="size-4 stroke-[1.75]" /> {previous.title}
                      </PageLink>
                    )}
                    {next && (
                      <PageLink to={next.path} className="ml-auto flex items-center gap-2 rounded-md text-right font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
                        {next.title} <ArrowRight aria-hidden className="size-4 stroke-[1.75]" />
                      </PageLink>
                    )}
                  </nav>
                )}
              </article>
              <aside className="max-xl:hidden">
                <OnThisPage path={path} scroller={main} />
              </aside>
            </div>
          </main>
        </div>
      </div>
    </ManagerProvider>
  )
}
