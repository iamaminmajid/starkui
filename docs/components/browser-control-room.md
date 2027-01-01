# Browser Control Room

For agents that work on websites, when a person has to step in for a login, a code or a signature. For a recording of one agent’s screen, use `screen-replay`. Installs the room with its screens, and the files in `lib/browser-control-room` with the rules and the link to Chrome.

```tsx
<BrowserControlRoom
  title="Errands"
  browsers={browsers}
  me={{ id: user.id, name: user.name }}
  renderScreen={(browser, controls) => <RemoteScreen link={links[browser.id]} {...controls} />}
  onTake={async (id) => {
    await pauseAgent(id)
    await setHolder(id, { kind: "person", ...me, since: Date.now() })
  }}
  onHandBack={(id, brief) => resumeAgent(id, briefToText(brief))}
  onCheck={(id, claimId) => saveCheck(id, claimId)}
/>
```

- **Stop the agent in `onTake` before you change `holder`.** Otherwise the agent and the person click at the same time. If `onTake` rejects, nothing changes and its message is shown.
- Your server has to enforce who may take a browser. Hiding the button is not enough.
- `renderScreen` shows the live page. `RemoteScreen` does that for a Chrome you connected to with `connectChrome`. Never open that debugging address to the internet, because it controls the whole browser.
- Ignore every click and key while `driving` is false. Call `report` for what the person does, so the agent can be told.
- **What a person types is never stored**, only in which field and how many characters. The agent gets this as a `Brief` and has to read the page again before it goes on.
- Send `seenAt` with every new picture. After 12 seconds without one, the browser says that its picture is old. `staleAfter` changes that.
- A claim without `checkedBy` shows as not checked, and so does work that ended without a claim.
- Give it a height with `className`. On a phone, the page scrolls instead.
