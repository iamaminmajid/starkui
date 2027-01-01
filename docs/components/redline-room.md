# Redline Room

For contracts that two companies negotiate, each with its own agent. For one person who edits a draft, use `draft-review`. Installs the room with its parts, the `diff` package, and `lib/redline-room/contract.ts` with the rules. That file has no React in it, so your server can use the same one.

```tsx
<RedlineRoom
  room={roomFor(room, "tenant")}
  you="ida"
  activity={[{ by: "helper", clauseId: "c4", doing: "Reading their wording" }]}
  onAction={async (action) => {
    setRoom(await sendToServer(action))
  }}
/>
```

- **Call `roomFor` on your server before you send a room to a browser.** It takes out the other side’s drafts, doubts and remarks. Hiding them on the screen is not enough.
- Run `applyRoomAction` on your server too, and check there that `by` is really the person who is logged in. `whyRefused` says why an action can’t be done.
- An agent can draft and propose, but only a person can agree. A yes counts for the exact wording, so a later change asks for it again.
- Clauses are tied together by their numbers, such as “clause 8”, and by words a clause defines in quotation marks. Ties in meaning, such as a limit that was worked out from a price, have to come in as `links`. Until a person checks one, it shows as not checked.
- It doesn’t find wrong amounts or unclear wording, and it gives no legal advice.
- Put what the agent couldn’t verify in `doubt`. Only its own side sees it.
- `moves` is the whole history. Only add to it.
- Its title and its bar stay in view while the page scrolls. Below a fixed header of your own, set `--sticky-top` to the height of that header.
