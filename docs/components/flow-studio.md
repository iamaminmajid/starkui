# Flow Studio

For apps where customers build their own automations. Every edit is tested with real work from before, and people see what would end differently before they publish. Installs the editor with its parts, and the files in `lib/flow-studio` with the rules. Those have no React in them, so your server can use them too.

```tsx
<FlowStudio
  published={published}
  defaultDraft={draft}
  onDraftChange={saveDraft}
  kinds={kinds}
  work={yesterday}
  workLabel="48 refund requests from yesterday"
  onPublish={async ({ flow, base, open }) => {
    await publish(flow, base, open)
  }}
/>
```

- **`run` and `ask` must not change anything.** They only say what the step would do. `run` is called on every edit, so it has to be fast and give the same answer for the same data.
- Use `ask` for a step that needs an AI model. It only runs when a person asks for it, because it can cost money.
- A step that can’t be tested, such as a person who decides, needs `unknown` with the reason. Work that reaches it counts as not tested, not as fine.
- Say in `blind` what the test can never show, such as what people answer to an email. `onPublish` gets everything that stayed open in `open`.
- Send `past` with the work if you recorded what really happened. Then the screen says where the test is different from it.
- Refuse a publish on your server if `base` is no longer the version that runs. Somebody else may have published since.
- Keep `kinds` and `work` outside of your component, or they count as new on every render.
- The work is tested in the browser, so send only what this person may see.
- It is 46rem tall. Give it another height with `className`, at least 34rem.
