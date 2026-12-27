# Screen Replay

For looking back at what an agent did on a screen: where it clicked, what it typed and what the screen showed. For a list of past runs use `run-history`, and for a single tool use `tool-call`. Installs two files: the player, and `lib/screen-replay.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<ScreenReplay
  title="Order 40 large lids"
  width={1280}
  height={800}
  frames={[
    { at: 0, page: "sign-in", address: "shop.example/sign-in", content: <img src={first} alt="" /> },
    { at: 9.2, page: "payment", address: "shop.example/pay", content: <img src={second} alt="" /> },
  ]}
  steps={[
    { id: "password", kind: "type", at: 5.4, until: 6.8, name: "Password", target: { x: 320, y: 312, width: 320, height: 42 }, secret: true },
    { id: "order", kind: "click", at: 14, name: "Place order", target: { x: 560, y: 408, width: 320, height: 48 }, check: "This buys 40 lids." },
  ]}
  gaps={[{ from: 20, to: 34, reason: "The browser stopped sending pictures." }]}
  checked={checked}
  onCheckedChange={setChecked}
/>
```

- **Remove private text on your server.** The player hides it, but whatever you send can still be read in the browser. Run `removeSecrets(steps)` first, and black out private details in the screenshots themselves. The cover on top of a picture is only for the eye.
- Typed text is hidden if the field's name sounds private in English, if the text holds a card number, or if the field has no name. For other languages, set `secret: true` yourself.
- Give frames of the same page the same `page`. A private field then stays covered on all of them. Use `covered` for anything else on a picture that nobody should see.
- **Send a frame after every change.** If no new frame comes between a click and the next step, the player says that nothing changed. Set `result: "seen"` if you know better.
- A gap lasts until the next frame, because the old picture may be out of date. The player doesn't show it, and says which actions are only in the agent’s log.
- `check` marks a moment worth a look, such as sending a form. `doubt` is what the agent could not verify.
- Waiting is skipped in about a second, and the player says how much. A gap is never skipped without being shown.
- `openAt` opens it at a step, such as from a run history. `autoPlay` does nothing for people who asked for less motion.
