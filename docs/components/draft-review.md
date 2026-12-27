# Draft Review

Shows exactly what the agent wants to send. The person clicks the text to change it. Every change is marked against the agent's version and can be undone alone.

```tsx
const [text, setText] = useState(original) // { subject: "…", body: "…" }
const [status, setStatus] = useState<ApprovalStatus>("waiting")

<DraftReview
  title="Email"
  details={[{ label: "To", value: "212 customers" }]}
  fields={[
    { id: "subject", label: "Subject" },
    { id: "body", label: "Message", multiline: true },
  ]}
  original={original}
  value={text}
  onValueChange={setText}
  doubts={[{ id: "1", fieldId: "body", text: "until 27 December", note: "No source for this date." }]}
  locked={status !== "waiting"}
/>
<ApprovalBar title="Email 212 people" approveLabel="Send" onStatusChange={setStatus} onApprove={() => send(text)} />
```

- **Send `value`, never `original`.** Always set `locked` too, or the text can still change during the countdown.
- `doubts` marks words the agent could not check. `text` must match the draft exactly. If it doesn't, the warning still shows below the draft.
- A doubt closes when the person changes those words. That means they changed them, not that the new words are right.
- `lib/draft-changes.ts` has no React in it, so your server can store what was changed.
- Plain text only. Formatting, attachments and names filled in per person are not supported yet.
