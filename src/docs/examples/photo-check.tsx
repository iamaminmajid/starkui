// docs: approving | Photo check
import { useState } from "react"

import { PhotoCheck } from "@/registry/default/components/photo-check"
import { emptyReview, type PhotoMark, type UnclearArea } from "@/registry/default/lib/photo-check"

// Usually an <img>. This one is drawn, so the example needs no files.
const photo = (
  <svg viewBox="0 0 800 500" role="img" aria-label="A car door in a garage">
    <rect width="800" height="500" fill="#85898c" />
    <path d="M150 500V210q10-60 80-100l90-60h330l40 150v300z" fill="#4f6f86" />
    <path d="M250 200l90-110h270l24 110z" fill="#1f2a32" />
    <path d="M170 235h520M170 420h520" stroke="#3d586b" strokeWidth="5" />
    <rect x="570" y="265" width="76" height="16" rx="8" fill="#293d4b" />
    <ellipse cx="350" cy="335" rx="58" ry="38" fill="#3b5567" />
    <path d="M304 320q46-32 92 0" stroke="#7d9cb1" strokeWidth="5" fill="none" />
    <path d="M470 388l130-34M486 396l96-26" stroke="#d5dde2" strokeWidth="4" />
    <rect width="150" height="500" fill="#0c0d0e" />
    <path d="M40 330l50 26-18 40z" fill="#23282b" />
  </svg>
)

const marks: PhotoMark[] = [
  { id: "dent", label: "Dent", area: { x: 0.35, y: 0.58, width: 0.17, height: 0.18 }, detail: "About the size of a hand." },
  {
    id: "scratch",
    label: "Scratch",
    area: { x: 0.57, y: 0.69, width: 0.19, height: 0.12 },
    doubt: "It could also be a reflection.",
  },
]

const unclear: UnclearArea[] = [{ id: "left", area: { x: 0, y: 0, width: 0.18, height: 1 }, reason: "dark" }]

export default function Example() {
  const [review, setReview] = useState(emptyReview)

  return (
    <PhotoCheck
      title="Left front door"
      width={800}
      height={500}
      marks={marks}
      looked={[{ x: 0, y: 0, width: 0.86, height: 1 }]}
      unclear={unclear}
      suggestions={["Dent", "Scratch", "Rust"]}
      review={review}
      onReviewChange={setReview}
    >
      {photo}
    </PhotoCheck>
  )
}
