import { useEffect, useRef, useState } from "react"

import { SharedDocument, type DocumentCursor, type DocumentWriter } from "@/registry/default/components/shared-document"
import {
  applyAction,
  type DocumentAction,
  type Passage,
  type SharedText,
  type Suggestion,
} from "@/registry/default/lib/shared-document"

const you = "you"

const startWriters: DocumentWriter[] = [
  { id: "prices", name: "Prices", kind: "agent", doing: "Reading the supplier’s list", cursor: { passageId: "lids" } },
  { id: "sales", name: "Sales", kind: "agent", doing: "Reading the letter", cursor: { passageId: "thanks" } },
  { id: "delivery", name: "Delivery", kind: "agent", doing: "Asking the warehouse", cursor: { passageId: "delivery" } },
  { id: "lena", name: "Lena", kind: "person", doing: "Reading", cursor: { passageId: "title" } },
  { id: you, name: "Amin", kind: "person" },
]

const startText: SharedText = {
  blocks: [
    { id: "b1", kind: "heading", passages: [{ id: "title", text: "What changes on 1 February", by: ["lena"] }] },
    {
      id: "b2",
      passages: [
        { id: "thanks", text: "Thank you for a strong year with us.", by: ["lena"] },
        { id: "intro", text: "From 1 February we have new prices for oak, and most orders will reach you sooner.", by: ["lena"] },
      ],
    },
    { id: "b3", kind: "heading", passages: [{ id: "prices", text: "Prices", by: ["lena"] }] },
    {
      id: "b4",
      passages: [
        { id: "oak", text: "The oak storage set goes from €129.00 to €139.00.", by: ["prices"], check: { by: "lena" } },
        { id: "lids", text: "Bamboo lids stay at €2.80.", by: ["prices"], check: { by: "sales" } },
        { id: "old-price", text: "Orders placed before 1 February keep the old price.", by: ["lena"] },
      ],
    },
    { id: "b5", kind: "heading", passages: [{ id: "delivery", text: "Delivery", by: ["lena"] }] },
    { id: "b6", passages: [{ id: "bremen", text: "Everything still ships from Bremen.", by: ["delivery"], check: { by: "lena" } }] },
    { id: "b7", kind: "heading", passages: [{ id: "broken", text: "If something arrives broken", by: ["lena"] }] },
    {
      id: "b8",
      passages: [
        { id: "photo", text: "Send us a photo within 14 days and we replace it.", by: ["lena"] },
        { id: "return", text: "You don’t have to send the broken piece back.", by: ["sales"], check: { by: "lena" } },
      ],
    },
    { id: "b9", kind: "heading", passages: [{ id: "questions", text: "Questions", by: ["lena"] }] },
    { id: "b10", passages: [{ id: "jonas", text: "Write to Jonas or call the number you always use.", by: ["lena"] }] },
  ],
  suggestions: [],
}

type Scene = { text: SharedText; writers: DocumentWriter[] }

/** Plays what a server would send: everyone reads, selects and types at their own pace. */
function play(update: (change: (scene: Scene) => Scene) => void, latest: () => Scene) {
  let stopped = false
  const never = new Promise<never>(() => {})
  const wait = async (ms: number) => {
    await new Promise((resolve) => setTimeout(resolve, ms))
    if (stopped) await never
  }
  const change = (edit: (text: SharedText) => SharedText) => update((scene) => ({ ...scene, text: edit(scene.text) }))

  const as = (id: string) => {
    const be = (doing: string, cursor?: DocumentCursor) =>
      update((scene) => ({ ...scene, writers: scene.writers.map((writer) => (writer.id === id ? { ...writer, doing, cursor } : writer)) }))
    const letters = async (text: string, show: (part: string) => void) => {
      for (let length = 1; length <= text.length; length++) {
        show(text.slice(0, length))
        // A short stop after each word reads like writing, not like a machine.
        await wait(text[length - 1] === " " ? 75 : 26 + ((length * 37) % 30))
      }
    }
    return {
      be,
      /** Adds a new sentence after another one, letter by letter. */
      write: async (blockId: string, passage: Passage, doing: string) => {
        const put = (text: string, writing: boolean) =>
          change((doc) => ({
            ...doc,
            blocks: doc.blocks.map((block) => {
              if (block.id !== blockId) return block
              const next = { ...passage, text, writing }
              const known = block.passages.some((item) => item.id === passage.id)
              return { ...block, passages: known ? block.passages.map((item) => (item.id === passage.id ? next : item)) : [...block.passages, next] }
            }),
          }))
        put("", true)
        be(doing, { passageId: passage.id })
        await wait(500)
        await letters(passage.text, (text) => put(text, true))
        put(passage.text, false)
      },
      /** Selects words, then types other words next to them. They wait until you decide. */
      suggest: async (suggestion: Suggestion, doing: string) => {
        be(doing, { passageId: suggestion.passageId, select: suggestion.replace })
        await wait(1100)
        const put = (text: string, writing: boolean) =>
          change((doc) => {
            const known = doc.suggestions.some((item) => item.id === suggestion.id)
            const next = { ...suggestion, text, writing }
            return { ...doc, suggestions: known ? doc.suggestions.map((item) => (item.id === suggestion.id ? next : item)) : [...doc.suggestions, next] }
          })
        put("", true)
        be(doing, { suggestionId: suggestion.id })
        await wait(350)
        await letters(suggestion.text, (text) => put(text, true))
        put(suggestion.text, false)
      },
    }
  }

  const undecided = (id: string) => latest().text.suggestions.some((item) => item.id === id)
  const decided = async (id: string) => {
    while (undecided(id)) await wait(300)
  }

  const prices = async () => {
    const me = as("prices")
    await wait(2600)
    me.be("Comparing dates", { passageId: "old-price", offset: 0 })
    await wait(900)
    await me.suggest(
      {
        id: "supplier-date",
        by: "prices",
        passageId: "old-price",
        replace: "before 1 February",
        text: "before 15 January",
        reason: "The supplier charges the new price from 15 January.",
      },
      "Changing the date"
    )
    me.be("Waiting for you", { suggestionId: "supplier-date" })
    await decided("supplier-date")
    me.be("Reading it again", { passageId: "oak" })
    await wait(1800)
    me.be("Done")
  }

  const sales = async () => {
    const me = as("sales")
    await wait(700)
    me.be("Reading the letter", { passageId: "intro", offset: 38 })
    await wait(1200)
    await me.suggest(
      {
        id: "sooner",
        by: "sales",
        passageId: "intro",
        replace: "will reach you sooner",
        text: "will arrive a day earlier",
        reason: "Shops asked how much sooner.",
        doubt: "If one day is right for shops outside Germany.",
      },
      "Making it clearer"
    )
    me.be("Reading emails from shops", { passageId: "old-price", offset: 7 })
    await wait(900)
    await me.suggest(
      {
        id: "oslo-date",
        by: "sales",
        passageId: "old-price",
        replace: "before 1 February",
        text: "before 1 March",
        reason: "Lena promised this to the shops in Oslo.",
        doubt: "If the promise is for every shop.",
      },
      "Changing the date"
    )
    me.be("Waiting for you", { suggestionId: "oslo-date" })
    await decided("oslo-date")
    me.be("Reading the rest", { passageId: "photo" })
    await wait(2200)
    me.be("Done")
  }

  const delivery = async () => {
    const me = as("delivery")
    await wait(1500)
    await me.write("b6", { id: "same-day", text: "Orders that arrive before noon leave the same day.", by: ["delivery"] }, "Writing")
    await wait(700)
    await me.write(
      "b6",
      {
        id: "shelves",
        text: "Large shelves take three to four days, because they travel with a second carrier.",
        by: ["delivery"],
        doubt: "The second carrier has not confirmed the days.",
      },
      "Writing"
    )
    me.be("Waiting for the carrier", { passageId: "shelves" })
  }

  const lena = async () => {
    const me = as("lena")
    await wait(1800)
    me.be("Reading", { passageId: "photo", offset: 22 })
    await wait(3800)
    me.be("Reading", { passageId: "return" })
    await wait(2600)
    await me.write("b10", { id: "until-six", text: "He answers until six, also on 1 February.", by: ["lena"] }, "Writing")
    await wait(1500)
    me.be("Reading", { passageId: "bremen" })
  }

  for (const actor of [prices, sales, delivery, lena]) void actor()
  return () => {
    stopped = true
  }
}

/** A made-up letter that three agents and Lena write while you watch. */
export function SharedDocumentDemo({ className }: { className?: string }) {
  const [scene, setScene] = useState<Scene>({ text: startText, writers: startWriters })
  const latest = useRef(scene)

  useEffect(() => {
    const update = (change: (scene: Scene) => Scene) => {
      latest.current = change(latest.current)
      setScene(latest.current)
    }
    update(() => ({ text: startText, writers: startWriters }))
    return play(update, () => latest.current)
  }, [])

  const onAction = async (action: DocumentAction) => {
    await new Promise((resolve) => setTimeout(resolve, 250))
    latest.current = { ...latest.current, text: applyAction(latest.current.text, action, you, startWriters) }
    setScene(latest.current)
  }

  return <SharedDocument title="Letter to our 48 shops" document={scene.text} writers={scene.writers} you={you} onAction={onAction} className={className} />
}
