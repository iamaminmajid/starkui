# Spot Check

For work nobody looked at. A person checks a random sample, and the screen says what that means for all of it. To compare two versions of a prompt or model, use `test-results`. Installs two files: the screen, and `lib/spot-check.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```ts
// On your server. Keep the seed, so anyone can pick the same sample again.
const size = sampleSizeFor(emails.length, 0.1, 0.02) // to show it is under 10% if about 2% are wrong
const sample = pickSample(emails, size ?? 100, crypto.randomUUID())
```

```tsx
<SpotCheck
  items={[
    {
      id: "e1",
      title: "Marek Horak",
      input: "The parcel shop says it never got my package.",
      output: "Put it in Delivery",
      evidence: "Delivery is for parcels that are late, lost or on the way.",
    },
  ]}
  total={1240}
  noun={["email", "emails"]}
  limit={0.1}
  checks={checks}
  onChecksChange={setChecks}
/>
```

- **The sample has to be random.** The screen can't tell if someone picked the easy ones, so pick it with `pickSample()` and pass every item, not only the finished ones.
- **Whatever is not checked, or marked "Can’t tell", counts both ways:** as right for the low end of the range and as wrong for the high end. Skipping hard ones never makes the result look better.
- The range is exact for the sample size and the total (hypergeometric, at least 95% confidence). Checking everything leaves no range.
- With a `limit`, it only says "fewer than" or "more than" when the whole range is on that side. Your server can check the same with `spotCheckResult()`.
- **Don't add items or draw new samples until you like the answer.** Each try is another chance to be wrong, so the 95% no longer holds. Decide the size first.
- It counts mistakes, not how bad they are. It also trusts the person, so let a second one check the same sample if mistakes are hard to see.
- Pass `evidence: null` if there is nothing to compare with. The person is told so.
- Keys 1, 2 and 3 work while the focus is in the card.
