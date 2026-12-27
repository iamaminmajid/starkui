import { useState, type CSSProperties } from "react"
import { RotateCcw } from "lucide-react"

import { iconButton } from "@/docs/command"
import { ApprovalBar } from "@/registry/default/components/approval-bar"
import { cn } from "@/lib/utils"

const start = { title: "Hold 12 rooms", description: "Free to cancel until 1 April.", warning: "The kitchen has not answered yet.", approveLabel: "Hold rooms", undoSeconds: 4 }
type Key = keyof typeof start

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Code the visitor can type into, with the component it makes next to it. */
export function ChangeIt() {
  const [props, setProps] = useState(start)
  const [radius, setRadius] = useState(10)
  const [plays, setPlays] = useState(0)

  const field = (name: Key) => (
    <div key={name} className="flex pl-[2ch]">
      <label htmlFor={`change-${name}`} className="shrink-0 text-muted-foreground">
        {name}=
      </label>
      {name === "undoSeconds" ? (
        <>
          <span className="text-muted-foreground">{"{"}</span>
          <input
            id={`change-${name}`}
            inputMode="numeric"
            value={props.undoSeconds}
            onChange={(event) => setProps({ ...props, undoSeconds: Math.min(60, Number(event.target.value.replace(/\D/g, "")) || 0) })}
            style={{ width: `${String(props.undoSeconds).length + 0.5}ch` }}
            className="site-edit shrink-0"
          />
          <span className="text-muted-foreground">{"}"}</span>
        </>
      ) : (
        <>
          <span className="text-muted-foreground">"</span>
          <input
            id={`change-${name}`}
            value={props[name]}
            maxLength={60}
            spellCheck={false}
            onChange={(event) => setProps({ ...props, [name]: event.target.value })}
            style={{ width: `${Math.max(1, props[name].length) + 0.5}ch` }}
            className="site-edit shrink-0"
          />
          <span className="text-muted-foreground">"</span>
        </>
      )}
    </div>
  )

  return (
    <section aria-labelledby="change" className="mx-auto w-full max-w-322 px-4 pt-32 sm:px-10 sm:pt-52">
      <div className="flex flex-wrap items-end justify-between gap-x-14 gap-y-6">
        <h2 id="change" className="site-verb">
          Change it.
        </h2>
        <p className="max-w-105 pb-2 text-[0.9375rem]/6 text-muted-foreground sm:text-lg/7">
          shadcn copies the code into your project. There is no package to wait for and nothing you can’t touch. Type in the code.
        </p>
      </div>
      <div className="mt-10 grid overflow-clip rounded-3xl border bg-background shadow-xs lg:grid-cols-2">
        <div className="min-w-0 overflow-x-auto border-b p-5 font-mono text-[0.8125rem]/7.5 sm:p-8 sm:text-sm/8 lg:border-r lg:border-b-0">
          <p>{"<ApprovalBar"}</p>
          {(Object.keys(start) as Key[]).map(field)}
          <p className="pl-[2ch] whitespace-pre text-muted-foreground">{"onApprove={() => holdRooms(12)}"}</p>
          <p className="pl-[2ch] whitespace-pre text-muted-foreground">{"onReject={() => ask()}"}</p>
          <p>{"/>"}</p>
          <p className="mt-5 text-muted-foreground">/* your theme */</p>
          <label className="flex items-center gap-3 whitespace-pre">
            <span>
              --radius: <span className="inline-block w-[4ch]">{radius}px</span>
            </span>
            <input
              type="range"
              min={0}
              max={20}
              value={radius}
              onChange={(event) => setRadius(Number(event.target.value))}
              className="site-scrub w-32"
              style={{ "--done": `${(radius / 20) * 100}%` } as CSSProperties}
            />
          </label>
        </div>
        <div className="relative grid min-h-72 place-items-center bg-sidebar/60 p-3 sm:p-10">
          <button type="button" aria-label="Start again" onClick={() => (setPlays(plays + 1), setProps(start), setRadius(10))} className={cn(iconButton, "absolute top-3 right-3")}>
            <RotateCcw aria-hidden />
          </button>
          <div className="site-radius w-full max-w-130" style={{ "--shape": `${radius}px` } as CSSProperties}>
            <ApprovalBar
              key={plays}
              {...props}
              title={props.title || "…"}
              warning={props.warning || undefined}
              approveLabel={props.approveLabel || "OK"}
              runningTitle={`${props.title}: working`}
              doneTitle={`${props.title}: done`}
              onApprove={() => wait(900)}
              onReject={() => {}}
            />
          </div>
        </div>
      </div>
    </section>
  )
}
