"use client"

import * as React from "react"

import type { Change } from "./walkthrough"
import { cn } from "@/lib/utils"

export type MapTone = "lit" | "dim" | "waiting" | "open" | "open-dim"

/** Characters that fit in one column. Longer lines are cut, like in a small editor window. */
const columnChars = 84
const gapInFile = 1
const gapBetweenFiles = 3

type Row = { change: number; add: boolean; indent: number; length: number } | null

function rowsOf(changes: Change[]) {
  const rows: Row[] = []
  changes.forEach((change, at) => {
    if (at > 0) for (let gap = changes[at - 1]!.file === change.file ? gapInFile : gapBetweenFiles; gap > 0; gap--) rows.push(null)
    const own = change.lines.filter((line) => line.type !== "same")
    // A renamed or binary file has no lines, but it must not be missing from the picture.
    if (own.length === 0) rows.push({ change: at, add: true, indent: 0, length: columnChars }, { change: at, add: true, indent: 0, length: columnChars })
    for (const line of own) {
      const text = line.text.replace(/\t/g, "  ").trimEnd()
      const indent = Math.min(text.length - text.trimStart().length, 36)
      rows.push({ change: at, add: line.type === "add", indent, length: Math.min(text.length - indent, columnChars - indent) })
    }
  })
  return rows
}

/** Picks the biggest lines that still let the whole change fit. */
function layout(count: number, width: number, height: number) {
  for (let pitch = 5; pitch > 1; pitch -= 0.25) {
    const perColumn = Math.floor(height / pitch)
    const columns = Math.ceil(count / perColumn)
    if (width / columns >= 52) return { pitch, perColumn, column: Math.min(width / columns, 150) }
  }
  const perColumn = Math.floor(height)
  return { pitch: 1, perColumn, column: width / Math.max(1, Math.ceil(count / perColumn)) }
}

const tones: Record<MapTone, string> = {
  lit: "text-foreground opacity-85",
  dim: "text-foreground opacity-20",
  waiting: "text-foreground opacity-12",
  open: "text-attention opacity-100",
  "open-dim": "text-attention opacity-40",
}

type ChangeMapProps = {
  changes: Change[]
  toneOf: (change: Change) => MapTone
  /** The change someone points at, here or in the text below. */
  pointed: string | null
  onPoint: (key: string | null) => void
  onOpen: (change: Change) => void
  className?: string
}

/**
 * Every changed line as one small bar, in its real place, indent and length.
 * It only repeats what the steps say in words, so screen readers skip it.
 */
export function ChangeMap({ changes, toneOf, pointed, onPoint, onOpen, className }: ChangeMapProps) {
  const box = React.useRef<HTMLDivElement>(null)
  const [size, setSize] = React.useState({ width: 800, height: 132 })

  React.useLayoutEffect(() => {
    const element = box.current
    if (!element || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect
      if (width > 0 && height > 0) setSize({ width: Math.round(width), height: Math.round(height) })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const rows = React.useMemo(() => rowsOf(changes), [changes])
  const { pitch, perColumn, column } = layout(rows.length, size.width, size.height)

  const shapes = React.useMemo(() => {
    const paths = changes.map(() => ({ add: "", del: "" }))
    const scale = (column - Math.min(10, column * 0.18)) / columnChars
    rows.forEach((row, at) => {
      if (!row || row.length <= 0) return
      const x = Math.floor(at / perColumn) * column + row.indent * scale
      const y = ((at % perColumn) + 0.5) * pitch
      paths[row.change]![row.add ? "add" : "del"] += `M${x.toFixed(1)} ${y.toFixed(1)}h${Math.max(row.length * scale, 1.5).toFixed(1)}`
    })
    return paths
  }, [changes, rows, column, perColumn, pitch])

  const changeAt = (event: React.PointerEvent | React.MouseEvent) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    const row = Math.min(perColumn - 1, Math.max(0, Math.floor((event.clientY - bounds.top) / pitch)))
    const start = Math.floor((event.clientX - bounds.left) / column) * perColumn + row
    // Small changes are only a few pixels high, so the nearest one counts.
    for (const step of [0, 1, -1, 2, -2, 3, -3]) {
      const found = rows[start + step]
      if (found) return changes[found.change]
    }
  }

  return (
    <div ref={box} aria-hidden data-slot="change-map" className={cn("relative h-24 @2xl:h-33", className)}>
      {/* Out of the flow, so its measured size can never change the size that is measured. */}
      <svg
        width={size.width}
        height={size.height}
        style={{ position: "absolute", inset: 0 }}
        className="cursor-pointer overflow-visible"
        fill="none"
        stroke="currentColor"
        strokeWidth={Math.max(pitch * 0.58, 0.8)}
        onPointerMove={(event) => onPoint(changeAt(event)?.key ?? null)}
        onPointerLeave={() => onPoint(null)}
        onClick={(event) => {
          const change = changeAt(event)
          if (change) onOpen(change)
        }}
      >
        <rect width={size.width} height={size.height} fill="transparent" stroke="none" />
        {changes.map((change, at) => {
          const tone = toneOf(change)
          const isPointed = pointed === change.key
          return (
            <g
              key={change.key}
              data-change={change.key}
              data-tone={tone}
              className={cn(
                "transition-[opacity,color] duration-500 ease-out motion-reduce:transition-none",
                tones[tone],
                isPointed && "opacity-100 duration-100"
              )}
            >
              {shapes[at]!.add && <path d={shapes[at]!.add} />}
              {shapes[at]!.del && <path d={shapes[at]!.del} strokeOpacity={0.45} />}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
