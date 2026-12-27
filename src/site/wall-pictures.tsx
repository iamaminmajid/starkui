// Only for scripts/wall-pictures.mjs. Not part of the website.
import { Suspense } from "react"
import { createRoot } from "react-dom/client"

import { examples } from "@/site/live-example"
import { tallest } from "@/site/wall-layout"
import "../index.css"

const query = new URLSearchParams(location.search)
document.documentElement.classList.toggle("dark", query.get("theme") === "dark")

createRoot(document.getElementById("root")!).render(
  (query.get("names") ?? "").split(",").map((name) => {
    const Example = examples[name]
    return (
      <div key={name} data-picture={name} className="mb-10 w-160 overflow-clip rounded-3xl border bg-background p-5" style={{ maxHeight: tallest }}>
        <Suspense>{Example && <Example />}</Suspense>
      </div>
    )
  })
)
