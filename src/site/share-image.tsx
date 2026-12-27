// Only for making public/share.png. Not part of the website.
import { createRoot } from "react-dom/client"

import { ordered } from "@/docs/catalog"
import { ManagerProvider } from "@/docs/command"
import { site } from "@/docs/site"
import { Logo } from "@/site/logo"
import { World } from "@/site/world"
import "../index.css"
import "./site.css"

createRoot(document.getElementById("root")!).render(
  <ManagerProvider>
    <div className="relative h-157.5 w-300 overflow-hidden">
      <div className="absolute inset-0 origin-bottom-right translate-x-26 translate-y-4 scale-92">
        <World scene="picture" size="wide" />
      </div>
      <div className="absolute top-13 left-14 flex origin-left scale-150 items-center gap-2.5 text-lg font-semibold">
        <Logo />
        {site.name}
      </div>
      <p className="absolute top-32 left-14 text-[4.25rem]/[0.95] font-semibold tracking-[-0.055em]">
        A whole <br /> AI product. <br /> In {ordered.length} free parts.
      </p>
    </div>
  </ManagerProvider>
)
