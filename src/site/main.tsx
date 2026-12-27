import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import { FrontPage } from "@/site/front-page"
import { countVisits } from "@/site/analytics"
import "../index.css"

countVisits()
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <FrontPage />
  </StrictMode>
)
