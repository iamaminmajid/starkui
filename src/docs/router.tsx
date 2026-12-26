import { useSyncExternalStore, type ComponentProps } from "react"

/** Everything lives under this address, next to the demo at "/". */
export const base = "/docs"

const readPath = () => location.pathname.replace(/^\/docs\/?/, "").replace(/\/(index\.html)?$/, "").replace(/^index\.html$/, "")

const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  addEventListener("popstate", listener)
  return () => {
    listeners.delete(listener)
    removeEventListener("popstate", listener)
  }
}

/** The page that is open, such as "components/approval-bar". Empty for the first page. */
export const usePath = () => useSyncExternalStore(subscribe, readPath, () => "")

/** With a slash at the end, because every page is a folder. Any host then finds it without a detour. */
export const pathTo = (path: string) => (path ? `${base}/${path}/` : `${base}/`)

export function go(path: string) {
  history.pushState(null, "", pathTo(path))
  listeners.forEach((listener) => listener())
}

/** A link to another page of the documentation. */
export function PageLink({ to, onClick, ...props }: Omit<ComponentProps<"a">, "href"> & { to: string }) {
  return (
    <a
      href={pathTo(to)}
      onClick={(event) => {
        onClick?.(event)
        // Leaves "open in a new tab" and similar to the browser.
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        go(to)
      }}
      {...props}
    />
  )
}
