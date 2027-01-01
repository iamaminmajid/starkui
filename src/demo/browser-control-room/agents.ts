// Small agents made of rules. They have no script to play back: they look at the page, do the next thing
// that is still open, and look again. So whatever you do while you are in control really changes what they do next.
import { createControl, NotInControl, type Control } from "@/registry/default/lib/browser-control-room/control"
import type { Brief, RoomAsk, RoomBrowser, RoomClaim } from "@/registry/default/lib/browser-control-room/room"
import * as sites from "./sites"

type Ask = Omit<RoomAsk, "since">

/** What an agent can do. Everything that touches the page goes through the control. */
type Hands = {
  doc: Document
  say: (doing: string) => void
  wait: (ms: number) => Promise<void>
  click: (element: Element | null, doing: string) => Promise<void>
  type: (element: Element | null, text: string) => Promise<void>
  /** Waits for an answer. "late" if the time ran out. Being taken over ends the wait. */
  ask: (ask: Ask) => Promise<string>
  claim: (claim: RoomClaim) => void
  /** What the person wrote or did last, if they gave it back. */
  brief: Brief | null
}
/** Returns when the work is done. After every takeover it starts again from what is on the page. */
type Job = (hands: Hands) => Promise<void>
type Plan = { id: string; agent: string; job: string; site: sites.Site; work: Job; startAfter?: number; losesPicture?: { after: number; for: number } }

const find = (doc: Document, selector: string) => doc.querySelector<HTMLElement>(selector)
const minutes = (count: number) => Date.now() + count * 60_000

/** Presses every button that is still open, however many are left when it looks. */
const eachRow =
  (doing: string, pause: number, turnPage = false): Job =>
  async ({ doc, click, wait }) => {
    for (;;) {
      const row = find(doc, "[data-row]:not(:disabled)")
      if (row) await click(row, `${doing} ${(row.getAttribute("aria-label") ?? row.textContent ?? "").replace(/^(Renew|Download|Pause|Save|Compare|Add) /, "")}`)
      else if (turnPage) await click(find(doc, "#next"), "Opening the next page")
      else return
      await wait(pause)
    }
  }

const fill = async ({ doc, type, wait }: Hands, values: Record<string, string>) => {
  for (const [id, value] of Object.entries(values)) {
    const field = find(doc, `#${id}`) as HTMLInputElement | null
    if (!field || field.value) continue
    await type(field, value)
    await wait(500)
  }
}

export const plans: Plan[] = [
  { id: "water", agent: "Juno", job: "Download water bills", site: sites.water, work: eachRow("Saving", 900, true) },
  {
    id: "permits",
    agent: "Ada",
    job: "Renew parking permits",
    site: sites.permits,
    async work(hands) {
      const { doc, ask, claim, say, wait } = hands
      let tries = 0
      while (find(doc, "#code")) {
        const again = hands.brief !== null || tries > 0
        const code = sites.codeFor(doc)
        const answer = await ask({
          title: `${again ? "Still locked. The code" : "Type the code"} from your phone: ${code.slice(0, 3)} ${code.slice(3)}`,
          why: "The city sends it to a person, not to me. The phone is made up, so the code is in the line above.",
          until: minutes(5),
        })
        if (answer === "late") tries += 1
      }
      say("Signed in, reading the list")
      await wait(1200)
      await eachRow("Renewing", 700)(hands)
      const renewed = [...doc.querySelectorAll(".status")].filter((status) => status.textContent?.startsWith("Renewed")).length
      claim({ id: "renewed", text: `Renewed ${renewed} permits`, checkedBy: "Status on the page" })
      claim({ id: "mail", text: "Residents get a letter about it" })
    },
  },
  { id: "rates", agent: "Otis", job: "Raise weekend rates", site: sites.rates, async work(hands) {
      await eachRow("Changing", 1400)(hands)
      const changed = [...hands.doc.querySelectorAll(".day strong")].filter((price) => price.textContent === "€149").length
      hands.claim({ id: "rates", text: `${changed} nights now cost €149`, checkedBy: "Calendar on the page" })
    } },
  { id: "parts", agent: "Wren", job: "Compare bearing prices", site: sites.parts, async work(hands) {
      await eachRow("Comparing", 2600)(hands)
      hands.claim({ id: "prices", text: "Read 8 prices", checkedBy: "Prices on the page" })
      hands.claim({ id: "vat", text: "The prices are without tax" })
    } },
  {
    id: "claim",
    agent: "Milo",
    job: "File a water damage claim",
    site: sites.claim,
    startAfter: 1500,
    async work(hands) {
      const { doc, ask, click, claim, wait } = hands
      if (!find(doc, "#number")) {
        await fill(hands, { policy: "OH-2219-07", date: "19 December 2026", room: "Kitchen", cost: "€1,840" })
        while (!find(doc, "#number") && !sites.isSigned(doc))
          await ask({ title: hands.brief ? "Still not signed" : "Sign with your own hand", why: hands.brief ? "The field is still empty, or too short to count as a signature." : "The insurer wants a drawn signature. I filled in the rest." })
        if (!find(doc, "#number")) await click(find(doc, "#send"), "Sending the claim")
        await wait(900)
      }
      claim({ id: "sent", text: `Claim sent, number ${find(doc, "#number")?.textContent ?? "unknown"}`, checkedBy: find(doc, "#number") ? "Confirmation page" : undefined })
    },
  },
  { id: "phone", agent: "Iris", job: "Pause unused phone lines", site: sites.phone, work: eachRow("Pausing", 2100, true) },
  { id: "registry", agent: "Hugo", job: "Look up 8 companies", site: sites.registry, async work(hands) {
      const { doc, type, click, wait, claim } = hands
      for (;;) {
        const seen = new Set([...doc.querySelectorAll<HTMLElement>("#found [data-name]")].map((row) => row.dataset.name))
        const name = sites.companyNames.find((company) => !seen.has(company))
        if (!name) break
        const field = find(doc, "#name") as HTMLInputElement
        if (field.value !== name) await type(field, name)
        await click(find(doc, "#search"), `Searching ${name}`)
        await wait(2200)
      }
      claim({ id: "found", text: "Found 8 companies, 2 of them closed", checkedBy: "Registry page" })
    } },
  { id: "harbour", agent: "Nell", job: "Track 8 containers", site: sites.harbour, losesPicture: { after: 24_000, for: 40_000 }, async work(hands) {
      await eachRow("Checking", 3600)(hands)
      hands.claim({ id: "dates", text: "Wrote down 8 arrival dates", checkedBy: "Map" })
    } },
  { id: "tenders", agent: "Bram", job: "Collect open tenders", site: sites.tenders, work: eachRow("Saving", 2700, true) },
  {
    id: "slots",
    agent: "Cleo",
    job: "Book a pickup",
    site: sites.slots,
    startAfter: 26_000,
    async work({ doc, ask, click, claim, wait }) {
      if (!find(doc, "#booked")) {
        const answer = await ask({
          title: "€45 more, or a day late?",
          why: "You said Thursday at no extra cost. That is gone.",
          options: [{ id: "Thu 7 Jan, 06:30", label: "Thursday, + €45" }, { id: "Fri 8 Jan, 14:00", label: "Friday, free" }],
        })
        await click(find(doc, `[data-slot-time="${answer}"]`), "Choosing the time")
        await wait(500)
        await click(find(doc, "#book"), "Booking")
        await wait(700)
      }
      claim({ id: "booked", text: `Pickup booked for ${find(doc, "#booked")?.textContent ?? "an unknown time"}`, checkedBy: find(doc, "#booked") ? "Confirmation page" : undefined })
    },
  },
  { id: "groceries", agent: "Pia", job: "Send the weekly order", site: sites.groceries, async work(hands) {
      await eachRow("Adding", 5200)(hands)
      hands.claim({ id: "basket", text: `Put ${hands.doc.querySelectorAll(".item[data-done]").length} things in the basket`, checkedBy: "Basket on the page" })
      hands.claim({ id: "milk", text: "The 2-litre oat milk is fine instead of the 1-litre" })
    } },
  {
    id: "job-ad",
    agent: "Fern",
    job: "Post a job ad",
    site: sites.jobAd,
    async work(hands) {
      const { doc, click, claim, wait } = hands
      if (doc.body.dataset.sent !== "yes") {
        await fill(hands, { title: "Baker, early shift", city: "Halden", pay: "€19.50", start: "1 February 2027", email: "jobs@oldmillbakery.example" })
        await click(find(doc, "#send"), "Posting")
        await wait(900)
      }
      // The form is empty again and nothing says that it worked, so the agent doesn't say so either.
      claim({ id: "posted", text: "Posted the job. The page didn’t confirm it" })
    },
  },
]

const calm = () => typeof window !== "undefined" && (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false)

export type AgentRun = {
  browser: RoomBrowser
  control: Control
  /** Start working on a page. Returns a function that stops the agent. */
  start: (doc: Document) => () => void
  answer: (option: string) => void
  end: () => void
  check: (claim: string) => void
}

/** `pace` 1 is for watching. Tests use 0. */
export function createRun(plan: Plan, onChange: () => void, pace = 1): AgentRun {
  let stopped = false
  let answered: ((option: string) => void) | null = null
  let interrupt: ((error: Error) => void) | null = null
  let startedAt = Date.now()

  const set = (next: Partial<RoomBrowser>) => {
    if (stopped && next.status !== "stopped") return
    run.browser = { ...run.browser, ...next }
    onChange()
  }
  const control = createControl({
    onChange: () => {
      set({ holder: control.holder })
      if (control.holder.kind === "person") interrupt?.(new NotInControl("Taken over."))
    },
  })
  const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms * pace))
  const isAway = () => {
    const { after, for: length } = plan.losesPicture ?? { after: Infinity, for: 0 }
    const age = Date.now() - startedAt
    return age > after && age < after + length
  }

  const hands = (doc: Document, turn: number, brief: Brief | null): Hands => {
    const reach = async (element: Element) => {
      const { left, top, width, height } = element.getBoundingClientRect()
      set({ pointer: { x: left + Math.min(width / 2, 160), y: top + height / 2 } })
      await sleep(calm() ? 200 : 560)
    }
    const alive = async () => {
      // The demo's lost connection: the agent hangs too, so the picture behind the warning really is old.
      while (isAway() && !stopped) await sleep(400)
      if (stopped) throw new NotInControl("Ended.")
    }
    return {
      doc,
      brief,
      say: (doing) => set({ doing }),
      wait: async (ms) => {
        await sleep(ms)
        await alive()
      },
      async click(element, doing) {
        set({ doing })
        if (!element) return
        await alive()
        await control.act(turn, async () => {
          await reach(element)
          set({ pointer: { ...run.browser.pointer!, pressed: true } })
          await sleep(140)
          ;(element as HTMLElement).click()
          set({ pointer: { ...run.browser.pointer!, pressed: false } })
        })
      },
      async type(element, text) {
        const field = element as HTMLInputElement
        await alive()
        await control.act(turn, async () => {
          set({ doing: `Filling in ${field.labels?.[0]?.textContent?.toLowerCase() || "a field"}` })
          await reach(field)
          for (let end = 1; end <= text.length; end++) {
            field.value = text.slice(0, end)
            await sleep(28)
          }
        })
      },
      ask(ask) {
        return new Promise<string>((resolve, reject) => {
          const late = ask.until === undefined ? undefined : setTimeout(() => settle(() => resolve("late")), ask.until - Date.now())
          const settle = (then: () => void) => {
            clearTimeout(late)
            answered = interrupt = null
            then()
          }
          answered = (option) => settle(() => (set({ status: "working", ask: undefined, doing: "Going on with your answer" }), resolve(option)))
          interrupt = (error) => settle(() => reject(error))
          set({ status: "asking", ask: { ...ask, since: Date.now() }, doing: undefined })
        })
      },
      claim: (claim) => set({ claims: [...(run.browser.claims ?? []).filter((other) => other.id !== claim.id), claim] }),
    }
  }

  const live = async (doc: Document) => {
    let brief: Brief | null = null
    if (plan.startAfter) await sleep(plan.startAfter)
    while (!stopped) {
      const next = await control.whenAgentsTurn()
      if (stopped) return
      brief = next.brief ?? brief
      try {
        if (control.mustRead) {
          set({ status: "working", ask: undefined, doing: "Reading the page again" })
          await control.read(next.turn, () => sleep(1600))
        }
        set({ status: "working" })
        await plan.work(hands(doc, next.turn, brief))
        set({ status: "done", doing: undefined, pointer: undefined })
        return
      } catch (error) {
        if (!(error instanceof NotInControl)) throw error
      }
    }
  }

  const run: AgentRun = {
    control,
    browser: { id: plan.id, job: plan.job, agent: plan.agent, address: plan.site.address, width: 1280, height: 800, status: "working", holder: control.holder, doing: "Reading the page", seenAt: Date.now() },
    start(doc) {
      startedAt = Date.now()
      stopped = false
      set({ seenAt: Date.now() })
      plan.site.mount(doc)
      const pulse = setInterval(() => !isAway() && set({ seenAt: Date.now() }), 3000)
      void live(doc)
      return () => {
        stopped = true
        clearInterval(pulse)
      }
    },
    answer: (option) => answered?.(option),
    end() {
      stopped = true
      set({ status: "stopped", holder: { kind: "nobody" }, ask: undefined, pointer: undefined, doing: undefined })
    },
    check: (id) => set({ claims: run.browser.claims?.map((claim) => (claim.id === id ? { ...claim, checkedBy: "You" } : claim)) }),
  }
  return run
}

/** The agents run outside React. This is what the screen reads. */
export function createRoom(pace = 1) {
  const listeners = new Set<() => void>()
  let browsers: RoomBrowser[] = []
  const changed = () => {
    browsers = runs.map((run) => run.browser)
    listeners.forEach((listener) => listener())
  }
  const runs: AgentRun[] = plans.map((plan) => createRun(plan, () => changed(), pace))
  browsers = runs.map((run) => run.browser)
  return {
    run: (id: string) => runs.find((run) => run.browser.id === id),
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    browsers: () => browsers,
  }
}
