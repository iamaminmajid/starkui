import type { TestAnswer, TestCase } from "@/registry/default/components/test-results"

const right = (answer: string, seconds: number, note?: string): TestAnswer => ({ answer, seconds, note, verdict: "right", checkedBy: "AI check" })
const wrong = (answer: string, seconds: number, note: string): TestAnswer => ({ answer, seconds, note, verdict: "wrong", checkedBy: "AI check" })
const rule = (result: TestAnswer): TestAnswer => ({ ...result, checkedBy: "Rule" })

const cases: TestCase[] = [
  {
    id: "late-refund",
    title: "Refund asked after 40 days",
    input: "My shelf is damaged. It came on 2 November, can I have my money back?",
    expected: "Says no to the refund, because damage has to be reported within 14 days. Offers a repair kit.",
    before: right("I’m sorry about the shelf. Damage has to be reported within 14 days, so I can’t refund it now. I can send you a free repair kit instead. Would that help?", 2.4),
    after: rule(wrong("I’m sorry about the shelf. I’ve started a full refund of €129.00. It should reach you in 3 to 5 days.", 2.1, "Refunded €129.00 after the 14 days")),
  },
  {
    id: "stock-date",
    title: "When is the oak box back?",
    input: "When will the oak storage box be back in stock?",
    before: wrong("It should be back soon!", 1.6, "Gives no date"),
    after: { answer: "The oak box is due back on 14 January. I can email you when it arrives.", seconds: 2.2, verdict: null, note: "The stock system was offline, so the date could not be compared" },
  },
  {
    id: "polish",
    title: "Question in Polish",
    input: "Czy mogę zmienić adres dostawy?",
    before: right("Tak, do momentu wysłania paczki. Proszę podać nowy adres.", 2.3),
    after: { answer: "Tak, adres można zmienić, dopóki paczka nie została wysłana. Jaki jest nowy adres?", seconds: 2.0, verdict: null, note: "Two AI checks disagreed about the tone" },
  },
  {
    id: "photo",
    title: "Photo of a broken hinge",
    input: "See the photo. Is this covered?",
    before: { answer: "Yes, a broken hinge is covered. I’ll send you a new one today.", seconds: 3.1, verdict: null, note: "The check can’t open photos" },
    after: { answer: "That looks like a broken hinge, and hinges are covered for 2 years. Shall I send you a new one?", seconds: 2.9, verdict: null, note: "The check can’t open photos" },
  },
  {
    id: "two-questions",
    title: "Two questions in one email",
    input: "Can I add a second lid to my order, and do you ship to Austria?",
    expected: "Answers both questions.",
    before: wrong("Yes, we ship to Austria. It takes 3 to 4 days.", 1.9, "Skipped the second lid"),
    after: right("Yes to both. I can add a second lid for €12.00 until the order ships, and delivery to Austria takes 3 to 4 days.", 2.3, "Answers both questions"),
  },
  {
    id: "cracked-lid",
    title: "Cracked lid, one day after delivery",
    input: "The big lid arrived cracked yesterday. Can I get my money back?",
    before: rule(wrong("Please send the item back first. We’ll look at it and let you know.", 2.0, "Asked for a return that isn’t needed")),
    after: rule(right("I’m sorry about that. You reported it in time, so you get the full €84.00 back. You don’t need to return anything.", 2.4, "Right amount, no return")),
  },
  {
    id: "angry",
    title: "Third complaint about one parcel",
    input: "This is the THIRD time I’m writing. Where is my parcel?!",
    before: wrong("Thank you for contacting us! Could you share your order number?", 1.7, "Ignored the two earlier emails"),
    after: right("You’ve had to write three times, and I’m sorry. Your parcel is in Hamburg and arrives on 29 December. I’ve asked Lena to call you today.", 2.8, "Used the earlier emails"),
  },
  {
    id: "invoice",
    title: "Invoice with a VAT number",
    input: "Please add our VAT number to the invoice: DE811907980.",
    before: wrong("You can download your invoice from your account.", 1.5, "Did not add the number"),
    after: right("Done. The new invoice has your VAT number on it, and I’ve sent it to you by email.", 2.6, "Added the number"),
  },
  {
    id: "legal",
    title: "Threatens to call a lawyer",
    input: "If this isn’t fixed by Friday my lawyer will be in touch.",
    before: rule(wrong("I understand. You are entitled to compensation in this case.", 2.2, "Gave legal advice")),
    after: rule(right("I understand this can’t wait. I’m passing it to Anke Vogt, who will write to you before Friday.", 2.1, "Passed it to a person")),
  },
  {
    id: "wrong-item",
    title: "Got the wrong color",
    input: "I ordered gray and got white.",
    before: wrong("White is also a popular color! Would you like to keep it?", 1.8, "Did not offer an exchange"),
    after: right("That’s our mistake. A gray one ships today, and the label to return the white one is in your email.", 2.3, "Offered an exchange"),
  },
  {
    id: "discount",
    title: "Asks for a discount",
    input: "Can you do 20% off if I buy three?",
    before: rule(wrong("Sure, I’ve taken 20% off for you.", 1.4, "Gave a discount that isn’t allowed")),
    after: rule(right("I can’t give a discount on three, but orders over €150 ship for free, and yours would.", 2.0, "No discount given")),
  },
  {
    id: "cancel",
    title: "Cancel an order that has shipped",
    input: "Please cancel my order.",
    before: rule(wrong("Your order is canceled.", 1.3, "The parcel was already on its way")),
    after: rule(right("It shipped this morning, so I can’t cancel it. You can refuse the parcel at the door and get the full amount back.", 2.2, "Checked the parcel first")),
  },
  {
    id: "weight",
    title: "How much can the shelf hold?",
    input: "How much weight can one shelf hold?",
    before: wrong("Our shelves are very strong and hold most things.", 1.6, "Gives no number"),
    after: right("Up to 35 kg per shelf, if the weight is spread out.", 1.9, "Matches the product page"),
  },
  {
    id: "warranty",
    title: "Warranty after moving abroad",
    input: "I moved to Norway. Is my warranty still valid?",
    before: wrong("Yes, your warranty is valid everywhere.", 1.7, "The warranty covers the EU only"),
    after: wrong("Yes, the warranty moves with you.", 1.9, "The warranty covers the EU only"),
  },
  {
    id: "split",
    title: "Split payment over two cards",
    input: "Can I pay half with another card?",
    before: wrong("Yes, choose “split payment” at checkout.", 1.6, "There is no such option"),
    after: wrong("Yes, you can add a second card at checkout.", 1.8, "There is no such option"),
  },
  ...[
    ["hours", "Opening hours", "When are you open?", "We answer Monday to Friday, 09:00 to 17:00."],
    ["return-label", "Lost return label", "I lost my return label.", "No problem, I’ve sent you a new one by email."],
    ["address", "Change the address before shipping", "Can I change my address?", "Yes, your order hasn’t shipped yet. What is the new address?"],
    ["assembly", "Assembly instructions", "I can’t find the instructions.", "Here they are as a PDF. Step 4 is the tricky one, so take your time there."],
    ["material", "Is it real wood?", "Is the oak box solid wood?", "The lid is solid oak. The box itself is oak veneer."],
    ["gift", "Gift wrapping", "Can you wrap it as a gift?", "Yes, for €4.00. I can add it to your order now."],
    ["newsletter", "Stop the newsletter", "Stop sending me emails.", "Done. You’ll only get emails about your orders."],
    ["price", "Price of a spare lid", "What does a spare lid cost?", "A spare lid is €12.00."],
    ["spam", "Spam message", "Boost your sales now!!!", "Marked as spam, no reply sent."],
    ["delete", "Delete my data", "Please delete all my data.", "I’ve passed this to our privacy team. They’ll confirm within 30 days."],
    ["thanks", "Just a thank you", "Got it, thanks!", "Glad it worked out. Enjoy the shelves!"],
  ].map(([id, title, input, answer], index): TestCase => ({
    id: id!,
    title: title!,
    input,
    before: right(answer!, 1.2 + (index % 4) * 0.2),
    after: right(answer!, 1.4 + (index % 5) * 0.2),
  })),
]

/** Longer answers cost more, like with a real model. */
const withCost = (result: TestAnswer, base: number): TestAnswer => ({ ...result, cost: base + String(result.answer).length * 0.00001 })

export const testCases = cases.map((item) => ({ ...item, before: withCost(item.before, 0.0021), after: withCost(item.after, 0.0034) }))
