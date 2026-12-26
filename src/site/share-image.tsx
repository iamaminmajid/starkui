// Only for making public/share.png. Not part of the website.
import { createRoot } from "react-dom/client"

import { ApprovalBar } from "@/registry/default/components/approval-bar"
import { site } from "@/docs/site"
import { Logo } from "@/site/logo"
import "../index.css"

createRoot(document.getElementById("root")!).render(
  <div className="flex h-157.5 w-300 flex-col justify-between overflow-hidden px-18 py-15">
    <div className="flex origin-left scale-150 items-center gap-2.5 text-lg font-semibold">
      <Logo />
      {site.name}
    </div>
    <p className="text-[4.25rem]/[1.06] font-semibold tracking-[-0.03em]">
      The AI did the work.
      <br />
      Someone still has to check it.
    </p>
    <div className="w-2/3 origin-bottom-left scale-150">
      <ApprovalBar title="Refund €84.00" description="To the original card. Can’t be undone." warning="I could not check if a new lid is already on its way." approveLabel="Refund" onApprove={() => {}} onReject={() => {}} />
    </div>
  </div>
)
