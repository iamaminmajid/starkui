import { inject } from "@vercel/analytics"

/**
 * Counts page views with Vercel Web Analytics. For the website only: nothing in `registry` may use it.
 * Does nothing unless the page is open at its public address, so your own computer, tests and previews send nothing.
 * Vercel's script also counts the documentation pages that open without a reload.
 */
export function countVisits(host = location.hostname) {
  const address = document.querySelector<HTMLLinkElement>("link[rel=canonical]")?.href
  if (!address || host.replace(/^www\./, "") !== new URL(address).hostname) return
  // Vercel fills this in during its build, with the addresses for the script and the counts. Without it, the package uses its own.
  inject({ mode: "production" }, import.meta.env.VITE_VERCEL_OBSERVABILITY_CLIENT_CONFIG)
}
