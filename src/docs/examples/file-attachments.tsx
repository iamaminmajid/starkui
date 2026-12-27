// docs: answers | File attachments
import { useState } from "react"

import { AttachButton, AttachmentRow, FileAttachments } from "@/registry/default/components/file-attachments"
import { newAttachment, orderAttachments, summarizeAttachments, type Attachment } from "@/registry/default/lib/file-attachments"

/** Your server reports these. Here they are made up. */
const start: Attachment[] = [
  {
    id: "lease",
    name: "Lease Bremen.pdf",
    size: 18_400_000,
    upload: { state: "done" },
    reading: {
      state: "done",
      read: [{ from: 1, to: 40 }],
      total: 212,
      missing: [{ from: 41, to: 212, reason: "The model takes 40 pages of one file." }],
    },
  },
  { id: "stock", name: "Stock.csv", size: 86_000, upload: { state: "done" }, reading: { state: "done", read: "all", total: 1840, unit: "row" } },
  { id: "plan", name: "Floor plan.png", size: 2_400_000, upload: { state: "uploading", sent: 1_150_000 } },
]

export default function Example() {
  const [files, setFiles] = useState(start)
  const { busy } = summarizeAttachments(files)

  return (
    <FileAttachments
      files={files}
      // Start your upload here. This example has no server, so new files stay in the browser.
      onAdd={(added) => setFiles((all) => [...all, ...added.map(newAttachment)])}
      onRemove={(id) => setFiles((all) => all.filter((file) => file.id !== id))}
      onOrderChange={(ids) => setFiles((all) => orderAttachments(all, ids))}
      rules={{ types: { PDF: ".pdf", CSV: ".csv", pictures: "image/*" }, maxSize: 25_000_000, maxFiles: 10 }}
      className="w-full rounded-2xl border bg-card p-3 shadow-lift"
    >
      <AttachmentRow />
      <textarea aria-label="Message" rows={2} placeholder="Ask about these files" className="mt-2 block w-full resize-none bg-transparent px-1 text-base outline-none md:text-sm" />
      <div className="flex items-center justify-between">
        <AttachButton />
        <button type="button" disabled={busy > 0} className="h-9 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground disabled:opacity-40">
          Send
        </button>
      </div>
    </FileAttachments>
  )
}
