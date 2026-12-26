import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import { FrontPage } from "@/site/front-page"
import "../index.css"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <FrontPage />
  </StrictMode>
)
