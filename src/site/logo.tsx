import { useEffect, useRef, useState, type CSSProperties } from "react"

import { cn } from "@/lib/utils"
import logo from "./logo.json"
import "./logo.css"

/** The shapes are in logo.json. `npm run logo` makes the icons and the README logo from them. */
export function Logo({ className, waiting }: { className?: string; waiting?: boolean }) {
  return (
    <svg aria-hidden viewBox={`0 0 ${logo.size} ${logo.size}`} fill="currentColor" data-waiting={waiting ? "" : undefined} className={cn("logo size-5 shrink-0", className)}>
      {logo.words.map((word, index) => (
        <rect key={index} {...word} rx={logo.round} style={{ "--word": index } as CSSProperties} />
      ))}
    </svg>
  )
}

/** Writes itself when it comes into view, for a logo further down a page. */
export function LogoInView({ className }: { className?: string }) {
  const place = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    if (!place.current || typeof IntersectionObserver === "undefined") return setSeen(true)
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && setSeen(true), { threshold: 0.9 })
    observer.observe(place.current)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={place} className="w-fit">
      <Logo className={className} waiting={!seen} />
    </div>
  )
}
