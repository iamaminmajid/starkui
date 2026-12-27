import { useEffect, useRef, useState } from "react"
import { RotateCcw, WifiOff } from "lucide-react"

import { AttachButton, AttachmentRow, FileAttachments } from "@/registry/default/components/file-attachments"
import {
  newAttachment,
  orderAttachments,
  summarizeAttachments,
  type Attachment,
  type FileGap,
  type FilePart,
  type FileReading,
  type FileRules,
  type FileUnit,
} from "@/registry/default/lib/file-attachments"
import { cn } from "@/lib/utils"

const rules: FileRules = {
  types: { PDF: ".pdf", Word: ".docx", CSV: ".csv", text: ".txt,.md", pictures: "image/*" },
  maxSize: 25_000_000,
  maxFiles: 8,
}

const ink = "#26262a"
const pale = "#c9c9ce"

/** Lines of a page, as gray bars. */
const words = (y: number, count: number, step = 13) =>
  Array.from({ length: count }, (_, index) => <path key={index} d={`M22 ${y + index * step}h${[114, 108, 117, 96, 111, 64][index % 6]}`} stroke={pale} strokeWidth="3.5" />)

const paper = { viewBox: "0 0 160 210", fontFamily: "Helvetica, Arial, sans-serif", fill: ink }

const lease = (
  <svg {...paper} role="img" aria-label="First page of the lease">
    <rect width="160" height="210" fill="#fff" />
    <text x="22" y="38" fontSize="13" fontWeight="700">Lease agreement</text>
    <text x="22" y="52" fontSize="7.5" fill="#6b6b72">Warehouse, Speicherweg 9, Bremen</text>
    {words(74, 9)}
  </svg>
)

const inspection = (
  <svg {...paper} role="img" aria-label="First page of the inspection report">
    <rect width="160" height="210" fill="#fff" />
    <text x="22" y="38" fontSize="12" fontWeight="700">Inspection</text>
    <text x="22" y="51" fontSize="7.5" fill="#6b6b72">Roof and gates, 4 November</text>
    {words(70, 4)}
    <g fill="none" stroke="#7a7a83" strokeWidth="1.5">
      <path d="M24 186V148l34-18 34 18v38ZM48 186v-24h20v24M104 186v-30h32v30M104 164h32M104 172h32M104 180h32" />
    </g>
  </svg>
)

const gate = (
  <svg viewBox="0 0 160 120" role="img" aria-label="Photo of gate 3 with a dent at the bottom">
    <rect width="160" height="120" fill="#b9bdc2" />
    <rect y="96" width="160" height="24" fill="#77797d" />
    <rect x="34" y="22" width="92" height="74" fill="#e4e6e8" stroke="#8c9096" strokeWidth="3" />
    <path d="M34 36h92M34 50h92M34 64h92M34 78h92" stroke="#b1b5ba" strokeWidth="2" />
    <path d="m84 96 7-15 11 5 9-9 6 19Z" fill="#8c9096" />
    <text x="80" y="16" textAnchor="middle" fontSize="11" fontWeight="700" fontFamily="Helvetica, Arial, sans-serif" fill="#3b3d41">3</text>
  </svg>
)

const table = (
  <svg {...paper} viewBox="0 0 160 120" role="img" aria-label="First rows of the stock list">
    <rect width="160" height="120" fill="#fff" />
    <rect width="160" height="20" fill="#eeeef0" />
    <path d="M0 20h160M0 40h160M0 60h160M0 80h160M0 100h160M40 0v120M112 0v120" stroke="#dcdce0" />
    <g fontSize="7.5">
      {[["Item", "Name", "In stock"], ["L-204", "Lamp Fjord", "312"], ["L-206", "Lamp Fjord, tall", "88"], ["B-010", "Beech lid, large", "1,140"], ["B-012", "Beech lid, small", "960"], ["J-001", "Glass jar, 1 l", "2,405"]].map((row, index) => (
        <g key={index} fontWeight={index === 0 ? 700 : 400}>
          <text x="6" y={13 + index * 20}>{row[0]}</text>
          <text x="46" y={13 + index * 20}>{row[1]}</text>
          <text x="154" y={13 + index * 20} textAnchor="end">{row[2]}</text>
        </g>
      ))}
    </g>
  </svg>
)

/** How a file will go. The demo plays this instead of a server. */
type Plan = {
  file: Attachment
  /** Milliseconds for the upload. */
  upload: number
  /** The server doesn't report progress for this one. */
  silent?: boolean
  /** Breaks off at this share, the first time. */
  breaksAt?: number
  /** Milliseconds until reading starts, and how long it takes. */
  wait: number
  reading: number
  read: "all" | FilePart[]
  total?: number
  unit?: FileUnit
  missing?: FileGap[]
}

const base = (id: string, name: string, size: number, preview?: React.ReactNode): Attachment => ({ id, name, size, preview, upload: { state: "waiting" } })

const plans: Plan[] = [
  {
    file: base("lease", "Lease Bremen signed.pdf", 18_400_000, lease),
    upload: 3600,
    wait: 700,
    reading: 4200,
    read: [{ from: 1, to: 40 }],
    total: 212,
    missing: [{ from: 41, to: 212, reason: "The model takes 40 pages of one file. Add the pages you need as a file of their own." }],
  },
  { file: base("stock", "Stock November.csv", 86_000, table), upload: 700, wait: 400, reading: 2300, read: "all", total: 1840, unit: "row" },
  {
    file: base("inspection", "Inspection report.pdf", 6_200_000, inspection),
    upload: 2600,
    wait: 900,
    reading: 3000,
    read: [{ from: 1, to: 5 }, { from: 8, to: 11 }, { from: 14, to: 14 }],
    total: 14,
    missing: [
      { from: 6, to: 7, reason: "Scanned pages with no text in them." },
      { from: 12, to: 13, reason: "Handwritten notes that could not be made out." },
    ],
  },
  { file: base("terms", "Supplier terms.docx", 1_900_000), upload: 3000, breaksAt: 0.62, wait: 600, reading: 1800, read: "all", total: 9 },
  { file: base("gate", "Gate 3.jpg", 3_100_000, gate), upload: 2400, silent: true, wait: 500, reading: 1500, read: "all" },
]

const finished = (plan: Plan): FileReading => ({ state: "done", read: plan.read, total: plan.total, unit: plan.unit, missing: plan.missing })

/** What a server would report after `time` milliseconds. */
function progress(plan: Plan, time: number, broken: boolean): Pick<Attachment, "upload" | "reading"> {
  const size = plan.file.size!
  const share = time / plan.upload
  if (broken && plan.breaksAt && share >= plan.breaksAt) {
    return { upload: { state: "failed", reason: "The connection dropped at 62%. The AI doesn’t have this file." } }
  }
  if (share < 1) return { upload: { state: "uploading", sent: plan.silent ? undefined : Math.round(size * share) } }
  const since = time - plan.upload - plan.wait
  if (since < 0) return { upload: { state: "done" }, reading: { state: "waiting" } }
  if (since >= plan.reading) return { upload: { state: "done" }, reading: finished(plan) }
  let left = plan.read === "all" ? (plan.total ?? 0) : plan.read.reduce((sum, { from, to }) => sum + to - from + 1, 0)
  left = Math.floor((left * since) / plan.reading)
  const read: FilePart[] = []
  for (const { from, to } of plan.read === "all" ? [{ from: 1, to: plan.total ?? 0 }] : plan.read) {
    if (left <= 0) break
    read.push({ from, to: Math.min(to, from + left - 1) })
    left -= to - from + 1
  }
  return { upload: { state: "done" }, reading: { state: "reading", read, total: plan.total, unit: plan.unit } }
}

type Clock = Record<string, { since: number; broken: boolean }>

/** Plays the uploads. Your own files stay in the browser, and the demo says so instead of pretending. */
function usePlayed(instant: boolean) {
  const clock = useRef<Clock>({})
  const [files, setFiles] = useState<Attachment[]>(() =>
    instant ? plans.map((plan) => ({ ...plan.file, ...progress(plan, Infinity, true) })) : []
  )
  const [round, setRound] = useState(0)

  useEffect(() => {
    if (instant) return
    clock.current = {}
    setFiles([])
    const timers = plans.map((plan, index) =>
      setTimeout(() => {
        clock.current[plan.file.id] = { since: performance.now(), broken: plan.breaksAt !== undefined }
        setFiles((all) => [...all, plan.file])
      }, 500 + index * 450)
    )
    return () => timers.forEach(clearTimeout)
  }, [round, instant])

  useEffect(() => {
    const timer = setInterval(() => {
      setFiles((all) => {
        let changed = false
        const next = all.map((file) => {
          const plan = plans.find((entry) => entry.file.id === file.id)
          const started = clock.current[file.id]
          if (!plan || !started) return file
          const time = performance.now() - started.since
          const now = progress(plan, time, started.broken)
          if (file.upload.state === now.upload.state && (now.upload.state === "failed" || file.reading?.state === "done")) return file
          changed = true
          return { ...file, reading: undefined, ...now }
        })
        return changed ? next : all
      })
    }, 120)
    return () => clearInterval(timer)
  }, [])

  return {
    files,
    setFiles,
    retry: (id: string) => {
      // A file of your own fails again right away, because nothing receives it.
      if (!plans.some((plan) => plan.file.id === id)) return
      clock.current[id] = { since: performance.now(), broken: false }
      setFiles((all) => all.map((file) => (file.id === id ? { ...file, upload: { state: "waiting" }, reading: undefined } : file)))
    },
    replay: () => setRound((count) => count + 1),
  }
}

const notSent = "This demo has no server and no AI. Your file stayed in this browser."

const add = (file: File): Attachment => ({ ...newAttachment(file), upload: { state: "failed", reason: notSent } })

const change = (set: (change: (all: Attachment[]) => Attachment[]) => void) => ({
  onAdd: (added: File[]) => set((all) => [...all, ...added.map(add)]),
  onRemove: (id: string) => set((all) => all.filter((file) => file.id !== id)),
  onOrderChange: (ids: string[]) => set((all) => orderAttachments(all, ids)),
})

/** A question about a warehouse with five files, once in a prompt box and once in a large drop area. */
export function AttachmentsDemo({ instant = false, className }: { instant?: boolean; className?: string }) {
  const box = usePlayed(instant)
  const [question, setQuestion] = useState("When can we leave the warehouse, and who pays for gate 3?")
  const [sent, setSent] = useState(false)
  const large = usePlayed(true)
  const { busy, failed, incomplete } = summarizeAttachments(box.files)

  const state = sent
    ? "Sent with the files as they are."
    : busy > 0
      ? `Waiting for ${busy} ${busy === 1 ? "file" : "files"}`
      : [incomplete > 0 && `${incomplete} not fully read`, failed > 0 && `${failed} left out`].filter(Boolean).join(", ")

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
          {...change(box.setFiles)}
          onRetry={box.retry}
          rules={rules}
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
            <span className={cn("mr-auto min-w-0 truncate text-[0.8125rem]", !sent && busy === 0 ? "text-attention" : "text-muted-foreground")}>{state}</span>
            <button
              type="button"
              disabled={busy > 0 || sent || !question.trim()}
              onClick={() => setSent(true)}
              className="h-9 shrink-0 rounded-lg bg-primary px-3.5 text-[0.8125rem] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Send
            </button>
          </div>
        </FileAttachments>
      </section>

      <section aria-label="On its own" className="space-y-3">
        <h2 className="text-sm font-semibold">On its own</h2>
        <FileAttachments files={large.files} {...change(large.setFiles)} onRetry={large.retry} rules={rules} />
        <p className="flex items-start gap-2 text-[0.8125rem]/5 text-muted-foreground">
          <WifiOff aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75]" />
          The files above are drawn and their progress is played. Files you add yourself are checked against the rules, but they stay in this browser.
        </p>
      </section>
    </div>
  )
}
