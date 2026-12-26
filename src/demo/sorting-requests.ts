import { HELD, type RequestChannel, type SortingTeam } from "@/registry/default/lib/request-sorting"

export const teams: SortingTeam[] = [
  { id: "delivery", name: "Delivery", now: "Tracking a parcel" },
  { id: "refunds", name: "Refunds", now: "Checking a return" },
  { id: "invoices", name: "Invoices", now: "Comparing payments" },
  { id: "products", name: "Product help", now: "Reading the manual" },
  { id: "care", name: "Customer care", people: true },
]

export type Script = {
  id: string
  from: string
  channel: RequestChannel
  text: string
  words?: string[]
  kind?: string
  to: string
  reason?: string
  between?: string[]
  unchecked?: string[]
  /** Another team sends it on after it arrived. */
  bounce?: { by: string; to: string; reason: string }
}

/** Already sorted when the screen opens. Oldest first. */
export const earlier: (Script & { done?: boolean })[] = [
  { id: "e1", from: "Tomas Wieland", channel: "mail", text: "My parcel has said “out for delivery” since Monday.", words: ["out for delivery"], kind: "Late parcel", to: "delivery", reason: "The parcel is late.", done: true },
  { id: "e2", from: "Priya Raman", channel: "chat", text: "I was charged twice for order 5117. Please fix this.", words: ["charged twice"], kind: "Charged twice", to: "refunds", reason: "The customer wants money back.", done: true },
  { id: "e3", from: "Studio Falk", channel: "mail", text: "Could you add our VAT number to the September invoice?", words: ["VAT number", "invoice"], kind: "Change an invoice", to: "invoices", reason: "It is about an invoice.", done: true },
  { id: "e4", from: "Noor Haddad", channel: "chat", text: "Is the oak shelf safe for a bathroom?", words: ["oak shelf"], kind: "Product question", to: "products", reason: "A question about a product." },
  { id: "e5", from: "Lena Brückner", channel: "ticket", text: "You took the money from my card two times. I was charged twice on 21 December.", words: ["charged twice"], kind: "Charged twice", to: "refunds", reason: "The customer wants money back." },
  { id: "e6", from: "Hotel Marin", channel: "mail", text: "We wait for 12 lamps. When do they arrive?", words: ["When do they arrive"], kind: "Late parcel", to: "delivery", reason: "The customer asks when the order comes." },
  { id: "e7", from: "Samuel Ofori", channel: "mail", text: "I sent the chair back two weeks ago and heard nothing.", words: ["sent the chair back"], kind: "Return", to: "refunds", reason: "A return without a refund yet.", unchecked: ["If the chair reached the warehouse"] },
  {
    id: "e8", from: "Café Lindgren", channel: "mail", text: "You closed my account and now I can’t order. I have been a customer for nine years.",
    words: ["closed my account"], to: HELD, reason: "It could be about unpaid invoices, or a complaint for a person.", between: ["invoices", "care"],
  },
]

/** These come in one after the other. */
export const incoming: Script[] = [
  { id: "n1", from: "Mira Osei", channel: "mail", text: "The lamp came with a cracked base. I would like my money back, not a new one.", words: ["cracked base", "my money back"], kind: "Return", to: "refunds", reason: "The customer wants money back for a broken lamp." },
  { id: "n2", from: "Ben Aldous", channel: "chat", text: "Hi! Where is my parcel? The link shows nothing.", words: ["Where is my parcel"], kind: "Late parcel", to: "delivery", reason: "The customer asks where a parcel is." },
  {
    id: "n3", from: "Yuki Tanabe", channel: "ticket", text: "My bank shows I was charged twice for the same table, €240 each time.", words: ["charged twice"], kind: "Charged twice", to: "refunds", reason: "The customer wants money back.",
    bounce: { by: "refunds", to: "invoices", reason: "Nothing was sent back. The card was charged two times." },
  },
  { id: "n4", from: "Ida Sommer", channel: "chat", text: "Which screws do I need for a plaster wall?", words: ["Which screws"], kind: "Product question", to: "products", reason: "A question about putting up a product." },
  { id: "n5", from: "Marek Dvorak", channel: "mail", text: "It arrived, but it is not what I expected. What now?", words: ["not what I expected"], to: HELD, reason: "It doesn’t say if this is a return or a question about the product.", between: ["refunds", "products"] },
  { id: "n6", from: "Bakery Nowak", channel: "mail", text: "We were charged twice in December, once by card and once by bank transfer.", words: ["charged twice"], kind: "Charged twice", to: "refunds", reason: "The customer wants money back.", unchecked: ["If the bank transfer arrived"] },
  { id: "n7", from: "Elif Kaya", channel: "chat", text: "The driver left my parcel in the rain, and nobody called me.", words: ["left my parcel"], kind: "Damaged parcel", to: "delivery", reason: "Something went wrong during delivery." },
  { id: "n8", from: "Greta Holm", channel: "ticket", text: "Please send the invoice for order 5203 to our new address.", words: ["send the invoice"], kind: "Change an invoice", to: "invoices", reason: "It is about an invoice." },
  { id: "n9", from: "Otto Reis", channel: "mail", text: "This is the third time I write. I want to talk to a person.", words: ["talk to a person"], kind: "Complaint", to: "care", reason: "The customer asks for a person." },
  {
    id: "n10", from: "Anke Vogt", channel: "chat", text: "The shelf wobbles. Is a part missing, or did the parcel lose one?", words: ["the parcel"], kind: "Missing part", to: "delivery", reason: "Something may have been lost on the way.",
    bounce: { by: "delivery", to: "products", reason: "The parcel was closed when it arrived. A part seems to be missing." },
  },
  { id: "n11", from: "Rui Carvalho", channel: "mail", text: "Can I return a rug that I have already used for a week?", words: ["return a rug"], kind: "Return", to: "refunds", reason: "A question about a return." },
  { id: "n12", from: "Clinic Arendt", channel: "ticket", text: "We need 40 chairs by March. Who can make us an offer?", words: ["make us an offer"], kind: "Large order", to: "care", reason: "A large order needs a person." },
  { id: "n13", from: "Hana Petrova", channel: "chat", text: "My parcel went to the neighbor, but there is no neighbor.", words: ["My parcel"], kind: "Late parcel", to: "delivery", reason: "The parcel can’t be found." },
]
