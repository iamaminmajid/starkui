// docs: together | Agent vote
import { AgentVote } from "@/registry/default/components/agent-vote"

export default function Example() {
  return (
    <AgentVote
      question="When does the container arrive?"
      agents={[
        { id: "tracking", name: "Tracking" },
        { id: "emails", name: "Emails" },
        { id: "port", name: "Port" },
        { id: "weather", name: "Weather" },
      ]}
      answers={[
        { id: "tue", text: "Tuesday" },
        { id: "thu", text: "Thursday" },
      ]}
      sources={[
        { id: "page", title: "Tracking page", excerpt: "Expected on Tuesday." },
        // It only quotes the tracking page, so both count as one source.
        { id: "email", title: "Email from the carrier", excerpt: "“See our tracking page.”", basedOn: "page" },
        { id: "notice", title: "Port notice", excerpt: "Closed until Wednesday." },
        { id: "forecast", title: "Storm forecast", excerpt: "The page did not load.", checked: false },
      ]}
      rounds={[
        {
          id: "1",
          moves: [
            { agentId: "tracking", answerId: "tue", sourceIds: ["page"] },
            { agentId: "emails", answerId: "tue", sourceIds: ["email"], reason: "The carrier confirmed it." },
          ],
        },
        { id: "2", moves: [{ agentId: "port", answerId: "tue", sourceIds: ["page"] }] },
        { id: "3", moves: [{ agentId: "weather", answerId: "thu", sourceIds: ["forecast"], reason: "Storms are likely." }] },
        { id: "4", moves: [{ agentId: "port", answerId: "thu", sourceIds: ["notice"], reason: "The port is closed on Tuesday." }] },
      ]}
    />
  )
}
