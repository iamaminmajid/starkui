import { RotateCcw } from "lucide-react"

import { Checkpoints } from "@/registry/default/components/checkpoints"
import { applyRewind, type Checkpoint, type CheckpointStep } from "@/registry/default/lib/checkpoints"

export const startCheckpoints: Checkpoint[] = [
  {
    id: "start",
    label: "Run started",
    time: "09:02",
    steps: [
      { id: "1", label: "Read the carrier notice", seconds: 6, status: "done" },
      { id: "2", label: "Matched open orders", detail: "221 in Hamburg", seconds: 38, status: "done" },
    ],
  },
  {
    id: "matched",
    label: "Orders matched",
    time: "09:04",
    steps: [
      {
        id: "3",
        label: "Changed the delivery dates",
        detail: "to 29 December",
        seconds: 21,
        status: "done",
        effects: [{ id: "dates", label: "New delivery date on 221 orders", undo: "yes", note: "The old dates are saved." }],
      },
      {
        id: "4",
        label: "Asked the carrier to hold the parcels",
        seconds: 12,
        status: "done",
        effects: [
          { id: "hold", label: "Hold on 221 parcels at the carrier", undo: "unknown", note: "The carrier doesn’t say if a hold can be lifted." },
        ],
      },
      { id: "5", label: "Wrote the email", seconds: 22, status: "done" },
    ],
  },
  {
    id: "approved",
    label: "You approved the email",
    time: "09:11",
    steps: [
      {
        id: "6",
        label: "Sent the email",
        detail: "212 people",
        seconds: 34,
        status: "done",
        effects: [{ id: "email", label: "Email to 212 customers", undo: "no", note: "They already have it. You can only send a correction." }],
      },
      {
        id: "7",
        label: "Paid back express shipping",
        detail: "3 orders",
        seconds: 9,
        status: "done",
        effects: [{ id: "refund", label: "€14.70 paid back on 3 orders", undo: "no", note: "The money is on its way to their cards." }],
      },
    ],
  },
  {
    id: "sent",
    label: "Emails sent",
    time: "09:13",
    steps: [
      {
        id: "8",
        label: "Closed the questions about delivery",
        detail: "9 people",
        seconds: 15,
        status: "done",
        effects: [{ id: "tickets", label: "9 support tickets closed", undo: "yes", note: "They get opened again." }],
      },
    ],
  },
]

/** What the agent does once it goes on from the earlier point. */
const again: CheckpointStep[] = [
  { id: "a1", label: "Read what could not be undone", seconds: 4, status: "done" },
  { id: "a2", label: "Read the new carrier notice", detail: "30 December", seconds: 6, status: "done" },
]

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// Goes up when the run is rewound or reset, so an older playback stops. The playback goes on while another screen is open.
let playback = 0

type CheckpointsDemoProps = {
  checkpoints: Checkpoint[]
  onCheckpointsChange: (checkpoints: Checkpoint[]) => void
  className?: string
}

export function CheckpointsDemo({ checkpoints, onCheckpointsChange, className }: CheckpointsDemoProps) {
  const working = checkpoints.at(-1)?.steps.at(-1)?.status === "running"

  const goOn = async (from: Checkpoint[]) => {
    const id = ++playback
    const show = (steps: CheckpointStep[]) =>
      onCheckpointsChange([...from.slice(0, -1), { ...from.at(-1)!, steps }])
    for (const [index, step] of again.entries()) {
      show([...again.slice(0, index), { ...step, status: "running" }])
      await wait(1100)
      if (playback !== id) return
      show(again.slice(0, index + 1))
    }
  }

  return (
    <div className={className}>
      <div className="mb-1.5 text-xs text-muted-foreground">Carrier, a minute ago</div>
      <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">
        Correction: Hamburg parcels arrive on 30 December, not on the 29th.
      </p>
      <Checkpoints
        checkpoints={checkpoints}
        working={working}
        onRewind={async (plan) => {
          playback++
          await wait(1400)
          // The support tickets never answer in this demo, so the screen has to say that it isn't sure.
          const undone = plan.undoes.map((effect) => effect.id).filter((id) => id !== "tickets")
          const next = applyRewind(checkpoints, plan.to.id, { undone, time: "09:20" })
          onCheckpointsChange(next)
          void goOn(next)
        }}
      />
      {checkpoints !== startCheckpoints && !working && (
        <button
          type="button"
          onClick={() => {
            playback++
            onCheckpointsChange(startCheckpoints)
          }}
          className="mt-6 flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <RotateCcw aria-hidden className="size-4 stroke-[1.75]" /> Reset the demo
        </button>
      )}
    </div>
  )
}
