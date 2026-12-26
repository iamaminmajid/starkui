import { useEffect, useState } from "react"

import { ApprovalBar, type ApprovalStatus } from "@/registry/default/components/approval-bar"
import { PhotoCheck } from "@/registry/default/components/photo-check"
import { checkedMarks, openItems, type PhotoArea, type PhotoMark, type PhotoReview, type UnclearArea } from "@/registry/default/lib/photo-check"
import { DeliveryPhoto, on, photoSize } from "@/demo/delivery-photo"

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** The parts the agent zoomed in on, in this order. It never got to the bottom right corner. */
const looked: PhotoArea[] = [on(0, 0, 440, 450), on(440, 0, 440, 450), on(880, 0, 320, 690), on(440, 450, 440, 450), on(0, 450, 440, 450)]

const unclear: (UnclearArea & { after: number })[] = [
  { id: "forklift", after: 3, area: on(900, 210, 290, 440), reason: "blurred", detail: "Something moved here while the photo was taken." },
  { id: "shelf", after: 5, area: on(0, 280, 236, 610), reason: "dark", detail: "The floor under the shelf is almost black in this photo." },
]

const marks: (PhotoMark & { after: number })[] = [
  { id: "corner", after: 1, label: "Crushed corner", area: on(328, 330, 112, 122), detail: "The top left corner of the upper box is pushed in." },
  {
    id: "tape",
    after: 2,
    label: "Torn tape",
    area: on(704, 392, 56, 58),
    detail: "A bright, ragged edge at the end of the tape.",
    doubt: "It could also be light on the tape.",
  },
  { id: "hole", after: 4, label: "Scratch", area: on(642, 582, 148, 114), detail: "An uneven line across the front of the lower right box." },
  { id: "wet", after: 5, label: "Wet cardboard", area: on(334, 640, 204, 106), detail: "Darker cardboard that starts at the bottom edge." },
]

export const photoRun = { id: "photo", title: "Report a damaged delivery", detail: "Warehouse, 6 min ago" }

type PhotoDemoProps = {
  instant: boolean
  review: PhotoReview
  onReviewChange: (review: PhotoReview) => void
  outcome?: "done" | "rejected"
  onOutcome: (outcome: "done" | "rejected") => void
}

/** A photo of a delivery. The claim can only be sent once a person has gone over the marks and the parts the agent could not see. */
export function PhotoDemo({ instant, review, onReviewChange, outcome, onOutcome }: PhotoDemoProps) {
  const [tiles, setTiles] = useState(instant ? looked.length : 0)
  const [looking, setLooking] = useState(!instant)
  const [status, setStatus] = useState<ApprovalStatus>(outcome ?? "waiting")

  useEffect(() => {
    if (!looking) return
    const timer = setTimeout(() => (tiles < looked.length ? setTiles(tiles + 1) : setLooking(false)), tiles === 0 ? 500 : 1100)
    return () => clearTimeout(timer)
  }, [looking, tiles])

  const left = openItems({ marks, looked, unclear }, review).length
  const damage = checkedMarks(marks, review)

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-auto px-4 py-7 max-md:px-2 md:px-6">
        <PhotoCheck
          title="Delivery 4417, dock 2"
          {...photoSize}
          marks={marks.filter((mark) => mark.after <= tiles)}
          looked={looked.slice(0, tiles)}
          unclear={unclear.filter((item) => item.after <= tiles)}
          review={review}
          onReviewChange={onReviewChange}
          looking={looking}
          locked={status !== "waiting"}
          suggestions={["Hole", "Crushed corner", "Wet cardboard", "Open box", "Loose strap"]}
          className="mx-auto max-w-190"
        >
          <DeliveryPhoto />
        </PhotoCheck>
      </div>
      {!looking && (
        <div className="border-t px-2.5 py-3 max-md:sticky max-md:bottom-0 max-md:bg-background md:px-5">
          <ApprovalBar
            title={damage.length > 0 || left > 0 ? "Send the damage report" : "Accept the delivery"}
            description={
              left > 0
                ? `Check ${left} ${left === 1 ? "part" : "parts"} of the photo first.`
                : damage.length > 0
                  ? `To the carrier, with ${damage.map((mark) => mark.label.toLowerCase()).join(", ")}.`
                  : "No damage was marked."
            }
            disabled={left > 0}
            approveLabel={damage.length > 0 || left > 0 ? "Send" : "Accept"}
            onApprove={() => wait(1200)}
            defaultStatus={outcome}
            shortcut
            onStatusChange={(next) => {
              setStatus(next)
              if (next === "done") onOutcome("done")
            }}
            onReject={() => onOutcome("rejected")}
            className="mx-auto max-w-161"
          />
        </div>
      )}
    </main>
  )
}
