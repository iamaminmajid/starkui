# Call Review

For checking a phone call a voice agent made or took. For clicks and typing use `screen-replay`. Installs two files: the player, and `lib/call-review.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<CallReview
  title="Leaking dishwasher"
  agent="Phone agent"
  person="Rosa Lind"
  direction="incoming"
  src="/calls/1840.mp3"
  levels={{ agent: agentLevels, person: personLevels }}
  lines={[
    { id: "date", speaker: "person", from: 33, to: 35, words: [{ text: "The", from: 33, to: 33.4 }, { could: ["thirteenth", "thirtieth"], from: 33.4, to: 35 }] },
    { id: "call", speaker: "agent", from: 58.8, to: 65.4, words: "A technician will call you before five today." },
  ]}
  notes={[
    { id: "callback", kind: "promise", line: "call", quote: "will call you before five today", record: "No call is planned for today.", source: "Team calendar" },
  ]}
  gaps={[{ from: 50.4, to: 58, reason: "The phone line dropped out." }]}
  checked={checked}
  onCheckedChange={setChecked}
/>
```

- **Remove card numbers and other private details on your server**, from the audio and from the transcript. The player shows and plays everything it gets.
- **Your app finds the promises and mismatches.** Send them as `notes`. The player finds overlaps, unclear words and missing audio by itself. A note without a `record` says that nobody compared it with your records.
- **Pass on how sure the speech recognition was.** Use `confidence` for each word, `could` if it might be one of several words, and leave out `text` if nobody could make it out. If nothing in the transcript has any of these, the player says that wrong words may not be marked.
- Without `src`, or if the file can’t be loaded, a clock moves through the transcript, and the player says that there is no sound.
- All times are seconds from the start of the audio file. If the audio ends before the call does, the rest is shown as missing.
- For the waveform, decode the file with `decodeAudioData` and run `levelsOf(buffer.getChannelData(0))` for each channel. If both voices are on one channel, pass one list. Without `levels`, the voices are plain blocks, not a made-up waveform.
- It counts as talking over the person if the agent starts at least 0.6s before the person is done, or goes on for at least 1.5s after the person starts. A person who interrupts the agent is not marked.
- The word being said is only marked if it has its own `from` and `to`.
- `openAt` opens it at a line or a note, such as from a run history.
