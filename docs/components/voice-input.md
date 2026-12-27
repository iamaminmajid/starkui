# Voice Input

Talking to the AI. Your app brings the speech recognition. This component opens the microphone, shows the sound and the words, and never sends the sound anywhere itself. Installs three files: the component, `lib/voice-input.ts` with everything that isn’t React, and `lib/scripted-voice.ts`, a made-up voice for demos and tests.

```tsx
<VoiceInput
  title="What do you need?"
  recognize={({ stream, signal, onWords, onConnection, onError }) => {
    // Your own code, for whichever speech service you use.
    const service = connectToYourService(stream)
    service.on("text", ({ id, words, final }) => onWords({ id, words, final }))
    service.on("reconnecting", () => onConnection("lost"))
    service.on("reconnected", () => onConnection("on"))
    service.on("failed", () => onError("connection"))
    signal.addEventListener("abort", () => service.close())
    // The microphone is off by now. Resolve when the last words have arrived.
    return { finish: () => service.flush() }
  }}
  onSend={({ text, unchecked }) => send(text)}
  soundNote="The sound goes to our servers in Frankfurt."
/>
```

```tsx
// In a prompt box: the small button, with the words above the text.
const box = useRef<PromptBoxHandle>(null)
const voice = useVoiceInput({ recognize, onDone: ({ text }) => box.current?.insert(text) })

<PromptBox
  handle={box}
  voiceInput={<VoiceButton voice={voice} />}
  attachments={voice.open && <VoicePanel voice={voice} className="-mx-3" />}
  blocked={voice.stage !== "idle" && "Finish what you’re saying first."}
  onSend={send}
/>
```

- **Send `final: true` once for each phrase.** Until then its words are gray and can change. Updates to a phrase that is already final are ignored.
- **Pass on what your service isn’t sure about.** A word with `could: ["Tuesday"]`, or with a `confidence` below 0.6, is marked, and the person can pick another one. Change the limit with `unsureBelow`. If your service gives neither, nothing is marked, even if it is wrong.
- `unchecked` has the marked places nobody looked at. What was said while the connection was lost is in the text as “[…]”.
- Pausing really turns the microphone off. Going on opens it again and calls `recognize` again, with `fresh: false`.
- Use `onConnection("waiting")` instead of `"lost"` if your code keeps the sound and sends it later. Then nothing is marked as missing.
- Someone can click the button, or hold it while talking. `holdKey="F8"` adds a key that works anywhere on the page.
- The microphone turns off after 60s without a voice. Change that with `pauseAfter`. Nothing is ever sent without the person.
- Browsers only allow the microphone on https and on localhost. For a certain microphone, pass your own `openMicrophone`.
- The words are not read out by a screen reader while someone talks, because the microphone would hear them. The text gets the focus at the end.
