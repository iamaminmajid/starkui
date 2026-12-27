import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import { App } from "@/demo/app"
import { countVisits } from "@/site/analytics"
import "./index.css"

countVisits()
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
