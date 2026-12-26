import type { Dispatch, SetStateAction } from "react"

import { ScreenReplay, type ScreenReplayFrame } from "@/registry/default/components/screen-replay"
import type { ReplayGap, ReplayStep } from "@/registry/default/lib/screen-replay"
import { screens, screenSize, spots } from "@/demo/replay-screens"

const site = "lids-and-boxes.example"

const frames: ScreenReplayFrame[] = [
  { at: 0, page: "sign-in", address: `${site}/sign-in`, content: screens.signIn },
  { at: 9.2, page: "lids", address: `${site}/lids`, content: screens.lids },
  { at: 22.8, page: "product", address: `${site}/lids/large`, content: screens.product },
  { at: 35.8, page: "cart", address: `${site}/cart`, content: screens.cart },
  { at: 39.8, page: "address", address: `${site}/checkout/address`, content: screens.address },
  { at: 55, page: "payment", address: `${site}/checkout/payment`, content: screens.payment },
  { at: 68.4, page: "done", address: `${site}/orders/48213`, content: screens.done },
]

// The password and the card details were never recorded with their text. That is the safe way to do it.
const steps: ReplayStep[] = [
  { id: "open", kind: "open", at: 0, address: site },
  { id: "email", kind: "type", at: 2.2, until: 4.4, name: "Email", target: spots.email, text: "orders@tally.example" },
  { id: "password", kind: "type", at: 5.4, until: 6.8, name: "Password", target: spots.password, secret: true },
  { id: "sign-in", kind: "click", at: 8, name: "Sign in", target: spots.signIn },
  { id: "large", kind: "click", at: 21.8, name: "Large lid", target: spots.largeLid },
  { id: "quantity", kind: "type", at: 25, until: 25.8, name: "Quantity", target: spots.quantity, text: "40" },
  { id: "bulk", kind: "click", at: 27.6, name: "Check bulk price", target: spots.bulkPrice },
  { id: "add", kind: "click", at: 34.8, name: "Add to cart", target: spots.addToCart },
  { id: "checkout", kind: "click", at: 38.6, name: "Checkout", target: spots.checkout },
  { id: "bremen", kind: "click", at: 45, name: "Halle 4, Bremen", target: spots.bremen },
  { id: "to-payment", kind: "click", at: 53, name: "Continue to payment", target: spots.toPayment },
  { id: "card", kind: "type", at: 57.4, until: 60, name: "Card number", target: spots.card, secret: true },
  { id: "expiry", kind: "type", at: 61, until: 61.8, name: "Expiry date", target: spots.expiry, secret: true },
  { id: "code", kind: "type", at: 62.8, until: 63.6, name: "Security code", target: spots.code, secret: true },
  {
    id: "order",
    kind: "click",
    at: 67,
    name: "Place order",
    target: spots.placeOrder,
    check: "This buys 40 lids for €112.00.",
    doubt: "If Bremen is the right address. It was picked while nothing was recorded.",
  },
]

const gaps: ReplayGap[] = [{ from: 41.2, to: 55, reason: "The browser stopped sending pictures." }]

type ReplayDemoProps = {
  checked: string[]
  onCheckedChange: Dispatch<SetStateAction<string[]>>
  className?: string
}

/** A made-up recording of an agent that orders lids on a supplier's site. */
export function ReplayDemo({ checked, onCheckedChange, className }: ReplayDemoProps) {
  return (
    <ScreenReplay
      title="Order 40 large lids"
      {...screenSize}
      steps={steps}
      frames={frames}
      gaps={gaps}
      duration={72}
      autoPlay
      checked={checked}
      onCheckedChange={onCheckedChange}
      className={className}
    />
  )
}
