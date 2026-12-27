# Conversation

A person's messages and the AI's answers in one thread, without bubbles. Edited messages and new answers become versions, so nothing gets lost. Installs two files: the thread, and `lib/conversation.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const [messages, setMessages] = useState<ConversationMessage[]>([])
const [shown, setShown] = useState<ShownVersions>({})
const thread = readThread(messages, shown)

<Conversation
  messages={messages}
  shown={shown}
  onShownChange={setShown}
  renderAnswer={renderAnswer}
  onEdit={(message, text) => ask(text, parentOf(messages, message.id))}
  onRetry={(message) => answer(parentOf(messages, message.id))}
  onContinue={(message) => continueAnswer(message.id)}
  onStop={(message) => stopAnswer(message.id)}
  onRate={(message, rating) => saveRating(message.id, rating)}
  prompt={<YourPromptBox onSend={(text) => ask(text, thread.at(-1)?.message.id ?? null)} />}
  className="h-dvh"
/>
```

Put what you like inside an answer, such as steps, tool calls and sources. Keep the function outside your component:

```tsx
const renderAnswer = ({ text, status }: ConversationMessage) =>
  text ? <StreamingAnswer text={text} streaming={status === "streaming"} /> : null
```

- **Send the model only what is on screen.** `readThread(messages, shown)` returns exactly those messages. With the whole list, the model also reads what the person replaced.
- **A new version has the same parent as the old one.** Add it to `messages` with `parentOf(messages, message.id)`. The newest version comes on screen by itself. Without versions, leave `parentId` out: messages then follow each other.
- **Say how an answer ended.** Set `status` to `cut-off` or `failed` when it isn't complete, with a `reason`. An answer without a status counts as done, and nobody sees that a part is missing.
- `onContinue` goes on in the same message: set `status` back to `streaming` and add to `text`. It is only offered on the last answer, because later messages rest on the older ones.
- **It needs a height.** It scrolls inside, above the prompt box. New text is followed only while the reader is at the end. Give it a `key` with the id of the conversation, so another one starts fresh.
- **Hundreds of messages stay fast** if `renderAnswer` and the messages that didn't change stay the same between renders. It starts with the last 20 questions and adds older ones as the reader scrolls up, so the browser's page search doesn't find them before that.
- Buttons only show for the functions you pass. If one of them returns a promise that rejects, the person is told, and an edit keeps its text.
- `copyText` changes what is copied, for example to leave out `[[source]]` tags.
