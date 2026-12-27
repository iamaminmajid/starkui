import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import { Docs } from "@/docs/app"
import { countVisits } from "@/site/analytics"
import "../index.css"

countVisits()
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Docs />
  </StrictMode>
)
