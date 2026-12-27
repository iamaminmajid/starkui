// docs: basics | Voice input
import { useState } from "react"

import { VoiceInput } from "@/registry/default/components/voice-input"
import { scriptedVoice } from "@/registry/default/lib/scripted-voice"

// A made-up voice, so this page doesn’t use your microphone. In your app, leave
// out openMicrophone and pass your own recognize. It gets the live sound as
// session.stream and gives back words with session.onWords.
const voice = scriptedVoice([
  { say: [{ text: "Book a table for" }, { text: "fifteen", could: ["fifty"], first: "fifty" }, { text: "people on Friday," }] },
  { say: [{ text: "somewhere close to the" }, { text: "Alder", confidence: 0.4, first: "older" }, { text: "Inn." }] },
])

export default function Example() {
  const [sent, setSent] = useState("")

  return (
    <div className="space-y-3">
      <VoiceInput title="What do you need?" recognize={voice.recognize} openMicrophone={voice.openMicrophone} onSend={(result) => setSent(result.text)} />
      {sent && <p className="px-1 text-sm text-muted-foreground">Sent: {sent}</p>}
    </div>
  )
}
