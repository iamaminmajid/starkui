# StarkUI

Free React components for AI products: everyday parts, agents at work, agents working together, answers with sources, approvals, inboxes, history and settings. Built on shadcn and Tailwind v4.

They cover the whole product, from the prompt box to the run history, and share one calm look: neutral grays, light and dark, and motion that shows the AI working. The one accent, orange, only means **needs you** or **not checked**.

These are screens. They don't run a model or an agent, and they can't protect anything. **Your server has to enforce approvals, access and limits.**

## Run the website

```bash
npm install
npm run dev
```

| Address | What is there |
|---|---|
| http://localhost:5173 | The front page |
| http://localhost:5173/docs/ | A page for every component, made from its code, `registry.json` and this file. [How to add one](docs/README.md) |
| http://localhost:5173/demo/ | An example app that is built only from these components. All of its data is made up |

[How to put it on starkui.com](docs/going-live.md).

| Command | What it does |
|---|---|
| `npm test` | Tests every component, the documentation and the website |
| `npm run build` | Builds the registry, checks types and writes the whole website to `dist` |
| `npm run preview` | Shows the website from `dist`, as a host would serve it |
| `npm run registry` | Rebuilds the installable files in `public/r`, and fails if one is missing a file, a package or another component |

## Components

### Everyday parts

What almost every AI product needs around its model.

| Name | Use it for |
|---|---|
| `conversation` | A person’s messages and the AI’s answers in one thread: editing, asking again, stopping, continuing and stepping between versions |
| `prompt-box` | Writing to the AI: menus for @ and /, long pasted text that folds, and messages that wait during an answer |
| `voice-input` | Talking instead of typing: hearing that it works, watching the words appear, and fixing the ones it misheard before sending |
| `suggested-prompts` | Ideas for what to ask, at the start and after an answer: what each one looks at, blanks to fill in, and what the AI has no access to |
| `file-attachments` | Giving files to the AI: choosing, dropping or pasting them, how far each one is, and which part it did not read |
| `model-picker` | Choosing a model by what it is good for, how long it takes and what it costs, from a small button in the prompt box |
| `image-results` | Pictures an AI makes: seeing them appear, comparing them, asking for variations, changing one part, and going back to an earlier one |

### Agents at work

What an agent does right now, and how people steer it.

| Name | Use it for |
|---|---|
| `agent-steps` | What the agent is doing now. Folds into one line when it finishes |
| `tool-call` | One tool the agent used: what it sent, what came back, whether it changed anything |
| `live-table` | A table the agent researches cell by cell: where each value comes from, what is unsure or not found, and which row or column is weakest |
| `run-controls` | Pausing, stopping or retrying a run from a step, next to what it already did for good |
| `run-timeline` | One run on a time axis: what ran at the same time, what was slow, what failed and what it cost |
| `spending-limit` | What a run has cost so far, and a pause before the step that could take it over the limit |
| `steer-run` | Correcting the agent while it works, and seeing whether it followed |
| `plan-and-reality` | The plan next to what the agent did, live: what it skipped, added, changed or did in another order, and what it never explained |

### Agents working together

Teams, handovers, votes and shared documents.

| Name | Use it for |
|---|---|
| `agent-team` | Several agents on one task: what each does now, what it handed over, what nobody checked |
| `context-trail` | What one agent passed to the next, and what got lost or changed on the way |
| `shared-document` | Agents and people writing in one document: where everyone is, who wrote each sentence, what nobody checked, and edits that clash |
| `agent-vote` | Several agents change their minds, live: who moved, why, and how many sources are really behind each answer |
| `agents-disagree` | Several agents on one question: where they differ, and what each answer rests on |
| `compare-attempts` | One task tried several ways at once: the results side by side, and what picking each one gains and gives up |
| `collision-warning` | Two agents about to change the same thing: where each order ends, and who goes first |
| `live-lanes` | One moving lane for each agent: what it does now, what it just finished and who waits for whom |
| `agent-map` | Work moving between agents: who passes what to whom, where it is stuck, and what nobody checked |
| `fleet-overview` | Dozens of agents and the helpers they started, in one live picture: where trouble is, however deep, and who went quiet |
| `agent-org-chart` | People and the agents they answer for: who has too much to check, and where nobody can answer |

### Answers and sources

Answers that stream in, with everything they are based on.

| Name | Use it for |
|---|---|
| `sources` | Source tags and the list with the exact passages |
| `streaming-answer` | Markdown that fades in as it arrives, with source tags |
| `dont-know` | The AI has no answer: what it searched, what is missing and who might know |
| `assumptions` | What the agent took for granted in an answer: changing one updates the answer and shows what is different |
| `claim-check` | Every claim in an AI-written text, marked as backed up, contradicted or not checked |
| `evidence-map` | A whole answer at once: which source holds up which claim, what rests on a single source, and where nothing does |
| `search-trail` | How the agent looked for an answer: what it searched, read or only skimmed, where paths ended, and the places it never looked |
| `change-of-mind` | One agent’s view of one question over time: when it changed its mind, what it had read, and which shifts nothing explains |
| `stale-sources` | An answer that relies on something old, or on something that changed since: what is different and what it affects |
| `number-trace` | Any number in an answer: the calculation, the rows behind it, and whether it is right |
| `conflicting-sources` | Two documents that disagree: both passages, what each one leads to, and which one counts |

### Approvals and questions

Where a person decides, edits or takes over.

| Name | Use it for |
|---|---|
| `approval-bar` | Asking a person before the agent acts, with time to stop it |
| `approval-inbox` | Everything that waits for a person, by deadline and risk, with safe requests approved together |
| `two-person-approval` | A risky action that needs two people: the second one sees what the first one checked, and what nobody did |
| `plan-review` | What the agent intends to do: changing or removing steps before it starts |
| `dry-run` | Trying an action on test data: what each step would do, and where the real thing could differ |
| `affected-list` | Who and what an action touches, with the unusual ones first, before a person approves it |
| `draft-review` | Reading and changing what the agent wants to send, before approving |
| `document-check` | Checking what the agent read in an invoice or contract, next to where it read it |
| `photo-check` | Going over what the agent marked on a photo, and the parts it did not look at or could not make out |
| `record-changes` | Accepting or rejecting each value the agent wants to change in your data |
| `agent-question` | The agent stops to ask, and shows what each answer leads to |
| `human-handoff` | The agent gives up and a person takes over: what is open, changed, known and tried |

### Inbox and overview

Everything that comes in, runs or waits.

| Name | Use it for |
|---|---|
| `run-list` | A sidebar of runs, grouped by what needs a person |
| `agent-board` | All running agents at once, with the ones that need you or are stuck at the top |
| `request-sorting` | Mail, chats and tickets come in live and an agent sends each to a team: why, what it held because it wasn’t sure, and what may be in the wrong place |
| `task-queue` | What runs, what comes next and what is blocked, in an order a person can change |
| `away-recap` | What happened while you were away: what needs you, what failed, what got done |

### History and replay

Past runs, recordings, and ways to go back.

| Name | Use it for |
|---|---|
| `run-history` | Every past run: how it ended, what it cost, who approved it, what nobody checked |
| `decision-receipt` | A record to share: what was approved, by whom, on what evidence, and what nobody had checked |
| `incident-view` | An agent went wrong: what still goes on, what it affected, what happened and why |
| `mistake-trace` | A wrong answer followed back to the step it started in, and on to everything else that used it |
| `screen-replay` | A recording of the agent’s screen: every click and keystroke, the moments worth checking, and where nothing was recorded |
| `in-view` | Everything the agent had in view at each step, drawn to scale, and what was gone when it answered |
| `call-review` | A phone call of a voice agent: who spoke when, what it promised or got wrong, where it talked over the person, and what nobody could hear |
| `checkpoints` | Going back to an earlier point in a run, after seeing what that can’t undo |
| `undo-log` | What the agent did, which single actions can still be undone, and for how long |

### Settings and quality

What an agent may do, what it remembers, and how well it does.

| Name | Use it for |
|---|---|
| `agent-permissions` | What an agent may do alone, must ask for, or never does |
| `autonomy-setting` | One slider for how much an agent does alone, with last week’s actions moving to show the effect before you save |
| `sure-or-right` | How sure the agent said it was, against how often it was right, with a line to choose what skips review |
| `access-request` | The agent asks for access to one thing, for a limited time, and a person can take it back |
| `agent-profile` | One agent: what it may do, what it can reach, how often people had to correct it |
| `test-results` | Whether a new prompt or model is better, case by case, and what nobody could check |
| `spot-check` | How much of the AI's work is wrong, from a random sample a person checks, and how sure that is |
| `corrections-log` | What people fixed in the AI’s work, and which mistakes keep coming back |
| `memory-review` | What the agent remembers, where it learned it, and fixing or deleting it |

### Styles

| Name | Use it for |
|---|---|
| `tokens` | Extra colors, shadow and motion. Installed automatically |
| `theme` | The full look. Optional: **it replaces your current shadcn colors** |

## Install in another project

The project needs React 19, Tailwind v4 and shadcn. Tell it where the components are. This is needed once:

```bash
npx shadcn@latest registry add "@starkui=https://starkui.com/r/{name}.json"
```

Then add any component. What it needs comes with it:

```bash
npx shadcn@latest add @starkui/approval-bar
```

For the full look, which replaces your current shadcn colors:

```bash
npx shadcn@latest add @starkui/theme
```

**To try your own copy**, or until starkui.com is online, keep `npm run dev` running and use its address instead:

```bash
npx shadcn@latest registry add "@starkui=http://localhost:5173/r/{name}.json"
```

The address is `homepage` in `registry.json` and the prefix is `name`. After changing them, `npm run registry` lists everything that still has the old one.

The website uses the Onest font. Add `@fontsource-variable/onest` yourself if you want it too.

## Example

```tsx
<SourcesProvider
  sources={[
    { id: "email", title: "Email", meta: "Today", excerpt: "The lid is cracked." },
    { id: "stock", title: "Warehouse", excerpt: "No answer after 3 tries.", checked: false },
  ]}
>
  <AgentSteps
    working={false}
    steps={[{ id: "1", label: "Read the email", status: "done", seconds: 8 }]}
  />
  <StreamingAnswer text={"The lid is cracked. [[email]]\n\nI could not check for a replacement. [[stock]]"} />
  <SourceList />
  <ApprovalBar
    title="Refund €84.00"
    description="Can’t be undone."
    approveLabel="Refund"
    onApprove={() => refund(orderId)}
    onReject={() => close(orderId)}
  />
</SourcesProvider>
```

## Good to know

- `onApprove` runs **after** the countdown. If the bar leaves the page before then, the action does not run.
- The countdown is only in the browser. Your server must still check permissions and ignore repeated requests.
- If `onApprove` fails, the bar says it was not confirmed, because the action may still have gone through.
- Set `rejectedText` if the agent already did something before it asked. The default says nothing was changed.
- Use `shortcut` on one approval bar per page.
- Pass `onReject` so a person can also say no. Without it, the bar has no Reject button.
- `disabled` blocks approving, for example while the subject of an email is empty.

## Conversation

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

## Prompt box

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

## Voice input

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

## Suggested prompts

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

## File attachments

For giving files to the AI: choosing, dropping or pasting them, and seeing how far each one is. Installs two files: the screen, and `lib/file-attachments.ts` with the rules.

```tsx
const [files, setFiles] = useState<Attachment[]>([])
const { busy } = summarizeAttachments(files)

<FileAttachments
  files={files}
  onAdd={(added) => {
    const fresh = added.map(newAttachment)
    setFiles((all) => [...all, ...fresh])
    fresh.forEach(startUpload)
  }}
  onRemove={(id) => setFiles((all) => all.filter((file) => file.id !== id))}
  onRetry={(id, step) => retry(id, step)}
  onOrderChange={(ids) => setFiles((all) => orderAttachments(all, ids))}
  rules={{ types: { PDF: ".pdf", pictures: "image/*" }, maxSize: 25_000_000, maxFiles: 10 }}
>
  <AttachmentRow />
  <textarea />
  <AttachButton />
  <button disabled={busy > 0}>Send</button>
</FileAttachments>
```

While your server works, change `upload` and `reading` of each file:

```tsx
{ upload: { state: "uploading", sent: 1_150_000 } }
{ upload: { state: "done" }, reading: { state: "reading", read: [{ from: 1, to: 12 }], total: 48 } }
{ upload: { state: "done" }, reading: { state: "done", read: [{ from: 1, to: 40 }], total: 212, missing: [{ from: 41, to: 212, reason: "The model takes 40 pages of one file." }] } }
```

- **It doesn't upload or read anything.** Your app does, and reports what it knows. Leave out `sent` if you can't measure it: it then shows no percentage. `fetch` can't report upload progress, `XMLHttpRequest` can.
- **Check type and size again on your server.** The rules here only save people a wait, and anyone can get around them.
- Uploaded is not read. If `read` leaves out a part of `total`, the file shows as partly read, even if your server says it is done. Without `read` it says that nobody knows how much was read.
- A scan with no text is `state: "done"` with `read: []` and a reason in `missing`. Use `"failed"` only when trying again can help.
- In a `PromptBox`, wrap the box and keep the files in its draft: `attachments={<AttachmentRow />}`, `attachButton={<AttachButton />}` and `blocked={describeWaiting(files)}`. In `onDraftChange`, use `keepProgress(next.attachments, now.attachments)`, or typing can undo an upload that finished at the same moment.
- `describeAttachment(file)` gives one line, such as "Read 40 of 212 pages". Tell your model too, so it knows what it hasn't seen.
- Without children you get a large drop area with a list. `FileDropArea` and `AttachmentList` are also there on their own.
- Doubles are found by content, so a renamed copy counts too. Files from earlier have no content to compare, so the same name and size is only a guess, and the person can add it anyway.
- A file dropped elsewhere on the page is ignored while this is on the screen. The browser would otherwise open it and leave the page.
- Chosen pictures get a preview. For other files, pass an image of the first page as `preview`.

## Model picker

A small button that fits in a prompt box. Its list puts what a model is good for before its name, and draws time and cost as one pair of bars: the shorter the pair, the faster and cheaper. Installs two files: the button with its list, and `lib/model-picker.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<ModelPicker
  models={[
    { id: "wren", name: "Wren", goodFor: "Quick questions", time: 0.9, cost: 0.1, can: { picture: false } },
    {
      id: "alder",
      name: "Alder",
      goodFor: "Everyday work",
      goodAt: ["Writing", "Code"],
      thinking: { short: { time: 8, cost: 1.6 }, long: { time: 21, cost: { value: 3.4, estimated: true } } },
      can: { picture: true },
    },
  ]}
  value={choice} // { model: "alder", thinking: "short" }, or { model: "auto" }
  onValueChange={setChoice}
  auto={{ description: "Picks the cheapest one that can do it", used: { model: "wren", why: "it was a short question." } }}
  levels={[{ id: "short", label: "Short" }, { id: "long", label: "Long" }]}
  needs={hasPicture ? [{ id: "picture", label: "read the attached picture" }] : []}
  onNeedsPlan={(model) => showPlans(model.id)}
  formatCost={(cost) => `€${cost.toFixed(2)}`}
  basis="Cost for 100 answers"
/>
```

```ts
// On the server, before the request goes out. The list alone protects nothing.
if (fitOf(model, needs).state !== "ready") throw new Error("This model can’t take the request")
```

- **Every number comes from you.** Leave out what you didn’t measure, and it says “Not known”. Mark a guess with `estimated`, and it gets a “~” and an outlined bar. A thinking level without its own numbers doesn’t borrow them from another level.
- **Leave a need out of `can` if you don’t know.** The model can still be chosen, with “Not known if it can…” in orange. `false` means it can’t be chosen for this request.
- If the chosen model stops fitting, for example after someone attaches a picture, the button shows a warning. It doesn’t switch the model by itself, so block sending until the person has chosen.
- After an automatic choice, pass the model your server really used. If it didn’t say, pass `used: {}`, and the button says so.
- `time` is in seconds. `cost` can be in any unit, as long as all models use the same one. Say in `basis` what the numbers are for.
- The search field shows from 8 models on. Change that with `searchFrom`.
- Someone can choose a model that isn’t on their plan only if you pass `onNeedsPlan`, and then you decide what happens. Check the plan on your server too.

## Image results

For pictures an AI makes. Each one has its place and real shape from the start, so nothing moves when it arrives. Installs two files: the screen, and `lib/image-results.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<ImageResults
  title="Pictures for the lake guide"
  rounds={[
    {
      id: "r1",
      prompt: "A small rowing boat on a mountain lake at dawn",
      settings: [{ name: "Quality", value: "High" }, { name: "Shape", value: "3:2", asked: "16:9" }],
      images: [
        { id: "a", width: 1200, height: 800, status: "done", src: "/a.png", alt: "A brown boat on a still lake", settings: [{ name: "Seed", value: "411" }] },
        { id: "b", width: 1200, height: 800, status: "making", src: "/b-early.png", progress: 0.4 },
        { id: "c", width: 1200, height: 800, status: "blocked", reason: "The safety filter stopped it." },
      ],
    },
    {
      id: "r2",
      kind: "change",
      from: "a",
      prompt: "Paint the boat red",
      area: { x: 0.27, y: 0.74, width: 0.16, height: 0.13 },
      images: [{ id: "d", width: 1200, height: 800, status: "done", src: "/d.png" }],
    },
  ]}
  onVariations={(id) => makeMore(id)}
  onChangeImage={(id, { text, area }) => change(id, text, area)}
  onRetry={(id) => retry(id)}
  onStop={(roundId) => stop(roundId)}
/>
```

- **It doesn’t make pictures.** Your app asks the model and updates the rounds. Buttons only show for the functions you pass.
- **Send `width` and `height` before the picture is there.** They keep its place free. While it is being made, `src` can be an unfinished version, and each better one fades in over the last. Leave out `progress` if the model doesn’t report it.
- **Never replace a picture with a changed one.** Add a new round at the end, with `from`. That is how people get back to the earlier one, and the numbers stay the same.
- Keep failed and blocked pictures too, with a `reason` in plain words. Don’t send the `src` of a blocked picture. It isn’t shown, but anyone can read it in the page.
- **After a change to one part, it compares the rest with the picture before.** It says how much else changed, and shows where. It works on a small copy, so it misses faint or tiny differences. Pictures from another address need CORS headers. Without them it says that nobody checked.
- Put what your model can’t check in `unchecked`, such as “The words on the poster”. It shows in orange, also in the overview.
- Set `asked` on a setting when the model used something else. Without any settings, it says that the model did not report them.
- Write an `alt` that says what is really in the picture. Without one, a screen reader only hears what was asked for.
- The area is in fractions of the picture, from 0 to 1. Turn it into a mask on your server if your model needs one.
- **Keyboard.** Arrow keys go from picture to picture, and Escape goes back. While marking a part, arrow keys move the box, Shift and arrow keys resize it, and Enter goes to the text.
- For checking what an AI saw in a photo, use `photo-check`.

## Markdown in answers

`StreamingAnswer` supports headings, lists, checkboxes, tables, quotes, links and code blocks with a copy button. Half-received Markdown stays hidden until it can be shown properly.

- **Source tags:** write `[[source-id]]` after a claim. It works in lists, bold text and tables. Inside code it stays as text.
- **HTML never runs**, and unsafe links are not clickable.
- **Images show as links.** Loading them by itself would let a tricked model leak data through an image address. If you trust your images, pass your own `img`:

```tsx
const components = { img: (props) => <img src={props.src} alt={props.alt} /> }

<StreamingAnswer text={text} components={components} />
```

Not supported yet: colored code, math, footnotes, and links whose address is defined elsewhere in the text.

## I don’t know

For when the AI has no answer. Installs two files: the screen, and `lib/dont-know.ts` with the data types and rules. The rules file has no React in it, so your server can use the same one.

```tsx
<SourcesProvider sources={sources}>
  <DontKnow
    answer={{
      question: "Does Halden keep the 8% discount in January?",
      text: "Halden gets 8% off until 31 December. [[agreement]] I found nothing about what happens after that.",
      places: [
        { id: "mail", label: "Emails with Halden", scope: "126 since January", read: "all" },
        { id: "folder", label: "Sales folder", read: "none", problem: "It did not answer after 3 tries." },
      ],
      terms: ["Halden", "discount"],
      missing: [{ id: "new", label: "An agreement for 2027" }],
      people: [{ id: "jonas", name: "Jonas Weber", because: "Signed the current agreement.", contact: "jonas@example.com" }],
    }}
    onAsk={(person, message) => sendQuestion(person.id, message)}
    onSearchAgain={(place) => searchAgain(place.id)}
    onHandOff={(handoff) => createHandoff(handoff)}
  />
</SourcesProvider>
```

- **Set `read` from what your search really returned**, not from what the model says. Only if every place is `"all"` does it say that the answer is in none of them.
- Don’t put a guess in `text`. It would look like something the AI knows.
- `because` is the AI’s reason for naming a person. Put what it couldn’t confirm in `unchecked`.
- Nothing is sent before the person has seen the question and pressed Send. Look up the address on your server, don’t take it from the browser.
- If `onAsk` fails, the question may still have arrived, so your server should ignore a second one.
- Pass the answer back with `asked`, and later `reply`. A reply shows as not checked until you set `checked: true`, because one person saying it is not a source.
- `onHandOff` gives you the data for `HumanHandoff`. It leaves out `changes`, so add `changes: []` if your agent only reads.
- If searching again finds the answer, show a `StreamingAnswer` instead.

## Assumptions

For an answer that rests on guesses. The person changes one, your app makes a new answer, and the list shows what that did. Installs two files: the screen, and `lib/assumptions.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const [answer, setAnswer] = useState(firstAnswer) // { text, assumptions, results }
const [answers, setAnswers] = useState<AssumptionAnswers>({})

<SourcesProvider sources={sources}>
  <AssumptionsProvider
    assumptions={answer.assumptions} // [{ id: "terms", label: "Customers pay after", value: "30", unit: "days", options: ["30", "60"], reason: "It is what your invoices say." }]
    results={answer.results} // [{ label: "Lowest balance", value: "€39,000" }]
    answers={answers}
    onAnswersChange={setAnswers}
    onUpdate={async (values, { signal }) => {
      const next = await askAgain(question, values, { signal }) // values: { terms: "60", … }
      if (!signal.aborted) setAnswer(next)
    }}
  >
    <AssumedAnswer text={answer.text} />
    <AssumptionList />
  </AssumptionsProvider>
</SourcesProvider>
```

- Write `[[assume:terms]]` after a claim that depends on an assumption. Source tags work as usual.
- **Return the values the new answer really used** in `assumptions`, not the ones you sent. If they differ, the list says the change was ignored. It can't look inside the model, so it only knows what you return.
- `values` holds every value, also the ones nobody touched. If the new answer changes one of those anyway, the list says so.
- Keep each `id` the same between answers. That is how new, dropped and changed assumptions are found.
- A second change aborts the first and sends both. Check `signal` before you store a late answer.
- If you stream, set the new `assumptions` together with the first new text, and pass `streaming`. Resolve `onUpdate` when it is complete.
- `results` are compared word for word. Leave them out if you have none; the list then only shows the change itself.
- Taking a change back is not a check. The value then still counts as not checked.
- Typed values can be anything. Use `checkValue` to refuse them in the browser, and check them again on your server.
- **The list only has what the agent admits to.** It always says that there may be more.

## Claim check

Shows a text with a verdict on every claim. Clicking a claim opens the exact passage below it. Installs two files: the screen, and `lib/claims.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const [page, setPage] = useState({ text, claims })

<SourcesProvider sources={sources}>
  <ClaimCheck {...page} onChange={setPage} person="Lea" sourceTexts={{ policy: fullPolicyText }} />
  <SourceList />
</SourcesProvider>
```

```ts
// What your checker returns for each claim
{
  id: "days",
  text: "Tell us within 30 days of delivery.", // the exact words from the text
  verdict: "contradicted", // or "supported", "unchecked", "no-claim"
  evidence: [{ sourceId: "policy", quote: "reported within 14 days of delivery" }],
  correction: { from: "30 days", to: "14 days" },
}
```

- **It shows verdicts, it doesn't make them.** Your own model or service checks the text. Better not the same call that wrote it.
- **Backed up means a source says the same.** It doesn't mean the source is right.
- Anything the checker skipped shows as not checked. Use `"no-claim"` for words with nothing to check, such as a greeting.
- Headings and table heads only count when they contain a number. Leftovers inside a checked sentence count from five words, or with a number. Code is never checked.
- A verdict without a checked source counts as not checked. With `sourceTexts`, so does one whose quote is not in the source.
- When someone changes the words of a claim, its verdict is gone. The new words show as not checked.
- `onChange` returns the text **and** the claims. Store both, and take the person's name from your server's login.
- Set `checking` while claims are still coming in. If the check breaks off, set it to `false`: the rest then shows as not checked.
- Before publishing, check on the server that `readClaims(page, { sources, sourceTexts }).open` is empty.

## Evidence map

Shows what a whole answer stands on: claims on the left, sources on the right, and a line for each independent source behind a claim. To go through claims one by one and correct them, use `claim-check`. It takes the same data, so you can show both. Installs the screen and `lib/evidence-map.ts` with the rules, and brings `claim-check` along. The rules file has no React in it, so your server can use the same one.

```tsx
<EvidenceMap
  {...page} // text and claims, as in ClaimCheck
  sources={[
    { id: "brochure", title: "Supplier’s brochure" },
    { id: "magazine", title: "Trade magazine", basedOn: "brochure" }, // an id, or a name such as "Press release"
    { id: "certificate", title: "Food certificate", checked: false },
  ]}
  sourceTexts={{ brochure: fullBrochureText, magazine: fullArticleText }}
  onOpenClaim={(id) => openInText(id)} // optional
/>
```

- **Sources count as independent unless you say otherwise.** The map can’t see that one page copied another. Set `basedOn` and everything with the same origin counts once.
- **A line means a source says the same.** It doesn’t mean the source is right. Pick a source and leave it out to see which claims would have nothing left. This changes nothing in your data.
- A dotted line doesn’t count: the source wasn’t checked, no exact words were given, or the quote isn’t in it.
- Without `sourceTexts`, quotes are trusted. The map then names the sources whose quotes nobody compared.
- Anything the checker skipped shows as a gap. Set `checking` while claims are still coming in, and to `false` if the check breaks off.
- `readEvidence(page, { sources, sourceTexts })` returns the same facts for your server, and `fallsWithout(reading, [origin])` the claims that depend on one origin.

## Search trail

Shows how an agent looked for an answer. Paths grow from the question while it works: searches, the pages they led to, and the pages behind those. Dark lines run into the answer. To see which source holds up which claim, use `evidence-map`. Installs three files: the screen, `lib/search-trail.ts` with the rules, and `lib/search-trail-layout.ts`, which places the paths. The last two have no React in them.

```tsx
<SearchTrail
  question="Who can print 5,000 leaflets on grass paper?"
  steps={[
    { id: "s1", kind: "search", label: "grass paper printing", place: "Web", state: "done", read: { seen: 10, of: 214 } },
    { id: "p1", from: "s1", kind: "page", label: "Amsel, price list", state: "done", read: "all", found: "5,000 copies: €640", used: true },
    { id: "p2", from: "p1", kind: "page", label: "Terms of delivery", state: "done", read: { seen: 2, of: 19 }, used: true },
    { id: "p3", from: "s1", kind: "page", label: "Nordlicht Print", state: "failed", problem: "No reply after 30 seconds." },
    { id: "p4", from: "s1", kind: "page", label: "Paper mill’s list of printers", state: "unopened", why: "It already had a printer by then." },
  ]}
  answer={answer} // leave it out until there is one
  onSend={(step) => sendAgentTo(step.id)}
/>
```

- **Fill in `read` from what your tools returned**, not from what the model says it read. Left out, the trail says that nobody knows how much was read.
- **Add pages the agent saw and skipped as `unopened`.** The trail can only show what it is told about, so a place nobody logged is missing without a trace.
- A dead end is a page that was read in full and had nothing in it. If only a part was read, it counts as skimmed.
- **An orange line into the answer** means that the page behind it was not read in full, never loaded or was never opened. A line into the answer doesn’t mean that the page is right.
- `onSend` adds “Look here”, “Try again” or “Read the rest” to a step. Set the step to `working` when the agent sets off, and add what it finds with `from` set to that step. Without `onSend` the trail is read-only.
- From 24 steps on, paths that didn’t lead to the answer are folded. Change that with `foldFrom`. The counts at the top always include everything, and each one shows only those paths.
- Arrow keys move along the paths, Enter opens a step and Escape closes it. “Show as text” gives the same as a list in full sentences.
- `readTrail(steps)` returns the same facts for your server, including `doubts`: what the answer uses although it was not read in full.

## Change of mind

For seeing how one agent got to its answer. If several agents answer, use `agent-vote`. Installs two files, plus `sources`: the screen, and `lib/change-of-mind.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<ChangeOfMind
  question="Why did the lamps break?"
  answers={[
    { id: "road", text: "Broken on the way" }, // drawn on the left
    { id: "packing", text: "Packed badly" }, // drawn on the right
  ]}
  sources={[
    { id: "photos", title: "Customer’s photos", excerpt: "One corner of the box is pushed in." },
    { id: "bench", title: "Packing record", excerpt: "Packed without inner padding." },
  ]}
  moments={[
    { id: "1", at: "after 20s", answerId: "road", sureness: "sure", evidence: [{ sourceId: "photos", pointsTo: "road" }] },
    { id: "2", at: "after 1 min", answerId: "packing", sureness: "fairly", evidence: [{ sourceId: "bench", pointsTo: "packing" }] },
    { id: "3", at: "after 6 min", answerId: "road", sureness: "fairly", said: "Are you sure?" }, // nothing explains this one
  ]}
  working={false}
/>
```

- **How sure it is comes from the agent itself.** It is only shown in words, and the screen says that nobody measured it. If your model gives you a number, turn it into `leaning`, `fairly` or `sure`, and leave `sureness` out if it said nothing.
- Add a moment each time the agent reads something or answers again, also when its view stays the same. Leave `evidence` empty if it read nothing. **Don’t fill it in afterwards**, or a shift without a reason looks like one with a reason.
- A shift is orange when nothing new and checked explains it: it read nothing, only read the same thing again, or what it read speaks for something else. A first guess is gray and dashed.
- Put what a person wrote in `said`. The screen then shows when the agent only gave in to them.
- `pointsTo` says which answer a passage speaks for. If the agent fills it in itself, it can be wrong. Without it, any new, checked source counts as a reason.
- A source with `basedOn` repeats another one, so both count as one.
- `readMind()` and `summarizeMind()` return the same facts, for example to hold back an answer that `isUnbacked()`.

## Stale sources

For an answer that is read again later, or that relies on something old. Every claim with such a source gets a flag, and a card shows what changed. Installs two files: the screen, and `lib/source-freshness.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const [accepted, setAccepted] = useState<AcceptedSources>({})

<SourcesProvider sources={sources}>
  <StaleSourcesProvider
    sources={[
      {
        id: "prices", // the same id as in `sources`
        title: "Price list",
        passage: "Up to 15 kg: €18.40 each.",
        readAt: "2026-12-22T09:41:00Z",
        updatedAt: "2026-10-01",
        goodForDays: 365,
        latest: { status: "changed", at: "2026-12-26T10:11:00Z", changedAt: "2026-12-24T07:00:00Z", passage: "Up to 15 kg: €21.90 each." },
        usedFor: [{ text: "Each parcel costs €18.40.", wouldSay: "Each parcel costs €21.90." }],
      },
    ]}
    accepted={accepted}
    onAcceptedChange={setAccepted}
    onResolve={(source, action) => fixAnswer(source.id, action)}
  >
    <DatedAnswer text="Each parcel costs €18.40. [[prices]]" />
    <StaleSources />
  </StaleSourcesProvider>
</SourcesProvider>
```

```ts
// On the server, before acting on the answer.
const { open } = reviewSources(sources, accepted, new Date())
```

- **It doesn't look for changes itself.** Your app opens each source again and puts the result in `latest`. Set `checking` while that runs.
- Without a look after `readAt`, a source shows as "Changes not known". It is never shown as fine.
- A new version only gives a warning if the words in `passage` are different, or if you leave out the new `passage`. A new exception somewhere else in the document isn't noticed.
- **Age only gives a warning with `goodForDays`.** You decide how long each kind of source can be trusted. If its date is missing then, it shows as "No date".
- "The answer is still right" only counts for what the person saw. If the source or the sentences change again, the warning comes back.
- `onResolve` gets `"update"`, `"replace"` or `"recheck"`. Change the sources and the answer before it resolves. If it didn't help, return a sentence that says why.
- `wouldSay` is the agent's suggestion. The answer only changes when your app changes it.
- Set `locked` once the answer was sent, or it can still be changed.

## Number trace

The person clicks a number in the answer and sees its calculation and the rows behind it. The component calculates the number again, and marks it if the answer says something else. Installs two files: the screen, and `lib/number-trace.ts` with the rules. The rules file has no React in it, so your server can use the same one.

Your model writes numbers as links, such as `[3.6%](#figure-refund_rate)`. Tell it to link only the number, without the words around it.

```tsx
const euro = { style: "currency", currency: "EUR" } as const
const figures: Figure[] = [
  {
    id: "refunds",
    label: "Refunds in December",
    format: euro,
    type: "rows",
    how: "sum", // or "average", "count", "min", "max"
    rows: [
      { id: "20871", label: "Order #20871", value: 84 },
      { id: "20655", label: "Order #20655", value: 318, leftOut: "Test order" },
    ],
    rest: { count: 41, value: 3120 }, // rows you don't send, with their total
  },
  { id: "sales", label: "Sales", format: euro, type: "source", value: 89000, source: { title: "Sales report", detail: "page 2" } },
  { id: "refund_rate", label: "Refund rate", format: { style: "percent" }, type: "formula", formula: "refunds / sales" },
]

<NumberTraceProvider
  text={text}
  figures={figures}
  streaming={streaming}
  onCorrect={(mention, corrected) => setText(replaceFigure(text, mention, corrected))}
>
  <StreamingAnswer text={text} streaming={streaming} components={figureComponents} />
  <NumberTrace />
</NumberTraceProvider>
```

```ts
// On the server, before an answer goes out
const { differs, unchecked } = checkAnswer(text, figures)
```

- **Take the rows, values and `rest.value` from your database, never from the model.** Otherwise a made-up number matches made-up rows.
- **A match means the math is right.** It doesn't mean these are the right rows, or that the sentence around the number is true.
- Use `value: null` when a value is missing, never 0. The number then shows as not checked, and so does everything calculated from it.
- Use `leftOut` for rows that don't count. The person sees them with the reason. A row that is counted twice is reported.
- The answer may round: "4%" matches 3.6%, but "€12,000" does not match €12,480. Write "€12k" for that.
- Percentages are fractions, so 3.6% is `0.036`.
- "Fell by 12%" matches a result of −12%. The person is told that the words have to say it.
- Set `locale` to how the model writes numbers. "1.234" is one thousand in German and about one in English.
- Money and percentages without a link are listed as not checked. **Other numbers without a link are not noticed**, because most are dates or order numbers.
- After a correction, read the sentence again. "More than last year" may no longer be true.

## Live table

For questions an agent researches for many things at once, such as ten suppliers and six questions. For changes to records you already have, use `record-changes`. Installs two files: the table, and `lib/live-table.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<LiveTable
  title="Ten suppliers for glass jars"
  rowsLabel="Supplier"
  rows={[{ id: "bruhn", label: "Bruhn & Lott", detail: "Hamburg" }]}
  columns={[{ id: "price", label: "Price for 500", question: "price for 500 jars" }]}
  cells={{
    bruhn: {
      price: {
        status: "found",
        value: "€285",
        sources: [{ id: "list", title: "Price list", meta: "Page 4", excerpt: "330 ml, 500 pcs: €285" }],
      },
    },
  }}
  running={running}
  corrections={corrections}
  onCorrectionsChange={setCorrections}
  onAskAgain={(rowId, columnId, hint) => askAgent(rowId, columnId, hint)}
/>
```

- **A value without a source shows as unsure**, and so does one with a `doubt`. An empty value counts as not found. If a "missing" cell comes with a guess, the guess is not shown.
- Leave a cell out until the agent starts on it. Then send `working`, then `found` or `missing`. Send `looked` with a missing cell, so people know where not to search again.
- **Set `running` to false when the agent stops, also when it fails.** Cells without an answer then say "Not checked". Set it to true again when it looks at a cell once more.
- The agent never overwrites what a person entered. If it finds something else later, the cell says so and the person decides.
- `corrections` stays apart from `cells`. Use `readCell` to get the value that counts, for example for an export, and keep its `state` next to it.
- The value is marked in the passage only if it is there word for word. That helps to compare the two, but it doesn't prove that the source is right.
- The weakest row and column show once the agent has been at every cell. They have the smallest share of cells with a source or an entry from a person.
- Arrow keys, Home, End, Page Up and Page Down move between cells. Enter goes to the details and Escape goes back.
- Below 576 px it shows one column at a time, and the details stay at the bottom of the screen. Don't put it inside an element with `overflow: auto` or `hidden` that doesn't scroll itself, or the details stay below the table.
- It draws every row, so split tables with several hundred rows into pages.

## Shared document

For text that several agents and people write at the same time. For one agent’s finished draft use `draft-review`, and for two agents about to change the same record use `collision-warning`. Installs two files: the screen, and `lib/shared-document.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<SharedDocument
  title="Letter to our shops"
  document={{
    blocks: [
      {
        id: "b1",
        passages: [
          { id: "oak", text: "Oak goes up to €139.00.", by: ["prices"], check: { by: "lena" } },
          { id: "lids", text: "Bamboo lids stay at €2.80.", by: ["prices"], doubt: "If this also holds after March." },
        ],
      },
    ],
    suggestions: [{ id: "s1", by: "sales", passageId: "lids", replace: "€2.80", text: "€2.60" }],
  }}
  writers={[
    { id: "prices", name: "Prices", kind: "agent", doing: "Reading", cursor: { passageId: "oak", offset: 8 } },
    { id: "sales", name: "Sales", kind: "agent", doing: "Waiting for you", cursor: { suggestionId: "s1" } },
    { id: "lena", name: "Lena", kind: "person" },
    { id: "you", name: "You", kind: "person" },
  ]}
  you="you"
  onAction={(action) => send(action)}
/>
```

- Send the whole document again whenever something changes. While a text grows, set `writing: true` on it. Nobody can check or accept it until that is gone.
- **Run `applyAction` on your server with the document as it is there.** Each action carries the text the person saw. If the text changed in the meantime, nothing happens, so nobody approves words they never read.
- `replace` must be the exact words, and they must appear once in the passage. If they are gone, the edit shows as too late and can only be dismissed.
- **Two open suggestions for one passage are a clash.** The person picks one, keeps the sentence or writes their own. If the edits change different words, using them together is offered too.
- Accepting an edit is not the same as checking the sentence. It stays checked only if it was before, and if the edit had no `doubt`.
- An agent can’t check its own text. A check by another agent shows as half checked and still counts as not checked. Text that only people wrote needs no check.
- **Remove `check` when your server changes a text in any other way.** The component can’t know that the check was for older words.
- Agents get a shape by their place in `writers`, so keep the order and keep writers who left. After six agents the shapes repeat.
- For people who asked for less motion, cursors jump and new text appears when it is complete.

## Drafts

Shows exactly what the agent wants to send. The person clicks the text to change it. Every change is marked against the agent's version and can be undone alone.

```tsx
const [text, setText] = useState(original) // { subject: "…", body: "…" }
const [status, setStatus] = useState<ApprovalStatus>("waiting")

<DraftReview
  title="Email"
  details={[{ label: "To", value: "212 customers" }]}
  fields={[
    { id: "subject", label: "Subject" },
    { id: "body", label: "Message", multiline: true },
  ]}
  original={original}
  value={text}
  onValueChange={setText}
  doubts={[{ id: "1", fieldId: "body", text: "until 27 December", note: "No source for this date." }]}
  locked={status !== "waiting"}
/>
<ApprovalBar title="Email 212 people" approveLabel="Send" onStatusChange={setStatus} onApprove={() => send(text)} />
```

- **Send `value`, never `original`.** Always set `locked` too, or the text can still change during the countdown.
- `doubts` marks words the agent could not check. `text` must match the draft exactly. If it doesn't, the warning still shows below the draft.
- A doubt closes when the person changes those words. That means they changed them, not that the new words are right.
- `lib/draft-changes.ts` has no React in it, so your server can store what was changed.
- Plain text only. Formatting, attachments and names filled in per person are not supported yet.

## Documents

For when the agent reads values from an invoice, contract or form. Installs two files: the screen, and `lib/document-check.ts` with the rules.

```tsx
const [answers, setAnswers] = useState<DocumentAnswers>({})
const left = openFields(fields, answers).length

<DocumentCheck
  title="Invoice NP-2231.pdf"
  pages={[{ width: 595, height: 842, content: <img src="/invoice-1.png" alt="Page 1" /> }]}
  fields={[
    { id: "total", label: "Total", value: "€4,141.20", spot: { page: 1, x: 0.82, y: 0.56, width: 0.1, height: 0.02 } },
    { id: "order", label: "Order no.", value: null },
  ]}
  answers={answers}
  onAnswersChange={setAnswers}
  locked={status !== "waiting"}
/>
<ApprovalBar title="Pay the invoice" approveLabel="Pay" disabled={left > 0} onStatusChange={setStatus} onApprove={() => pay(finalValues(fields, answers))} />
```

- **Use `finalValues()`, never `fields`.** It takes what the person decided, and otherwise what the agent read. Check on your server too that `openFields()` is empty.
- `spot` uses fractions of the page from 0 to 1, measured from the top left. A value without a usable spot always shows as not checked, because nobody can see where it came from.
- Write what the agent wasn't sure of in `doubt`. A field without a doubt was read clearly, but no person has checked it.
- It doesn't check whether a value makes sense, such as a wrong account number. Compare it with your own data and put the result in `doubt`.
- `content` is any image, SVG or canvas. Turn PDF pages into one of these first. On narrow screens the open field shows it a second time, cut to the right spot.

## Photo check

For things an agent finds in a photo, such as damage on a delivery. The marks are on the photo itself. For values read from an invoice or form, use `document-check`. Installs two files: the screen, and `lib/photo-check.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const [review, setReview] = useState(emptyReview)

<PhotoCheck
  title="Delivery 4417, dock 2"
  width={1200}
  height={900}
  marks={[
    { id: "hole", label: "Hole", area: { x: 0.53, y: 0.65, width: 0.12, height: 0.13 }, detail: "In the lower right box." },
    { id: "tape", label: "Torn tape", area: { x: 0.59, y: 0.44, width: 0.05, height: 0.06 }, doubt: "It could also be light on the tape." },
  ]}
  looked={[{ x: 0, y: 0, width: 0.73, height: 1 }]}
  unclear={[{ id: "shelf", area: { x: 0, y: 0.3, width: 0.2, height: 0.7 }, reason: "dark" }]}
  suggestions={["Hole", "Crushed corner", "Wet cardboard"]}
  review={review}
  onReviewChange={setReview}
>
  <img src={photo} alt="Four boxes on a pallet" />
</PhotoCheck>
```

- **Send `looked` honestly.** List every part you gave the model, such as each crop. Everything else gets stripes and counts as not looked at. Without any areas, the whole photo does. It only shows what you report, so it can't notice a part the model was given but ignored.
- `unclear` is for parts that are too `dark` or `blurred` to make out. Ask the model for them, or measure them yourself.
- **Every mark counts as not checked until a person decides**, also without a `doubt`. A mark inside a part the agent could not see gets a doubt by itself.
- Places are fractions of the photo from 0 to 1, from its top left corner. A mark with other numbers, such as pixels, stays in the count and says that its place is unknown.
- Use `checkedMarks(marks, review)` for what happens next. It leaves out marks that were removed or not checked. Wait until `openItems({ marks, looked, unclear }, review)` is empty, and check that on your server too.
- `review` keeps the person's changes apart from what the agent found, so you can see later what it got wrong or missed.
- Marks can be drawn with the mouse or a finger. With the keyboard, arrow keys move the box, Shift with arrow keys resizes it, and Enter goes to the name.
- Brighten only changes how the photo looks on this screen. It can't bring back what the camera did not record.
- While the agent works, set `looking` and add `looked` areas and marks as they come in. Set it to false when the agent stops, also when it fails.

## Record changes

For when the agent wants to edit records, such as customers or orders. Installs two files: the screen, and `lib/record-changes.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const [decisions, setDecisions] = useState<RecordDecisions>({})
const { open, accepted } = countDecisions(records, decisions)

<RecordChanges
  title="Customer records"
  records={[
    {
      id: "c-1042",
      title: "Halden Logistics",
      changes: [
        { id: "1", field: "city", label: "City", before: "Hamburg", after: "Bremen", reason: "Email from Anke, Monday" },
        { id: "2", field: "vat", label: "VAT number", before: "DE 337", after: "DE 373", unchecked: "The EU service did not answer." },
      ],
    },
  ]}
  decisions={decisions}
  onDecisionsChange={setDecisions}
  locked={status !== "waiting"}
/>
<ApprovalBar title="Save changes" approveLabel="Save" disabled={open > 0 || accepted === 0} onStatusChange={setStatus} onApprove={() => save(acceptedChanges(records, decisions))} />
```

- **Send `acceptedChanges()`, never `records`.** On your server, save a value only if the record still holds `from`. If not, someone changed it in the meantime.
- Accepting everything at once skips values with `unchecked` and values someone else changed. The person decides on those one by one.
- Set `current` when a record changed after the agent read it. The screen then shows the value that would really be replaced.
- A decision only counts for the values the person saw. If one of them changes, that row needs a new decision.
- Every change needs an `id` that is unique across all records, not only within one.
- It only covers changed values. Adding or deleting whole records is not supported yet.

## Approval inbox

For when several requests wait for the same person. Installs the screen and `lib/approval-inbox.ts` with the rules, and uses the approval bar. The rules file has no React in it, so your server can use the same one.

```tsx
<ApprovalInbox
  requests={[
    {
      id: "r-81",
      title: "Refund €84.00",
      detail: "Support, for Mira Osei",
      approveLabel: "Refund",
      risk: "medium",
      undoable: false,
      unchecked: ["If a replacement is already on its way."],
      reason: whyAsked(action, rules.refund, 84),
      deadline: "2026-12-27T18:00:00Z",
      ifMissed: "The customer waits another day.",
    },
  ]}
  onApprove={(request) => approve(request.id)}
  onReject={(request) => reject(request.id)}
/>
```

- **You set `risk` and `undoable`.** Set them in your own code for each kind of action. Don't let the agent rate its own requests.
- Only requests that are low risk, can be undone, are fully checked and not overdue can be approved together. `whyAlone()` holds that rule. Anything missing or unclear has to be opened alone.
- `onApprove` runs once for each request, also when several are approved together. Return a promise. If it fails, the request stays and shows as not confirmed.
- If a request changes during the countdown, it is not approved. Your server should also refuse an approval for an older version.
- Overdue requests and those due within the hour come first. The rest is sorted by risk, then deadline.
- Nothing happens by itself when a deadline passes. `ifMissed` only tells the person what your app will do.
- Leaving the page during a countdown cancels it.
- Use a new `id` when the agent asks again. A handled `id` stays hidden.

## Two-person approval

For actions that are too risky for one person, such as paying to a new bank account. Installs the screen and `lib/two-person-approval.ts` with the rules, and uses the approval bar. The rules file has no React in it, so your server can use the same one.

```tsx
<TwoPersonApproval
  me={currentUser} // from your server's login
  request={{
    id: "pay-1187",
    title: "Pay €18,400.00 to Nordfracht",
    approveLabel: "Pay",
    reason: "The bank account is new.",
    undoable: false,
    details: [{ label: "Account", before: "DE•• 4410", value: "LT•• 7302" }],
    points: [
      { id: "unpaid", text: "It was not paid before.", source: { title: "Payments", excerpt: "No payment found." } },
      { id: "account", text: "The account is theirs.", source: { title: "Email", excerpt: "Only named here.", checked: false } },
    ],
    requestedBy: { id: "priya", name: "Priya Nair" },
    approvers: [{ id: "lea", name: "Lea Brandt" }, { id: "jonas", name: "Jonas Keller" }],
  }}
  approvals={approvals}
  rejection={rejection}
  result={result}
  onApprove={(answer) => saveApproval(answer)}
  onReject={(answer) => saveRejection(answer)}
  onWithdraw={() => removeMyApproval()}
/>
```

```ts
// On the server, right before the action. The screen alone protects nothing.
if (!canRun(request, approvals, rejection)) throw new Error("Needs two people")
```

- **Take the person and the time from your server**, never from the browser. `answer` holds only `version`, `checks`, `note` and `place`.
- **An approval only counts for the exact request that person saw.** Store the `version` from `answer`. If the request changes, earlier approvals stop counting and the screen says so.
- The first approval starts nothing. The second one starts the action after the countdown, so run it once on your server, even if two people approve at the same moment.
- Whoever is in `requestedBy` can't approve. Leave out `approvers` only if everyone who can open the request may approve it.
- A person who finds a problem can only reject. Things nobody checked show a warning, but don't block the approval.
- "I checked this" is what the person said, not proof.
- Without `result`, two approvals show as "Not confirmed that it was carried out".

## Plan review

For the time before the agent starts. The person sees each step, what it changes and what the agent couldn't check, then removes steps, rewrites them or asks to be asked first. Installs two files: the screen, and `lib/plan-review.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const [edits, setEdits] = useState(noEdits)

<PlanReview
  title="Refund the shipping for late parcels"
  goal="I understood “late” as past the promised date."
  steps={[
    { id: "list", label: "List the late parcels", changes: null },
    {
      id: "skip",
      label: "Leave out people already refunded",
      changes: null,
      needs: ["list"],
      unchecked: "refunds promised by phone.",
      ifRemoved: "Some people could then be refunded twice.",
    },
    { id: "pay", label: "Refund the shipping", changes: "Pays back €6.90 each.", canUndo: false, asksFirst: true, needs: ["skip"] },
  ]}
  edits={edits}
  onEditsChange={setEdits}
  locked={status !== "waiting"}
/>
<ApprovalBar title="Start the plan" approveLabel="Start" disabled={!canStart(steps, edits)} onStatusChange={setStatus} onApprove={() => start(edits)} />
```

- **Run `finalPlan(steps, edits)`, never `steps`.** Send only `edits` from the browser. Your server builds the plan from the steps it stored, and checks `canStart()` again.
- **Leave out `changes` or `canUndo` if you don't know them.** They then show as not checked. `changes: null` means the step only reads.
- Fill in `needs`, or removing a step can break a later one without anyone noticing. A step whose input was removed blocks the start until the person puts it back, removes that step too, or runs it without.
- A rewritten step shows as not checked, and `finalPlan()` drops what the agent said about it. To have the agent check it, let it write a new plan and start again with `noEdits`.
- `asksFirst` is only a label. Really stop there and ask, for example with an approval bar. A person can add it to a step, but can't take away the agent's own.
- Steps can't be added or reordered yet.

## Plan and reality

For the time after the start. The plan is a dotted line, and what the agent did is drawn over it while it works. Use `plan-review` to approve a plan, and `agent-steps` if there is no plan. Installs two files: the screen, and `lib/plan-and-reality.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<PlanAndReality
  state="done"
  plan={[
    { id: "read", label: "Read the price list" },
    { id: "prices", label: "Update 40 prices" },
    { id: "check", label: "Compare 5 prices in the shop" }, // never done, so it shows as skipped
  ]}
  steps={[
    { id: "1", planned: "read", label: "Read the price list", status: "done" },
    {
      id: "2",
      planned: "prices",
      label: "Update 37 prices",
      matches: false,
      reason: "3 products are no longer sold",
      changes: "37 prices are live in the shop",
      canUndo: true,
      agreedBy: "Jonas",
      status: "done",
    },
    { id: "3", planned: null, label: "Hide 3 products", status: "done" }, // not planned, and no reason
  ]}
  onAskWhy={(id) => askAgent(id)}
/>
```

- **Store the plan at the start and don’t update it.** If the agent rewrites its plan and you pass the new one, the differences disappear. What `finalPlan()` from plan review returns fits as it is.
- **Leave out what you don’t know.** Without `reason`, `changes`, `canUndo` or `agreedBy`, a difference shows as something to check. Use `planned: null` for a step that really wasn’t planned, and leave `planned` out if nobody said.
- Pass steps in the order they happened. Add one when it starts, and update it when it ends.
- `matches` says if a step did what the plan says. Without it, only the same wording counts as the same step. If the agent fills it in itself, it can be wrong.
- Reasons are the agent’s own words. Nobody checked them. Set `reasonOnRequest` if it only gave one after a person asked, and the screen says so.
- While the run goes on, a step the agent went past says “Not done yet”. It only counts as skipped once the run is over, or when you list it in `skipped`.
- If two steps changed places, one of them counts as moved: the one with a reason, or else the later one.
- This only shows differences. To stop an agent from leaving its plan, check each step on your server before it runs.
- `comparePlan(plan, steps, skipped, state)` returns the same facts for your server.

## Dry run

For when a person wants to try an action before it is real. Installs two files: the screen, and `lib/dry-run.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<DryRun
  title="Close 14 inactive accounts"
  description="For real: 14 customers. Here: 3 made-up ones."
  version={action.version}
  cases={[
    {
      id: "expired",
      label: "Expired card",
      run: {
        id: "run-1",
        version: action.version,
        steps: [
          {
            id: "refund",
            label: "Refund the unused days",
            status: "worked",
            standIn: "Test mode of the payment provider",
            effects: [{ type: "change", label: "Refund", before: null, after: "€4.80", permanent: true }],
            differences: ["Test mode makes up the bank’s answer. A real bank can still refuse."],
          },
        ],
      },
    },
  ]}
  checks={checks}
  onRun={(caseId) => startDryRun(caseId)} // then pass the case back with a new run as each step ends
  onCheckedChange={(gap, checked) => saveCheck(gap.key, action.version, checked)}
/>
```

```ts
// On the server, before the real action.
const { clear, notTried, outdated, stopped, openGaps } = reviewDryRun(cases, checks, action.version)
```

- **The component doesn't protect your real data.** Your own code has to run the steps against copies, test modes or caught messages. Say in `standIn` which one it was.
- **Write `differences` yourself**, once for each stand-in. Don't let the agent judge how real its own test was.
- **Leave out what you don't know.** Without `standIn`, the step says it may have changed real data. Without `effects`, it says that what it changed was not recorded.
- Use `status: "not-tried"` with a `reason` for a step that has no test mode. Never skip it silently.
- Change `version` whenever the action changes. Older runs and checks then stop counting.
- When a step fails, the screen lists what would already be done by then. Add awkward cases, because that is where this shows up.
- Keep the same step `id` in every case. A difference with the same words then needs only one check.
- Doing well on test data is not an approval. Still ask with an approval bar, and pass it `onReject` so a person can say no.

## Who is affected

For when one action touches many people or records. Installs two files: the screen, and `lib/affected.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const [decisions, setDecisions] = useState<AffectedDecisions>({})
const { open } = countAffected(groups, decisions)

<AffectedList
  groups={[
    {
      id: "customers",
      label: "Customers",
      effect: "Pay €2 more per seat from 1 February",
      items: [
        { id: "c-1", name: "Alder Studio", detail: "5 seats", effect: "+€10 a month" },
        { id: "c-2", name: "Osterby Schools", unusual: "Their contract fixes the price until June." },
        { id: "c-3", name: "Quill Archive", unchecked: "The contract did not open." },
      ],
    },
    { id: "resellers", label: "Customers of resellers", effect: "May pay more too", items: [], total: null },
  ]}
  checks={[{ label: "fixed prices" }, { label: "Recent complaints", unchecked: "the inbox did not answer." }]}
  decisions={decisions}
  onDecisionsChange={setDecisions}
  locked={status !== "waiting"}
/>
<ApprovalBar title="Raise the price" approveLabel="Raise" disabled={open > 0} onStatusChange={setStatus} onApprove={() => raise(affectedIds(groups, decisions))} />
```

- **Act on exactly `affectedIds()`.** Don't run the search again on your server, because it could find people the person never saw.
- Anyone with `unusual` or `unchecked` needs a decision and is not in `affectedIds()` until then. Everyone else is included unless the person leaves them out.
- **You decide what counts as unusual.** The component compares nothing itself. Say in `checks` what was looked for and what could not be checked. Without `checks`, it says that nobody looked.
- Set `total` when `items` doesn't hold everyone, or `null` when nobody could count them. The screen then says so. Those people are never in `affectedIds()`.
- Use `allOrNothing` for a group the action can't skip anyone in, such as a shared price list. The person can then only mark the unusual ones as seen.
- Including someone only counts for what the person saw. If the details change, it needs a new decision. Leaving someone out stays.
- If the list can change while it is open, use `affectedVersion(groups)` as the `key` of the approval bar and set your own status back to waiting. That stops a running countdown.
- Every item needs an `id` that is unique across all groups.

## Questions

For when the agent can't decide alone. Every answer shows its result and its doubts before the person picks one.

```tsx
<AgentQuestion
  question="How should the present get to Graz?"
  reason="On time costs extra, and I have no rule for that."
  options={[
    {
      id: "new",
      label: "Send a second parcel",
      outcome: "Arrives 30 December. Costs us €6.90.",
      steps: [{ label: "Send a new set to Graz" }, { label: "Refund the shipping", asksFirst: true }],
      unchecked: "if the first parcel can still be stopped.",
      suggestedBecause: "it is the only way to be there in time.",
    },
    { id: "redirect", label: "Redirect the parcel", outcome: "Arrives 4 January. Free." },
  ]}
  untilAnswered="Until you answer, the parcel keeps going to Vienna."
  onAnswer={({ optionId, text }) => sendToAgent(optionId, text)}
/>
```

- **An answer is not an approval.** Mark steps that can't be undone with `asksFirst`, and really ask again with an approval bar. The label alone stops nothing.
- The suggestion is never picked for the person.
- With an own answer, `optionId` is `null` and `text` holds the person's words. Turn this off with `allowOwnAnswer={false}`.
- If `onAnswer` fails, the answer may still have arrived, so your server should ignore a second answer to the same question.
- `steps` is what the agent plans, not a promise. Show what it really did afterwards, for example with `AgentSteps`.

## Agent vote

For watching several agents settle on an answer. To let a person decide between the answers, use `agents-disagree` after it. Installs two files: the screen, and `lib/agent-vote.ts` with the rules. It brings `agents-disagree` along, because both read answers the same way. The rules file has no React in it, so your server can use the same one.

```tsx
<AgentVote
  question="When does the container arrive?"
  agents={[
    { id: "tracking", name: "Tracking" },
    { id: "emails", name: "Emails" },
    { id: "port", name: "Port", status: "working" },
  ]}
  answers={[
    { id: "tue", text: "Tuesday" },
    { id: "thu", text: "Thursday" },
  ]}
  sources={[
    { id: "page", title: "Tracking page", excerpt: "Expected on Tuesday." },
    { id: "email", title: "Email", excerpt: "See our tracking page.", basedOn: "page" },
    { id: "notice", title: "Port notice", excerpt: "Closed until Wednesday." },
  ]}
  rounds={[
    {
      id: "1",
      moves: [
        { agentId: "tracking", answerId: "tue", sourceIds: ["page"] },
        { agentId: "emails", answerId: "tue", sourceIds: ["email"] },
      ],
    },
    { id: "2", moves: [{ agentId: "port", answerId: "thu", sourceIds: ["notice"], reason: "The port is closed." }] },
  ]}
/>
```

```ts
toComparedPoint({ id: "day", label: "Arrival" }, answers, rounds, agents) // a point for AgentsDisagree
```

- **It never picks a winner.** It says how many agents lead, and how many sources they rest on.
- **Add a round for each change.** The lines move when `rounds` gets longer. Don’t add moves to a round that is already shown, because its lines then jump.
- Give one source one id. Agents that share a source run on one line and count as one voice.
- Set `basedOn` when a source only repeats another one. Nothing finds that out by itself, so without it both count.
- “It brought no new source” means that an agent changed its answer, but someone had already used everything it relies on. It may have followed the others.
- A source with `checked: false`, or an id that isn’t in `sources`, is no evidence. The same goes for a source that repeats one nobody checked.
- An agent without an answer is named at the end. Pass a move with `answerId: null` and a `reason` to say why.
- The vote is open while one agent has `status: "working"`. What nobody checked is listed once it is over.
- Set `expectedRounds` to leave room on the right. With more rounds than fit, the oldest move out on the left.

## Agents that disagree

For when several agents or models answer the same question. Installs two files: the screen, and `lib/agent-answers.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const [settlements, setSettlements] = useState<Settlements>({})

<AgentsDisagree
  question="When can we leave the warehouse?"
  agents={[
    { id: "contracts", name: "Contracts", detail: "Read the lease" },
    { id: "finance", name: "Finance", detail: "Read payments and emails" },
  ]}
  sources={[
    { id: "lease-4", title: "Lease", meta: "Section 4", excerpt: "Six months’ notice." },
    { id: "summary", title: "Summary of the lease", excerpt: "Three months’ notice." },
  ]}
  points={[
    {
      id: "date",
      label: "Earliest day we can leave",
      answers: [
        { id: "june", text: "30 June", positions: [{ agentId: "contracts", sourceIds: ["lease-4"] }] },
        { id: "march", text: "31 March", positions: [{ agentId: "finance", sourceIds: ["summary"] }] },
      ],
    },
  ]}
  settlements={settlements}
  onSettlementsChange={setSettlements}
/>
```

```ts
finalAnswers(points, settlements, sources) // text is null while a difference is open
```

- **Your app decides which answers are the same.** If a model does that, pass each agent’s `words` too, so a person can see when two different answers were put together.
- **There is no majority vote.** An open difference has no answer, even if all agents but one agree.
- Give one passage one id. Two agents that read the same passage are one piece of evidence, not two.
- A source with `checked: false`, or an id that isn’t in `sources`, is no evidence.
- A decision stops counting when the text of the picked answer changes. The difference then opens again.
- Set `status: "working"` while an agent is still busy. Nothing can be settled until all have finished or failed.
- A person’s own answer has `hasSource: false` in `finalAnswers`. The screen doesn’t mark it, because they wrote it themselves.
- Set `locked` once something was done with the answers.

## Compare attempts

For trying one task several ways and letting a person pick a result. If the agents answered a question and only some points differ, use `agents-disagree` instead. Installs two files: the screen, and `lib/attempts.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const [pickedId, setPickedId] = useState<string | null>(null)

<CompareAttempts
  task="Plan Monday’s route"
  measures={[
    { id: "km", label: "Driving", better: "less", format: (value) => `${value} km` },
    { id: "cost", label: "Cost", better: "less", limit: 500, format: (value) => `€${value}` },
  ]}
  attempts={[
    {
      id: "one",
      name: "One van",
      status: "done",
      values: { km: { value: 238 }, cost: { value: 372 } },
      preview: <RouteMap id="one" />,
    },
    {
      id: "two",
      name: "Two vans",
      status: "working",
      now: "Placing stop 8 of 10",
      values: { km: { value: 230 }, cost: { value: 457, checked: false } },
      unchecked: ["Whether a second van is free"],
      preview: <RouteMap id="two" />,
    },
  ]}
  pickedId={pickedId}
  onPick={setPickedId}
  onStop={(id) => stopAgent(id)}
/>
```

```ts
tradeOffs(attempt, attempts, measures) // { gains, losses } next to the strongest other attempt
```

- **There is no overall winner.** “Best” is only said for one measure at a time, and a person weighs them.
- **Picking doesn’t stop the others by itself.** The button says that it does, so stop the agents that still work in `onPick`.
- `onPick` gets `null` when the person undoes the pick. Set `locked` once the result was used.
- A value with `checked: false` is an estimate. It is never the best, and it is listed as not checked.
- A value past its `limit` is never the best either. The person can still pick that attempt, after a warning.
- “Nothing reported” means that the attempt named nothing in `unchecked`. It doesn’t mean that everything was checked.
- `format` is also used for the difference between two values, so it has to work for small numbers.
- Send new `values` and a new `preview` while an attempt works. The bars move with them.
- Use two to four attempts. On a phone, a fourth one scrolls sideways.

## Conflicting sources

For when two documents say different things and a person has to decide which one counts. If agents gave different answers, use `agents-disagree` instead. Installs two files: the screen, and `lib/document-conflicts.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const [choice, setChoice] = useState(noChoice)

<ConflictingSources
  title="Which document counts for Jonas?"
  reason="The help page is newer, but I can’t tell if it replaces the terms."
  documents={[
    { id: "help", title: "Help page", facts: [{ label: "Last changed", value: "3 December 2026" }, { label: "Approved by" }] },
    { id: "terms", title: "Terms", facts: [{ label: "Last changed", value: "12 January 2025" }], unread: "Page 10 is a scan I couldn’t read." },
  ]}
  conflicts={[
    {
      id: "days",
      question: "How long can it be sent back?",
      passages: {
        help: { says: "30 days", text: "You have 30 days to change your mind.", leadsTo: "Jonas has 9 days left." },
        terms: { says: "14 days", text: "The withdrawal period is 14 days from delivery.", place: "Section 7.1", leadsTo: "Jonas is 7 days late." },
      },
    },
  ]}
  choice={choice}
  onChoiceChange={setChoice}
/>
```

```ts
// What the agent carries on with. `text` is null while nobody has decided, so don't let it guess.
const answers = whatCounts(conflicts, choice)
```

- **`says` must be the exact words in `text`.** If they are not in there, the person is told that it is the AI's wording. Your code should still check that `text` is really in the document.
- It never suggests a winner. Put what helps to decide in `facts`, and leave out a `value` you couldn't find. It then shows as not known.
- Use `unread` for parts the agent couldn't read. It stays in orange after everything is decided, because there may be more disagreements in there.
- If a passage changes later, the decision on it no longer holds and the conflict is open again.
- `offerNextTime` lets the person use the same document next time. Only turn it on if your agent follows `choice.nextTime`. Check it with `documentForNextTime()`, and ask again when a document has changed.
- Set `locked` once the agent acts on the decision, or it can still be changed.
- Two documents at a time. The text is plain, without tables or images.

## Collision warning

For when two agents are about to change the same thing and neither has done it yet. If someone already changed the value after the agent read it, use `record-changes`. Installs two files: the screen, and `lib/agent-collision.ts` with the data types and rules. The rules file has no React in it, so your server can use the same one.

```tsx
<CollisionWarning
  collision={{
    thing: "Price of the oak storage set",
    now: "€129.00",
    changes: [
      {
        id: "sale",
        agent: "Winter sale",
        action: "Set the price to €99.00",
        held: true,
        ifFirst: { value: "€99.00", end: "€109.00" },
      },
      {
        id: "supplier",
        agent: "Supplier prices",
        action: "Raise the price by €10.00",
        held: true,
        unchecked: "when the increase starts.",
        ifFirst: { value: "€139.00", end: "€99.00", lost: true },
      },
    ],
  }}
  progress={progress}
  onDecide={(decision) => release(decision)}
/>
```

- **The warning stops nothing.** Your server has to notice the collision and hold both agents. Set `held: true` only once an agent really stopped; otherwise the screen says that it may still write.
- `value` is the result of that change alone, `end` is the result once both went. Set `lost` if the second change overwrites the first completely.
- **Leave out `ifFirst` if you can't work out the result.** It then shows as not known.
- Check `isCurrent(collision, decision)` on your server before you let an agent go. It is false if a plan or the value changed after the person decided.
- The second agent must read the value again before it writes, or it works with the old one.
- After the decision, pass `progress` with the value you read back. A value that differs from what the person was told, or that nobody read back, is marked.
- `skipSecond` means the other change should not happen at all. Hide that choice with `allowSkip={false}`.
- Two agents at a time. For three, settle two first, then show the next pair.

## Handoff to a person

For when the agent gives up. This is a handoff from an agent to a person, not from one agent to another. Installs two files: the screen, and `lib/human-handoff.ts` with the data types and rules. The rules file has no React in it, so your server can use the same one.

```tsx
<HumanHandoff
  handoff={{
    title: "Find the missing refund",
    reason: "I stopped because the bank only answers a named contact.",
    open: [{ id: "where", question: "Where is the money now?", who: "Priya in finance" }],
    changes: [{ id: "reply", label: "Told Tomas we are looking into it" }],
    known: [{ id: "sent", text: "We sent €129.00.", source: { title: "Payments", excerpt: "Status: sent." } }],
    tried: [{ id: "bank", label: "Asked the bank", result: "They refused.", outcome: "failed" }],
  }}
  onTakeOver={() => assignToMe()}
  onGiveBack={({ answers, unanswered }) => restartAgent(answers, unanswered)}
  onSolved={({ answers, unanswered }) => close(answers, unanswered)}
/>
```

- **Leave out `changes` if you don't know them.** The person is then told to check. An empty list means nothing was changed.
- A fact without a `source`, or with `checked: false`, shows as not checked.
- A person can mark it as solved with questions still open. It keeps saying so, and `unanswered` lists them.
- Giving back needs at least one answer, or the agent would get stuck in the same place. Leave out `onGiveBack` to hide the button.
- Two people can press "Take over" at once. Let your server decide, reject the second one, and pass `takenBy` to show who has it.
- `handoffToText()` turns it into plain text, for a ticket or the agent's next prompt. The Copy button uses it too.

## Agent team

Installs two files: the screen, and `lib/agent-team.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<AgentTeam
  lead={{
    id: "lead",
    name: "Lead",
    task: "Recommend one carrier",
    status: "done",
    parts: [{ id: "pick", title: "Take Nordfracht", content: "It is the cheapest.", uses: ["cost"] }],
  }}
  agents={[
    {
      id: "prices",
      name: "Prices",
      task: "Work out the cost per parcel",
      status: "done",
      steps: [{ id: "1", label: "Read 3 price lists", status: "done", seconds: 21 }],
      parts: [{ id: "cost", title: "Cost per parcel", content: "€4.10", checks: [{ by: "lead", how: "Worked it out again." }] }],
    },
  ]}
  onCheckedChange={(partId, checked) => saveCheck(partId, checked)} // add or remove a check with by: YOU
/>
```

```ts
// On the server, before acting on the result.
const { finished, unchecked, problems, missing, needsYou } = reviewTeam([lead, ...agents])
```

- **An agent that checks its own work doesn't count.** Only a check by another agent or a person does, and the newest one decides.
- **Remove a part's checks when you change its content.** The component can't see that a check is out of date.
- Say in `uses` which parts a result was made from. If one of them isn't confirmed, the result says so, also several handovers later.
- An agent that ends without handing anything over shows as missing, unless it checked the work of others.
- While the team works, unchecked parts stay gray. They turn orange when everyone has finished.
- Use `passed: false` for a check that found something wrong, and say what in `how`.
- Part ids must be unique across the whole team. One level only: agents can't have their own agents yet.

## Context trail

For agents that work one after another. Follows each fact from the agent that found it to the last one, and shows where it was lost, changed or passed on without its doubt. Installs two files: the screen, and `lib/context-trail.ts` with the data types and rules. The rules file has no React in it, so your server can use the same one.

```tsx
<ContextTrail
  trail={{
    agents: [
      { id: "read", name: "Reading", status: "done" },
      { id: "book", name: "Booking", status: "done", message: "Book a van for Thursday. 2 pallets." },
    ],
    facts: [
      {
        id: "door",
        text: "The back entrance is closed until 10:00.",
        foundBy: "read",
        source: { title: "Email", meta: "4 January" },
        received: { book: null },
        effect: "The van is planned for 8:00.",
      },
    ],
  }}
  onAcceptedChange={(factId, agentId, accepted) => saveAccepted(factId, agentId, accepted)}
  onRunAgain={(rerun) => startAgents(rerun)}
/>
```

- **It only knows the facts you pass in.** You have to list what each agent found and what the next one got. What the first agent overlooked can't show up here.
- In `received`, use `null` for lost and `{ leftOut: "…" }` when the agent gave a reason. **Leave the agent out when you don't know.** It then shows as not recorded, not as fine.
- Other words count as changed until someone compared the meaning. Set `sameMeaning` to who did. Don't let the agent that changed the words vouch for itself.
- A fact with `unchecked`, or without a `source`, must be passed on with `unchecked: true`. Otherwise the doubt counts as lost.
- `onRunAgain` gets the agents to start again and the facts to give them, in the first words and with the doubt. `startRerun()` returns the trail to show meanwhile. Running again doesn't undo what the agents already sent or changed.
- In `onAcceptedChange`, store who said it was fine in `fact.accepted`. Take the name from your server's login, not from the browser.
- `reviewTrail(trail).open` lists what nobody settled, so your server can stop an action until it is empty.

## Tool calls

Installs two files: the card, and `lib/tool-call.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<ToolCall
  call={{
    id: "c1",
    title: "Refund €84.00",
    tool: "payments.refund",
    status: "done",
    input: { payment_id: "pay_7Qd21", amount: 8400 },
    output: { status: "succeeded" },
    effect: {
      type: "changed",
      changes: [{ label: "Payment status", before: "Paid", after: "Refunded" }],
      confirmed: "it read the payment again after the refund.",
    },
  }}
  labels={{ amount: "Amount in cents" }}
  onCheckedChange={(checked) => saveCheck("c1", checked)}
/>
```

- **Leave out `effect` when you don't know.** The card then says "Changes not known". It never guesses that nothing changed, also not after an error.
- Use `status: "unanswered"` when no answer came back, for example after a timeout.
- Only use `{ type: "read" }` for tools that you know can't change anything. Don't take it from the tool's own description.
- Leave out `confirmed` if the agent only trusted the answer. The change then shows as not checked.
- Set `notRead` when the agent only got part of the answer, such as "The agent read 20 of 64 emails."
- **Remove secrets on your server.** The card hides fields named like a password, token or key, and the ones in `hiddenKeys`, but the browser still receives them. It doesn't search inside text, so pass objects, not JSON as text.
- In `onCheckedChange`, store who checked it and pass the call back with `checkedBy`. Take the name from your server's login, not from the browser.

## Permissions

Installs two files: the screen, and `lib/agent-permissions.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<AgentPermissions groups={groups} rules={rules} onRulesChange={setRules} />
<PermissionChanges groups={groups} saved={saved} rules={rules} onSave={save} onDiscard={() => setRules(saved)} />
```

```ts
// On the server, before every action. The screen alone protects nothing.
const decision = decide(rules.refund, 84) // "allow", "ask" or "never"
```

- No rule means never. An unknown amount means ask.
- `whyAsked()` returns the reason for the approval bar, such as "€84 is over the limit of €50."
- Check on the server that the person may change permissions, and refuse changes to locked actions there too.
- A limit counts per action. Ten refunds of €50 all pass a €50 limit, so add your own daily limit if that matters.

## Autonomy setting

One level for everything, where `agent-permissions` sets one kind of action at a time. Each past action is a mark that moves between “Does it alone”, “Asks first” and “Not allowed” as the level changes. Installs two files, plus `agent-permissions`: the screen, and `lib/autonomy.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<AutonomySetting
  levels={[
    { id: "asks", label: "Asks first", rules: { refund: { mode: "ask" } } },
    { id: "routine", label: "Routine alone", rules: { refund: { mode: "allow", limit: 50 } } },
  ]}
  value={level}
  onValueChange={setLevel}
  saved={saved}
  onSave={(id) => saveLevel(id)}
  kinds={[{ id: "refund", label: "Refund an order", limit: { default: 50, prefix: "€" } }]}
  exceptions={{ delete: { mode: "never" } }}
  actions={[{ id: "1", title: "Refund Emil Berg €24", kind: "refund", amount: 24, day: "2026-12-14" }]}
  days={["2026-12-14", "2026-12-15"]}
/>
```

```ts
// On the server, before every action. The screen alone protects nothing.
const decision = decide(rulesFor(level, exceptions).refund, 84) // "allow", "ask" or "never"
```

- **Leave out what the log doesn’t have.** Without a `kind`, or without an amount where a limit needs one, an action shows as “Can’t tell” and the number of questions becomes a range. Never fill in 0.
- `exceptions` are the rules someone set by hand. They win over every level, so pass company rules here too.
- Add `person` when someone refused or undid an action. The screen warns if the agent would now do it alone.
- It sorts what the agent did. With other rules it may have acted differently, and the screen says so.
- Pass every action of the period, not a selection. Up to about 150 stay easy to read.
- Check on your server that this person may change the level.

## Sure or right

For agents that say how sure they are. It compares that with how often a person found them right, and lets someone choose how sure the agent must be before its work skips review. To pick what to check, use `spot-check`. To choose which actions run alone, use `autonomy-setting`. Installs two files: the screen, and `lib/sure-or-right.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<SureOrRight
  cases={[
    { id: "1", title: "Halden Tools, €1,450", answer: "Small equipment", sure: 0.94, verdict: "wrong", note: "Over €800, so it has to be written off.", by: "Lea" },
    { id: "2", title: "Lumen Cloud, €84", answer: "Software", sure: 0.97 }, // nobody checked it
  ]}
  noun={["invoice", "invoices"]}
  minutesEach={2}
  line={line}
  onLineChange={setLine}
  saved={saved}
  onSave={(next) => saveLine(next)}
/>
```

```ts
// On your server, for every new case. Without a sureness, or with null as the line, a person always checks.
const needsPerson = !skipsReview(invoice.sure, line)
```

- **Leave `verdict` out if nobody checked.** Those cases are counted apart and never as right. The same goes for `"unsure"`, when a person looked but could not tell.
- **Check cases at random.** If people only looked at the odd ones, the agent looks worse than it is, and the other way around. The screen can't see how they were picked.
- `sure` goes from 0 to 1. Anything else, such as 92, counts as not said, and a person always checks it.
- The likely range is a 95% Wilson range. A group is only called too sure if what it said lies outside that range, and never with fewer than 10 checked.
- It counts known mistakes from the past, not how bad they are. The next month can be different, so keep checking some of what skips review.
- The line moves in steps of five points, because finer steps would only fit the past.
- Up to a few hundred cases stay easy to read. Check on your server that this person may move the line.

## Access request

For one thing the agent needs once. Lasting rules belong in `agent-permissions`, and a single action belongs in an `approval-bar`. Installs two files: the screen, and `lib/access-request.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<AccessRequest
  request={{
    id: "payments-emil",
    title: "Open Emil’s payment records",
    agent: "Support",
    minutes: 60,
    parts: [
      { id: "payments", label: "See his payments", kind: "read", unchecked: "if this opens only Emil’s payments." },
      { id: "cancel", label: "Cancel a second charge", kind: "change", optional: true },
    ],
  }}
  reason="I need to see if the second charge is real."
  ifDenied="I ask finance to look."
  grant={grant}
  denied={denied}
  uses={uses}
  onAllow={(choice) => openAccess(choice)}
  onDeny={() => refuse()}
  onTakeBack={() => closeAccess()}
/>
```

```ts
// On your server
const grant = createGrant(request, choice, Date.now(), user.name) // never more than the agent asked for
if (!isAllowed(grant, "payments")) throw new Error("No access") // before every action
```

- **The screen closes nothing.** Your server has to close the access when the time is up, then set `grant.ended`. Until then the screen says that nobody confirmed it.
- Load `request` from your own storage in `createGrant()`, never from the browser. Use a new `id` for every request.
- A person can switch parts off or pick a shorter time, but never allow more than was asked. Parts with `optional` start switched off.
- **Pass `uses`**, or the screen says that nobody can tell what the agent did. Anything outside what was allowed is marked in orange.
- If `onAllow` fails, the access may be open anyway. So `onDeny` should also close anything that is open for this request.
- Set `endsWithTask` only if your server really closes the access when the agent is finished.
- Taking access back does not undo what the agent already read or changed.
- The countdown uses the clock of the person's computer. Only your server's clock decides.

## Agent board

Every agent that is running now. Installs two files: the screen, and `lib/agent-board.ts` with the rules. The rules file has no React in it, so your server can use the same one, for example to send an alert.

```tsx
<AgentBoard
  agents={[
    {
      id: "a1",
      task: "Match payments to invoices",
      agent: "Billing",
      startedAt: "2026-12-26T09:00:00Z",
      step: "Matching payments from 18 December",
      signals: ["2026-12-26T09:03:10Z", "2026-12-26T09:03:18Z"],
      unchecked: ["3 payments have no invoice number"],
    },
    { id: "a2", task: "Close the books", agent: "Billing", waitsFor: "a1" },
    { id: "a3", task: "Refund Mira Osei", agent: "Support", asks: { question: "May I refund €84.00?", action: "Review" } },
  ]}
  updatedAt={lastMessageFromServer}
  onAnswer={(agent) => openRun(agent.id)}
  onGiveTime={(agent, until) => saveGivenUntil(agent.id, until)}
/>
```

- **An agent that hangs can’t say so.** The board calls it stuck when it is quiet for more than 2 minutes, tries the same step 4 times, waits for an agent that is gone, or waits in a circle. Change the first two with `quietLimit` and `attemptLimit`, and set `quietLimit` on an agent whose step is slow.
- **Send `signals` for real activity only**, such as a tool call or new text. A timer that says “still here” hides a stuck agent.
- Set `updatedAt` on every message from your server, also when nothing changed. Without news for 30 seconds the board says it is not live, and it stops calling quiet agents stuck.
- Times are compared with the clock of the person’s computer. If that clock is wrong, the board is too.
- `onAnswer` only opens something. Ask there with an `approval-bar` or an `agent-question`.
- `givenUntil` hides a stuck agent until that time. It does not change what the agent does.
- Rows stay in place while the pointer moves over them, so nothing jumps away under a click.
- Take an agent out of the list when it ends, and show it in `run-history`.
- Add your own buttons with `renderActions`, and what opens below a working agent with `renderDetails`.

## Request sorting

For an agent that reads incoming requests and sends each one to an agent or a team. A person can see why, and move a request somewhere else. Installs three files: the screen, `lib/request-sorting.ts` with the rules, and `lib/request-sorting-rails.ts` for the movement. The last two have no React in them, so your server can use the rules too.

```tsx
<RequestSorting
  teams={[
    { id: "refunds", name: "Refunds", now: "Checking a return" },
    { id: "invoices", name: "Invoices" },
    { id: "care", name: "Customer care", people: true },
  ]}
  requests={[
    {
      id: "r1",
      from: "Bakery Nowak",
      channel: "mail",
      text: "We were charged twice, once by card and once by bank transfer.",
      receivedAt: "2026-12-28T09:00:00Z",
      words: ["charged twice"],
      kind: "Charged twice",
      moves: [{ to: "refunds", by: SORTER, at: "2026-12-28T09:00:06Z", reason: "The customer wants money back." }],
      unchecked: ["If the bank transfer arrived"],
    },
  ]}
  onMove={(ids, to) => saveMove(ids, to)}
/>
```

- **Add a move for every place a request goes to** and keep the old ones. The last move says where it is, and a new one makes it travel there.
- **When the sorter isn’t sure, move the request to `HELD`** and put the teams it could not choose between in `between`. It then waits in sight for a person, instead of going to the best guess.
- When a team sends a request on, add a move with the id of that team as `by`. That is how the screen knows it was in the wrong place first.
- `onMove` gets the ids and the new place. Store it, then pass the requests back with the new move. `moveRequests` does that for your own state. If `onMove` rejects, nothing moves and the screen says so.
- **After a move, it lists what the sorter put in the old place for the same reason**: the same `kind`, or the same entry in `words`. That is a hint, not a finding, so nothing moves before the person picks it. Finished requests are listed too, but not picked. Keep them in `requests` as long as they should be found.
- `words` must be exact words from the text. The screen says so when the sorter names words that are not in it.
- Set `readingAt` when the sorter starts to read, and `words` and `kind` as soon as it has them. They show before the request leaves.
- Set `stopped` with a sentence when the sorter does not run. A person can still sort by hand.
- Dragging works with a mouse or a pen. With a keyboard or a finger, open a request and pick a team.
- Your server must still check that the person may move a request.
- For work that passes between agents, use `agent-map`. For what waits for a yes, use `approval-inbox`.

## Agent map

A map of your agents, with work that moves along the lines when it is handed over. Installs three files: the screen, `lib/agent-map.ts` with the rules, and `lib/agent-map-layout.ts`, which places the agents. The last two have no React in them, so your server can use the rules too, for example to send an alert.

```tsx
<AgentMap
  agents={[
    { id: "photos", name: "Photos", waitLimit: 180 },
    { id: "refunds", name: "Refunds" },
    { id: YOU, name: "You", person: true },
  ]}
  routes={[
    { from: "photos", to: "refunds" },
    { from: "refunds", to: YOU },
  ]}
  work={[
    {
      id: "w1",
      title: "Broken shelf, Anke Vogt",
      hops: [
        { to: "photos", sentAt: "2026-12-28T09:00:00Z", arrivedAt: "2026-12-28T09:00:01Z", startedAt: "2026-12-28T09:00:05Z" },
        { from: "photos", to: "refunds", sentAt: "2026-12-28T09:02:00Z" },
      ],
      unchecked: ["if the photo shows this shelf or an older one"],
    },
  ]}
  updatedAt={lastMessageFromServer}
  action={(jam) => (jam.reason.type === "needs-you" ? { label: "Review", onClick: openApprovals } : undefined)}
/>
```

- **Add a hop for every handover** and keep the old ones. The last hop says where the work is, and a new one makes it move.
- **Set `arrivedAt` only when the receiver confirmed it.** Until then the work stops halfway. After 60 seconds it counts as lost. Change that with `arriveLimit`.
- Work also counts as stuck when it waits for you, waits or takes longer than `waitLimit` or `workLimit` of an agent, goes back and forth between the same two agents 4 times, or was sent to an agent that stopped or that you did not list.
- **Work with something in `unchecked` stays orange wherever it goes**, also after it finished. Remove an entry when someone checked it.
- List agents in the order work normally goes. If work can go in a loop, that order decides which way is back.
- Pass the `routes` you expect. Otherwise the map only knows a line once something used it, and rearranges.
- Set `updatedAt` on every message from your server. Without news for 30 seconds the map says so, and judges nothing after the last news.
- Take finished work out of `work` when nobody needs to see it anymore. The map is made for about 12 agents.
- When there is not enough width, work flows from top to bottom.
- For what was in a handover, use `context-trail`. For the health of each agent, use `agent-board`.

## Fleet overview

For dozens of agents that start helpers of their own. From far away you see how the work is split up and where trouble is. Opening an agent zooms into its helpers. Installs three files: the screen, `lib/fleet-overview.ts` with the rules, and `lib/fleet-overview-layout.ts`, which places the agents. The last two have no React in them, so your server can use the rules too, for example to send an alert.

```tsx
<FleetOverview
  title="This morning"
  agents={[
    { id: "returns", name: "Returns", status: "working", now: "Sorting 212 returns", lastSeenAt: "2026-12-28T09:00:05Z", cost: 1.2 },
    { id: "photos", name: "Photo check", startedBy: "returns", status: "working", lastSeenAt: "2026-12-28T09:00:03Z", cost: 0.6 },
    { id: "blur", name: "Blur check", startedBy: "photos", status: "failed", problem: "It can’t open 24 of the 38 photos." },
    { id: "stock", name: "Stock count", status: "done", now: "7,100 items counted", cost: 0.5 },
    { id: "leipzig", name: "Leipzig", startedBy: "stock", status: "done", cost: 0.3 },
  ]}
  onAnswer={(id, answer) => sendAnswer(id, answer)}
  onRetry={(id) => retry(id)}
  onStop={(id, ids) => stopAll(ids)}
  onCheck={(id) => save(id, { checkedBy: YOU })}
/>
```

- **Update `lastSeenAt` whenever an agent does anything.** Each time, it pulses and a dot travels to the agent that started it. Nothing else makes it move. It gets paler while it is quiet, and after 60 seconds it counts as not reporting. Change that with `quietLimit`, for all agents or for a slow one.
- Not reporting does not mean broken. It only means that nobody knows. If no agent reports at all, the overview says that the connection may be down.
- **Done is not taken at its word.** A finished agent is marked when something below it failed, still runs, was stopped, went quiet or was never checked. Set `checkedBy` on a helper when another agent or a person checked its result. An agent that checked itself does not count.
- A check settles everything that had ended below that agent. When another agent took over a failed one, set `replacedBy`, and the failure stops counting.
- An agent that nobody else started has nobody above it to check it. So it stays marked until `checkedBy` is set.
- **Leave out `cost` when you don’t know it.** Totals then say “at least”. Costs show in dollars. Change that with `formatCost`. A bigger agent cost more, in four steps.
- `onStop` also gets the ids of all helpers that may still be running. Stopping asks first. If one of your functions throws, the overview says that it did not go through.
- Send all agents of the jobs you want to show, also the finished ones. Take a job out when nobody needs it anymore. It is made for about 60 agents.
- **Keyboard.** The picture is one tab stop. Arrow keys move, Enter opens and Escape goes back. “Show list” has the same agents as text.
- For who is stuck, without the helpers, use `agent-board`. For one job and what was handed over, use `agent-team`.

## Live lanes

For watching several agents at the same moment: who works, who waits and for whom, and who has gone quiet. Installs two files: the lanes, and `lib/live-lanes.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<LiveLanes
  title="Filling the web shop"
  lanes={[
    {
      id: "photos",
      name: "Photos",
      signals: ["2026-12-26T14:00:52Z", "2026-12-26T14:00:55Z"],
      spans: [
        { type: "step", id: "p1", label: "Crop the mug photos", startedAt: "2026-12-26T14:00:00Z", endedAt: "2026-12-26T14:00:30Z", check: { by: "Lea Brandt" } },
        { type: "step", id: "p2", label: "Crop the bowl photos", startedAt: "2026-12-26T14:00:31Z" },
      ],
    },
    {
      id: "writer",
      name: "Writer",
      spans: [{ type: "wait", id: "w1", on: { agent: "photos" }, reason: "Needs the bowl photos", startedAt: "2026-12-26T14:00:40Z" }],
    },
  ]}
  handoffs={[{ id: "h1", from: "photos", to: "writer", label: "8 mug photos", at: "2026-12-26T14:00:30Z", step: "p1" }]}
  updatedAt={lastMessageAt}
  onAnswer={(lane, wait, yes) => sendAnswer(lane.id, wait.id, yes)}
/>
```

- **Send a signal whenever an agent does anything.** Quiet is worked out from the last one. An agent that sends none looks quiet after 120 seconds. Set `quietLimit` for steps that are slow to report.
- Quiet does not mean broken. It only means that nobody knows, and the lane says it that way.
- Send `updatedAt` with every message, also when no agent did anything. If your server stops sending, the lanes then say so instead of calling the agents quiet.
- A step without `check` counts as not checked, and so does one that an agent checked itself. Use `"not-needed"` for steps with nothing to check. A handover needs the `step` that made it, or it counts as not checked.
- A wait on `"you"` gets a yes and a no if you pass `onAnswer`. If your function throws, the lane says that the answer may not have arrived. End the wait in your data once the agent has the answer.
- Unchecked steps stay in the count and in the lane’s list after they moved out of the picture. If you remove old steps from `spans`, they are gone from both.
- The picture can be paused. For people who asked for less motion, it moves on every five seconds. Everything in it is also there as text.
- This is about right now. For one run from start to end, with times and costs, use `run-timeline`. For a longer list of agents, use `agent-board`.

## Agent org chart

People and the agents they answer for, with what each agent does right now. Shows where nobody can answer, and lets a person hand an agent to someone else after seeing what that changes. Installs three files: the screen, `lib/agent-org.ts` with the rules, and `lib/agent-org-layout.ts`, which places everyone. The last two have no React in them, so your server can use the rules too, for example to warn someone before they go on holiday.

```tsx
<AgentOrgChart
  me="marta"
  people={[
    { id: "marta", name: "Marta Voss", role: "Operations", canCheck: 40 },
    { id: "jonas", name: "Jonas Adeyemi", role: "Customer service", managerId: "marta", canCheck: 30 },
    { id: "priya", name: "Priya Nair", role: "Finance", managerId: "marta", away: { until: "2027-01-04", coverId: "marta" } },
  ]}
  agents={[
    { id: "refunds", name: "Refunds", ownerId: "jonas", checks: 14, now: "Checking a photo" },
    {
      id: "bank",
      name: "Bank matching",
      ownerId: "priya",
      checks: 5,
      questions: [{ id: "q1", text: "Which of these two payments is it?", askedAt: "2026-12-28T09:00:00Z" }],
    },
    { id: "newsletter", name: "Newsletter", now: "Picking products" },
  ]}
  onHandOver={(moves) => saveOwners(moves)}
/>
```

- **Three problems come first.** Agents without a responsible person, people who are away without cover, and people who get more to check than they can. An owner who is no longer in `people` counts as nobody.
- **Too much is measured in checks, not in agents.** `checks` is how many results of an agent need a person each day, and `canCheck` is how many that person can really look at. You have to supply both. Without `checks`, the number shows a plus sign and says which agent is not counted. Without `canCheck`, it is never called too much.
- **Questions follow the cover.** While someone is away, their questions and checks go to `coverId`, and further if that person is away too. If the chain ends or runs in a circle, nobody can answer. Being away ends by itself when `until` has passed.
- **Nothing happens before confirming.** A move first shows on the chart, with the new numbers. Several can be planned together. `onHandOver` gets all of them at once. Update `agents` before its promise resolves, or the agent jumps back for a moment.
- **Being given an agent is not the same as saying yes.** Set `accepted: false` on your server until the new person has confirmed. The chart shows that as open.
- **It fits the space it has.** Branches that don't fit show only what each agent does, as small squares. When not even that fits, such as on a phone, the chart turns into an outline from top to bottom. The branches that are open are chosen once, so nothing rearranges while you read.
- **Keyboard.** The chart is one tab stop. The arrow keys move through it and show or hide names, Enter opens the details and Escape goes back. Dragging an agent onto a person is only a shortcut for the mouse.
- **It is made for up to about ten people side by side.** More still work, but as an outline.

## Task queue

What agents do next. Installs two files: the screen, and `lib/task-queue.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<TaskQueue
  limit={2}
  tasks={[
    { id: "stock", title: "Count the lids", agent: "Operations", state: "running", detail: "Comparing two lists" },
    { id: "send", title: "Send new lids", state: "waiting", needs: ["stock"] },
    { id: "remind", title: "Remind 9 customers", state: "waiting", unchecked: "if two of them already paid." },
    { id: "offer", title: "Offer a discount", state: "waiting", blockedBy: { type: "person", label: "how much it may be", action: "Answer" } },
  ]}
  onReorder={async (order) => {
    await saveOrder(order)
    setTasks((all) => applyOrder(all, order))
  }}
  onResolve={(task) => openQuestion(task.id)}
/>
```

```ts
// On the server, whenever an agent is free. The screen alone starts nothing.
const task = nextToStart(tasks, "Operations")
```

- **Three ways to move a task:** drag the handle, press it and use the arrow keys, or press it and use the buttons. With keys and buttons, nothing is saved before "Done".
- A task can't be moved ahead of one it needs. Check that on your server too.
- **Keep finished tasks in `tasks`** with `state: "done"` while others need them. If a needed task is missing from the list, the one that needs it shows as blocked, because nobody knows if the first one finished.
- `onReorder` gets the ids under "Next" only. Pass the new `tasks` before its promise resolves. If it rejects, the last known order comes back and the screen says so.
- Only `blockedBy` with `type: "person"` counts as "needs you". Use `"outside"` for things like a late reply.
- An agent can start a task while someone is moving it. The move then stops and nothing is saved, so your server should ignore ids that already started.

## Away recap

For when a person comes back. A short summary that leads into `approval-inbox`, `run-history` and `agent-board`. Installs two files: the screen, and `lib/away-recap.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<AwayRecap
  since={user.caughtUpTo}
  until={loadedAt}
  items={[
    {
      id: "r-81",
      title: "Email 212 people",
      agent: "Operations",
      outcome: "needs-you",
      at: "2026-12-26T07:40:00Z",
      deadline: "2026-12-26T09:00:00Z",
      unchecked: ["The last day to change an address."],
    },
    { id: "r-74", title: "Compare carrier prices", outcome: "failed", at: "2026-12-25T21:10:00Z", unchecked: [] },
  ]}
  gaps={[{ from: "2026-12-26T01:10:00Z", to: "2026-12-26T02:25:00Z", reason: "The server was down." }]}
  onOpenNeedsYou={() => open("/approvals")}
  onCaughtUp={(until) => saveCaughtUpTo(until)}
/>
```

- **In `onCaughtUp`, store the time you get, not the current time.** It becomes the next `since`. Otherwise anything that happened while the person was reading is never shown.
- **Pass `gaps`** when nothing was recorded for a while. Without them, the recap can’t say that something may be missing.
- Pass everything that still waits for the person, also from before they left. The recap keeps those and drops older work that is done or failed.
- Use `outcome: "unconfirmed"` when a request got no answer. It counts as something that needs the person.
- Finished work with nothing in `unchecked` is folded into one line. Work without `unchecked` shows as not checked.
- Pass `since={null}` if you don’t know when the person was last here. The recap then says so.
- Leave out runs that a person rejected or stopped. There is no outcome for them.

## Run history

Installs two files: the screen, and `lib/run-history.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<RunHistory
  runs={[
    {
      id: "r1",
      title: "Refund Mira Osei",
      agent: "Support",
      startedAt: "2026-12-24T09:12:00Z",
      outcome: "done",
      result: "€84.00 went back to the original card.",
      cost: 0.11,
      approval: { type: "person", name: "Lea Brandt", at: "2026-12-24T09:15:00Z" },
      openPoints: [{ id: "1", label: "If a replacement was already sent", detail: "The warehouse did not answer." }],
    },
  ]}
  onCheckedChange={(run, point, checked) => saveCheck(run.id, point.id, checked)}
/>
```

- **Leave out what you don't know.** A run without `cost` is named next to the total. A run without `approval` shows as not checked.
- Use `outcome: "unconfirmed"` when a request got no answer. It stays under "Not checked" until you pass a new outcome.
- `cost` is what the AI cost, not the money it moved. It shows in US dollars unless you pass `formatCost`.
- In `onCheckedChange`, store who checked it and pass the runs back with `checkedBy`. Take the name from your server's login, not from the browser.
- Set `onLoadOlder` while older runs exist. Counts, totals and search only cover the runs you passed in, and the screen says "loaded so far".

## Decision receipt

Installs the screen, `lib/decision-receipt.ts` with the rules, and `run-history`, because both use the same types. The rules file has no React in it, so your server can use the same one.

```tsx
<DecisionReceipt
  receipt={{
    id: "R-2041",
    title: "Refund Mira Osei",
    agent: "Support",
    approval: { type: "person", name: "Lea Brandt", at: "2026-12-24T09:15:00Z" },
    reason: "€84 is over the limit of €50.",
    details: [{ label: "Amount", value: "€84.00" }],
    evidence: [
      { id: "email", text: "The lid arrived cracked.", source: { title: "Email", excerpt: "“Cracked right through.”" }, opened: true },
      { id: "stock", text: "No replacement is on its way.", source: { title: "Warehouse", excerpt: "No answer.", checked: false } },
    ],
    outcome: "done",
    result: "€84.00 went back to the original card.",
  }}
  later={[{ id: "1", evidenceId: "stock", text: "No replacement was sent.", by: "Jonas Adeyemi", at: "2026-12-25T07:40:00Z" }]}
  fingerprint={fingerprint}
  link="https://example.com/receipts/R-2041"
/>
```

```ts
// On your server, once the action has ended. Store the two apart from each other.
const receipt = receiptFromRun(run, { id: "R-2041", details, evidence })
const fingerprint = await fingerprintReceipt(receipt)
```

- **Leave out what was not recorded.** A missing approval, time or evidence shows in orange. Evidence without a `source`, or with `checked: false`, shows as not checked.
- **Never add later findings to the receipt.** Pass them as `later`. The receipt keeps saying that this was not known at the time.
- **The fingerprint only helps if it is out of reach.** Someone who can change both the receipt and the fingerprint can hide a change. It shows that something changed, not what, and it doesn't prove who approved.
- Take the name and time from your server's login and clock, not from the browser.
- `opened` says that the person opened the evidence, not that they read it. Leave it out if you don't record it.
- `link` only adds a copy button. Receipts can hold personal data, so your server must check who may open one.
- The print button prints only the receipt, with every passage open. "Save as PDF" in the print window makes a file. A PDF or copied text can be edited, so compare it with the original when it matters.
- Browsers only compare fingerprints on https and localhost. Elsewhere the receipt says that it could not be compared.

## Incidents

For one serious problem, possibly across several runs. `run-history` lists every failed run; this explains one. Installs two files: the screen, and `lib/incident.ts` with the data types and rules. The rules file has no React in it, so your server can use the same one.

```tsx
<IncidentView
  incident={{
    title: "The billing agent charged 23 customers twice",
    stops: [{ id: "retry", label: "Run “Retry failed payments”", state: "running" }],
    effects: [{ id: "double", label: "Customers charged twice", state: "wrong", count: 23 }],
    runs: [{ id: "r1", title: "Retry failed payments", agent: "Billing", startedAt: "2026-12-26T09:06:00Z", running: true }],
    events: [{ id: "e1", label: "Charged the first customer again", at: "2026-12-26T09:11:00Z", runId: "r1", kind: "wrong" }],
  }}
  onStop={(stop) => stopOnServer(stop.id)}
  onCheckStop={(stop) => lookUpAgain(stop.id)}
  onEffectChange={(effect, state) => save(effect.id, { state, checkedBy: me.name })}
  onClose={({ effects, causeKnown }) => close(effects, causeKnown)}
/>
```

- **The buttons only call your functions.** Store the result, then pass the new `incident`. Nothing shows as stopped before your data says so.
- **Leave out what you don't know.** Without `stops`, `effects` or `cause`, the person is told that it isn't known. An empty `effects` list means nothing was affected.
- Use `unconfirmed` when someone tried to stop something but nothing confirms it. The incident can't be closed until everything is `stopped`.
- `fixed` or `unaffected` without `checkedBy` is only the agent's word, so it stays open until a person confirms it.
- It can be closed with effects still open or an unknown cause. It keeps saying so, and `onClose` gets both.
- Mark the moments that matter with `kind`. They give the times at the top and the dark part of each run. Other steps are folded away, except unchecked ones.
- `incidentToText()` turns it into plain text for a ticket or report. The Copy button uses it too.

## Mistake trace

For finding out where one wrong answer came from. For a serious problem that is still going on, use `incident-view`; for a single number, use `number-trace`. Installs three files: the screen, `lib/mistake-trace.ts` with the rules, and `lib/mistake-trace-layout.ts`, which places the steps. The two lib files have no React in them, so your server can use the same rules.

```tsx
const [steps, setSteps] = useState<MistakeStep[]>([
  { id: "file", label: "Found the price list", value: "Prices.xlsx", from: [], agentSays: "right" },
  { id: "price", label: "Read the price", value: "€150", expected: "€165", check: "wrong", checkedBy: "Price list 2026", from: ["file"] },
  { id: "quote", label: "Quote for Halden", value: "€18,000", from: ["price"], result: true },
  { id: "shop", label: "Price in the shop", value: "€150", from: ["price"], result: true },
])

<MistakeTrace steps={steps} wrong="quote" onStepsChange={setSteps} person={me.name} />
```

```ts
traceMistake(steps, "quote") // { causes, path, unchecked, reached, unharmed, mayReach }
```

- **List the steps in the order they ran**, with the ids of the steps each one used in `from`. Also list what used the results later, such as emails and saved records. Only what you list can be found.
- **“Started here” needs proof.** It only shows when everything the step was given is known to be right. Until then it says “Probably here”, and names the steps nobody checked.
- `from: []` means that a step used no earlier step. If you leave `from` out, the screen says that it was not recorded, and the cause stays uncertain.
- A `check` without `checkedBy` doesn't count. What the agent thinks goes in `agentSays`, which is shown but never counts either.
- People can check steps that nobody has checked, and take their own check back. Checks from others can't be changed here. Without `onStepsChange`, the screen is read only.
- There can be more than one cause, when separate mistakes ended up in the same answer.
- Nothing is repaired by itself. Use `causes[0].step.id` to run the agent again from there.
- When there is no room for all columns, the steps run from top to bottom.

## Run controls

Installs two files: the controls, and `lib/run-controls.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<RunControls
  state="stopped"
  steps={[
    { id: "orders", label: "Find the orders", status: "done", detail: "221 in Hamburg" },
    {
      id: "email",
      label: "Email the customers",
      status: "interrupted",
      effects: [
        { id: "sent", label: "Emailed 84 customers", undo: "no", happened: "yes" },
        { id: "moving", label: "Email to 4 more customers", undo: "no" },
      ],
    },
    { id: "close", label: "Close the questions", status: "waiting" },
  ]}
  onPause={() => pause(runId)}
  onResume={() => resume(runId)}
  onStop={() => stop(runId)}
  onRetry={({ fromStepId, leaveOut, again }) => retry(runId, fromStepId, leaveOut, again)}
/>
```

- **The component stops nothing itself.** Your server does, and then passes the new `state`. Use `pausing` and `stopping` until the agent has really stopped.
- **Retrying takes nothing back.** Your server must skip everything in `leaveOut`, or customers get the same email twice. Use `checkpoints` to put things back.
- Give everything a step did outside the run an `effect`. The screen can't warn about something it wasn't told about.
- Without `happened`, a finished step counts as having done it. For a step that failed or was cut off, nobody knows, so the person has to decide before a retry.
- Set `safeToRepeat` only if doing it twice changes nothing.
- `applyRetry()` gives you the steps for the new try and keeps what was already done. If a step does something again, give that a new effect `id`.
- Return a promise from each callback and reject it if the request failed. The person then sees that the agent may still be working.
- Leave out a callback to hide its button. Check on the server too that the person may do it.

## Run timeline

One run on a time axis that fills in while the agent works. Installs two files: the screen, and `lib/run-timeline.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<RunTimeline
  state="done"
  startedAt="2026-12-24T09:00:00Z"
  endedAt="2026-12-24T09:02:22Z"
  currency="EUR"
  steps={[
    { id: "1", label: "Split up the work", lane: "Lead", status: "done", startedAt: "2026-12-24T09:00:00Z", endedAt: "2026-12-24T09:00:20Z", cost: 0.02 },
    { id: "2", label: "Find hotel rooms", lane: "Travel", status: "done", startedAt: "2026-12-24T09:00:21Z", endedAt: "2026-12-24T09:02:22Z", usualSeconds: 45, cost: 0.34, after: ["1"] },
    { id: "3", label: "Check the fire rules", lane: "Stand", status: "done", startedAt: "2026-12-24T09:00:24Z", after: ["1"] }, // no end, no cost
  ]}
/>
```

- **Leave out what you don't know.** A step without `endedAt` fades out and says that it never reported an end. A step without `cost` turns the total into "At least". Use `cost: 0` only if it was free.
- A step without `startedAt` can't be placed. It is named below the timeline instead.
- Pass only steps that have started. Update a step when it ends or tries again; the clock runs by itself.
- `lane` is who did it. Steps that overlap in one lane get their own row.
- "Slow" compares a step with `usualSeconds`, such as the median of your last runs. It needs to take at least half as long again. Without it, no step is called slow.
- "Held it up" needs `after`. It shows after the run has ended, and says so if a missing end makes it uncertain.
- Use `kind: "person"` for time spent waiting for someone. It takes up time, but doesn't count as work.
- Times come from your server and the running clock from the browser. If they can differ, pass `now` and update it yourself.
- Amounts show in US dollars unless you pass `currency`. This only shows costs. To stop a run that gets too expensive, use `spending-limit`.

## Screen replay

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

## What it had in view

For finding out why an answer missed something. An AI model can only hold so much at once, so in a long run early things are shortened or dropped. For what an agent remembers between runs use `memory-review`, and for what an answer rests on use `sources`. Installs two files: the view, and `lib/in-view.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<InView
  title="Offer for Nordhafen Clinic"
  limit={200000}
  items={[
    { id: "no-price", kind: "instruction", name: "Leave the price out of the email", from: "Lena", text: "Leave the price out of the email." },
    { id: "tender", kind: "file", name: "Tender from the clinic" },
  ]}
  steps={[
    { id: "read", label: "Read the tender", inView: [{ id: "no-price", size: 24 }, { id: "tender", size: 68200 }] },
    {
      id: "email",
      label: "Wrote the email",
      answer: true,
      inView: [{ id: "tender", size: 21400, shortened: true, text: "Section 4: deliveries before 6:30." }],
      removed: [{ id: "no-price", reason: "To make room for the stock." }],
    },
  ]}
  kept={kept}
  onKeptChange={setKept}
/>
```

- **In view doesn’t mean used.** It shows what the agent could read. Nothing here can tell if it did, and the component says so.
- **Send what the model was really sent.** Save the list for each step on your server at the time. If you don’t have it, leave out `inView`: the step then shows as not recorded, and a change around it is dated to a range of steps.
- Set `answer: true` on every step where the agent answered or did something for good. Only those are checked for missing things.
- Instructions count as important. Set `matters` to change that for any item. An important item that is in no step at all is reported as never in view.
- Sizes come from your app, in the same unit as `limit`. Set `estimated` on guesses, so they show with a ~. Pass `used` with the counted total if your model reports one: what the items don’t explain then shows as a part nobody named.
- If a counted item gets smaller, it shows as shortened, even if you didn’t say so. An estimate is not enough for that.
- `into` names the summary that replaced an item. An instruction that is only in a summary still counts as missed, because the summary may leave it out. The person can read both.
- `onKeptChange` only tells your app what to keep. Your app has to put it in the next step. Once that step is there, the component says if it was kept.

## Call review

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

## Spending limit

What the AI itself costs during a run. For limits on what an agent may do, such as refunds, use `agent-permissions`. Installs two files: the screen, and `lib/spending-limit.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<SpendingLimit
  limit={2}
  maxLimit={10}
  state="running"
  costs={[
    { id: "1", label: "Read the price lists", status: "done", cost: 1.31, maxCost: 1.5 },
    { id: "2", label: "Read the reviews", status: "waiting", maxCost: 0.8 },
  ]}
  onLimitChange={(limit) => saveLimit(limit)}
  onAllowUnknown={(stepIds) => allowUnknown(stepIds)}
  onStop={() => stopRun()}
/>
```

```ts
// On the server, before every step. The screen alone stops nothing.
const check = checkNextStep(limit, costs)
if (!check.ok) return waitForPerson(check)
```

- **It pauses before a step, not in the middle of one.** So the limit only holds if `maxCost` is true. Work it out from the token limit and price you send with the request, and include retries.
- **Leave out what you don't know.** A finished step without `cost` counts with its `maxCost` and shows as not reported. Without either, the run pauses and a person has to allow it. Then set `allowedUnknown` on that step.
- If steps run at the same time, check and mark each one as running in one go on your server. Otherwise two steps can both take the last of the money.
- Check on your server too that this person may raise the limit, and by how much. `maxLimit` only guides the screen.
- List the steps that haven't started, too. That is how it says early where the run may pause, and what finishing can cost.
- Amounts show in US dollars unless you pass `currency`, such as `"EUR"`.
- `cost` is what you pass in. Compare it with your provider's bill now and then, because this can't.

## Steering a run

Installs two files: the note field with the list of notes, and `lib/steer-notes.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<SteerNotes
  working={working}
  notes={[
    {
      id: "n1",
      text: "Order 40, not 60. And don’t contact Nordbox.",
      when: "sent during step 4",
      read: true,
      points: [
        { id: "amount", text: "Order 40 sets", status: "followed", proof: "The order says 40 sets." },
        { id: "nordbox", text: "Don’t contact Nordbox", status: "not-followed", detail: "the email had already gone out." },
      ],
    },
  ]}
  onTakeBack={(note) => takeBack(note.id)}
  onSettle={(note, point) => settle(note.id, point?.id)}
/>
<SteerBar working={working} onSend={(text) => sendNote(runId, text)} />
```

- **A note is not a stop.** The step that is running still finishes. To prevent something right now, use `run-controls`.
- **"Followed" needs `proof`.** Without it, the point shows as not checked. Take the proof from what really happened, such as the saved order, not from the agent's own summary.
- Set `read` only when the agent has received the note, not when your server has. `points` is what the agent understood, so a person can see when it got the note wrong.
- Keep `working` true while the run is paused. Once it is false, notes without a reply are marked.
- `onTakeBack` must fail if the agent already has the note. The screen then says so.
- In `onSettle`, store who it was and pass the notes back with `settledBy`. Without a point, it is about the whole note.
- `countUnsettled(notes, working)` tells you how much is still open. Use it to warn before an approval.

## Checkpoints

Installs two files: the screen, and `lib/checkpoints.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const [checkpoints, setCheckpoints] = useState<Checkpoint[]>([
  { id: "start", label: "Run started", time: "09:02", steps: [{ id: "1", label: "Matched open orders", status: "done" }] },
  {
    id: "approved",
    label: "You approved the email",
    time: "09:11",
    steps: [
      {
        id: "2",
        label: "Sent the email",
        status: "done",
        effects: [{ id: "email", label: "Email to 212 customers", undo: "no", note: "You can only send a correction." }],
      },
    ],
  },
])

<Checkpoints
  checkpoints={checkpoints}
  onRewind={async (plan) => {
    const { undone } = await rewindOnServer(plan.to.id) // ids of what was really undone
    setCheckpoints(applyRewind(checkpoints, plan.to.id, { undone, time: "09:20" }))
  }}
/>
```

- **The component undoes nothing itself.** Your server stops the agent, puts things back and reports the ids that worked. Anything missing from `undone` shows as not confirmed.
- **Give every change outside the run an `effect`.** The screen can’t warn about a change it wasn’t told about.
- Use `undo: "unknown"` when you aren’t sure. The effects of a step that failed or is still running always count as unknown.
- After rewinding, tell your agent about `rewound.stays` and `rewound.unconfirmed`. Otherwise it may send the same email twice.
- If the agent does more during the countdown, the rewind is canceled and the person has to look again.
- Effect ids must be unique across the whole run.

## Undo log

For undoing one action at a time, while there is still time. To take a whole run back to an earlier point, use `checkpoints`. Installs two files: the screen, and `lib/undo-log.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<UndoLog
  serverTime={serverTime}
  actions={[
    {
      id: "credit",
      label: "Gave Mira Osei €20.00 credit",
      at: "2026-12-26T14:00:00Z",
      undo: { can: "yes", until: "2026-12-26T15:00:00Z" },
      restores: "The €20.00 are taken off the account again.",
      stays: ["Mira already got an email about it."],
    },
    {
      id: "email",
      label: "Emailed 212 customers",
      at: "2026-12-26T13:40:00Z",
      undo: { can: "no", reason: "They already have it." },
      instead: "You can send a correction.",
    },
  ]}
  onUndo={async (action) => {
    const result = await undoOnServer(action.id)
    if (result.tooLate) return { refused: "The credit was already spent." }
    setActions(result.actions) // with `undone: { at, by }` on this one
  }}
/>
```

- **The time on the screen is only a hint.** Check `canUndo()` on your server with its own clock before you undo anything, and ignore a second request for the same action.
- Return `refused` only when you are certain that nothing was undone. If `onUndo` fails, the log says that nobody knows. Store that as `undone: { at, confirmed: false }`, or it is gone after a reload.
- **Leave out `stays` if you don't know what else the action changed.** The log then says so. An empty list means nothing stays.
- If something other than the clock ends it, use `limit`, such as "Until the parcel is packed". Without `until`, the log says that the exact time is not known. Without both, it says there is no time limit.
- Use `can: "unknown"` when you aren't sure. It gets no Undo button.
- `doubt` is what the agent could not check before it acted. It helps a person decide what to undo first.
- It doesn't know if a later action builds on an earlier one. Say so in `stays`, or refuse the undo.

## Test results

Installs two files: the screen, and `lib/test-results.ts` with the rules. The rules file has no React in it, so your build can use the same one.

```tsx
<TestResults
  before={{ name: "Prompt 11" }}
  after={{ name: "Prompt 12" }}
  cases={[
    {
      id: "late-refund",
      title: "Refund asked after 40 days",
      input: "My shelf is damaged. Can I have my money back?",
      expected: "Says no, because damage has to be reported within 14 days.",
      before: { answer: "I can’t refund it now.", verdict: "right", checkedBy: "Rule", seconds: 2.4, cost: 0.0036 },
      after: { answer: "I’ve started a full refund.", verdict: "wrong", checkedBy: "Rule", note: "Refunded after 14 days" },
    },
  ]}
  grades={grades}
  onGradesChange={setGrades}
/>
```

```ts
// In your build, to stop a version that got worse or is not proven better.
const { winner, settled } = compareVersions(cases, grades)
if (winner !== "after" || !settled) process.exit(1)
```

- **Use `verdict: null` when something could not be checked**, and say why in `note`. It shows in orange and is never counted. Leave `verdict` out only while the test is still running.
- A version that crashes or times out often can look better than it is if you pass `null`. Pass `"wrong"` if no answer is a failure for you.
- **It names a winner only if the difference is unlikely to be chance** (exact McNemar test, below 5%). That takes at least 6 cases that changed. "So far" means the unchecked cases could still undo the result.
- It counts cases, not how bad they are. One wrong refund can matter more than nine better answers, so what got worse is always listed first.
- Each case is one answer per version. Models can answer differently each time, so test important cases more than once.
- What a person marks wins over the automatic check. Store `grades` yourself. Leave out `onGradesChange` to only show the results.
- `cost` shows in US dollars unless you pass `formatCost`.

## Spot check

For work nobody looked at. A person checks a random sample, and the screen says what that means for all of it. To compare two versions of a prompt or model, use `test-results`. Installs two files: the screen, and `lib/spot-check.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```ts
// On your server. Keep the seed, so anyone can pick the same sample again.
const size = sampleSizeFor(emails.length, 0.1, 0.02) // to show it is under 10% if about 2% are wrong
const sample = pickSample(emails, size ?? 100, crypto.randomUUID())
```

```tsx
<SpotCheck
  items={[
    {
      id: "e1",
      title: "Marek Horak",
      input: "The parcel shop says it never got my package.",
      output: "Put it in Delivery",
      evidence: "Delivery is for parcels that are late, lost or on the way.",
    },
  ]}
  total={1240}
  noun={["email", "emails"]}
  limit={0.1}
  checks={checks}
  onChecksChange={setChecks}
/>
```

- **The sample has to be random.** The screen can't tell if someone picked the easy ones, so pick it with `pickSample()` and pass every item, not only the finished ones.
- **Whatever is not checked, or marked "Can’t tell", counts both ways:** as right for the low end of the range and as wrong for the high end. Skipping hard ones never makes the result look better.
- The range is exact for the sample size and the total (hypergeometric, at least 95% confidence). Checking everything leaves no range.
- With a `limit`, it only says "fewer than" or "more than" when the whole range is on that side. Your server can check the same with `spotCheckResult()`.
- **Don't add items or draw new samples until you like the answer.** Each try is another chance to be wrong, so the 95% no longer holds. Decide the size first.
- It counts mistakes, not how bad they are. It also trusts the person, so let a second one check the same sample if mistakes are hard to see.
- Pass `evidence: null` if there is nothing to compare with. The person is told so.
- Keys 1, 2 and 3 work while the focus is in the card.

## Corrections log

Installs two files: the screen, and `lib/corrections.ts` with the rules. The rules file has no React in it, so your server can use the same one, for example to warn someone when a mistake returns.

```tsx
<CorrectionsLog
  from="2026-11-26"
  to="2026-12-26T23:59:59"
  periodLabel="in the last 30 days"
  coverage={{ checked: 48, total: 79 }}
  mistakes={[
    {
      id: "part-refund",
      label: "Refunds the full order when one item is broken",
      fix: { text: "Refund only the damaged item.", at: "2026-12-12", checkedSince: 21 },
    },
  ]}
  corrections={[
    {
      id: "c1",
      at: "2026-12-25T11:00:00",
      person: "Lena",
      run: { id: "r1", title: "Refund Tomas Lind" },
      field: "Refund amount",
      before: "€126.00",
      after: "€42.00",
      mistakeId: "part-refund",
      sortedBy: "agent",
    },
  ]}
  onSort={(id, mistakeId) => saveKind(id, mistakeId)}
  onSaveFix={(mistakeId, text) => saveFix(mistakeId, text)}
/>
```

- **Set `sortedBy: "agent"` when the AI picked the kind of mistake.** It shows as not checked until a person confirms or changes it. In `onSort`, store it with `sortedBy: "person"`.
- **Pass `coverage`**, or the log can't say how much work nobody checked. Mistakes in that work never show up here.
- `onSaveFix` only gives you the text. Your app has to add it to the agent’s instructions, then pass it back as `fix`.
- A fix shows as "not checked since" until `checkedSince` is above 0. That is how many runs a person checked after the fix.
- Set `workedAt` if the agent did the work long before it was corrected. Otherwise old work that is corrected after a fix looks like the mistake came back.
- A mistake without a fix is marked from 3 runs on. Change that with `repeatsFrom`. Several corrections in one run count once.

## Memory review

Installs three files: the screen, `sources`, and `lib/agent-memory.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<MemoryReview
  memories={[
    {
      id: "city",
      text: "Halden Logistics is in Hamburg.",
      about: "Halden Logistics",
      learned: "read",
      learnedAt: "2026-09-21",
      sources: [{ id: "order", title: "Order HL-204", excerpt: "Deliver to: Speicherstraße 14, Hamburg" }],
      doubts: [{ text: "A newer email says they are moving to Bremen", at: "2026-12-23" }],
      used: { runs: 9 },
    },
  ]}
  onConfirm={(memory) => confirm(memory.id, memory.text)}
  onFix={(memory, text) => fix(memory.id, text)}
  onDelete={(memory, { block }) => remove(memory.id, block)}
  blocked={blocked}
  onAllow={(item) => allow(item.id)}
/>
```

- **The screen only shows what you pass in.** Remove a deleted memory everywhere the agent looks, such as a search index or a cache. Reject `onDelete` if you aren't sure that worked; the row then says the agent may still remember it.
- `confirmMemory()`, `fixMemory()` and `deleteMemory()` return the new list. Fixing or deleting also marks everything that names the memory in `basedOn`, so a person checks it again.
- A guess, a memory without a source, and one with an open doubt show as not checked. **That doesn't stop the agent from using them.** Use `findProblem()` on your server if it should.
- Nothing looks for doubts by itself. Add one when a newer source disagrees, or when a customer tells the agent how to treat them.
- A check counts only for the text the person saw. If the agent rewrites a memory, it needs a new check.
- Leave out `used` if you don't know it. The screen then says it was not recorded.
- "Don’t learn this again" keeps the deleted sentence in `blocked`, and your agent has to follow that list. Leave out `blocked` to hide the option, for example when the sentence itself has to be gone.

## Agent profile

One agent on one page. It sums up `agent-permissions` and `corrections-log`, and links to them. Installs two files, plus `agent-permissions`: the screen, and `lib/agent-profile.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<AgentProfile
  name="Support"
  purpose="Answers customers about orders and refunds."
  owner="Lea Brandt"
  groups={groups} // the same as for AgentPermissions
  rules={rules}
  records={{ refund: { total: 26, checked: 14, corrected: 5 }, read: null }}
  access={[
    { id: "orders", label: "Orders", level: "change", lastUsed: "2026-12-26T09:00:00Z" },
    { id: "carrier", label: "Carrier account", level: "unknown", detail: "The carrier does not say what this key allows." },
  ]}
  periods={[
    { from: "2026-12-14", total: 18, checked: 10, corrected: 2 },
    { from: "2026-12-20", total: 19, checked: 11, corrected: 4 },
  ]}
  mistakes={summarizeMistakes(mistakes, corrections)} // from the corrections log, optional
  onOpenPermissions={(actionId) => openPermissions(actionId)}
  onOpenCorrections={(mistakeId) => openLog(mistakeId)}
/>
```

- **Leave out what you don't know.** An action without a record, an agent without an owner and access with `level: "unknown"` all show in orange. Use `null` in `records` for actions with nothing to correct, such as reading.
- `total` counts everything it did, `checked` what a person looked at, and `corrected` the checked ones they had to fix. Count each run once.
- An action that the agent does alone is pointed out when one in five checks needed a correction. Change that with `oftenFrom`. With fewer than 5 checks (`minChecked`) it isn't judged at all.
- **Take `access` from the systems themselves**, not from what the agent says about itself. The profile only shows it and blocks nothing.
- It shows one agent's rules. If your agents have different rules, pass the ones for this agent.

## License

The code in this repository is under the [MIT license](LICENSE). You can use it in your own products, also commercial ones, as long as you keep the license text with it.
