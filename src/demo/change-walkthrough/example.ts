import exampleDiff from "./example.diff?raw"
import type { CheckResult } from "@/registry/default/lib/change-walkthrough/walkthrough"

// Made up: the shop, the request, the agent's account and the test run. The diff is real `git diff` output of two made-up versions.
export const diffText = exampleDiff

export const request =
  "People get charged twice when they click Pay two times. Make sure that can’t happen anymore, and show the receipt number after paying."

export const accountText = JSON.stringify(
  {
    summary: "Paying is now safe to repeat, and the receipt number shows after paying.",
    steps: [
      {
        title: "Give every payment its own key",
        why: "The checkout makes one key per open page and sends it along. When the same key arrives again, the first charge comes back instead of a new one.",
        asked: "Make sure that can’t happen anymore",
        covers: [
          { path: "src/payments/payment-keys.ts" },
          { path: "src/payments/charge.ts", quote: "import { findByKey, rememberKey }" },
          { path: "src/payments/charge.ts", quote: "paymentKey: string" },
          { path: "src/payments/charge.ts", quote: "const earlier = await findByKey" },
          { path: "src/payments/charge.ts", quote: "idempotencyKey: input.paymentKey" },
          { path: "src/payments/charge.ts", quote: "const charge = await db.charges.insert" },
          { path: "src/payments/charge.ts", quote: "await rememberKey(" },
          { path: "src/checkout/checkout.tsx", quote: "const [paymentKey]" },
          { path: "src/checkout/checkout.tsx", quote: "      paymentKey," },
        ],
        claims: [
          { text: "The bank gets the same key", check: { type: "adds", text: "idempotencyKey: input.paymentKey", path: "src/payments/charge.ts" } },
          { id: "same-moment", text: "Two requests at the same moment charge only once" },
        ],
      },
      {
        title: "Lock the button while paying",
        why: "A second click does nothing until the first payment is done.",
        asked: "when they click Pay two times",
        covers: [
          { path: "src/checkout/pay-button.tsx", quote: "setPaying" },
          { path: "src/checkout/pay-button.tsx", quote: "aria-disabled={paying}" },
        ],
        claims: [{ id: "error-true", text: "When a payment fails, the customer really was not charged" }],
      },
      {
        title: "Show the receipt number",
        why: "The bank already sends it, but the shop threw it away. It is now saved and shown with a copy button.",
        asked: "show the receipt number after paying",
        covers: [
          { path: "src/checkout/receipt.tsx" },
          { path: "src/payments/charge.ts", quote: "answer.receiptNumber" },
          { path: "src/checkout/checkout.tsx", quote: "import { Receipt" },
          { path: "src/checkout/checkout.tsx", quote: "setCharge(paid)" },
          { path: "src/checkout/checkout.tsx", quote: "<Receipt charge" },
        ],
      },
      {
        title: "Move the price helpers to their own file",
        why: "charge.ts was getting long, and the checkout only needs these helpers.",
        asked: false,
        covers: [
          { path: "src/payments/money.ts" },
          { path: "src/payments/charge.ts", quote: "export function formatCents" },
          { path: "src/checkout/pay-button.tsx", quote: "../payments/money" },
          { path: "src/checkout/checkout.tsx", quote: "../payments/money" },
          { path: "tests/charge.test.ts", quote: "../src/payments/money" },
        ],
        claims: [{ text: "The helpers themselves did not change", check: { type: "only-moves", paths: ["src/payments/money.ts"] } }],
      },
      {
        title: "Test the double click",
        asked: "Make sure that can’t happen anymore",
        covers: [
          { path: "tests/charge.test.ts", quote: "two clicks with the same key charge once" },
          { path: "tests/charge.test.ts", quote: "paymentKey: \"key-1\", orderId" },
          { path: "tests/helpers.ts", quote: "resetPaymentKeys" },
        ],
        claims: [{ id: "tests-pass", text: "All tests pass" }],
      },
    ],
    claims: [
      { text: "Refunds work exactly as before", check: { type: "untouched", paths: ["src/payments/refund.ts", "tests/refund.test.ts"] } },
      { text: "No new packages", check: { type: "no-new-packages" } },
    ],
  },
  null,
  2
)

/** A test run from before the agent's last edits, so it says nothing about this version. */
export const results: CheckResult[] = [{ claimId: "tests-pass", by: "Test run 4182", passed: true, diffId: "an-earlier-version" }]
