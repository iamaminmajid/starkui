import type { SpotCheckItem } from "@/registry/default/components/spot-check"
import type { SpotChecks } from "@/registry/default/lib/spot-check"

const folders = {
  Delivery: "Delivery is for parcels that are late, lost or on the way.",
  Refund: "Refund is for people who want their money back, whatever the reason.",
  Damaged: "Damaged is for things that arrived broken or with parts missing.",
  Order: "Order is for changing or cancelling something before it ships.",
  Product: "Product is for questions before buying or about using something.",
}

type Row = [sender: string, day: string, folder: keyof typeof folders, text: string]

/** 60 made-up emails, as if picked at random from 1,240. */
const rows: Row[] = [
  ["Jonas Feld", "Mon 08:12", "Delivery", "Tracking says delivered but there is nothing at my door."],
  ["Amara Diallo", "Thu 17:40", "Product", "Is the oak shelf treated? I want to put plants on it."],
  ["Petra Lindqvist", "Tue 11:05", "Damaged", "One of the four glasses came with a crack down the side."],
  ["Rui Tavares", "Fri 09:31", "Order", "Please change the lamp from black to white, I picked the wrong one."],
  ["Hanna Weiss", "Wed 14:22", "Refund", "I sent the rug back two weeks ago. When do I get my money?"],
  ["Callum Reid", "Sun 20:18", "Delivery", "It has been in Leipzig for six days. Is it stuck?"],
  ["Noor Haddad", "Mon 12:47", "Product", "Does the kettle work with an induction stove?"],
  ["Ilse Brouwer", "Sat 10:09", "Damaged", "The box had only three of the six screws in it."],
  ["Matteo Ricci", "Tue 16:55", "Order", "Can I still cancel order 40871? I ordered twice."],
  ["Sofia Novak", "Thu 07:58", "Delivery", "Will it be here before Saturday? It is a birthday present."],
  ["Ewan Clarke", "Wed 19:26", "Refund", "The chair does not fit under my desk. I’d like to return it for a refund."],
  ["Lucia Moreno", "Fri 13:14", "Product", "How do I wash the linen cover?"],
  ["Bram de Vries", "Mon 15:37", "Delivery", "The driver left it with a neighbour but didn’t say which one."],
  ["Yuki Tanaka", "Sat 18:02", "Order", "I moved last week. Please send it to the new address below."],
  ["Greta Olsen", "Tue 09:20", "Damaged", "The table leg is bent and it wobbles. It came like this."],
  ["Tomasz Zielinski", "Thu 21:11", "Product", "What is the difference between the small and the medium basket?"],
  ["Farah Siddiqui", "Wed 08:44", "Damaged", "The vase arrived in pieces. I don’t want a new one, just my money back."],
  ["Oskar Lund", "Sun 11:29", "Delivery", "No update since Monday. Where is it?"],
  ["Chiara Conti", "Fri 16:03", "Refund", "You charged me twice for one order. Please pay one back."],
  ["Ben Whitaker", "Mon 10:51", "Product", "Can the hooks hold a winter coat?"],
  ["Mina Park", "Tue 18:33", "Order", "Could you add a second candle to my order before it goes out?"],
  ["Lars Hedberg", "Sat 09:47", "Delivery", "I got a text that delivery failed, but I was home all day."],
  ["Nadia Rahman", "Thu 12:16", "Damaged", "There is a long scratch across the mirror."],
  ["Paul Ganser", "Wed 17:08", "Product", "Do you sell spare lids for the storage jars?"],
  ["Inês Carvalho", "Fri 20:42", "Refund", "The blanket is not the green in the photo. How do I get a refund?"],
  ["Dylan Hughes", "Mon 07:35", "Delivery", "Two of my three parcels came. Is the third one still coming?"],
  ["Marta Kowalska", "Sun 15:54", "Order", "Please cancel the bedside table. I found one at home."],
  ["Samir Aziz", "Tue 13:27", "Product", "How long is the cable on the floor lamp?"],
  ["Freya Jensen", "Thu 10:39", "Damaged", "The drawer front has a dent, and the packaging was torn too."],
  ["Victor Lefèvre", "Sat 14:12", "Delivery", "Can I pick it up at the depot instead of waiting?"],
  ["Anouk Meijer", "Wed 11:58", "Product", "Is the paint on the toy box safe for a baby?"],
  ["Georg Hartmann", "Fri 08:25", "Refund", "I returned both cushions, but only got money for one."],
  ["Elif Kaya", "Mon 19:03", "Order", "I need the invoice in my company’s name, before it ships."],
  ["Rosa Jiménez", "Tue 21:46", "Damaged", "Hello, please see the photo. Thank you."],
  ["Isak Berg", "Thu 14:31", "Delivery", "My parcel went back to you. Why?"],
  ["Clara Dubois", "Sun 09:15", "Product", "When will the round tray be back?"],
  ["Owen Pritchard", "Wed 16:20", "Order", "Wrong size, sorry. Can you make it the 140 cm one?"],
  ["Leila Farouk", "Sat 12:38", "Delivery", "Customs is asking me for a paper I don’t have."],
  ["Henrik Dahl", "Fri 18:57", "Damaged", "The clock doesn’t run. I tried three new batteries."],
  ["Beatriz Sousa", "Mon 14:06", "Refund", "I changed my mind about the curtains. They are unopened. Can I get my money back?"],
  ["Nils Vogt", "Tue 08:49", "Product", "Can I use the grill plate in the oven?"],
  ["Zoe Papadakis", "Thu 19:22", "Delivery", "It says out for delivery since yesterday morning."],
  ["Arjun Mehta", "Wed 13:33", "Order", "Please leave out the gift wrap. I ticked it by mistake."],
  ["Lotte Winkler", "Sun 17:41", "Damaged", "The lid of the teapot is missing."],
  ["Kieran Doyle", "Fri 11:10", "Product", "Does the desk come with a drawer, or is that extra?"],
  ["Selma Hansen", "Sat 20:05", "Refund", "You promised a refund on the 3rd. Nothing has arrived."],
  ["Diego Herrera", "Mon 09:28", "Delivery", "Is there a way to see where the van is?"],
  ["Klara Svoboda", "Tue 15:19", "Product", "Which bulb fits the hallway lamp?"],
  ["Musa Okafor", "Thu 08:07", "Order", "Can you hold my order until I am back on the 9th?"],
  ["Emma Laurent", "Wed 20:50", "Damaged", "The bowl has a chip on the rim. I noticed it as I unpacked it."],
  ["Timo Schreiber", "Fri 14:44", "Delivery", "Thirteen days now. Please find out where it is."],
  ["Aisha Bello", "Sun 13:02", "Product", "Can the outdoor chairs stay out in winter?"],
  ["Marek Horak", "Mon 17:16", "Delivery", "The parcel shop says it never got my package."],
  ["Olivia Grant", "Tue 10:34", "Refund", "The lamp is too bright for us. I’d like to send it back and be refunded."],
  ["Jan Peeters", "Thu 16:48", "Product", "How much weight can the wall shelf take?"],
  ["Sanna Virtanen", "Sat 08:21", "Delivery", "It still hasn’t shipped, so please cancel it. I bought one in town."],
  ["Luis Romero", "Wed 09:59", "Damaged", "The bench came without its back rest."],
  ["Heidi Baumann", "Fri 19:37", "Order", "Please add my flat number, 12B, to the address."],
  ["Theo Marchand", "Sun 18:13", "Product", "Is the cutting board fine in the dishwasher?"],
  ["Ines Köhler", "Mon 11:42", "Refund", "I paid for express, but it came a week late. Please give me back the extra."],
]

export const sortedEmails: SpotCheckItem[] = rows.map(([sender, day, folder, text], index) => ({
  id: `email-${index + 1}`,
  title: sender,
  meta: day,
  input: text,
  output: `Put it in ${folder}`,
  evidence: sender === "Rosa Jiménez" ? null : folders[folder],
}))

const notes: SpotChecks = {
  "email-17": { verdict: "wrong", note: "Asks for a refund, so it belongs in Refund" },
  "email-34": { verdict: "unsure", note: "The photo did not load" },
}

/** The first 52 are already checked, so the demo is near the end. */
export const startChecks: SpotChecks = Object.fromEntries(
  sortedEmails.slice(0, 52).map(({ id }) => [id, notes[id] ?? { verdict: "right" }])
)
