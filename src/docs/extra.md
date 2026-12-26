What the README doesn't explain for each component on its own. Same form as the README: one heading, then code, then a list.

## agent-steps

```tsx
<AgentSteps
  working={run.status === "running"}
  steps={[
    { id: "1", label: "Read the email", status: "done", seconds: 4 },
    { id: "2", label: "Asked the warehouse", detail: "no answer after 3 tries", status: "failed", seconds: 31 },
    { id: "3", label: "Writing a reply", status: "running" },
  ]}
/>
```

- Send a step when it starts, then send it again with the same `id` when it ends.
- **Keep failed steps in the list.** The folded line doesn't show them in color, only the open list does. Say in the answer what could not be checked too.
- The time in the folded line is the sum of `seconds`. If steps ran at the same time, set `doneLabel` yourself.
- It shows what your app reports. It can't tell if a step really happened.

## sources

```tsx
<SourcesProvider sources={sources}>
  <p>
    The lid is cracked. <SourceTag sourceId="email" />
  </p>
  <SourceList />
</SourcesProvider>
```

- **Set `checked: false` when the agent could not open or read a source.** It then shows in orange as not checked. Without it, a source counts as checked.
- Put the exact passage in `excerpt`, taken from the document by your code. A passage the model wrote from memory proves nothing.
- A tag for an unknown `sourceId` shows nothing, so a made-up source disappears without a warning. Compare the ids on your server if that matters.
- Tags and the list must be inside the same `SourcesProvider`. In a `StreamingAnswer`, write `[[email]]` instead of using the tag.

## streaming-answer

```tsx
<SourcesProvider sources={sources}>
  <StreamingAnswer text={text} streaming={status === "streaming"} />
</SourcesProvider>
```

## approval-bar

```tsx
<ApprovalBar
  title="Refund €84.00"
  description="Can’t be undone."
  approveLabel="Refund"
  onApprove={() => refund(orderId)}
  onReject={() => close(orderId)}
/>
```

## run-list

```tsx
<RunList>
  <RunGroup label="Needs you">
    <RunItem title="Refund Mira Osei" detail="Support, 4 min ago" status="attention" onClick={() => open("r1")} />
  </RunGroup>
  <RunGroup label="Running">
    <RunItem title="Match payments" detail="Step 3 of 5" status="working" active />
  </RunGroup>
</RunList>
```

- It only shows runs. Your app groups them, sorts them and leaves out empty groups.
- **Use `status="attention"` only when a person has to do something.** It is the only status in orange.
- Set `active` on the run that is open now.
- For runs that hang or wait for each other, use `agent-board`. For runs that have ended, use `run-history`.
