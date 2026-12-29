import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import { ProPage } from "./page"
import "../index.css"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ProPage open={new URLSearchParams(location.search).get("open")} />
  </StrictMode>
)
