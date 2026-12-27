# Undo Log

For undoing one action at a time, while there is still time. To take a whole run back to an earlier point, use `checkpoints`. Installs two files: the screen, and `lib/undo-log.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<UndoLog
  serverTime={serverTime}
  actions={[
    {
      id: "credit",
      label: "Gave Mira Osei €20.00 credit",
      at: "2026-12-26T14:00:00Z",
      undo: { can: "yes", until: "2026-12-26T15:00:00Z" },
      restores: "The €20.00 are taken off the account again.",
      stays: ["Mira already got an email about it."],
    },
    {
      id: "email",
      label: "Emailed 212 customers",
      at: "2026-12-26T13:40:00Z",
      undo: { can: "no", reason: "They already have it." },
      instead: "You can send a correction.",
    },
  ]}
  onUndo={async (action) => {
    const result = await undoOnServer(action.id)
    if (result.tooLate) return { refused: "The credit was already spent." }
    setActions(result.actions) // with `undone: { at, by }` on this one
  }}
/>
```

- **The time on the screen is only a hint.** Check `canUndo()` on your server with its own clock before you undo anything, and ignore a second request for the same action.
- Return `refused` only when you are certain that nothing was undone. If `onUndo` fails, the log says that nobody knows. Store that as `undone: { at, confirmed: false }`, or it is gone after a reload.
- **Leave out `stays` if you don't know what else the action changed.** The log then says so. An empty list means nothing stays.
- If something other than the clock ends it, use `limit`, such as "Until the parcel is packed". Without `until`, the log says that the exact time is not known. Without both, it says there is no time limit.
- Use `can: "unknown"` when you aren't sure. It gets no Undo button.
- `doubt` is what the agent could not check before it acted. It helps a person decide what to undo first.
- It doesn't know if a later action builds on an earlier one. Say so in `stays`, or refuse the undo.
