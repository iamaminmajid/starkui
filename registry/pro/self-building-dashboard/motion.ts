"use client"

import * as React from "react"

export const stillMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches
export const spring = "cubic-bezier(0.2, 0.9, 0.25, 1.08)"

/** Plays once when the element appears, and not again when it only moves to another spot in the page. */
export function useEnter<T extends Element>(keyframes: Keyframe[], options: KeyframeAnimationOptions) {
  const ref = React.useRef<T>(null)
  React.useLayoutEffect(() => {
    const element = ref.current
    if (!element || typeof element.animate !== "function" || stillMotion()) return
    const animation = element.animate(keyframes, { fill: "backwards", ...options })
    return () => animation.cancel()
    // Only on mount.
  }, [])
  return ref
}

/** Keeps what just went away for a moment, so it can be seen leaving. */
export function useLeaving<T extends { id: string }>(items: T[], ms = 420): T[] {
  const before = React.useRef<T[]>(items)
  const [leaving, setLeaving] = React.useState<T[]>([])
  const timers = React.useRef(new Set<ReturnType<typeof setTimeout>>())
  React.useLayoutEffect(() => {
    const gone = before.current.filter((old) => !items.some((item) => item.id === old.id))
    before.current = items
    if (gone.length === 0 || stillMotion()) return
    setLeaving((all) => [...all.filter((old) => !gone.some((item) => item.id === old.id)), ...gone])
    const timer = setTimeout(() => {
      timers.current.delete(timer)
      setLeaving((all) => all.filter((old) => !gone.includes(old)))
    }, ms)
    timers.current.add(timer)
  }, [items, ms])
  React.useEffect(() => {
    const all = timers.current
    return () => all.forEach(clearTimeout)
  }, [])
  return leaving.filter((old) => !items.some((item) => item.id === old.id))
}
