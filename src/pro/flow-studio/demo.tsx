import { useState } from "react"
import { Banknote, BookOpenText, Mail, PackageCheck, RotateCcw, Split, Truck, UserRound, Users } from "lucide-react"

import { addStep, connect, pastAnswers, setSetting, traceWork, renameStep, type Flow, type PastWork, type StepKind, type StepResult } from "@/registry/pro/flow-studio/flow"
import { FlowStudio, type Measure } from "@/registry/pro/flow-studio/flow-studio"

export const title = "Flow Studio"
export const summary = "A workflow editor that sends yesterday’s real work through every edit, and shows what would end differently before you publish."
export const useWhen = "your customers build their own automations and want to test an edit on yesterday’s requests before publishing."

const euros = (value: number) => new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" }).format(value)
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const words = (text: unknown) => String(text).toLowerCase().split(",").map((word) => word.trim()).filter(Boolean)

/** Plays the part of an AI model. In a real app, this is a call to your server. */
function sort(message: string, broken: unknown): StepResult {
  const text = message.toLowerCase()
  const hit = words(broken).find((word) => text.includes(word))
  const regret = ["changed my mind", "too big", "too small", "don’t need", "another colour", "didn’t like", "ordered twice", "gift"].find((word) => text.includes(word))
  const way = hit ? "broken" : regret ? "mind" : "other"
  return { way, note: hit ? `Says “${hit}”` : regret ? `Says “${regret}”` : "Neither broken nor a change of mind", doubt: hit && regret ? `It also says “${regret}”, so this may be a change of mind.` : undefined }
}

const fields: Record<string, { label: string; min: number; max: number; step: number; show: (value: number) => string }> = {
  amount: { label: "The amount", min: 0, max: 200, step: 5, show: euros },
  days: { label: "Days since delivery", min: 0, max: 60, step: 1, show: (value) => `${value} days` },
  orders: { label: "Earlier orders", min: 0, max: 20, step: 1, show: String },
}
const fieldOf = (settings: Record<string, unknown>) => fields[String(settings.field)]

const kinds: StepKind[] = [
  {
    id: "sort",
    label: "Sort with AI",
    about: "Reads the message and decides what it is about.",
    start: { broken: "broken, cracked" },
    settings: [{ id: "broken", label: "What counts as broken", type: "text", long: true, hint: "After a change, the AI has to read the messages again." }],
    ways: () => [
      { id: "broken", label: "Broken" },
      { id: "mind", label: "Changed mind" },
      { id: "other", label: "Something else" },
    ],
    summary: () => "Reads the message",
    reads: () => ["message"],
    ask: async (data, settings) => {
      await wait(500 + Math.random() * 900)
      return sort(String(data.message), settings.broken)
    },
  },
  {
    id: "check",
    label: "Check",
    about: "Looks at one fact and goes one of two ways.",
    start: { field: "amount", limit: 50 },
    settings: [
      { id: "field", label: "Look at", type: "choice", options: [...Object.entries(fields).map(([value, { label }]) => ({ value, label })), { value: "photo", label: "A photo is attached" }] },
      {
        id: "limit",
        label: "Yes if it is at most",
        type: "number",
        show: (settings) => settings.field !== "photo",
        range: (settings) => fieldOf(settings) ?? { min: 0, max: 1 },
        format: (value, settings) => fieldOf(settings)?.show(value) ?? String(value),
        reads: (data, settings) => (typeof data[String(settings.field)] === "number" ? (data[String(settings.field)] as number) : undefined),
      },
    ],
    ways: () => [
      { id: "yes", label: "Yes" },
      { id: "no", label: "No" },
    ],
    summary: (settings) => (settings.field === "photo" ? "A photo is attached" : `At most ${fieldOf(settings)?.show(Number(settings.limit)) ?? "…"}`),
    run: (data, settings) => {
      if (settings.field === "photo") return { way: data.photo ? "yes" : "no", note: data.photo ? "There is a photo" : "There is no photo" }
      const { show } = fieldOf(settings)!
      const value = Number(data[String(settings.field)])
      const yes = value <= Number(settings.limit)
      return { way: yes ? "yes" : "no", note: `${show(value)} is ${yes ? "at most" : "more than"} ${show(Number(settings.limit))}` }
    },
  },
  {
    id: "person",
    label: "Ask a person",
    about: "Waits until somebody on the team decides.",
    start: { who: "Support team" },
    settings: [{ id: "who", label: "Who decides", type: "text" }],
    ways: () => [
      { id: "approve", label: "Approved" },
      { id: "decline", label: "Declined" },
    ],
    summary: (settings) => String(settings.who),
    reads: () => [],
    unknown: "Nobody was asked about this one yesterday, so there is no answer to use.",
  },
  {
    id: "refund",
    label: "Refund",
    about: "Pays the money back.",
    start: { share: 100 },
    settings: [{ id: "share", label: "How much of the price", type: "number", range: () => ({ min: 10, max: 100, step: 5 }), format: (value) => `${value}%` }],
    summary: (settings) => `${settings.share}% of the price`,
    run: (data, settings) => {
      const amount = Math.round(Number(data.amount) * Number(settings.share)) / 100
      return { set: { refunded: amount }, does: [{ label: "Refund", text: `Refund ${euros(amount)} to ${data.customer}` }] }
    },
  },
  {
    id: "replace",
    label: "Send a new one",
    about: "Orders the same product again, for free.",
    summary: () => "Free of charge",
    run: (data) => ({ does: [{ label: "New product", text: `Send a new ${String(data.product).toLowerCase()} to ${data.customer}` }], doubt: "How many were in stock yesterday was not recorded." }),
  },
  {
    id: "label",
    label: "Return label",
    about: "Sends a label to post the product back.",
    summary: () => "Free return by post",
    run: (data) => ({ does: [{ label: "Return label", text: `Return label for ${data.customer}` }] }),
  },
  {
    id: "email",
    label: "Send an email",
    about: "Writes to the customer with your own text.",
    start: { text: "" },
    settings: [{ id: "text", label: "Text", type: "text", long: true, hint: "{customer} and {product} are filled in." }],
    summary: (settings) => String(settings.text) || "No text yet",
    blind: "What customers answer to an email.",
    run: (data, settings) => ({ does: [{ label: "Email", text: `Email: ${String(settings.text).replace(/\{(\w+)\}/g, (all, name: string) => (name === "product" ? String(data.product).toLowerCase() : String(data[name] ?? all)))}` }] }),
  },
  {
    id: "hand",
    label: "Hand to support",
    about: "Puts it in the inbox of a person. The workflow ends here.",
    ways: () => [],
    summary: () => "Ends the workflow",
    run: (data) => ({ does: [{ label: "Handed to support", text: `${data.customer} is in the support inbox` }] }),
  },
]

const icons = { sort: <BookOpenText aria-hidden />, check: <Split aria-hidden />, person: <UserRound aria-hidden />, refund: <Banknote aria-hidden />, replace: <PackageCheck aria-hidden />, label: <Truck aria-hidden />, email: <Mail aria-hidden />, hand: <Users aria-hidden /> }

const published: Flow = {
  name: "Refund requests",
  trigger: "Request comes in",
  first: "sort",
  steps: [
    { id: "sort", kind: "sort", name: "Sort with AI", settings: { broken: "broken, cracked, stopped working, leaks, missing" }, next: { broken: "small", mind: "recent", other: "hand" } },
    { id: "small", kind: "check", name: "Small amount?", settings: { field: "amount", limit: 40 }, next: { yes: "refund", no: "person" } },
    { id: "recent", kind: "check", name: "Still in time?", settings: { field: "days", limit: 30 }, next: { yes: "label", no: "sorry" } },
    { id: "hand", kind: "hand", name: "Hand to support", settings: {}, next: {} },
    { id: "person", kind: "person", name: "Ask a person", settings: { who: "Support team" }, next: { approve: "refund", decline: "sorry" } },
    { id: "refund", kind: "refund", name: "Refund", settings: { share: 100 }, next: { next: "thanks" } },
    { id: "label", kind: "label", name: "Return label", settings: {}, next: {} },
    { id: "thanks", kind: "email", name: "Email: refunded", settings: { text: "Hi {customer}, your money is on its way back." }, next: {} },
    { id: "sorry", kind: "email", name: "Email: declined", settings: { text: "Hi {customer}, sorry, we can’t refund the {product}." }, next: {} },
  ],
}

/** The edit that is open when the demo starts: refund more by itself, but only with a photo. */
const edited = [
  (flow: Flow) => setSetting(flow, kinds, "small", "limit", 100),
  (flow: Flow) => addStep(flow, kinds, { from: "small", way: "yes" }, kinds.find((kind) => kind.id === "check")!, "photo"),
  (flow: Flow) => renameStep(flow, "photo", "Photo attached?"),
  (flow: Flow) => setSetting(flow, kinds, "photo", "field", "photo"),
  (flow: Flow) => connect(flow, { from: "photo", way: "no" }, "person"),
].reduce((flow, change) => change(flow), published)

// Customer, product, price, days since delivery, photo, earlier orders, message, and what a person decided.
type Row = [string, string, number, number, 0 | 1, number, string, ("approve" | "decline")?]
const rows: Row[] = [
  ["Mara Lind", "Table lamp", 62, 4, 1, 3, "The shade arrived cracked on one side.", "approve"],
  ["Jonas Weber", "Coffee grinder", 89, 41, 1, 0, "It stopped working after a month.", "decline"],
  ["Priya Nair", "Glass carafe", 24, 2, 1, 5, "Broken in the box, there is glass everywhere."],
  ["Tom Askew", "Wool blanket", 74, 9, 0, 1, "I changed my mind, it is warmer than I expected."],
  ["Elif Kaya", "Storage jars", 18, 3, 0, 2, "One of the four lids is missing."],
  ["Noah Berg", "Desk chair", 189, 12, 1, 1, "One wheel is broken and it tips over.", "approve"],
  ["Sofia Marin", "Bath mat", 22, 6, 0, 8, "It is too small for our bathroom."],
  ["Lucas Petit", "Kettle", 45, 5, 1, 2, "It leaks from the bottom.", "approve"],
  ["Anna Holm", "Kettle", 45, 38, 1, 4, "It leaks when I pour.", "decline"],
  ["Ben Carter", "Wall clock", 34, 1, 1, 0, "The glass is cracked."],
  ["Ines Costa", "Cushion cover", 15, 11, 0, 6, "I don’t need it any more."],
  ["Oskar Nowak", "Floor lamp", 98, 7, 0, 1, "The bulb holder is broken.", "decline"],
  ["Hana Sato", "Tea set", 56, 2, 1, 9, "Two of the cups were cracked.", "approve"],
  ["Liam Walsh", "Bed linen", 69, 45, 0, 2, "I changed my mind about the colour."],
  ["Chloe Martin", "Serving bowl", 38, 3, 1, 3, "Arrived broken in three pieces."],
  ["Mats Dahl", "Side table", 79, 8, 1, 0, "A leg is missing.", "approve"],
  ["Zoe Papas", "Candle holder", 19, 20, 0, 1, "It was a gift and they already had one."],
  ["Emil Novak", "Toaster", 54, 33, 1, 1, "It stopped working last week.", "decline"],
  ["Aisha Rahman", "Pepper mill", 29, 6, 0, 4, "It came broken and does not turn."],
  ["Carl Jensen", "Bookshelf", 149, 10, 0, 2, "Screws are missing and one board is cracked.", "decline"],
  ["Lea Fischer", "Curtains", 64, 14, 0, 3, "They are too big for the window."],
  ["Marco Rossi", "Espresso cups", 32, 2, 1, 7, "One cup was cracked when I opened it."],
  ["Nina Olsen", "Rug", 129, 5, 0, 1, "I would like another colour."],
  ["Samuel Ortiz", "Alarm clock", 27, 9, 1, 0, "The alarm stopped working."],
  ["Freya Lund", "Vase", 42, 4, 1, 2, "Broken at the neck.", "approve"],
  ["David Klein", "Kettle", 45, 3, 0, 0, "Where is my parcel? The app says it is delivered."],
  ["Marta Silva", "Laundry basket", 35, 7, 0, 3, "The handle is broken."],
  ["Hugo Laurent", "Table lamp", 62, 52, 1, 1, "The switch stopped working.", "decline"],
  ["Olga Ivanova", "Plant pot", 21, 2, 1, 5, "Cracked from top to bottom."],
  ["Peter Hansen", "Knife set", 95, 6, 1, 4, "The handle of the large one is broken.", "approve"],
  ["Yusuf Demir", "Bath towels", 48, 16, 0, 2, "I ordered twice by accident."],
  ["Clara Moreau", "Picture frame", 17, 3, 1, 1, "The glass was broken."],
  ["Finn Baker", "Water filter", 39, 8, 0, 0, "It leaks onto the counter."],
  ["Greta Nilsson", "Mirror", 119, 1, 1, 2, "Cracked in the corner.", "approve"],
  ["Ivan Horvat", "Cutlery", 58, 27, 0, 3, "I didn’t like the weight of the forks."],
  ["Julia Braun", "Salad bowl", 26, 5, 1, 6, "It has a chip in the rim and I cut my finger."],
  ["Kofi Mensah", "Coat rack", 83, 11, 0, 1, "One hook is missing.", "approve"],
  ["Laura Bianchi", "Duvet", 110, 19, 0, 2, "Too big for our bed, sorry."],
  ["Max Keller", "Coffee grinder", 89, 6, 1, 1, "It arrived with a dent and makes a loud noise."],
  ["Nora Quinn", "Jug", 23, 4, 0, 2, "It leaks at the bottom."],
  ["Omar Haddad", "Desk lamp", 49, 36, 1, 0, "The arm is broken.", "decline"],
  ["Paula Gomez", "Doormat", 25, 13, 0, 4, "I changed my mind."],
  ["Rasmus Vik", "Cooking pot", 77, 9, 1, 2, "The lid is missing.", "approve"],
  ["Sara Lopez", "Oven dish", 31, 2, 1, 3, "Cracked the first time I used it."],
  ["Theo Dubois", "Speaker shelf", 59, 21, 0, 0, "The invoice shows the wrong address."],
  ["Uma Patel", "Cake stand", 44, 3, 1, 5, "It was a gift and arrived broken.", "approve"],
  ["Viktor Ek", "Tray", 28, 48, 0, 1, "It is too small after all."],
  ["Wendy Moss", "Stool", 67, 5, 0, 1, "One leg is cracked.", "decline"],
]

const raw = rows.map(([customer, product, amount, days, photo, orders, message, decided], index): PastWork => ({
  id: `r${index + 1}`,
  label: customer,
  detail: euros(amount),
  data: { customer, product, amount, days, photo: photo === 1, orders, message },
  past: { answers: { sort: sort(message, published.steps[0]!.settings.broken), ...(decided && { person: { way: decided, note: `${decided === "approve" ? "Approved" : "Declined"} by the support team yesterday` } }) } },
}))
const said = pastAnswers(published, kinds, raw)
/** Two times, somebody did something by hand that the workflow knows nothing about. */
const byHand: Record<string, string[]> = { r27: ["Send a new laundry basket to Marta Silva"], r14: ["Return label for Liam Walsh"] }
const work = raw.map((item): PastWork => ({ ...item, past: { ...item.past, did: byHand[item.id] ?? traceWork(published, kinds, item, said).did.map((effect) => effect.text) } }))

const measures: Measure[] = [
  { id: "money", label: "Paid back", format: euros, of: (trace) => trace.hops.reduce((sum, hop) => sum + Number(hop.set?.refunded ?? 0), 0) },
  { id: "people", label: "Decided by a person", of: (trace) => (trace.hops.some((hop) => hop.stepId === "person") ? 1 : 0) },
]

export default function FlowStudioDemo() {
  const [turn, setTurn] = useState(0)
  const [live, setLive] = useState(published)
  return (
    <div className="mx-auto w-full max-w-[100rem] px-3 py-4 sm:px-6 sm:py-6">
      <FlowStudio
        key={turn}
        published={live}
        defaultDraft={edited}
        kinds={kinds}
        icons={icons}
        work={work}
        workLabel="48 refund requests from yesterday"
        measures={measures}
        renderWork={(item) => (
          <blockquote className="rounded-xl bg-muted px-4 py-3 text-sm text-pretty">
            {String(item.data.message)}
            <footer className="mt-1 text-[0.8125rem]/5 text-muted-foreground">
              {String(item.data.product)}, delivered {String(item.data.days)} days ago, {item.data.photo ? "with a photo" : "no photo"}
            </footer>
          </blockquote>
        )}
        onPublish={async ({ flow }) => {
          await wait(900)
          setLive(flow)
        }}
      />
      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[0.8125rem]/5 text-muted-foreground">
        <p className="mr-auto max-w-3xl text-pretty">The shop and its 48 requests are made up, and a word search plays the AI. Your edits, the test and every result are worked out for real.</p>
        <button
          type="button"
          onClick={() => {
            setLive(published)
            setTurn((value) => value + 1)
          }}
          className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 font-medium transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <RotateCcw aria-hidden className="size-4" />
          Start again
        </button>
      </div>
    </div>
  )
}
