import { useSyncExternalStore } from "react"

function useMedia(query: string) {
  return useSyncExternalStore(
    (changed) => {
      const list = window.matchMedia?.(query)
      list?.addEventListener?.("change", changed)
      return () => list?.removeEventListener?.("change", changed)
    },
    () => window.matchMedia?.(query).matches ?? false,
    () => false
  )
}

/** People who asked their computer for less motion. */
export const useCalm = () => useMedia("(prefers-reduced-motion: reduce)")
/** Phones and narrow windows get their own version of the page. */
export const useSmall = () => useMedia("(max-width: 899px)")
