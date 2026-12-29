import { useState } from "react"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { BrowserControlRoom, type BrowserControlRoomProps } from "@/registry/pro/browser-control-room/browser-control-room"
import { connectChrome, readAddress, type PageInput, type PageLink } from "@/registry/pro/browser-control-room/chrome-link"
import { AlreadyTaken, createControl, NotInControl } from "@/registry/pro/browser-control-room/control"
import { addAction, briefToText, makeBrief, openPoints, standingOf, waitingLine, type Brief, type PersonAction, type RoomBrowser } from "@/registry/pro/browser-control-room/room"
import { LiveViewScreen, RemoteScreen } from "@/registry/pro/browser-control-room/screens"
import { hangWall, type WallItem } from "@/registry/pro/browser-control-room/wall"
import { createRoom } from "@/pro/browser-control-room/agents"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const me = { id: "me", name: "Amira" }
const make = (id: string, more: Partial<RoomBrowser> = {}): RoomBrowser => ({
  id,
  job: `Job ${id}`,
  agent: "Ada",
  width: 1280,
  height: 800,
  status: "working",
  holder: { kind: "agent" },
  seenAt: Date.now(),
  ...more,
})
const asking = (id: string, more: Partial<RoomBrowser> = {}) => make(id, { status: "asking", ask: { title: `Help ${id}`, since: Date.now() }, ...more })
const empty: Brief = { actions: [], complete: true, note: "", seconds: 0 }

// Who is in control

test("the agent can't act from the moment a person takes over", async () => {
  const control = createControl()
  const { turn } = await control.whenAgentsTurn()
  expect(await control.act(turn, () => "clicked")).toBe("clicked")
  await control.take(me)
  const click = vi.fn()
  await expect(control.act(turn, click)).rejects.toThrow(NotInControl)
  control.handBack("me", empty)
  // The old turn stays dead, also after the hand back.
  await expect(control.act(turn, click)).rejects.toThrow(NotInControl)
  expect(click).not.toHaveBeenCalled()
})

test("after a hand back, the agent has to read the page before it acts", async () => {
  const control = createControl()
  await control.take(me)
  const waiting = control.whenAgentsTurn()
  control.handBack("me", { ...empty, note: "Signed in" })
  const { turn, brief } = await waiting
  expect(brief?.note).toBe("Signed in")
  await expect(control.act(turn, () => {})).rejects.toThrow("Read the page first")
  expect(await control.read(turn, () => "the page")).toBe("the page")
  await expect(control.act(turn, () => "ok")).resolves.toBe("ok")
})

test("a page that was read while someone took over doesn't count as read", async () => {
  const control = createControl()
  await control.take(me)
  control.handBack("me", empty)
  const { turn } = await control.whenAgentsTurn()
  let finish = () => {}
  const reading = control.read(turn, () => new Promise<void>((resolve) => (finish = resolve)))
  await control.take(me)
  finish()
  await expect(reading).rejects.toThrow(NotInControl)
  expect(control.mustRead).toBe(true)
})

test("a takeover waits for the last action, and says so if it didn't end", async () => {
  const control = createControl({ settle: 20 })
  let finish = () => {}
  const slow = () => new Promise<void>((resolve) => (finish = resolve))
  void control.act(control.turn, slow)
  await Promise.resolve()
  expect(await control.take(me)).toEqual({ settled: false })
  finish()
  await new Promise((resolve) => setTimeout(resolve))
  expect(await control.take(me)).toEqual({ settled: true })
})

test("only one person can have it, and only that person can hand it back", async () => {
  const control = createControl()
  await control.take(me)
  await expect(control.take({ id: "b", name: "Ben" })).rejects.toThrow(AlreadyTaken)
  await expect(control.take({ id: "b", name: "Ben" })).rejects.toThrow("Amira already has this one.")
  expect(() => control.handBack("b", empty)).toThrow(NotInControl)
  expect(control.holder).toMatchObject({ kind: "person", id: "me" })
})

// The rules of the room

test("knows what needs a person, and never calls unproven work done", () => {
  const now = Date.now()
  const stand = (browser: RoomBrowser) => standingOf(browser, "me", now, 10_000)
  expect(stand(make("a"))).toBe("working")
  expect(stand(make("a", { seenAt: now - 11_000 }))).toBe("lost")
  expect(stand(make("a", { seenAt: undefined }))).toBe("lost")
  expect(stand(make("a", { status: "done" }))).toBe("unchecked")
  expect(stand(make("a", { status: "done", claims: [{ id: "1", text: "Sent", checkedBy: " " }] }))).toBe("unchecked")
  expect(stand(make("a", { status: "done", claims: [{ id: "1", text: "Sent", checkedBy: "Page" }], seenAt: 0 }))).toBe("done")
  expect(stand(asking("a", { holder: { kind: "person", id: "me", name: "Amira" } }))).toBe("yours")
  expect(stand(asking("a", { holder: { kind: "person", id: "b", name: "Ben" } }))).toBe("theirs")
  expect(openPoints(make("a", { status: "done" }))).toBe(1)
})

test("whatever runs out first goes first, then whoever waited longest", () => {
  const ask = (id: string, since: number, until?: number) => make(id, { status: "asking", ask: { title: id, since, until } })
  const line = waitingLine([ask("new", 30), ask("old", 10), ask("urgent", 40, 99), make("busy"), asking("taken", { holder: { kind: "person", id: "b", name: "Ben" } })])
  expect(line.map(({ id }) => id)).toEqual(["urgent", "old", "new"])
})

test("joins what a person did, and tells the agent without the typed text", () => {
  const did: PersonAction[] = [{ kind: "click", target: "Code" }, { kind: "type", field: "Code", characters: 1 }, { kind: "type", field: "Code", characters: 5 }, { kind: "scroll" }, { kind: "scroll" }]
  const actions = did.reduce<PersonAction[]>(addAction, [])
  expect(actions).toHaveLength(3)
  const text = briefToText(makeBrief(actions, " Signed in ", 75))
  expect(text).toContain("in control for 1 min")
  expect(text).toContain("- Typed 6 characters in “Code”")
  expect(text).toContain("Their note:\nSigned in")
  expect(briefToText(makeBrief([], "", 3))).toContain("They did nothing on the page.")
  const blind = briefToText(makeBrief([{ kind: "unseen" }], "", 3))
  expect(blind).toContain("Not everything they did was recorded.")
  expect(blind).not.toContain("They did nothing")
})

// The wall

const shape = { gap: 12, ratio: 0.625, words: { small: 42, raised: 152, main: 202 } }
const items = (count: number, sizes: Record<number, WallItem["size"]> = {}): WallItem[] => Array.from({ length: count }, (_, index) => ({ id: String(index), size: sizes[index] ?? "small" }))

test.each([
  ["calm", items(12), 1376, 720],
  ["one asks", items(12, { 1: "raised" }), 1376, 720],
  ["driving, another asks", items(12, { 1: "main", 4: "raised" }), 1376, 720],
  ["one browser", items(1, { 0: "main" }), 900, 700],
  ["many", items(60, { 30: "raised" }), 1376, 720],
  ["phone", items(7, { 3: "main", 5: "raised" }), 360, undefined],
])("hangs everything without overlap: %s", (_, list, width, height) => {
  const { boxes, height: total } = hangWall(list, { ...shape, width, height })
  expect(boxes.size).toBe(list.length)
  const all = [...boxes.values()]
  for (const box of all) {
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width + 0.5)
    expect(box.y + box.height).toBeLessThanOrEqual(total + 0.5)
  }
  all.forEach((a, index) =>
    all.slice(index + 1).forEach((b) => expect(a.x + a.width <= b.x + 0.5 || b.x + b.width <= a.x + 0.5 || a.y + a.height <= b.y + 0.5 || b.y + b.height <= a.y + 0.5).toBe(true))
  )
})

test("the one that needs you grows, with room for its words, and all still fit", () => {
  const calm = hangWall(items(12), { ...shape, width: 1376, height: 720 })
  const { boxes, fits } = hangWall(items(12, { 1: "raised" }), { ...shape, width: 1376, height: 720 })
  const box = boxes.get("1")!
  expect(calm.fits && fits).toBe(true)
  expect(box.width).toBeGreaterThan(calm.boxes.get("1")!.width * 1.3)
  expect(box.height).toBeGreaterThanOrEqual(box.width * 0.625 + 152 - 1)
})

// The room

function Room({ start, ...props }: { start: RoomBrowser[] } & Partial<BrowserControlRoomProps>) {
  const [browsers, setBrowsers] = useState(start)
  const hold = (id: string, holder: RoomBrowser["holder"]) => setBrowsers((all) => all.map((browser) => (browser.id === id ? { ...browser, holder } : browser)))
  return (
    <BrowserControlRoom
      browsers={browsers}
      me={me}
      renderScreen={(browser, { driving, report }) => (
        <button data-testid={`screen-${browser.id}`} data-driving={driving} onClick={() => driving && report({ kind: "click", target: "Send" })}>
          page
        </button>
      )}
      onTake={async (id) => hold(id, { kind: "person", ...me, since: Date.now() })}
      onHandBack={(id) => hold(id, { kind: "agent" })}
      {...props}
    />
  )
}
const tileOf = (name: string) => screen.getByText(name, { selector: "h3" }).closest("article")!

test("grows the one that asks, takes over and hands back what was done", async () => {
  const onHandBack = vi.fn()
  render(<Room start={[make("a"), asking("b"), make("c")]} onHandBack={onHandBack} />)
  expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("One browser needs you")
  expect(tileOf("Help b").dataset.size).toBe("raised")
  expect(tileOf("Job a").dataset.size).toBe("small")
  expect(screen.getByTestId("screen-b").dataset.driving).toBe("false")

  fireEvent.click(within(tileOf("Help b")).getByRole("button", { name: "Take over" }))
  await screen.findByText("You have the mouse")
  expect(tileOf("Help b").dataset.size).toBe("main")
  expect(screen.getByTestId("screen-b").dataset.driving).toBe("true")
  expect(screen.getByTestId("screen-a").dataset.driving).toBe("false")

  fireEvent.click(screen.getByTestId("screen-b"))
  expect(within(screen.getByRole("list", { name: "What you did" })).getByText("Clicked “Send”")).toBeTruthy()
  fireEvent.change(screen.getByLabelText("Note for Ada"), { target: { value: "All yours" } })
  fireEvent.click(screen.getByRole("button", { name: "Hand back to Ada" }))
  await waitFor(() => expect(onHandBack).toHaveBeenCalledWith("b", expect.objectContaining({ actions: [{ kind: "click", target: "Send" }], complete: true, note: "All yours" })))
})

test("a failed takeover changes nothing and says why", async () => {
  render(<Room start={[asking("b")]} onTake={() => Promise.reject(new Error("Ben already has this one."))} />)
  fireEvent.click(screen.getByRole("button", { name: "Take over" }))
  expect((await screen.findByRole("alert")).textContent).toBe("Ben already has this one.")
  expect(screen.getByTestId("screen-b").dataset.driving).toBe("false")
})

test("keeps the note when handing back fails", async () => {
  render(<Room start={[asking("b")]} onHandBack={() => Promise.reject(new Error("No connection."))} />)
  fireEvent.click(screen.getByRole("button", { name: "Take over" }))
  fireEvent.change(await screen.findByLabelText("Note for Ada"), { target: { value: "Keep me" } })
  fireEvent.click(screen.getByRole("button", { name: "Hand back to Ada" }))
  await screen.findByText("No connection.")
  expect((screen.getByLabelText("Note for Ada") as HTMLTextAreaElement).value).toBe("Keep me")
})

test("warns when the agent's last click may still land", async () => {
  const [first] = [asking("b")]
  function Late() {
    const [browser, setBrowser] = useState(first!)
    return (
      <BrowserControlRoom
        browsers={[browser]}
        me={me}
        renderScreen={() => null}
        onHandBack={() => {}}
        onTake={async () => {
          setBrowser({ ...browser, holder: { kind: "person", ...me } })
          return { settled: false }
        }}
      />
    )
  }
  render(<Late />)
  fireEvent.click(screen.getByRole("button", { name: "Take over" }))
  await screen.findByText(/Its last click may still land/)
})

test("nobody can take what a colleague has", () => {
  render(<Room start={[asking("b", { holder: { kind: "person", id: "x", name: "Ben" } })]} />)
  fireEvent.click(screen.getByRole("button", { name: "Look closer: Job b" }))
  expect(screen.getByText("Ben has the mouse")).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Take over" })).toBeNull()
})

test("answers a question without a takeover", async () => {
  const onAnswer = vi.fn()
  render(<Room start={[make("b", { status: "asking", ask: { title: "Which?", since: 0, options: [{ id: "x", label: "The first" }] } })]} onAnswer={onAnswer} />)
  fireEvent.click(screen.getByRole("button", { name: "The first" }))
  await waitFor(() => expect(onAnswer).toHaveBeenCalledWith("b", "x"))
})

test("shows what nobody checked, and lets a person check it", () => {
  const onCheck = vi.fn()
  render(<Room start={[make("a", { status: "done", claims: [{ id: "1", text: "Sent the form" }, { id: "2", text: "Saved it", checkedBy: "File" }] })]} onCheck={onCheck} />)
  expect(screen.getByText("Done, 1 not checked")).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "1 not checked" }))
  fireEvent.click(screen.getByRole("button", { name: "I checked it: Sent the form" }))
  expect(onCheck).toHaveBeenCalledWith("a", "1")
})

test("says when a picture is old, even while nothing else changes", () => {
  vi.useFakeTimers()
  render(<Room start={[make("a", { doing: "Reading" })]} staleAfter={5000} />)
  expect(screen.getByText("Reading")).toBeTruthy()
  act(() => void vi.advanceTimersByTime(7000))
  expect(screen.getByText("No picture for 7 s")).toBeTruthy()
  expect(screen.getByText("1 without a current picture")).toBeTruthy()
})

// Screens

const fakeLink = () => {
  const sent: PageInput[] = []
  const link: PageLink = {
    id: "p", title: "Page", address: "", width: 1000, height: 500,
    onPicture: () => () => {}, send: async (input) => void sent.push(input), answerDialog: vi.fn(), nameOf: async () => "Password", setSharp: () => {},
  }
  return { link, sent }
}

test("a remote page gets input only from whoever is in control, and never reports the text", async () => {
  const { link, sent } = fakeLink()
  const report = vi.fn()
  const leave = vi.fn()
  const controls = { link, large: true, zoomed: false, report, leave }
  const { container, rerender } = render(<RemoteScreen {...controls} driving={false} />)
  fireEvent.pointerDown(container.firstElementChild!)
  expect(sent).toEqual([])
  expect(screen.queryByRole("textbox")).toBeNull()

  rerender(<RemoteScreen {...controls} driving />)
  const keys = screen.getByRole("textbox")
  expect(document.activeElement).toBe(keys)
  fireEvent.keyDown(keys, { key: "s", code: "KeyS", keyCode: 83 })
  fireEvent.input(keys, { target: { value: "漢字" } })
  expect(sent).toEqual([expect.objectContaining({ kind: "key", type: "keyDown", key: "s" }), { kind: "text", text: "漢字" }])
  await waitFor(() => expect(report).toHaveBeenCalledTimes(2))
  expect(report.mock.calls.flat()).toEqual([{ kind: "type", field: "Password", characters: 1 }, { kind: "type", field: "Password", characters: 2 }])
  fireEvent.keyDown(keys, { key: "Escape", shiftKey: true })
  expect(leave).toHaveBeenCalled()
  expect(sent).toHaveLength(2)
})

test("a live view of another website says that it can't be recorded", () => {
  const report = vi.fn()
  const controls = { large: true, zoomed: false, report, leave: () => {} }
  const { rerender } = render(<LiveViewScreen {...controls} src="about:blank" title="Live" driving={false} />)
  expect(report).not.toHaveBeenCalled()
  expect(screen.getByTitle("Live").className).toContain("pointer-events-none")
  rerender(<LiveViewScreen {...controls} src="about:blank" title="Live" driving />)
  expect(report).toHaveBeenCalledWith({ kind: "unseen" })
})

test("reads the address from what Chrome prints", () => {
  expect(readAddress("DevTools listening on ws://127.0.0.1:9222/devtools/browser/ab-1")).toBe("ws://127.0.0.1:9222/devtools/browser/ab-1")
  expect(readAddress("localhost")).toBeUndefined()
})

test("shows the pages of a Chrome, and stops waiting when it goes away", async () => {
  const sockets: Fake[] = []
  class Fake extends EventTarget {
    static OPEN = 1
    readyState = 1
    calls: string[] = []
    constructor() {
      super()
      sockets.push(this)
      setTimeout(() => this.dispatchEvent(new Event("open")))
    }
    say = (data: object) => this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(data) }))
    send(text: string) {
      const { id, method } = JSON.parse(text)
      this.calls.push(method)
      const result = { "Target.getTargets": { targetInfos: [{ targetId: "t", type: "page", title: "Shop", url: "https://shop.example" }, { targetId: "w", type: "service_worker", url: "" }] }, "Target.attachToTarget": { sessionId: "s" } }[method as string] ?? {}
      setTimeout(() => this.say({ id, result }))
    }
    close = () => this.dispatchEvent(new Event("close"))
  }
  vi.stubGlobal("WebSocket", Fake)
  const onClose = vi.fn()
  const link = await connectChrome("ws://x", { onChange: () => {}, onClose })
  expect(link.pages().map(({ title }) => title)).toEqual(["Shop"])
  const show = vi.fn()
  link.pages()[0]!.onPicture(show)
  sockets[0]!.say({ method: "Page.screencastFrame", sessionId: "s", params: { sessionId: 1, data: "AA", metadata: { deviceWidth: 900, deviceHeight: 600 } } })
  expect(show).toHaveBeenCalledWith("data:image/jpeg;base64,AA")
  expect(link.pages()[0]).toMatchObject({ width: 900, height: 600 })
  expect(sockets[0]!.calls).toContain("Page.screencastFrameAck")
  sockets[0]!.close()
  expect(onClose).toHaveBeenCalledOnce()
})

// The demo's agents, on their real pages

const startRun = (id: string) => {
  const run = createRoom(0).run(id)!
  const doc = document.implementation.createHTMLDocument()
  return { run, doc, stop: run.start(doc) }
}

test("the agent asks again if the page is still locked, and goes on once a person signed in", async () => {
  const { run, doc, stop } = startRun("permits")
  await waitFor(() => expect(run.browser.status).toBe("asking"))
  await run.control.take(me)
  run.control.handBack("me", empty)
  await waitFor(() => expect(run.browser.ask?.title).toBe("Still at the sign-in page"))

  await run.control.take(me)
  doc.querySelector<HTMLInputElement>("#code")!.value = doc.body.dataset.code!
  doc.querySelector<HTMLFormElement>("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
  // Nothing moves while a person is in control.
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(doc.querySelectorAll("[data-row]")).toHaveLength(8)
  run.control.handBack("me", empty)
  await waitFor(() => expect(run.browser.status).toBe("done"))
  expect(run.browser.claims?.[0]).toMatchObject({ text: "Renewed 8 permits", checkedBy: "Status on the page" })
  expect(openPoints(run.browser)).toBe(1)
  stop()
})

test("the agent sees what a person already booked, and doesn't book again", async () => {
  const { run, doc, stop } = startRun("slots")
  await waitFor(() => expect(run.browser.status).toBe("asking"))
  await run.control.take(me)
  doc.querySelector<HTMLElement>('[data-slot-time="Fri 8 Jan, 14:00"]')!.click()
  doc.querySelector<HTMLElement>("#book")!.click()
  run.control.handBack("me", empty)
  await waitFor(() => expect(run.browser.status).toBe("done"))
  expect(run.browser.claims?.[0]?.text).toBe("Pickup booked for Fri 8 Jan, 14:00")
  stop()
})

test("a form without a confirmation stays unchecked", async () => {
  const { run, stop } = startRun("job-ad")
  await waitFor(() => expect(run.browser.status).toBe("done"), { timeout: 4000 })
  expect(openPoints(run.browser)).toBe(1)
  stop()
})
