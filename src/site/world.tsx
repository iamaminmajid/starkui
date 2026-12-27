import { Activity, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react"
import { ArrowLeft, ArrowRight, Pause, Play, RotateCcw, Search, X } from "lucide-react"

import { byName, groups, ordered, searchComponents } from "@/docs/catalog"
import { Command, iconButton } from "@/docs/command"
import { pathTo } from "@/docs/router"
import { between, clamp, depth, ease, mix, project, toTransform, type Camera, type Pose } from "@/site/camera"
import { layouts, Product, type PartName, type ProductState } from "@/site/product"
import { at } from "@/site/story"
import { useCalm } from "@/site/use-screen"
import { tileOf, wall, type Tile } from "@/site/wall-layout"
import { cn } from "@/lib/utils"

const Wall = lazy(async () => ({ default: (await import("@/site/wall")).Wall }))

/** How far to scroll for each part of the scene, in pixels. */
const wideTrack = { apart: 900, look: 420, back: 1200, wall: 500 }
const smallTrack = { apart: 620, look: 380, back: 0, wall: 0 }

const start: ProductState = { second: 0, asked: "", approved: false, rejected: false, stopped: false }
const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const panelWidth = 376

/**
 * One plane and one camera. The product at the top of the page stands on it. While you scroll, it comes apart,
 * the camera moves back, and every part lands between all the others.
 *
 * `scene`: "scroll" shows both, tied to scrolling. For people who want less motion, "product" and "wall" show one each and stand still.
 * "picture" is the product taken apart, for the share image.
 */
export function World({ scene, size }: { scene: "scroll" | "product" | "wall" | "picture"; size: "wide" | "small" }) {
  const calm = useCalm()
  const layout = layouts[size]
  const track = size === "wide" ? wideTrack : smallTrack
  const hasProduct = scene !== "wall"
  const hasWall = scene === "wall" || (scene === "scroll" && size === "wide")

  const root = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const rig = useRef<HTMLDivElement>(null)
  const plane = useRef<HTMLDivElement>(null)
  const plate = useRef<HTMLDivElement>(null)
  const player = useRef<HTMLDivElement>(null)
  const captions = useRef<(HTMLElement | null)[]>([])
  const tags = useRef(new Map<PartName, HTMLElement>())
  const [parts] = useState(() => new Map<PartName, HTMLElement>())

  /** Everything that moves. It lives outside React, because it changes with every frame. */
  const view = useRef({ apart: scene === "picture" ? 1 : 0, back: scene === "wall" ? 1 : 0, turn: { x: 0, z: 0 }, camera: null as Camera | null, screen: { w: 0, h: 0 }, scale: 1 })
  const [phase, setPhase] = useState<"product" | "apart" | "wall">(scene === "wall" ? "wall" : scene === "picture" ? "apart" : "product")
  const [near, setNear] = useState(hasProduct)
  const [wallShown, setWallShown] = useState(scene === "wall")

  // ---- The run ----
  const [run, setRun] = useState<ProductState>(() => (calm ? { ...start, second: at.end } : start))
  const [playing, setPlaying] = useState(!calm)
  const ended = run.second >= at.end
  const going = playing && !ended && near && phase === "product" && hasProduct
  useEffect(() => {
    if (!going) return
    let last = performance.now()
    let frame = requestAnimationFrame(function next(now) {
      // 30 times a second is enough for text and bars.
      if (now - last >= 32) {
        const passed = Math.min(0.1, (now - last) / 1000)
        last = now
        setRun((run) => ({ ...run, second: Math.min(at.end, run.second + passed) }))
      }
      frame = requestAnimationFrame(next)
    })
    return () => cancelAnimationFrame(frame)
  }, [going])
  // Nobody wants to take half a product apart.
  useEffect(() => {
    if (phase !== "product") setRun((run) => (run.second < at.end ? { ...run, second: at.end, stopped: false } : run))
  }, [phase])

  const jump = (second: number) => {
    setPlaying(false)
    setRun((run) => ({ ...run, second, approved: false, rejected: false, stopped: false }))
  }
  const again = (asked = "") => {
    setRun({ ...start, asked, second: calm ? at.end : asked ? at.sent : 0 })
    setPlaying(true)
  }

  // ---- The camera ----
  const middle = useMemo(() => ({ x: wall.w / 2, y: wall.h / 2 }), [])
  const overview = useCallback((): Camera => {
    const { w, h } = view.current.screen
    return { ...middle, s: Math.min((w - 48) / wall.w, (h - 196) / wall.h) }
  }, [middle])

  const draw = useCallback(() => {
    const now = view.current
    const { w, h } = now.screen
    if (!w || !rig.current) return
    const apart = ease(now.apart)
    const back = ease(now.back)
    const fits = Math.min(1, (w - (size === "wide" ? 48 : 16)) / layout.w, (h - (size === "wide" ? 76 : 70)) / layout.h)
    now.scale = fits
    const close: Camera = { ...middle, s: mix(fits, fits * (size === "wide" ? 0.74 : 0.6), apart) }
    const camera = back === 0 ? close : (now.camera ?? between(close, overview(), back))
    const tilt = apart * (1 - back)
    const pose: Pose = {
      ...camera,
      rx: tilt * ((size === "wide" ? 50 : 56) + now.turn.x),
      rz: tilt * ((size === "wide" ? -32 : -26) + now.turn.z),
      left: w / 2 + tilt * w * (size === "wide" ? 0.055 : 0.02),
      top: back === 0 || back < 1 ? mix(mix((layout.h * fits) / 2 + 8, h * (size === "wide" ? 0.57 : 0.66), apart), h / 2 + 8, back) : h / 2 + 8,
    }
    rig.current.style.transform = toTransform(pose)

    if (hasProduct) {
      const names = Object.keys(layout.parts) as PartName[]
      names.forEach((name, index) => {
        const element = parts.get(name)
        const { box, lift } = layout.parts[name]!
        const share = ease(clamp((now.back - 0.08 - index * 0.035) / 0.62))
        const tile = tileOf.get(name)
        const center = { x: middle.x - layout.w / 2 + box.x + box.w / 2, y: middle.y - layout.h / 2 + box.y + box.h / 2 }
        const to = tile ? { x: tile.x + tile.w / 2 - center.x, y: tile.y + tile.h / 2 - center.y, s: (tile.w - 40) / box.w } : { x: 0, y: 0, s: 1 }
        const [x, y, z] = [mix(lift.x * apart, to.x, share), mix(lift.y * apart, to.y, share), mix(lift.z * apart, 0, share) + Math.sin(share * Math.PI) * 260]
        if (element) {
          element.style.transform = `translate3d(${x}px, ${y}px, ${z}px) scale(${mix(1, to.s, share)})`
          element.style.opacity = String(1 - clamp((share - 0.82) / 0.18))
          element.style.visibility = share === 1 ? "hidden" : "visible"
        }
        const tag = tags.current.get(name)
        if (tag) {
          const spot = project(pose, { x: center.x + x - box.w / 2, y: center.y + y - box.h / 2, z }, now.screen)
          tag.style.transform = `translate3d(${Math.round(spot.x)}px, ${Math.round(spot.y)}px, 0)`
          const seen = clamp((now.apart - 0.72) / 0.22) * (1 - clamp(now.back / 0.12))
          tag.style.opacity = String(seen)
          tag.style.visibility = seen === 0 ? "hidden" : "visible"
        }
      })
      if (plate.current) {
        plate.current.style.opacity = String(1 - clamp((now.back - 0.05) / 0.3))
        plate.current.style.visibility = now.back > 0.35 ? "hidden" : "visible"
      }
      if (player.current) {
        player.current.style.opacity = String(1 - clamp(now.apart / 0.12))
        player.current.style.visibility = now.apart > 0.12 ? "hidden" : "visible"
        player.current.style.top = `${layout.h * fits + 18}px`
        player.current.style.width = `${layout.w * fits}px`
      }
    }
    if (plane.current) {
      plane.current.style.opacity = String(clamp((now.back - 0.06) / 0.4))
      plane.current.style.transform = `translate3d(0, 0, ${-900 * (1 - ease(clamp(now.back / 0.8)))}px)`
    }
    const seen = [clamp((now.apart - 0.35) / 0.3) * (1 - clamp(now.back / 0.15)), clamp((now.back - 0.8) / 0.2)]
    captions.current.forEach((caption, index) => {
      if (!caption) return
      caption.style.opacity = String(seen[index])
      caption.style.visibility = seen[index] === 0 ? "hidden" : "visible"
    })
  }, [hasProduct, layout, middle, overview, parts, size])

  /** Names and outlines on the wall keep their size on the screen. Set only when the camera rests, because it touches all tiles. */
  const settle = useCallback(() => {
    delete stage.current?.dataset.moving
    if (!plane.current) return
    const { s } = view.current.camera ?? overview()
    plane.current.style.setProperty("--near", String(1 / s))
  }, [overview])

  const flight = useRef(0)
  const fly = useCallback(
    (to: Camera | null, ms = 800) => {
      cancelAnimationFrame(flight.current)
      const from = view.current.camera ?? overview()
      const goal = to ?? overview()
      const arrive = () => {
        view.current.camera = to
        draw()
        settle()
      }
      if (calm || ms === 0) return arrive()
      stage.current!.dataset.moving = ""
      const began = performance.now()
      const step = (now: number) => {
        const share = clamp((now - began) / ms)
        if (share === 1) return arrive()
        view.current.camera = between(from, goal, ease(share))
        draw()
        flight.current = requestAnimationFrame(step)
      }
      flight.current = requestAnimationFrame(step)
    },
    [calm, draw, overview, settle]
  )
  useEffect(() => () => cancelAnimationFrame(flight.current), [])

  // ---- Scrolling ----
  useLayoutEffect(() => {
    const element = stage.current!
    const measure = () => {
      view.current.screen = { w: element.clientWidth, h: element.clientHeight }
      draw()
      settle()
    }
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [draw, settle])
  // The wall appears later than the stage. Its first picture needs the same numbers.
  useLayoutEffect(() => {
    draw()
    settle()
  }, [wallShown, draw, settle])

  useEffect(() => {
    if (scene !== "scroll") return
    let frame = 0
    const now = view.current
    const goals = () => {
      const y = -root.current!.getBoundingClientRect().top
      return { apart: clamp(y / track.apart), back: track.back ? clamp((y - track.apart - track.look) / track.back) : 0 }
    }
    let last = 0
    const next = (time: number) => {
      const goal = goals()
      // Follows the wheel closely, without its steps. Goes by time, so it is as quick on a slow computer.
      const share = 1 - Math.exp(-clamp(time - last, 8, 100) / 75)
      last = time
      const follow = (value: number, to: number) => (Math.abs(to - value) < 0.0008 ? to : value + (to - value) * share)
      if (goal.back < 1 && now.camera) {
        cancelAnimationFrame(flight.current)
        now.camera = null
        setOpenName(null)
      }
      const before = now.apart + now.back
      now.apart = follow(now.apart, goal.apart)
      now.back = follow(now.back, goal.back)
      const moving = before !== now.apart + now.back
      if (moving) {
        stage.current!.dataset.moving = ""
        draw()
      }
      setPhase(now.back === 1 ? "wall" : now.apart > 0.01 ? "apart" : "product")
      // Long before it can be seen, so the pictures are there by then.
      setWallShown((shown) => shown || now.apart > 0.01)
      if (moving) frame = requestAnimationFrame(next)
      else {
        frame = 0
        settle()
      }
    }
    const onScroll = () => void (frame ||= requestAnimationFrame(next))
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      window.removeEventListener("scroll", onScroll)
      cancelAnimationFrame(frame)
    }
  }, [scene, track, draw, settle])

  // Far away, everything on the plane stops.
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return
    const observer = new IntersectionObserver(([entry]) => setNear(entry!.isIntersecting), { rootMargin: "100px 0px" })
    observer.observe(root.current!)
    return () => observer.disconnect()
  }, [])

  // Prepares the wall while the visitor watches the run, so the first scroll has nothing to wait for.
  useEffect(() => {
    if (!hasWall) return
    const timer = setTimeout(() => setWallShown(true), 2500)
    return () => clearTimeout(timer)
  }, [hasWall])

  // ---- The wall ----
  const [openName, setOpenName] = useState<string | null>(null)
  const [group, setGroup] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const found = useMemo(() => (query.trim() ? new Set(searchComponents(query).map((item) => item.name)) : null), [query])
  const isFaded = useCallback((tile: Tile) => (openName ? tile.name !== openName : found ? !found.has(tile.name) : group !== null && tile.group !== group), [openName, found, group])
  const returnTo = useRef<string | null>(null)

  const open = useCallback(
    (name: string) => {
      const tile = tileOf.get(name)
      if (!tile) return
      const { w, h } = view.current.screen
      const s = Math.min(1.1, (w - panelWidth - 120) / tile.w, Math.max(0.72, (h - 64) / tile.h))
      setOpenName(name)
      fly({ x: tile.x + tile.w / 2 + panelWidth / 2 / s, y: tile.y + tile.h / 2 + 8 / s, s })
    },
    [fly]
  )
  const showGroup = useCallback(
    (id: string | null) => {
      setGroup(id)
      setQuery("")
      setOpenName(null)
      if (!id) return fly(null)
      const tiles = wall.tiles.filter((tile) => tile.group === id)
      const [left, right] = [Math.min(...tiles.map((tile) => tile.x)), Math.max(...tiles.map((tile) => tile.x + tile.w))]
      const [top, bottom] = [Math.min(...tiles.map((tile) => tile.y)), Math.max(...tiles.map((tile) => tile.y + tile.h))]
      const { w, h } = view.current.screen
      const s = Math.min(0.6, (w - 80) / (right - left), (h - 200) / (bottom - top))
      // Never past the edge of the wall, so there is no empty space next to a group.
      const half = Math.min(wall.w / 2, (w / 2 - 24) / s)
      fly({ x: clamp((left + right) / 2, half, wall.w - half), y: (top + bottom) / 2, s })
    },
    [fly]
  )
  const close = useCallback(() => {
    returnTo.current = openName
    setOpenName(null)
    if (group) showGroup(group)
    else fly(null)
  }, [fly, group, openName, showGroup])
  useEffect(() => {
    if (openName) document.getElementById("wall-panel")?.focus({ preventScroll: true })
    else if (returnTo.current) {
      document.getElementById(`tile-${returnTo.current}`)?.focus({ preventScroll: true })
      returnTo.current = null
    }
  }, [openName])
  useEffect(() => {
    if (!openName) return
    const onKeyDown = (event: KeyboardEvent) => void (event.key === "Escape" && !event.defaultPrevented && close())
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [openName, close])

  // Pinch, or the wheel with Ctrl or ⌘, moves the camera closer to the pointer. The plain wheel always scrolls the page.
  useEffect(() => {
    const element = stage.current
    if (!element || !hasWall) return
    let rest: ReturnType<typeof setTimeout>
    const onWheel = (event: WheelEvent) => {
      if (!(event.ctrlKey || event.metaKey) || view.current.back !== 1) return
      event.preventDefault()
      cancelAnimationFrame(flight.current)
      const box = element.getBoundingClientRect()
      const from = view.current.camera ?? overview()
      const s = clamp(from.s * Math.exp(-event.deltaY * 0.008), overview().s * 0.8, 1.6)
      const [x, y] = [event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2 - 8]
      view.current.camera = { x: from.x + x / from.s - x / s, y: from.y + y / from.s - y / s, s }
      stage.current!.dataset.moving = ""
      draw()
      clearTimeout(rest)
      rest = setTimeout(settle, 160)
    }
    element.addEventListener("wheel", onWheel, { passive: false })
    return () => {
      element.removeEventListener("wheel", onWheel)
      clearTimeout(rest)
    }
  }, [hasWall, draw, overview, settle])

  // ---- Dragging: turns the product around, or moves over the wall ----
  const drag = useRef<{ x: number; y: number; moved: boolean; camera: Camera; turn: { x: number; z: number } } | null>(null)
  const dragging = {
    onPointerDown: (event: PointerEvent) => {
      if (event.button !== 0 || phase === "product" || (event.target as Element).closest("[data-still]") || (openName && (event.target as Element).closest("[data-tile-open]"))) return
      drag.current = { x: event.clientX, y: event.clientY, moved: false, camera: view.current.camera ?? overview(), turn: { ...view.current.turn } }
    },
    onPointerMove: (event: PointerEvent) => {
      const from = drag.current
      if (!from) return
      if (event.buttons === 0) return void (drag.current = null)
      const [x, y] = [event.clientX - from.x, event.clientY - from.y]
      if (!from.moved && Math.hypot(x, y) < 6) return
      if (!from.moved) {
        from.moved = true
        cancelAnimationFrame(flight.current)
        stage.current!.setPointerCapture?.(event.pointerId)
        stage.current!.dataset.moving = ""
      }
      if (phase === "apart") view.current.turn = { z: clamp(from.turn.z + x * 0.12, -40, 62), x: clamp(from.turn.x - y * 0.1, -34, 22) }
      else view.current.camera = { s: from.camera.s, x: clamp(from.camera.x - x / from.camera.s, 0, wall.w), y: clamp(from.camera.y - y / from.camera.s, 0, wall.h) }
      draw()
    },
    onPointerUp: () => {
      if (drag.current?.moved) settle()
      // The click that ends a drag must not open anything.
      setTimeout(() => (drag.current = null))
    },
    onClickCapture: (event: React.MouseEvent) => {
      if (!drag.current?.moved) return
      event.preventDefault()
      event.stopPropagation()
    },
  }

  const index = ordered.findIndex((item) => item.name === openName)
  const item = openName ? byName.get(openName) : undefined
  const turnTo = (step: number) => open(ordered[(index + step + ordered.length) % ordered.length]!.name)
  const names = Object.keys(layout.parts) as PartName[]
  const height = scene === "scroll" ? `calc(100svh + ${track.apart + track.look + track.back + track.wall}px)` : undefined

  return (
    <div ref={root} style={{ height }} className="relative">
      <div
        ref={stage}
        {...dragging}
        className={cn("w-full overflow-clip", scene === "scroll" ? "sticky top-0 h-svh" : scene === "picture" ? "h-157.5" : "relative h-[max(46rem,100svh)]", phase !== "product" && "cursor-grab select-none active:cursor-grabbing")}
        style={{ perspective: depth, touchAction: phase === "product" ? undefined : "pan-y" }}
      >
        <div ref={rig} data-moves="all" className="absolute top-0 left-0 origin-top-left transform-3d" style={{ width: wall.w, height: wall.h }}>
          {hasWall && wallShown && (
            <Activity mode={near && (phase !== "product" || scene === "wall") ? "visible" : "hidden"}>
              <div ref={plane} data-moves data-opened={openName ? "" : undefined} inert={phase !== "wall"} className="absolute inset-0">
                <Suspense>
                  <Wall openName={openName} isFaded={isFaded} onOpen={open} />
                </Suspense>
              </div>
            </Activity>
          )}
          {hasProduct && (
            <div className="absolute transform-3d" style={{ left: middle.x - layout.w / 2, top: middle.y - layout.h / 2, width: layout.w, height: layout.h, pointerEvents: phase === "product" ? undefined : "none" }}>
              <Product
                size={size}
                state={run}
                still={phase !== "product"}
                refs={parts}
                plate={plate}
                onType={() => setPlaying(false)}
                onSend={again}
                onStop={() => {
                  setPlaying(false)
                  setRun((run) => ({ ...run, stopped: true }))
                }}
                onDecide={(approved) => setRun((run) => ({ ...run, approved, rejected: !approved }))}
              />
            </div>
          )}
        </div>

        {hasProduct && (
          <>
            <div ref={player} className="absolute left-1/2 flex h-9 -translate-x-1/2 items-center gap-2 text-[0.8125rem] text-muted-foreground">
              <button
                type="button"
                onClick={() => (ended ? again(run.asked) : setPlaying(!playing))}
                aria-label={ended ? "Play it again" : playing ? "Pause" : "Play"}
                className={cn(iconButton, "hover:bg-foreground/5")}
              >
                {ended ? <RotateCcw aria-hidden /> : playing ? <Pause aria-hidden /> : <Play aria-hidden />}
              </button>
              <input
                type="range"
                min={0}
                max={at.end}
                step={0.05}
                value={run.second}
                onChange={(event) => jump(Number(event.target.value))}
                aria-label="Moment of the run"
                aria-valuetext={`Second ${Math.round(run.second)} of ${at.end}`}
                className="site-scrub min-w-20 flex-1"
                style={{ "--done": `${(run.second / at.end) * 100}%` } as React.CSSProperties}
              />
              <span className="ml-2 max-sm:hidden">Real components, made-up data. Use anything, or drag to go back in time.</span>
              {scene === "product" && (
                <button
                  type="button"
                  className={cn("ml-2 h-8 rounded-lg border bg-background px-3 font-medium text-foreground", focus)}
                  onClick={() => {
                    view.current.apart = view.current.apart ? 0 : 0.999
                    setPhase(view.current.apart ? "apart" : "product")
                    draw()
                  }}
                >
                  Take it apart
                </button>
              )}
            </div>
            <div ref={(element) => void (captions.current[0] = element)} hidden={scene === "picture"} className="pointer-events-none invisible absolute top-8 left-4 max-w-md sm:top-14 sm:left-10">
              <h2 className="site-verb">
                Take it <br />
                apart.
              </h2>
              <p className="mt-4 text-[0.9375rem]/6 text-muted-foreground sm:max-w-44 lg:max-w-76 lg:text-lg/7">
                {names.length === 7 ? "Seven" : "Four"} components did that. Each one works alone, in your own layout.
                <span className="max-sm:hidden"> Drag to look around.</span>
              </p>
              {scene === "product" && (
                <button
                  type="button"
                  data-still
                  className={cn("pointer-events-auto mt-4 h-9 rounded-lg border bg-background px-3.5 text-sm font-medium", focus)}
                  onClick={() => {
                    view.current.apart = 0
                    setPhase("product")
                    draw()
                  }}
                >
                  Put it back together
                </button>
              )}
            </div>
            {names.map((name) => (
              <a
                key={name}
                data-still
                data-moves
                ref={(element) => void (element ? tags.current.set(name, element) : tags.current.delete(name))}
                href={pathTo(`components/${name}`)}
                className={cn("group/tag invisible absolute top-0 left-0 text-[0.8125rem] font-medium whitespace-nowrap", focus)}
              >
                <span aria-hidden className="absolute bottom-0 left-0 h-7 border-l border-foreground/50" />
                <span className="absolute bottom-7 left-0 -translate-x-2 rounded-lg border bg-background px-2.5 py-1 shadow-xs transition-colors group-hover/tag:bg-foreground group-hover/tag:text-background">
                  {byName.get(name)?.title}
                </span>
              </a>
            ))}
          </>
        )}

        {hasWall && (
          <div ref={(element) => void (captions.current[1] = element)} inert={phase !== "wall"} className={cn("pointer-events-none absolute inset-0", scene === "scroll" && "invisible")}>
            <div className={cn("absolute inset-x-6 top-5 flex items-center gap-6 transition-opacity duration-300", openName && "invisible opacity-0")}>
              <h2 className="text-3xl/9 font-semibold tracking-[-0.03em] lg:text-[2.75rem]/12">There are {ordered.length}.</h2>
              <p className="max-w-90 text-[0.9375rem]/5.5 text-muted-foreground">All on one wall. Click one to fly in, and it starts to work. Drag to move, pinch to zoom.</p>
              <label data-still className="pointer-events-auto ml-auto flex h-10 w-56 items-center gap-2 rounded-xl border bg-background px-3 shadow-xs focus-within:outline-2 focus-within:outline-ring">
                <Search aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    const first = found && ordered.find(({ name }) => found.has(name))
                    if (event.key === "Enter" && first) open(first.name)
                  }}
                  placeholder="Find a component"
                  aria-label="Find a component"
                  className="min-w-0 flex-1 bg-transparent text-sm outline-none [&::-webkit-search-cancel-button]:hidden"
                />
                {found && <span className="text-xs text-muted-foreground">{found.size}</span>}
              </label>
            </div>
            <div
              data-still
              role="group"
              aria-label="Show a group"
              className={cn("pointer-events-auto absolute bottom-5 left-1/2 flex w-max max-w-[calc(100%-2rem)] -translate-x-1/2 gap-0.5 overflow-x-auto rounded-2xl border bg-background p-1 shadow-lift transition-opacity duration-300 [scrollbar-width:none]", openName && "invisible opacity-0")}
            >
              {[{ id: null, label: "All" }, ...groups].map(({ id, label }) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={group === id}
                  onClick={() => showGroup(id)}
                  className={cn("h-9 shrink-0 rounded-xl px-3 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring", group === id && "bg-foreground text-background hover:text-background")}
                >
                  {label}
                </button>
              ))}
            </div>
            {item && (
              <section
                id="wall-panel"
                tabIndex={-1}
                data-still
                aria-label={item.title}
                className="site-panel pointer-events-auto absolute top-1/2 right-6 flex max-h-[calc(100%-3rem)] -translate-y-1/2 flex-col overflow-y-auto rounded-3xl border bg-background p-6 shadow-lift outline-none"
                style={{ width: panelWidth }}
              >
                <div className="flex items-center gap-1 text-[0.8125rem] text-muted-foreground">
                  <span className="mr-auto tabular-nums">
                    {index + 1} of {ordered.length}
                  </span>
                  <button type="button" aria-label="Previous component" onClick={() => turnTo(-1)} className={iconButton}>
                    <ArrowLeft aria-hidden />
                  </button>
                  <button type="button" aria-label="Next component" onClick={() => turnTo(1)} className={iconButton}>
                    <ArrowRight aria-hidden />
                  </button>
                  <button type="button" aria-label="Back to the wall" onClick={close} className={iconButton}>
                    <X aria-hidden />
                  </button>
                </div>
                <h3 className="mt-4 text-3xl/9 font-semibold tracking-tight text-balance">{item.title}</h3>
                <p className="mt-2.5 mb-6 text-[0.9375rem]/6 text-muted-foreground">{item.description}</p>
                <Command add={item.name} />
                <a href={pathTo(`components/${item.name}`)} className={cn("mt-4 flex h-10 items-center justify-center rounded-xl bg-primary text-sm font-medium text-primary-foreground hover:opacity-90", focus)}>
                  Props and code
                </a>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
