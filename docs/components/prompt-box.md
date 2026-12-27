# Prompt Box

The field where someone writes to the AI, in a conversation or above a document. Installs two files: the box, and `lib/prompt-draft.ts` with the rules for the text. The rules file has no React in it, so your server can use the same one.

```tsx
<PromptBox
  answering={answering}
  onSend={(message) => sendToServer(message)}
  onStop={() => stopAnswer()}
  menus={[
    { trigger: "@", label: "People and files", items: (query, signal) => search(query, signal) },
    { trigger: "/", label: "Commands", onlyAtStart: true, items: commands },
  ]}
/>
```

- **End the promise from `onSend` when your server has the message**, not when the answer is done. The field is cleared right away. If the promise rejects, the text comes back. If the person has written something new by then, the failed message waits above the field.
- Set `answering` for as long as the AI answers. Send becomes Stop, and new messages wait in line. One goes out after each answer. After Stop they stay until the person sends them. If your Stop button is somewhere else, or the answer failed, set `holdQueue`.
- Waiting messages are lost when the box leaves the page. To keep them, or the unsent text, pass `queue` and `draft` and store them. Both are plain data.
- `message.mentions` has the `id` of everything that was picked, and its place in the text. Someone can also type "@Lea" by hand, and then there is no mention. Your server has to check that the person may use what they named.
- Long pasted text is in `message.pastes`, not in `message.text`. `draftToText(message)` puts both together for your model.
- For files, use `file-attachments`. Keep them in `draft.attachments`, so they are sent, queued and put back with their message. While one uploads, set `blocked` to the reason.
- `attachments`, `attachButton`, `modelPicker`, `voiceInput` and `suggestions` are empty places for your own parts. Voice input can add text with `handle.current.insert(text)`.
- Enter sends. On touch screens it adds a line instead, because phones have no Shift Enter. ⌘ Enter and Ctrl Enter always send. Change it with `enterSends`.
