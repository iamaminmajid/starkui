// One browser, one pair of hands. Put this between your agent and the browser it drives, on your server:
// every action of the agent goes through act(), so it can't click while a person is in control.
import type { Brief, Holder } from "@/registry/default/lib/browser-control-room/room"

type Person = { id: string; name: string }

/** The agent acted while it was not in control. Stop, and wait for whenAgentsTurn(). */
export class NotInControl extends Error {
  name = "NotInControl"
}

/** Someone else was faster. The message can be shown as it is. */
export class AlreadyTaken extends Error {
  name = "AlreadyTaken"
}

export type Control = ReturnType<typeof createControl>

export function createControl({ settle = 3000, onChange }: { /** How long a takeover waits for the agent's last action, in milliseconds. */ settle?: number; onChange?: () => void } = {}) {
  let holder: Holder = { kind: "agent" }
  let turn = 1
  // After a takeover, whatever the agent remembers of the page may be wrong.
  let mustRead = false
  let brief: Brief | null = null
  const running = new Set<Promise<unknown>>()
  let waiting: (() => void)[] = []

  const mine = (own: number) => holder.kind === "agent" && own === turn
  const refuse = (own: number) => {
    if (!mine(own)) throw new NotInControl(holder.kind === "person" ? `${holder.name} is in control.` : "This turn is over.")
  }

  return {
    get holder() {
      return holder
    },
    get turn() {
      return turn
    },
    get mustRead() {
      return mustRead
    },

    /**
     * Gives control to a person. From this moment on, the agent's actions are refused.
     * An action that already started may still land, so this waits for it. `settled` is false if it took too long.
     */
    async take(person: Person): Promise<{ settled: boolean }> {
      if (holder.kind === "person" && holder.id !== person.id) throw new AlreadyTaken(`${holder.name} already has this one.`)
      if (holder.kind !== "person") {
        holder = { kind: "person", ...person, since: Date.now() }
        turn += 1
        onChange?.()
      }
      if (running.size === 0) return { settled: true }
      let timer: ReturnType<typeof setTimeout> | undefined
      const late = new Promise<false>((resolve) => (timer = setTimeout(() => resolve(false), settle)))
      const settled = await Promise.race([Promise.allSettled(running).then(() => true as const), late])
      clearTimeout(timer)
      return { settled }
    },

    /** Gives control back. The agent has to read the page before it may act again. */
    handBack(personId: string, note: Brief) {
      if (holder.kind !== "person" || holder.id !== personId) throw new NotInControl("Only the person in control can hand it back.")
      holder = { kind: "agent" }
      turn += 1
      mustRead = true
      brief = note
      onChange?.()
      waiting.forEach((go) => go())
      waiting = []
    },

    /** Resolves once the agent may go on, with what the person did in between. */
    async whenAgentsTurn(): Promise<{ turn: number; brief: Brief | null }> {
      while (holder.kind !== "agent") await new Promise<void>((resolve) => waiting.push(resolve))
      const given = brief
      brief = null
      return { turn, brief: given }
    },

    /** For looking only. It is what allows the agent to act again. */
    async read<T>(own: number, look: () => T | Promise<T>): Promise<T> {
      refuse(own)
      const seen = await look()
      // Someone may have taken over in the middle of it, and then it saw an old page.
      refuse(own)
      mustRead = false
      return seen
    },

    /** Runs one action of the agent, or throws NotInControl. Keep actions short: one click, one field. */
    async act<T>(own: number, action: () => T | Promise<T>): Promise<T> {
      refuse(own)
      if (mustRead) throw new NotInControl("Read the page first. A person changed it.")
      const run = Promise.resolve().then(action)
      running.add(run)
      try {
        return await run
      } finally {
        running.delete(run)
      }
    },
  }
}
