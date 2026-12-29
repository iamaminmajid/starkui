// Connects to a real Chrome through its remote debugging address, shows its pages and sends it your input.
// Anyone who can reach that address controls the browser. On a website, never hand it out: let your server
// hold the connection, check who is asking, and pass the messages on.

type Reply = Record<string, any>
type Message = { id?: number; method?: string; params?: Reply; result?: Reply; error?: { message: string }; sessionId?: string }

export type PageInput =
  | { kind: "mouse"; type: "mousePressed" | "mouseReleased" | "mouseMoved"; x: number; y: number; button: "left" | "middle" | "right" | "none"; buttons: number; clickCount: number; modifiers: number }
  | { kind: "wheel"; x: number; y: number; deltaX: number; deltaY: number; modifiers: number }
  | { kind: "key"; type: "keyDown" | "keyUp"; key: string; code: string; keyCode: number; modifiers: number }
  | { kind: "text"; text: string }

export type PageDialog = { message: string; canCancel: boolean; asks: boolean }

/** One page of a remote browser. Write your own if your browsers speak something other than Chrome's protocol. */
export type PageLink = {
  id: string
  title: string
  address: string
  width: number
  height: number
  /** When the picture was last known to be current. */
  seenAt?: number
  dialog?: PageDialog
  /** The latest picture, as something an <img> can show. */
  picture?: string
  /** Called for each new picture. Returns a function that stops it. */
  onPicture: (show: (picture: string) => void) => () => void
  /** Resolves once the page has dealt with it. */
  send: (input: PageInput) => Promise<void>
  answerDialog: (accept: boolean, text?: string) => void
  /** Name of what is at a point, or of the focused field if there is no point. */
  nameOf: (point?: { x: number; y: number }) => Promise<string | undefined>
  /** A large picture costs more, so only the browser you look at gets one. */
  setSharp: (sharp: boolean) => void
}

export type BrowserLink = { pages: () => PageLink[]; close: () => void }

const beat = 3000
const patience = 8000

// Runs inside the page. It returns the name of a control and never what is typed in it.
const nameScript = (find: string) => `(() => {
  let found = ${find}
  while (found && found.shadowRoot && found.shadowRoot.activeElement) found = found.shadowRoot.activeElement
  const control = found && found.closest("button,a,label,input,textarea,select,summary,[role],[aria-label]")
  if (!control || control === document.body) return ""
  const label = control.labels && control.labels[0]
  const isField = control.matches("input:not([type=button]):not([type=submit]),textarea,select,[contenteditable]")
  return (control.getAttribute("aria-label") || (label && label.textContent) || control.getAttribute("placeholder") || (!isField && (control.innerText || control.value)) || control.getAttribute("name") || "").replace(/\\s+/g, " ").trim().slice(0, 60)
})()`

/** The line Chrome prints when it starts, or just the address in it. */
export const readAddress = (text: string) => /wss?:\/\/[^\s"'<>]+/.exec(text)?.[0]

export async function connectChrome(address: string, { onChange, onClose }: { onChange: () => void; onClose?: () => void }): Promise<BrowserLink> {
  const socket = new WebSocket(address)
  const waiting = new Map<number, { done: (result: Reply) => void; fail: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>()
  const pages = new Map<string, PageLink & { session: string; hear: (method: string, params: Reply) => void }>()
  let count = 0

  const call = (method: string, params: Reply = {}, sessionId?: string) =>
    new Promise<Reply>((done, fail) => {
      if (socket.readyState !== WebSocket.OPEN) return fail(new Error("The connection is closed."))
      const id = ++count
      const timer = setTimeout(() => {
        waiting.delete(id)
        fail(new Error("The browser didn’t answer."))
      }, patience)
      waiting.set(id, { done, fail, timer })
      socket.send(JSON.stringify({ id, method, params, sessionId }))
    })
  const quietly = (method: string, params?: Reply, sessionId?: string) => call(method, params, sessionId).then(() => {}, () => {})

  const addPage = async (target: Reply) => {
    if (target.type !== "page" || pages.has(target.targetId) || /^(devtools|chrome-extension):/.test(target.url)) return
    const { sessionId: session } = await call("Target.attachToTarget", { targetId: target.targetId, flatten: true })
    const shows = new Set<(picture: string) => void>()
    let sharp = false
    const film = () =>
      call("Page.startScreencast", { format: "jpeg", quality: sharp ? 80 : 50, maxWidth: sharp ? 1920 : 640, maxHeight: sharp ? 1920 : 640, everyNthFrame: sharp ? 1 : 3 }, session)

    const page: PageLink & { session: string; hear: (method: string, params: Reply) => void } = {
      id: target.targetId,
      session,
      title: target.title,
      address: target.url,
      width: 1280,
      height: 800,
      onPicture(show) {
        shows.add(show)
        if (page.picture) show(page.picture)
        return () => void shows.delete(show)
      },
      send(input) {
        if (input.kind === "text") return quietly("Input.insertText", { text: input.text }, session)
        if (input.kind === "wheel") return quietly("Input.dispatchMouseEvent", { type: "mouseWheel", x: input.x, y: input.y, deltaX: input.deltaX, deltaY: input.deltaY, modifiers: input.modifiers }, session)
        if (input.kind === "mouse") {
          const { kind: _, ...rest } = input
          return quietly("Input.dispatchMouseEvent", rest, session)
        }
        const command = input.modifiers & 6
        const text = input.type === "keyDown" && !command ? (input.key === "Enter" ? "\r" : input.key.length === 1 ? input.key : undefined) : undefined
        const commands = input.type === "keyDown" && command ? { a: ["selectAll"], z: [input.modifiers & 8 ? "redo" : "undo"] }[input.key.toLowerCase()] : undefined
        return quietly(
          "Input.dispatchKeyEvent",
          { type: input.type === "keyDown" && !text ? "rawKeyDown" : input.type, key: input.key, code: input.code, windowsVirtualKeyCode: input.keyCode, modifiers: input.modifiers, text, commands },
          session
        )
      },
      answerDialog(accept, promptText) {
        page.dialog = undefined
        void quietly("Page.handleJavaScriptDialog", { accept, promptText }, session)
        onChange()
      },
      async nameOf(point) {
        try {
          const expression = nameScript(point ? `document.elementFromPoint(${Number(point.x)}, ${Number(point.y)})` : "document.activeElement")
          const { result } = await call("Runtime.evaluate", { expression, returnByValue: true }, session)
          return result?.value || undefined
        } catch {
          return undefined
        }
      },
      setSharp(next) {
        if (next === sharp) return
        sharp = next
        void call("Page.stopScreencast", {}, session).then(film).catch(() => {})
      },
      hear(method, params) {
        if (method === "Page.screencastFrame") {
          void quietly("Page.screencastFrameAck", { sessionId: params.sessionId }, session)
          const { deviceWidth, deviceHeight } = params.metadata
          const resized = deviceWidth !== page.width || deviceHeight !== page.height
          const first = page.seenAt === undefined
          if (deviceWidth && deviceHeight) Object.assign(page, { width: deviceWidth, height: deviceHeight })
          page.seenAt = Date.now()
          page.picture = `data:image/jpeg;base64,${params.data}`
          shows.forEach((show) => show(page.picture!))
          if (resized || first) onChange()
        } else if (method === "Page.javascriptDialogOpening") {
          page.dialog = { message: params.message, canCancel: params.type !== "alert", asks: params.type === "prompt" }
          onChange()
        } else if (method === "Page.javascriptDialogClosed") {
          page.dialog = undefined
          onChange()
        }
      },
    }
    pages.set(page.id, page)
    onChange()
    await call("Page.enable", {}, session)
    await film()
  }

  socket.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data)) as Message
    const { method, params = {} } = message
    if (message.id !== undefined) {
      const answer = waiting.get(message.id)
      if (!answer) return
      waiting.delete(message.id)
      clearTimeout(answer.timer)
      if (message.error) answer.fail(new Error(message.error.message))
      else answer.done(message.result ?? {})
    } else if (method === "Target.targetCreated") void addPage(params.targetInfo).catch(() => {})
    else if (method === "Target.targetDestroyed" || method === "Target.targetCrashed") {
      if (pages.delete(params.targetId)) onChange()
    } else if (method === "Target.targetInfoChanged") {
      const page = pages.get(params.targetInfo.targetId)
      if (!page || (page.title === params.targetInfo.title && page.address === params.targetInfo.url)) return
      Object.assign(page, { title: params.targetInfo.title, address: params.targetInfo.url })
      onChange()
    } else if (method) for (const page of pages.values()) if (page.session === message.sessionId) page.hear(method, params)
  })

  await new Promise<void>((resolve, reject) => {
    socket.addEventListener("open", () => resolve(), { once: true })
    socket.addEventListener("close", () => reject(new Error("Chrome refused the connection.")), { once: true })
  })

  // Chrome only sends a picture when something changes, so a calm page looks the same as a dead one. Ask.
  const pulse = setInterval(() => {
    for (const page of pages.values())
      if (page.picture && !page.dialog)
        void call("Runtime.evaluate", { expression: "1" }, page.session)
          .then(() => {
            page.seenAt = Date.now()
            onChange()
          })
          .catch(() => {})
  }, beat)
  const stop = () => {
    clearInterval(pulse)
    for (const { fail, timer } of waiting.values()) {
      clearTimeout(timer)
      fail(new Error("The connection is closed."))
    }
    waiting.clear()
  }
  let closedByUs = false
  socket.addEventListener("close", () => {
    stop()
    if (!closedByUs) onClose?.()
  })

  const { targetInfos } = await call("Target.getTargets")
  await Promise.allSettled((targetInfos as Reply[]).map(addPage))
  await call("Target.setDiscoverTargets", { discover: true })

  return {
    pages: () => [...pages.values()],
    close() {
      closedByUs = true
      stop()
      socket.close()
    },
  }
}
