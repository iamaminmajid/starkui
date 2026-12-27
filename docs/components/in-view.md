# In View

For finding out why an answer missed something. An AI model can only hold so much at once, so in a long run early things are shortened or dropped. For what an agent remembers between runs use `memory-review`, and for what an answer rests on use `sources`. Installs two files: the view, and `lib/in-view.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<InView
  title="Offer for Nordhafen Clinic"
  limit={200000}
  items={[
    { id: "no-price", kind: "instruction", name: "Leave the price out of the email", from: "Lena", text: "Leave the price out of the email." },
    { id: "tender", kind: "file", name: "Tender from the clinic" },
  ]}
  steps={[
    { id: "read", label: "Read the tender", inView: [{ id: "no-price", size: 24 }, { id: "tender", size: 68200 }] },
    {
      id: "email",
      label: "Wrote the email",
      answer: true,
      inView: [{ id: "tender", size: 21400, shortened: true, text: "Section 4: deliveries before 6:30." }],
      removed: [{ id: "no-price", reason: "To make room for the stock." }],
    },
  ]}
  kept={kept}
  onKeptChange={setKept}
/>
```

- **In view doesn’t mean used.** It shows what the agent could read. Nothing here can tell if it did, and the component says so.
- **Send what the model was really sent.** Save the list for each step on your server at the time. If you don’t have it, leave out `inView`: the step then shows as not recorded, and a change around it is dated to a range of steps.
- Set `answer: true` on every step where the agent answered or did something for good. Only those are checked for missing things.
- Instructions count as important. Set `matters` to change that for any item. An important item that is in no step at all is reported as never in view.
- Sizes come from your app, in the same unit as `limit`. Set `estimated` on guesses, so they show with a ~. Pass `used` with the counted total if your model reports one: what the items don’t explain then shows as a part nobody named.
- If a counted item gets smaller, it shows as shortened, even if you didn’t say so. An estimate is not enough for that.
- `into` names the summary that replaced an item. An instruction that is only in a summary still counts as missed, because the summary may leave it out. The person can read both.
- `onKeptChange` only tells your app what to keep. Your app has to put it in the next step. Once that step is there, the component says if it was kept.
