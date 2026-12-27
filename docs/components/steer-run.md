# Steer Run

Installs two files: the note field with the list of notes, and `lib/steer-notes.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<SteerNotes
  working={working}
  notes={[
    {
      id: "n1",
      text: "Order 40, not 60. And don’t contact Nordbox.",
      when: "sent during step 4",
      read: true,
      points: [
        { id: "amount", text: "Order 40 sets", status: "followed", proof: "The order says 40 sets." },
        { id: "nordbox", text: "Don’t contact Nordbox", status: "not-followed", detail: "the email had already gone out." },
      ],
    },
  ]}
  onTakeBack={(note) => takeBack(note.id)}
  onSettle={(note, point) => settle(note.id, point?.id)}
/>
<SteerBar working={working} onSend={(text) => sendNote(runId, text)} />
```

- **A note is not a stop.** The step that is running still finishes. To prevent something right now, use `run-controls`.
- **"Followed" needs `proof`.** Without it, the point shows as not checked. Take the proof from what really happened, such as the saved order, not from the agent's own summary.
- Set `read` only when the agent has received the note, not when your server has. `points` is what the agent understood, so a person can see when it got the note wrong.
- Keep `working` true while the run is paused. Once it is false, notes without a reply are marked.
- `onTakeBack` must fail if the agent already has the note. The screen then says so.
- In `onSettle`, store who it was and pass the notes back with `settledBy`. Without a point, it is about the whole note.
- `countUnsettled(notes, working)` tells you how much is still open. Use it to warn before an approval.
