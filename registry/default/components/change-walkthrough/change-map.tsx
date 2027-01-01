"use client"

import { plural, whereOf } from "@/registry/default/components/change-walkthrough/change-block"
import type { MapLayout } from "@/registry/default/lib/change-walkthrough/map-layout"
import type { Change } from "@/registry/default/lib/change-walkthrough/walkthrough"
import { cn } from "@/lib/utils"

export type MapTone = "lit" | "dim" | "waiting" | "open" | "open-dim"

const tones: Record<MapTone, string> = {
  lit: "text-foreground opacity-85",
  dim: "text-foreground opacity-15",
  waiting: "text-foreground opacity-10",
  open: "text-attention opacity-100",
  "open-dim": "text-attention opacity-30",
}

type ChangeMapProps = {
  changes: Change[]
  map: MapLayout
  toneOf: (change: Change) => MapTone
  /** The change someone points at, on the map or on a card. */
  pointed: string | null
  onPoint: (key: string | null) => void
  onOpen: (change: Change) => void
  open: string | null
  wordsFor: (change: Change) => string
}

/** Every changed line, word by word, in its real place, indent and length. Each change opens its code. */
export function ChangeMap({ changes, map, toneOf, pointed, onPoint, onOpen, open, wordsFor }: ChangeMapProps) {
  let step = 0
  return (
    <div data-slot="change-map" className="absolute inset-0">
      <svg aria-hidden width="100%" height="100%" className="pointer-events-none absolute inset-0" fill="none" stroke="currentColor" strokeWidth={map.bar}>
        {changes.map((change, at) => {
          const tone = toneOf(change)
          const { add, del } = map.changes[at]!
          const isPointed = pointed === change.key || open === change.key
          const bright = tone === "lit" || tone === "open"
          return (
            <g
              key={change.key}
              data-change={change.key}
              data-tone={tone}
              // The lines of a step light up one after the other, in reading order.
              style={{ transitionDelay: bright && !isPointed ? `${Math.min(step++ * 35, 500)}ms` : "0ms" }}
              className={cn("transition-[opacity,color] duration-500 ease-out motion-reduce:transition-none", tones[tone], isPointed && "opacity-100 duration-100")}
            >
              {add && <path d={add} />}
              {del && <path d={del} strokeOpacity={0.42} />}
            </g>
          )
        })}
      </svg>
      {map.files.map((file) => {
        const own = changes.filter((change) => change.file === changes[file.at]!.file)
        const lit = own.some((change) => ["lit", "open"].includes(toneOf(change)) || pointed === change.key)
        return (
          <span
            key={`${file.at}-${file.path}`}
            aria-hidden
            title={file.path}
            className={cn("absolute truncate text-[0.6875rem]/4 font-medium transition-opacity duration-500 motion-reduce:transition-none", lit ? "text-foreground" : "text-muted-foreground opacity-60")}
            style={{ left: file.x, top: file.y, maxWidth: file.width }}
          >
            {file.name}
          </span>
        )
      })}
      {changes.map((change, at) =>
        map.changes[at]!.boxes.map((box, part) => {
          // A single line is only a few pixels high, so there is a bit more to hit.
          const extra = Math.max(0, (14 - box.height) / 2)
          return (
            <button
              key={`${change.key}-${part}`}
              type="button"
              // Only the first piece counts for the keyboard and for screen readers.
              tabIndex={part ? -1 : undefined}
              aria-hidden={part ? true : undefined}
              id={part ? undefined : `change-${change.key}`}
              aria-label={part ? undefined : `${whereOf(change)}. ${plural(change.added + change.removed, "changed line")}. ${wordsFor(change)}`}
              aria-expanded={part ? undefined : open === change.key}
              onClick={(event) => {
                event.stopPropagation()
                onOpen(change)
              }}
              onPointerEnter={() => onPoint(change.key)}
              onPointerLeave={() => onPoint(null)}
              onFocus={(event) => event.currentTarget.matches(":focus-visible") && onPoint(change.key)}
              onBlur={() => onPoint(null)}
              className="absolute cursor-pointer rounded-md transition-colors hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
              style={{ left: box.x - 6, top: box.y - extra, width: Math.max(box.width, 24) + 12, height: box.height + extra * 2 }}
            />
          )
        })
      )}
    </div>
  )
}
