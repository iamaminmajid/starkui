import { Activity, Suspense, useEffect, useRef, useState, type ReactNode } from "react"

/**
 * Loads a live example shortly before it comes into view, and pauses it when it is far away again.
 * What a visitor did in it stays. Only a few of them run at the same time, however long the page gets.
 */
export function Stage({ children, minHeight }: { children: ReactNode; minHeight: number }) {
  const box = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [height, setHeight] = useState(minHeight)

  useEffect(() => {
    const element = box.current
    if (!element || typeof IntersectionObserver === "undefined") return
    const observer = new IntersectionObserver(
      ([entry]) => {
        const isNear = entry!.isIntersecting
        // Keeps the space while it is hidden, so the page doesn't jump.
        if (!isNear) setHeight((last) => Math.max(minHeight, element.firstElementChild?.clientHeight || last))
        if (isNear) setLoaded(true)
        setNear(isNear)
      },
      { rootMargin: "400px 0px" }
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [minHeight])

  return (
    <div ref={box} style={{ minHeight: near ? minHeight : height }}>
      {loaded && (
        <Activity mode={near ? "visible" : "hidden"}>
          <div>
            <Suspense fallback={<p className="p-2 text-sm text-muted-foreground">Loading</p>}>{children}</Suspense>
          </div>
        </Activity>
      )}
    </div>
  )
}
