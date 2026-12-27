# Agents Disagree

For when several agents or models answer the same question. Installs two files: the screen, and `lib/agent-answers.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const [settlements, setSettlements] = useState<Settlements>({})

<AgentsDisagree
  question="When can we leave the warehouse?"
  agents={[
    { id: "contracts", name: "Contracts", detail: "Read the lease" },
    { id: "finance", name: "Finance", detail: "Read payments and emails" },
  ]}
  sources={[
    { id: "lease-4", title: "Lease", meta: "Section 4", excerpt: "Six months’ notice." },
    { id: "summary", title: "Summary of the lease", excerpt: "Three months’ notice." },
  ]}
  points={[
    {
      id: "date",
      label: "Earliest day we can leave",
      answers: [
        { id: "june", text: "30 June", positions: [{ agentId: "contracts", sourceIds: ["lease-4"] }] },
        { id: "march", text: "31 March", positions: [{ agentId: "finance", sourceIds: ["summary"] }] },
      ],
    },
  ]}
  settlements={settlements}
  onSettlementsChange={setSettlements}
/>
```

```ts
finalAnswers(points, settlements, sources) // text is null while a difference is open
```

- **Your app decides which answers are the same.** If a model does that, pass each agent’s `words` too, so a person can see when two different answers were put together.
- **There is no majority vote.** An open difference has no answer, even if all agents but one agree.
- Give one passage one id. Two agents that read the same passage are one piece of evidence, not two.
- A source with `checked: false`, or an id that isn’t in `sources`, is no evidence.
- A decision stops counting when the text of the picked answer changes. The difference then opens again.
- Set `status: "working"` while an agent is still busy. Nothing can be settled until all have finished or failed.
- A person’s own answer has `hasSource: false` in `finalAnswers`. The screen doesn’t mark it, because they wrote it themselves.
- Set `locked` once something was done with the answers.
