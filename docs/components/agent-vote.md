# Agent Vote

For watching several agents settle on an answer. To let a person decide between the answers, use `agents-disagree` after it. Installs two files: the screen, and `lib/agent-vote.ts` with the rules. It brings `agents-disagree` along, because both read answers the same way. The rules file has no React in it, so your server can use the same one.

```tsx
<AgentVote
  question="When does the container arrive?"
  agents={[
    { id: "tracking", name: "Tracking" },
    { id: "emails", name: "Emails" },
    { id: "port", name: "Port", status: "working" },
  ]}
  answers={[
    { id: "tue", text: "Tuesday" },
    { id: "thu", text: "Thursday" },
  ]}
  sources={[
    { id: "page", title: "Tracking page", excerpt: "Expected on Tuesday." },
    { id: "email", title: "Email", excerpt: "See our tracking page.", basedOn: "page" },
    { id: "notice", title: "Port notice", excerpt: "Closed until Wednesday." },
  ]}
  rounds={[
    {
      id: "1",
      moves: [
        { agentId: "tracking", answerId: "tue", sourceIds: ["page"] },
        { agentId: "emails", answerId: "tue", sourceIds: ["email"] },
      ],
    },
    { id: "2", moves: [{ agentId: "port", answerId: "thu", sourceIds: ["notice"], reason: "The port is closed." }] },
  ]}
/>
```

```ts
toComparedPoint({ id: "day", label: "Arrival" }, answers, rounds, agents) // a point for AgentsDisagree
```

- **It never picks a winner.** It says how many agents lead, and how many sources they rest on.
- **Add a round for each change.** The lines move when `rounds` gets longer. Don’t add moves to a round that is already shown, because its lines then jump.
- Give one source one id. Agents that share a source run on one line and count as one voice.
- Set `basedOn` when a source only repeats another one. Nothing finds that out by itself, so without it both count.
- “It brought no new source” means that an agent changed its answer, but someone had already used everything it relies on. It may have followed the others.
- A source with `checked: false`, or an id that isn’t in `sources`, is no evidence. The same goes for a source that repeats one nobody checked.
- An agent without an answer is named at the end. Pass a move with `answerId: null` and a `reason` to say why.
- The vote is open while one agent has `status: "working"`. What nobody checked is listed once it is over.
- Set `expectedRounds` to leave room on the right. With more rounds than fit, the oldest move out on the left.
