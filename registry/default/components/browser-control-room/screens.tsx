"use client"

import * as React from "react"

import type { PageLink } from "@/registry/default/lib/browser-control-room/chrome-link"
import type { PersonAction } from "@/registry/default/lib/browser-control-room/room"
import { cn } from "@/lib/utils"

/** What the room gives to each screen it shows. */
export type ScreenControls = {
  /** Only true while this person is in control. Ignore every click and key while it is false. */
  driving: boolean
  /** Shown large, so it is worth a sharper picture. */
  large: boolean
  /** Only a part of the page fits, so a finger has to be able to move it. */
  zoomed: boolean
  /** Tell the room what the person did. It ends up in what the agent gets back. */
  report: (action: PersonAction) => void
  /** Move the focus out of the screen, back to the room. */
  leave: () => void
}

const modifiersOf = (event: { altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }) =>
  (event.altKey ? 1 : 0) | (event.ctrlKey ? 2 : 0) | (event.metaKey ? 4 : 0) | (event.shiftKey ? 8 : 0)

const buttons = ["left", "middle", "right"] as const

/** A page of a remote browser. While you are in control, your mouse and keyboard go to that page. */
export function RemoteScreen({ link, driving, large, zoomed, report, leave }: ScreenControls & { link: PageLink }) {
  const picture = React.useRef<HTMLImageElement>(null)
  const keys = React.useRef<HTMLTextAreaElement>(null)
  const box = React.useRef<HTMLDivElement>(null)
  const field = React.useRef<Promise<string | undefined> | null>(null)
  const [answer, setAnswer] = React.useState("")

  React.useEffect(() => link.onPicture((source) => picture.current && (picture.current.src = source)), [link])
  React.useEffect(() => link.setSharp(large), [link, large])
  React.useEffect(() => {
    if (driving) keys.current?.focus({ preventScroll: true })
  }, [driving])

  // React listens to the wheel passively, and then the room would scroll along with the page.
  React.useEffect(() => {
    const element = box.current
    if (!element || !driving) return
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      void link.send({ kind: "wheel", ...at(event), deltaX: event.deltaX, deltaY: event.deltaY, modifiers: modifiersOf(event) })
      report({ kind: "scroll" })
    }
    element.addEventListener("wheel", wheel, { passive: false })
    return () => element.removeEventListener("wheel", wheel)
  })

  const at = (event: { clientX: number; clientY: number }) => {
    const { left, top, width, height } = box.current!.getBoundingClientRect()
    return { x: Math.round(((event.clientX - left) / (width || 1)) * link.width), y: Math.round(((event.clientY - top) / (height || 1)) * link.height) }
  }
  const mouse = (type: "mousePressed" | "mouseReleased" | "mouseMoved", event: React.PointerEvent) =>
    link.send({
      kind: "mouse",
      type,
      ...at(event),
      button: type === "mouseMoved" ? "none" : (buttons[event.button] ?? "left"),
      buttons: event.buttons,
      clickCount: type === "mouseMoved" ? 0 : Math.max(1, event.detail),
      modifiers: modifiersOf(event),
    })
  // Which field has the focus. Asked as soon as it can have moved, so quick typing isn't put down to the next field.
  const lookForField = (after: Promise<void>) => (field.current = after.then(() => link.nameOf()))
  const typed = (characters: number) => {
    void (field.current ?? lookForField(Promise.resolve())).then((name) => report({ kind: "type", field: name, characters }))
  }

  return (
    <div
      ref={box}
      className={cn("relative size-full bg-white", driving && !zoomed && "touch-none")}
      onContextMenu={(event) => driving && event.preventDefault()}
      onPointerDown={(event) => {
        if (!driving || link.dialog) return
        event.preventDefault()
        event.currentTarget.setPointerCapture?.(event.pointerId)
        keys.current?.focus({ preventScroll: true })
        const point = at(event)
        void link.nameOf(point).then((target) => report({ kind: "click", target }))
        void lookForField(mouse("mousePressed", event))
      }}
      onPointerMove={(event) => driving && !link.dialog && void mouse("mouseMoved", event)}
      onPointerUp={(event) => driving && !link.dialog && void mouse("mouseReleased", event)}
      // The finger moved the page instead. Letting go outside of it makes sure nothing is clicked.
      onPointerCancel={() => driving && !link.dialog && void link.send({ kind: "mouse", type: "mouseReleased", x: -10, y: -10, button: "left", buttons: 0, clickCount: 0, modifiers: 0 })}
    >
      <img ref={picture} alt="" draggable={false} className="absolute inset-0 size-full object-fill select-none" />
      {driving && (
        <textarea
          ref={keys}
          aria-label="Your keyboard goes to the page. Press Shift and Escape to leave it."
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          // 16px, or iOS zooms in. It only catches keys, so it can't be seen.
          className="absolute top-0 left-0 size-px resize-none text-base opacity-0"
          onKeyDown={(event) => {
            if (event.shiftKey && event.key === "Escape") {
              event.preventDefault()
              return leave()
            }
            const command = event.ctrlKey || event.metaKey
            // Pasting arrives as text below. Unknown keys come from phones and other ways of writing.
            if ((command && event.key.toLowerCase() === "v") || event.nativeEvent.isComposing || event.key === "Unidentified" || event.key === "Process") return
            event.preventDefault()
            event.stopPropagation()
            const sent = link.send({ kind: "key", type: "keyDown", key: event.key, code: event.code, keyCode: event.keyCode, modifiers: modifiersOf(event) })
            if (event.key.length === 1 && !command) typed(1)
            else if (["Enter", "Escape"].includes(event.key)) report({ kind: "key", key: event.key })
            if (event.key === "Tab" || event.key === "Enter") void lookForField(sent)
          }}
          onKeyUp={(event) => {
            if (event.key === "Unidentified" || event.key === "Process") return
            void link.send({ kind: "key", type: "keyUp", key: event.key, code: event.code, keyCode: event.keyCode, modifiers: modifiersOf(event) })
          }}
          onInput={(event) => {
            const text = event.currentTarget.value
            if ((event.nativeEvent as InputEvent).isComposing || !text) return
            event.currentTarget.value = ""
            void link.send({ kind: "text", text })
            typed(text.length)
          }}
          onCompositionEnd={(event) => {
            const text = event.currentTarget.value
            event.currentTarget.value = ""
            if (!text) return
            void link.send({ kind: "text", text })
            typed(text.length)
          }}
        />
      )}
      {link.dialog && (
        <div className="absolute inset-0 grid place-items-center bg-black/40 p-4">
          <form
            className="w-full max-w-90 rounded-xl border bg-card p-4 text-sm text-card-foreground"
            onSubmit={(event) => {
              event.preventDefault()
              if (!driving) return
              link.answerDialog(true, answer)
              report({ kind: "click", target: "OK" })
            }}
          >
            <p className="text-xs text-muted-foreground">The page asks</p>
            <p className="mt-1 max-h-32 overflow-y-auto wrap-anywhere">{link.dialog.message}</p>
            {driving && link.dialog.asks && <input aria-label="Answer" value={answer} onChange={(event) => setAnswer(event.target.value)} className="mt-3 h-9 w-full rounded-lg border bg-background px-3 text-base md:text-sm" />}
            {driving && (
              <div className="mt-4 flex justify-end gap-2">
                {link.dialog.canCancel && (
                  <button type="button" onClick={() => (link.answerDialog(false), report({ kind: "click", target: "Cancel" }))} className="h-9 rounded-lg px-3 font-medium hover:bg-muted">
                    Cancel
                  </button>
                )}
                <button type="submit" className="h-9 rounded-lg bg-primary px-4 font-medium text-primary-foreground">
                  OK
                </button>
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  )
}

export type LiveViewScreenProps = ScreenControls & {
  /** The live view address your browser service gives you for a session. It has to allow input. */
  src: string
  title: string
  /** Called for each message the live view sends, such as when it lost its browser. */
  onViewMessage?: (data: unknown) => void
}

/** The live view of a browser service, in a frame. The room can't see inside it, and says so. */
export function LiveViewScreen({ src, title, driving, report, onViewMessage }: LiveViewScreenProps) {
  const frame = React.useRef<HTMLIFrameElement>(null)
  const heard = React.useRef(onViewMessage)
  heard.current = onViewMessage
  const tell = React.useRef(report)
  tell.current = report

  React.useEffect(() => {
    if (!driving) return
    tell.current({ kind: "unseen" })
    frame.current?.focus({ preventScroll: true })
  }, [driving])
  React.useEffect(() => {
    const listen = (event: MessageEvent) => event.source === frame.current?.contentWindow && heard.current?.(event.data)
    window.addEventListener("message", listen)
    return () => window.removeEventListener("message", listen)
  }, [])

  return (
    <iframe
      ref={frame}
      src={src}
      title={title}
      sandbox="allow-same-origin allow-scripts"
      allow="clipboard-read; clipboard-write"
      inert={!driving}
      className={cn("block size-full border-0 bg-white", !driving && "pointer-events-none")}
    />
  )
}
