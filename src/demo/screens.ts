import { lazy } from "react"

/** The large components. Each one fills the page and brings its own spacing. Their code only loads when they are opened. */
export const screens = {
  sheet: lazy(() => import("@/demo/living-sheet/demo")),
  dashboard: lazy(() => import("@/demo/self-building-dashboard/demo")),
  browsers: lazy(() => import("@/demo/browser-control-room/demo")),
  floor: lazy(() => import("@/demo/the-floor/demo")),
  options: lazy(() => import("@/demo/option-space/demo")),
  walkthrough: lazy(() => import("@/demo/change-walkthrough/demo")),
  redline: lazy(() => import("@/demo/redline-room/demo")),
  futures: lazy(() => import("@/demo/two-futures/demo")),
  flow: lazy(() => import("@/demo/flow-studio/demo")),
  crowd: lazy(() => import("@/demo/crowd-test/demo")),
}
