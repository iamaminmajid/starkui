import { useEffect, useRef, useState } from "react"

import {
  newAttachment,
  orderAttachments,
  type Attachment,
  type FileGap,
  type FilePart,
  type FileReading,
  type FileRules,
  type FileUnit,
} from "@/registry/default/lib/file-attachments"

export const demoRules: FileRules = {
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

export const plans: Plan[] = [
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

/** Your own files are played too, but nobody reads them, and the demo says so. */
const ownPlan = (file: Attachment): Plan => ({
  file,
  upload: 900 + Math.min(2400, (file.size ?? 0) / 4000),
  wait: 300,
  reading: 900,
  read: [],
  missing: [{ reason: "This demo has no server and no AI. Its progress is played, and your file stayed in this browser." }],
})

type Files = Attachment[]
type Clock = Map<string, { plan: Plan; since: number; broken: boolean }>

/** Plays the upload and the reading of files that live somewhere else, such as in a draft. */
export function usePlayedFiles(change: (next: (files: Files) => Files) => void) {
  const clock = useRef<Clock>(new Map())
  const latest = useRef(change)
  useEffect(() => {
    latest.current = change
  })

  useEffect(() => {
    const timer = setInterval(() => {
      const running = clock.current
      if (running.size === 0) return
      const time = performance.now()
      const states = new Map([...running].map(([id, { plan, since, broken }]) => [id, progress(plan, time - since, broken)]))
      latest.current((files) => files.map((file) => (states.has(file.id) ? { ...file, reading: undefined, ...states.get(file.id) } : file)))
      for (const [id, { upload, reading }] of states) if (upload.state === "failed" || reading?.state === "done") running.delete(id)
    }, 120)
    return () => clearInterval(timer)
  }, [])

  const start = (plan: Plan, broken = plan.breaksAt !== undefined) => clock.current.set(plan.file.id, { plan, since: performance.now(), broken })

  return {
    stopAll: () => clock.current.clear(),
    addPlan: (plan: Plan) => {
      change((files) => (files.some((file) => file.id === plan.file.id) ? files : [...files, plan.file]))
      start(plan)
    },
    handlers: {
      onAdd: (added: File[]) => {
        const fresh = added.map(newAttachment)
        change((files) => [...files, ...fresh])
        for (const file of fresh) start(ownPlan(file))
      },
      onRemove: (id: string) => {
        clock.current.delete(id)
        change((files) => files.filter((file) => file.id !== id))
      },
      onOrderChange: (ids: string[]) => change((files) => orderAttachments(files, ids)),
      onRetry: (id: string) => {
        const plan = plans.find((entry) => entry.file.id === id)
        if (!plan) return
        change((files) => files.map((file) => (file.id === id ? { ...file, upload: { state: "waiting" }, reading: undefined } : file)))
        start(plan, false)
      },
    },
  }
}

/** Five files that arrive one after the other, or that are all done. */
export function useSampleFiles(instant: boolean) {
  const [files, setFiles] = useState<Files>(() => (instant ? plans.map((plan) => ({ ...plan.file, ...progress(plan, Infinity, true) })) : []))
  const [round, setRound] = useState(0)
  const { addPlan, stopAll, handlers } = usePlayedFiles(setFiles)
  const add = useRef(addPlan)

  useEffect(() => {
    if (instant) return
    stopAll()
    setFiles([])
    const timers = plans.map((plan, index) => setTimeout(() => add.current(plan), 500 + index * 450))
    return () => timers.forEach(clearTimeout)
  }, [round, instant])

  return { files, handlers, replay: () => setRound((count) => count + 1) }
}
