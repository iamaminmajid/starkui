import { Activity, memo, Suspense, useEffect, useState, type KeyboardEvent } from "react"

import { examples, load } from "@/site/live-example"
import { neighbour, tallest, wall, type Tile } from "@/site/wall-layout"
import { cn } from "@/lib/utils"

/** Tells when the component next to it is really on the page. */
function Ready({ onReady }: { onReady: () => void }) {
  useEffect(() => {
    const frame = requestAnimationFrame(onReady)
    return () => cancelAnimationFrame(frame)
  }, [onReady])
  return null
}

type TileProps = {
  tile: Tile
  open: boolean
  faded: boolean
  current: boolean
  onOpen: (name: string) => void
  onCurrent: (name: string) => void
}

/** A picture of a component. Opened, the real one takes its place. Closed, it stops, and keeps what the visitor did in it. */
const WallTile = memo(function WallTile({ tile, open, faded, current, onOpen, onCurrent }: TileProps) {
  const [used, setUsed] = useState(open)
  const [ready, setReady] = useState(false)
  if (open && !used) setUsed(true)
  if (!open && ready) setReady(false)
  const [onReady] = useState(() => () => setReady(true))
  const Example = examples[tile.name]

  const onKeyDown = (event: KeyboardEvent) => {
    const next = event.key.startsWith("Arrow") && neighbour(tile, event.key)
    if (!next) return
    event.preventDefault()
    onCurrent(next.name)
    document.getElementById(`tile-${next.name}`)?.focus({ preventScroll: true })
  }
  const picture = (theme: "light" | "dark") => (
    <img
      src={`/wall/${theme}/${tile.name}.webp`}
      alt=""
      width={tile.w}
      height={tile.h}
      loading="lazy"
      decoding="async"
      draggable={false}
      className={cn("pointer-events-none absolute -top-px -left-px max-w-none", theme === "light" ? "dark:hidden" : "hidden dark:block", open && ready && "opacity-0 transition-opacity duration-300 motion-reduce:transition-none")}
    />
  )
  return (
    <div
      className={cn("absolute transition-opacity duration-400 motion-reduce:transition-none", faded && "opacity-15", open && "z-1")}
      style={{ left: tile.x, top: tile.y, width: tile.w, height: tile.h }}
    >
      <div
        data-tile-open={open || undefined}
        inert={!open}
        className={cn("relative h-full rounded-3xl border bg-background contain-[layout_paint_style]", open && "cursor-auto select-text", open && tile.h >= tallest ? "overflow-y-auto overscroll-contain" : "overflow-clip")}
      >
        {used && Example && (
          <Activity mode={open ? "visible" : "hidden"}>
            <div className="p-5">
              <Suspense>
                <Example />
                <Ready onReady={onReady} />
              </Suspense>
            </div>
          </Activity>
        )}
        {picture("light")}
        {picture("dark")}
      </div>
      {!open && (
        <button
          id={`tile-${tile.name}`}
          type="button"
          aria-label={`Open ${tile.title}`}
          tabIndex={current ? 0 : -1}
          onClick={() => onOpen(tile.name)}
          onPointerEnter={() => load(tile.name)}
          onFocus={() => {
            load(tile.name)
            onCurrent(tile.name)
          }}
          onKeyDown={onKeyDown}
          className="site-tile absolute inset-0 cursor-pointer rounded-3xl outline-none"
        >
          <span aria-hidden className="site-tile-name">
            {tile.title}
          </span>
        </button>
      )}
    </div>
  )
})

/** Every component on one plane, as pictures. Only the open one is real, so the wall stays light. */
export function Wall({ openName, isFaded, onOpen }: { openName: string | null; isFaded: (tile: Tile) => boolean; onOpen: (name: string) => void }) {
  const [current, setCurrent] = useState(wall.tiles[0]!.name)
  return wall.tiles.map((tile) => (
    <WallTile key={tile.name} tile={tile} open={tile.name === openName} faded={isFaded(tile)} current={tile.name === current} onOpen={onOpen} onCurrent={setCurrent} />
  ))
}
