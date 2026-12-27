# Model Picker

A small button that fits in a prompt box. Its list puts what a model is good for before its name, and draws time and cost as one pair of bars: the shorter the pair, the faster and cheaper. Installs two files: the button with its list, and `lib/model-picker.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<ModelPicker
  models={[
    { id: "wren", name: "Wren", goodFor: "Quick questions", time: 0.9, cost: 0.1, can: { picture: false } },
    {
      id: "alder",
      name: "Alder",
      goodFor: "Everyday work",
      goodAt: ["Writing", "Code"],
      thinking: { short: { time: 8, cost: 1.6 }, long: { time: 21, cost: { value: 3.4, estimated: true } } },
      can: { picture: true },
    },
  ]}
  value={choice} // { model: "alder", thinking: "short" }, or { model: "auto" }
  onValueChange={setChoice}
  auto={{ description: "Picks the cheapest one that can do it", used: { model: "wren", why: "it was a short question." } }}
  levels={[{ id: "short", label: "Short" }, { id: "long", label: "Long" }]}
  needs={hasPicture ? [{ id: "picture", label: "read the attached picture" }] : []}
  onNeedsPlan={(model) => showPlans(model.id)}
  formatCost={(cost) => `€${cost.toFixed(2)}`}
  basis="Cost for 100 answers"
/>
```

```ts
// On the server, before the request goes out. The list alone protects nothing.
if (fitOf(model, needs).state !== "ready") throw new Error("This model can’t take the request")
```

- **Every number comes from you.** Leave out what you didn’t measure, and it says “Not known”. Mark a guess with `estimated`, and it gets a “~” and an outlined bar. A thinking level without its own numbers doesn’t borrow them from another level.
- **Leave a need out of `can` if you don’t know.** The model can still be chosen, with “Not known if it can…” in orange. `false` means it can’t be chosen for this request.
- If the chosen model stops fitting, for example after someone attaches a picture, the button shows a warning. It doesn’t switch the model by itself, so block sending until the person has chosen.
- After an automatic choice, pass the model your server really used. If it didn’t say, pass `used: {}`, and the button says so.
- `time` is in seconds. `cost` can be in any unit, as long as all models use the same one. Say in `basis` what the numbers are for.
- The search field shows from 8 models on. Change that with `searchFrom`.
- Someone can choose a model that isn’t on their plan only if you pass `onNeedsPlan`, and then you decide what happens. Check the plan on your server too.
