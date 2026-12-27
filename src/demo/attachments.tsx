import { useState } from "react"
import { RotateCcw, WifiOff } from "lucide-react"

import { AttachButton, AttachmentRow, FileAttachments } from "@/registry/default/components/file-attachments"
import { describeWaiting, summarizeAttachments } from "@/registry/default/lib/file-attachments"
import { demoRules, useSampleFiles } from "@/demo/play-files"
import { cn } from "@/lib/utils"

/** A question about a warehouse with five files, once in a prompt box and once in a large drop area. */
export function AttachmentsDemo({ instant = false, className }: { instant?: boolean; className?: string }) {
  const box = useSampleFiles(instant)
  const [question, setQuestion] = useState("When can we leave the warehouse, and who pays for gate 3?")
  const [sent, setSent] = useState(false)
  const large = useSampleFiles(true)
  const waiting = describeWaiting(box.files)
  const { failed, incomplete } = summarizeAttachments(box.files)

  const state = sent
    ? "Sent with the files as they are."
    : (waiting ??
      [incomplete > 0 && `${incomplete} not fully read`, failed > 0 && `${failed} left out`].filter(Boolean).join(", "))

  return (
    <div className={cn("space-y-10", className)}>
      <section aria-label="In a prompt box" className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="mr-auto text-sm font-semibold">In a prompt box</h2>
          <button
            type="button"
            onClick={() => {
              setSent(false)
              box.replay()
            }}
            className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <RotateCcw aria-hidden className="size-3.5" /> Add them again
          </button>
        </div>
        <FileAttachments
          files={box.files}
          {...box.handlers}
          rules={demoRules}
          locked={sent}
          className="rounded-2xl border bg-card p-3 shadow-lift"
        >
          <AttachmentRow />
          <textarea
            aria-label="Your question"
            rows={2}
            value={question}
            readOnly={sent}
            onChange={(event) => setQuestion(event.target.value)}
            className="mt-2.5 block w-full resize-none bg-transparent px-1.5 text-base/6 outline-none md:text-[0.9375rem]/6"
          />
          <div className="mt-1 flex items-center gap-2">
            <AttachButton />
            <span className={cn("mr-auto min-w-0 truncate text-[0.8125rem]", !sent && !waiting ? "text-attention" : "text-muted-foreground")}>{state}</span>
            <button
              type="button"
              disabled={waiting !== undefined || sent || !question.trim()}
              onClick={() => setSent(true)}
              className="h-9 min-w-19 shrink-0 rounded-lg bg-primary px-3.5 text-[0.8125rem] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Send
            </button>
          </div>
        </FileAttachments>
      </section>

      <section aria-label="On its own" className="space-y-3">
        <h2 className="text-sm font-semibold">On its own</h2>
        <FileAttachments files={large.files} {...large.handlers} rules={demoRules} />
        <p className="flex items-start gap-2 text-[0.8125rem]/5 text-muted-foreground">
          <WifiOff aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75]" />
          The files above are drawn and their progress is played. Files you add yourself are really checked against the rules, but they stay in this browser and nothing reads them.
        </p>
      </section>
    </div>
  )
}
