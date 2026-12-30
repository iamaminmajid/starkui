import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react"
import { Plug, RotateCcw, Unplug } from "lucide-react"

import { BrowserControlRoom } from "@/registry/pro/browser-control-room/browser-control-room"
import { connectChrome, readAddress, type BrowserLink, type PageLink } from "@/registry/pro/browser-control-room/chrome-link"
import { briefToText, type Holder, type RoomBrowser } from "@/registry/pro/browser-control-room/room"
import { RemoteScreen, type ScreenControls } from "@/registry/pro/browser-control-room/screens"
import { createRoom, type AgentRun } from "./agents"

export const title = "Browser Control Room"
export const summary = "A wall of live browsers run by agents. The one that needs you grows, you take its mouse, and hand it back."
export const useWhen = "agents work on many websites at once, and a person has to step in for a login or a signature."

const me = { id: "you", name: "You" }
const button =
  "inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border bg-background px-3 text-[0.8125rem] font-medium shadow-xs transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50 max-sm:h-11 [&_svg]:size-3.5 [&_svg]:stroke-[1.75]"

const nameOf = (target: EventTarget | null) => {
  const control = (target as Element | null)?.closest?.<HTMLElement>("button,a,input,[aria-label]")
  const label = (control as HTMLInputElement | null)?.labels?.[0]?.textContent
  return (control?.getAttribute("aria-label") ?? label ?? control?.textContent ?? "").trim().slice(0, 60) || undefined
}

/** One made-up website, in a frame of its own. */
function SiteFrame({ run, driving, report, leave }: ScreenControls & { run: AgentRun }) {
  const frame = useRef<HTMLIFrameElement>(null)

  useEffect(() => {
    let stop: (() => void) | undefined
    // A moment later, because Firefox swaps the empty page once.
    const timer = setTimeout(() => {
      const doc = frame.current?.contentDocument
      if (doc) stop = run.start(doc)
    }, 30)
    return () => {
      clearTimeout(timer)
      stop?.()
    }
  }, [run])

  // The agent can't act while you are in control, so everything that happens here is you.
  const tell = useRef({ report, leave })
  tell.current = { report, leave }
  useEffect(() => {
    const doc = frame.current?.contentDocument
    if (!driving || !doc) return
    const off = new AbortController()
    const listen = <K extends keyof DocumentEventMap>(kind: K, react: (event: DocumentEventMap[K]) => void) => doc.addEventListener(kind, react, { signal: off.signal, capture: true })
    // Enter in a field also presses the button of its form. That is one thing, not two.
    const isEcho = (event: MouseEvent) => event.detail === 0 && doc.activeElement?.tagName === "INPUT"
    listen("click", (event) => isEcho(event) || (event.target as Element).closest("svg") || tell.current.report({ kind: "click", target: nameOf(event.target) }))
    listen("pointerdown", (event) => (event.target as Element).closest("svg") && tell.current.report({ kind: "draw", target: nameOf(event.target) }))
    listen("input", (event) => tell.current.report({ kind: "type", field: nameOf(event.target), characters: (event as InputEvent).data?.length ?? 1 }))
    listen("keydown", (event) => {
      if (event.key === "Enter") tell.current.report({ kind: "key", key: "Enter" })
      if (event.key === "Escape" && event.shiftKey) tell.current.leave()
    })
    frame.current?.focus({ preventScroll: true })
    doc.querySelector<HTMLElement>("input")?.focus({ preventScroll: true })
    return () => off.abort()
  }, [driving])

  return <iframe ref={frame} title={run.browser.address} inert={!driving} className={`block size-full border-0 bg-white ${driving ? "" : "pointer-events-none"}`} />
}

/** Your own Chrome. There is no agent in it, only you. */
function useChrome() {
  const link = useRef<BrowserLink | null>(null)
  const [pages, setPages] = useState<PageLink[]>([])
  const [holders, setHolders] = useState<Record<string, Holder>>({})
  const [state, setState] = useState<{ busy?: boolean; on?: boolean; problem?: string }>({})
  useEffect(() => () => link.current?.close(), [])

  const connect = async (text: string) => {
    const address = readAddress(text)
    if (!address) return setState({ problem: "This needs the address that starts with ws://" })
    setState({ busy: true })
    try {
      const made = await connectChrome(address, {
        onChange: () => link.current && setPages(link.current.pages()),
        onClose: () => {
          link.current = null
          setPages([])
          setState({ problem: "Chrome closed the connection." })
        },
      })
      link.current = made
      setPages(made.pages())
      setState({ on: true })
    } catch {
      setState({ problem: "Can’t reach Chrome there. Check that it is still running, and that the address is from this start." })
    }
  }
  const disconnect = () => {
    link.current?.close()
    link.current = null
    setPages([])
    setState({})
  }
  const browsers = pages.map(
    (page): RoomBrowser => ({
      id: page.id,
      job: page.title || "Untitled page",
      address: page.address,
      width: page.width,
      height: page.height,
      status: "idle",
      holder: holders[page.id] ?? { kind: "nobody" },
      seenAt: page.seenAt,
    })
  )
  return { ...state, pages, browsers, connect, disconnect, hold: (id: string, holder: Holder) => setHolders((all) => ({ ...all, [id]: holder })) }
}

export default function BrowserControlRoomDemo() {
  const [room, setRoom] = useState(() => createRoom())
  const [round, setRound] = useState(1)
  const [brief, setBrief] = useState<{ job: string; agent: string; text: string }>()
  const [address, setAddress] = useState("")
  const browsers = useSyncExternalStore(room.subscribe, room.browsers)
  const chrome = useChrome()

  return (
    <div className="mx-auto w-full max-w-480 px-4 py-5 sm:px-6">
      <BrowserControlRoom
        key={round}
        className="h-[max(38rem,calc(100dvh-6.5rem))]"
        me={me}
        browsers={[...chrome.browsers, ...browsers]}
        renderScreen={(browser, controls) => {
          const page = chrome.pages.find(({ id }) => id === browser.id)
          if (page) return <RemoteScreen link={page} {...controls} />
          const run = room.run(browser.id)
          return run && <SiteFrame run={run} {...controls} />
        }}
        onTake={async (id) => {
          const run = room.run(id)
          if (run) return run.control.take(me)
          chrome.hold(id, { kind: "person", ...me, since: Date.now() })
        }}
        onHandBack={(id, given) => {
          const run = room.run(id)
          if (!run) return chrome.hold(id, { kind: "nobody" })
          run.control.handBack(me.id, given)
          setBrief({ job: run.browser.job, agent: run.browser.agent ?? "The agent", text: briefToText(given) })
        }}
        onAnswer={(id, option) => room.run(id)?.answer(option)}
        onEnd={(id) => room.run(id)?.end()}
        onCheck={(id, claim) => room.run(id)?.check(claim)}
      />

      <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-8 border-t pt-6 text-[0.8125rem]/5 lg:grid-cols-3">
        <section>
          <h3 className="text-sm font-semibold">Use your own Chrome</h3>
          <p className="mt-1 text-pretty text-muted-foreground">Its pages join the wall, and you can really drive them. Start a second Chrome with this, then paste the line it prints that starts with “DevTools listening on”.</p>
          <pre className="mt-3 overflow-x-auto rounded-lg border bg-muted px-3 py-2 font-mono text-xs/5 select-all">
            {`"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --remote-debugging-port=9222 --remote-allow-origins=${typeof location === "undefined" ? "" : location.origin} --user-data-dir=/tmp/control-room`}
          </pre>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(event: FormEvent) => {
              event.preventDefault()
              void chrome.connect(address)
            }}
          >
            <input
              aria-label="Address of Chrome"
              placeholder="ws://127.0.0.1:9222/devtools/browser/…"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-base focus-visible:outline-2 focus-visible:outline-ring max-sm:h-11 md:text-[0.8125rem]"
            />
            {chrome.on ? (
              <button type="button" className={button} onClick={chrome.disconnect}>
                <Unplug aria-hidden />
                Disconnect
              </button>
            ) : (
              <button type="submit" className={button} disabled={chrome.busy}>
                <Plug aria-hidden />
                Connect
              </button>
            )}
          </form>
          <p role="alert" className="mt-2 text-foreground before:mr-1.5 before:mb-0.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:before:hidden empty:hidden">
            {chrome.problem}
          </p>
        </section>
        <section>
          <h3 className="text-sm font-semibold">What the agent got back</h3>
          {brief ? (
            <>
              <p className="mt-1 text-muted-foreground">
                {brief.agent}, {brief.job.toLowerCase()}
              </p>
              <pre className="mt-3 max-h-52 overflow-y-auto rounded-lg border bg-muted px-3 py-2 font-sans whitespace-pre-wrap">{brief.text}</pre>
            </>
          ) : (
            <p className="mt-1 text-pretty text-muted-foreground">Take over a browser and hand it back. The text the agent gets shows up here.</p>
          )}
        </section>
        <section>
          <h3 className="text-sm font-semibold">What is real here</h3>
          <p className="mt-1 text-pretty text-muted-foreground">
            The companies are invented, and nothing leaves this page. The agents are rules, not a language model, but they do read and click these pages. If you change something while you are in control, they go on from there. One lost connection is staged, so you can see what that looks like.
          </p>
          <button
            type="button"
            className={`${button} mt-3`}
            onClick={() => {
              setRoom(createRoom())
              setBrief(undefined)
              setRound(round + 1)
            }}
          >
            <RotateCcw aria-hidden />
            Start over
          </button>
        </section>
      </div>
    </div>
  )
}
