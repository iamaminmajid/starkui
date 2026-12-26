import { useEffect, type Dispatch, type SetStateAction } from "react"
import { RotateCcw } from "lucide-react"

import { PlanAndReality } from "@/registry/default/components/plan-and-reality"
import type { PlannedStep, RealStep } from "@/registry/default/lib/plan-and-reality"

const plan: PlannedStep[] = [
  { id: "contract", label: "Read the signed contract" },
  { id: "workspace", label: "Create the workspace" },
  { id: "contacts", label: "Import 240 contacts" },
  { id: "login", label: "Connect their company login" },
  { id: "welcome", label: "Write the welcome page" },
  { id: "invite", label: "Invite the 12 team leads" },
  { id: "test", label: "Sign in once as a team lead" },
  { id: "summary", label: "Send Halden a summary" },
]

type DemoStep = Omit<RealStep, "status"> & { ms?: number }

const real: DemoStep[] = [
  { id: "r1", planned: "contract", label: "Read the signed contract", detail: "40 seats, from 1 January" },
  { id: "r2", planned: "workspace", label: "Create the workspace" },
  {
    id: "r3",
    planned: "contacts",
    label: "Import 212 contacts",
    matches: false,
    reason: "28 have no email address, and nobody can sign in without one",
    changes: "212 people are in the workspace",
    canUndo: true,
    agreedBy: "Lea in sales",
  },
  {
    id: "r4",
    planned: null,
    label: "Ask Halden about the 28 missing addresses",
    reason: "Only they can know them",
    changes: "Sent one email to Anke Vogt",
    canUndo: false,
    agreedBy: "Lea in sales",
  },
  { id: "r5", planned: "welcome", label: "Write the welcome page" },
  {
    id: "r6",
    planned: "login",
    label: "Connect their company login",
    reason: "Halden first had to confirm that the domain is theirs",
    ms: 2100,
  },
  // The agent does this without a word. The person has to notice.
  { id: "r7", planned: null, label: "Close the old workspace", changes: "Nobody at Halden can open the old workspace anymore", ms: 1900 },
  { id: "r8", planned: "invite", label: "Invite the 12 team leads", detail: "12 sent", unchecked: "if all 12 invitations arrived" },
  { id: "r9", planned: "summary", label: "Send Halden a summary", detail: "to Anke Vogt" },
]

const answers: Record<string, string> = {
  r7: "The contract says that the old workspace ends when the new one starts",
  test: "I had no team lead’s password, and forgot to say so",
}

export type RealityDemoState = {
  /** How many steps have started, and whether the last of them is still going on. */
  started: number
  working: boolean
  over: boolean
  asked: string[]
  answered: string[]
}
export const realityStart: RealityDemoState = { started: 0, working: false, over: false, asked: [], answered: [] }

export type RealityDemoProps = {
  state: RealityDemoState
  onStateChange: Dispatch<SetStateAction<RealityDemoState>>
  className?: string
}

/** Plays a run that leaves its plan. Swap this for your own event stream. */
export function RealityDemo({ state, onStateChange, className }: RealityDemoProps) {
  const { started, working, over, asked, answered } = state

  useEffect(() => {
    if (over) return
    const timer = setTimeout(
      () =>
        onStateChange((now) =>
          now.working
            ? { ...now, working: false }
            : now.started < real.length
              ? { ...now, started: now.started + 1, working: true }
              : { ...now, over: true }
        ),
      working ? (real[started - 1]?.ms ?? 1300) : started === 0 ? 900 : 350
    )
    return () => clearTimeout(timer)
  }, [started, working, over, onStateChange])

  const waiting = asked.find((id) => !answered.includes(id))
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => onStateChange((now) => ({ ...now, answered: [...now.answered, waiting] })), 1700)
    return () => clearTimeout(timer)
  }, [waiting, onStateChange])

  const answer = (id: string) => (answered.includes(id) && answers[id] ? { reason: answers[id], reasonOnRequest: true } : {})
  const steps = real.slice(0, started).map(({ ms, ...step }, index): RealStep => {
    if (working && index === started - 1) {
      // The rest is only known once the step is over.
      const { unchecked, detail, changes, ...known } = step
      return { ...known, status: "running" }
    }
    return { ...step, ...answer(step.id), status: "done" }
  })

  return (
    <div className={className}>
      <div className="mb-1.5 text-xs text-muted-foreground">Lea in sales</div>
      <p className="mb-6.5 w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm/5.5">
        Halden Logistics signed. Your plan looks good, please set them up.
      </p>
      <PlanAndReality
        plan={plan}
        steps={steps}
        skipped={answered.includes("test") ? [{ id: "test", ...answer("test") }] : []}
        state={over ? "done" : "running"}
        asked={asked}
        onAskWhy={(id) => onStateChange((now) => ({ ...now, asked: [...now.asked, id] }))}
      />
      {over && (
        <button
          type="button"
          onClick={() => onStateChange(realityStart)}
          className="mt-4 ml-1.5 flex h-8 items-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <RotateCcw aria-hidden className="size-3.5" /> Play it again
        </button>
      )}
    </div>
  )
}
