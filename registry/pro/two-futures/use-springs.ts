"use client"

import * as React from "react"

const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches

/** Moves named numbers to their targets like a plucked string. New names start where `from` says. */
export function useSprings(targets: Map<string, number>, from: (name: string) => number, stiff = false): (name: string) => number {
  const state = React.useRef(new Map<string, { at: number; speed: number }>())
  const goal = React.useRef(targets)
  const firm = React.useRef(stiff)
  const frame = React.useRef(0)
  const [, draw] = React.useReducer((n: number) => n + 1, 0)

  // With nothing to move from, such as on another screen size, everything starts in place.
  const fresh = ![...targets.keys()].some((name) => state.current.has(name))
  for (const [name, target] of targets) {
    if (!state.current.has(name)) state.current.set(name, { at: fresh || still() ? target : from(name), speed: 0 })
  }
  for (const name of state.current.keys()) if (!targets.has(name)) state.current.delete(name)

  const signature = [...targets].map(([name, value]) => `${name}:${value.toFixed(1)}`).join()
  React.useLayoutEffect(() => {
    goal.current = targets
    firm.current = stiff
  })

  React.useEffect(() => {
    let last = performance.now()
    const tick = (now: number) => {
      // A slow frame is split up, or the string would fly off.
      const steps = Math.min(8, Math.max(1, Math.round((now - last) / 8)))
      last = now
      let moving = false
      for (const [name, target] of goal.current) {
        const spring = state.current.get(name)
        if (!spring) continue
        if (still()) spring.at = target
        for (let n = 0; n < steps; n++) {
          spring.speed += ((target - spring.at) * (firm.current ? 900 : 210) - spring.speed * (firm.current ? 55 : 15)) * 0.008
          spring.at += spring.speed * 0.008
        }
        if (Math.abs(target - spring.at) < 0.1 && Math.abs(spring.speed) < 1) Object.assign(spring, { at: target, speed: 0 })
        else moving = true
      }
      draw()
      if (moving) frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame.current)
  }, [signature, stiff])

  return (name) => state.current.get(name)?.at ?? targets.get(name) ?? 0
}
