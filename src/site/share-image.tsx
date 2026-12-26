// Only for making public/share.png. Not part of the website.
import { createRoot } from "react-dom/client"

import { FleetDemo } from "@/demo/fleet"
import { site } from "@/docs/site"
import { Logo } from "@/site/logo"
import "../index.css"

createRoot(document.getElementById("root")!).render(
  <div className="relative h-157.5 w-300 overflow-hidden">
    <div className="absolute top-15 left-16 flex origin-left scale-150 items-center gap-2.5 text-lg font-semibold">
      <Logo />
      {site.name}
    </div>
    <div className="absolute bottom-15 left-16 w-130">
      <p className="text-[4rem]/[1.05] font-semibold tracking-[-0.03em]">
        Build AI products people can follow.
      </p>
      <p className="mt-6 text-2xl/8 text-muted-foreground">Free React components for agents, answers, approvals and history.</p>
    </div>
    <div className="absolute top-15 left-160 w-200">
      <FleetDemo />
    </div>
  </div>
)
