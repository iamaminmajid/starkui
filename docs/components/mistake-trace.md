# Mistake Trace

For finding out where one wrong answer came from. For a serious problem that is still going on, use `incident-view`; for a single number, use `number-trace`. Installs three files: the screen, `lib/mistake-trace.ts` with the rules, and `lib/mistake-trace-layout.ts`, which places the steps. The two lib files have no React in them, so your server can use the same rules.

```tsx
const [steps, setSteps] = useState<MistakeStep[]>([
  { id: "file", label: "Found the price list", value: "Prices.xlsx", from: [], agentSays: "right" },
  { id: "price", label: "Read the price", value: "€150", expected: "€165", check: "wrong", checkedBy: "Price list 2026", from: ["file"] },
  { id: "quote", label: "Quote for Halden", value: "€18,000", from: ["price"], result: true },
  { id: "shop", label: "Price in the shop", value: "€150", from: ["price"], result: true },
])

<MistakeTrace steps={steps} wrong="quote" onStepsChange={setSteps} person={me.name} />
```

```ts
traceMistake(steps, "quote") // { causes, path, unchecked, reached, unharmed, mayReach }
```

- **List the steps in the order they ran**, with the ids of the steps each one used in `from`. Also list what used the results later, such as emails and saved records. Only what you list can be found.
- **“Started here” needs proof.** It only shows when everything the step was given is known to be right. Until then it says “Probably here”, and names the steps nobody checked.
- `from: []` means that a step used no earlier step. If you leave `from` out, the screen says that it was not recorded, and the cause stays uncertain.
- A `check` without `checkedBy` doesn't count. What the agent thinks goes in `agentSays`, which is shown but never counts either.
- People can check steps that nobody has checked, and take their own check back. Checks from others can't be changed here. Without `onStepsChange`, the screen is read only.
- There can be more than one cause, when separate mistakes ended up in the same answer.
- Nothing is repaired by itself. Use `causes[0].step.id` to run the agent again from there.
- When there is no room for all columns, the steps run from top to bottom.
