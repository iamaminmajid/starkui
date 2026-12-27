# Suggested Prompts

Ideas for what to ask, for the empty start and for after an answer. Each one says what the AI will look at. Installs two files: the lists, and `lib/suggested-prompts.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const box = useRef<PromptBoxHandle>(null)
const [draft, setDraft] = useState(() => newDraft())
const [hidden, setHidden] = useState<string[]>([])

<PromptBox
  handle={box}
  draft={draft}
  onDraftChange={setDraft}
  onSend={send}
  suggestions={
    <SuggestedPrompts
      prompts={[
        { id: "invoice", text: "Compare this invoice with what we ordered", looksAt: ["invoice 2291", "order 40718"] },
        { id: "late", text: "Tell [customer] about the late delivery", looksAt: ["open orders from [customer]"] },
      ]}
      blanks={{ customer: { options: customers } }}
      hiddenIds={hidden}
      onHiddenChange={setHidden}
      onPick={({ text }) => {
        setDraft({ ...draft, text })
        box.current?.focus()
      }}
    />
  }
/>
```

- **It works with any text field.** `onPick` gets the finished sentence in `text`, and what was filled in as `values`. Put it in the field, or send it and set `action="send"`. `action` only changes the icon and the words, so people know what happens before they press.
- **`looksAt` is a promise you have to keep.** Name what your AI will really open, such as "last week's tickets". The component can't check it.
- Words in brackets are blanks. Give a blank `options`, `date`, or both. Without them people type. Nothing can be picked while a blank is empty. A blank in `looksAt` changes along with the text.
- If the AI has no access or only part of the data, set `missing`. It is always visible. With `blocks`, the suggestion can't be picked, and `fixLabel` adds a button that calls `onFix`. Take `missing` away once the access is there.
- With `onSave`, people can keep a suggestion with its blanks filled in, or write their own with the same blanks. Store what you get and pass it back as `saved`. It is plain data. Single days are not kept, because they would soon be old.
- Hiding can always be taken back. People can delete only their own ones, after hiding them, and only with `onDelete`.
- "Other ideas" first goes through the rest of `prompts`. After that it calls `onMore`, where you can ask your model for new ones.
- In a `PromptBox`, the suggestions go away while there is text in the field. Pass `hiddenIds` and `saved` from outside, as above, or hidden ones come back.
- **For after an answer, use `FollowUpPrompts`.** Two or three are enough. Show them once the answer is complete, and stop when `onDismiss` is called. The pressed button goes away then, so move focus to your text field.
