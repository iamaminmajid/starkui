import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react"
import { Plug, RotateCcw, Unplug } from "lucide-react"

import { BrowserControlRoom } from "@/registry/pro/browser-control-room/browser-control-room"
import { connectChrome, readAddress, type BrowserLink, type PageLink } from "@/registry/pro/browser-control-room/chrome-link"
import { briefToText, type Holder, type RoomBrowser } from "@/registry/pro/browser-control-room/room"
import { RemoteScreen, type ScreenControls } from "@/registry/pro/browser-control-room/screens"
import { createRoom, type AgentRun } from "./agents"

export const title = "Browser Control Room"
export const summary = "A wall of live browsers run by agents. The one that needs you comes to the front, you take its mouse, and hand it back."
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

  const about = (
    <div className="space-y-3">
      <p>Made-up companies. The agents are rules, not a language model, but they really read and click these pages. One lost connection is staged.</p>
      <button
        type="button"
        className={button}
        onClick={() => {
          setRoom(createRoom())
          setBrief(undefined)
          setRound(round + 1)
        }}
      >
        <RotateCcw aria-hidden />
        Start over
      </button>
      {brief && (
        <details className="border-t pt-3">
          <summary className="cursor-pointer font-medium text-foreground">What {brief.agent} got back</summary>
          <pre className="mt-2 max-h-40 overflow-y-auto font-sans whitespace-pre-wrap">{brief.text}</pre>
        </details>
      )}
      <details className="border-t pt-3" open={chrome.on || chrome.problem !== undefined || undefined}>
        <summary className="cursor-pointer font-medium text-foreground">Add your own Chrome</summary>
        <p className="mt-2">Start a second Chrome with this, then paste the line it prints that starts with “DevTools listening on”.</p>
        <pre className="mt-2 overflow-x-auto rounded-lg bg-muted px-2.5 py-2 font-mono text-[0.6875rem]/4 select-all">
          {`"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --remote-debugging-port=9222 --remote-allow-origins=${typeof location === "undefined" ? "" : location.origin} --user-data-dir=/tmp/control-room`}
        </pre>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(event: FormEvent) => {
            event.preventDefault()
            void chrome.connect(address)
          }}
        >
          <input
            aria-label="Address of Chrome"
            placeholder="ws://127.0.0.1:9222/…"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-background px-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-ring max-sm:h-11 md:text-xs"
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
        <p role="alert" className="mt-2 text-foreground before:mr-1.5 before:inline-block before:size-1.5 before:rounded-full before:bg-attention empty:hidden">
          {chrome.problem}
        </p>
      </details>
    </div>
  )

  return (
    <div className="mx-auto w-full max-w-480 px-4 py-4 sm:px-6">
      <BrowserControlRoom
        key={round}
        className="h-[max(34rem,calc(100dvh-5.5rem))]"
        title="Errands on the web"
        about={about}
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
    </div>
  )
}
