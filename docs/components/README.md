# Components

How to use each one, with code and what to watch out for. The same texts are on [starkui.com](https://starkui.com/docs/components/), next to a live preview and all props.

## Everyday parts

What almost every AI product needs around its model.

| Name | Use it for |
|---|---|
| [`conversation`](conversation.md) | A person’s messages and the AI’s answers in one thread: editing, asking again, stopping, continuing and stepping between versions |
| [`prompt-box`](prompt-box.md) | Writing to the AI: menus for @ and /, long pasted text that folds, and messages that wait during an answer |
| [`voice-input`](voice-input.md) | Talking instead of typing: hearing that it works, watching the words appear, and fixing the ones it misheard before sending |
| [`suggested-prompts`](suggested-prompts.md) | Ideas for what to ask, at the start and after an answer: what each one looks at, blanks to fill in, and what the AI has no access to |
| [`file-attachments`](file-attachments.md) | Giving files to the AI: choosing, dropping or pasting them, how far each one is, and which part it did not read |
| [`model-picker`](model-picker.md) | Choosing a model by what it is good for, how long it takes and what it costs, from a small button in the prompt box |
| [`image-results`](image-results.md) | Pictures an AI makes: seeing them appear, comparing them, asking for variations, changing one part, and going back to an earlier one |

## Agents at work

What an agent does right now, and how people steer it.

| Name | Use it for |
|---|---|
| [`agent-steps`](agent-steps.md) | What the agent is doing now. Folds into one line when it finishes |
| [`tool-call`](tool-call.md) | One tool the agent used: what it sent, what came back, whether it changed anything |
| [`live-table`](live-table.md) | A table the agent researches cell by cell: where each value comes from, what is unsure or not found, and which row or column is weakest |
| [`living-sheet`](living-sheet.md) | A spreadsheet with an agent in it: every number a change would move, before a person accepts it |
| [`self-building-dashboard`](self-building-dashboard.md) | A question about your data, answered with a dashboard an agent builds: what people move or pin stays, and numbers from elsewhere are marked |
| [`browser-control-room`](browser-control-room.md) | Agents that work on websites: the browser that needs a person comes to the front, they take its mouse and hand it back |
| [`run-controls`](run-controls.md) | Pausing, stopping or retrying a run from a step, next to what it already did for good |
| [`run-timeline`](run-timeline.md) | One run on a time axis: what ran at the same time, what was slow, what failed and what it cost |
| [`spending-limit`](spending-limit.md) | What a run has cost so far, and a pause before the step that could take it over the limit |
| [`steer-run`](steer-run.md) | Correcting the agent while it works, and seeing whether it followed |
| [`plan-and-reality`](plan-and-reality.md) | The plan next to what the agent did, live: what it skipped, added, changed or did in another order, and what it never explained |

## Agents working together

Teams, handovers, votes and shared documents.

| Name | Use it for |
|---|---|
| [`agent-team`](agent-team.md) | Several agents on one task: what each does now, what it handed over, what nobody checked |
| [`context-trail`](context-trail.md) | What one agent passed to the next, and what got lost or changed on the way |
| [`shared-document`](shared-document.md) | Agents and people writing in one document: where everyone is, who wrote each sentence, what nobody checked, and edits that clash |
| [`agent-vote`](agent-vote.md) | Several agents change their minds, live: who moved, why, and how many sources are really behind each answer |
| [`agents-disagree`](agents-disagree.md) | Several agents on one question: where they differ, and what each answer rests on |
| [`compare-attempts`](compare-attempts.md) | One task tried several ways at once: the results side by side, and what picking each one gains and gives up |
| [`collision-warning`](collision-warning.md) | Two agents about to change the same thing: where each order ends, and who goes first |
| [`live-lanes`](live-lanes.md) | One moving lane for each agent: what it does now, what it just finished and who waits for whom |
| [`agent-map`](agent-map.md) | Work moving between agents: who passes what to whom, where it is stuck, and what nobody checked |
| [`the-floor`](the-floor.md) | Where work piles up between many agents, and since when, as a small building you can rewind |
| [`fleet-overview`](fleet-overview.md) | Dozens of agents and the helpers they started, in one live picture: where trouble is, however deep, and who went quiet |
| [`agent-org-chart`](agent-org-chart.md) | People and the agents they answer for: who has too much to check, and where nobody can answer |

## Answers and sources

Answers that stream in, with everything they are based on.

| Name | Use it for |
|---|---|
| [`sources`](sources.md) | Source tags and the list with the exact passages |
| [`streaming-answer`](streaming-answer.md) | Markdown that fades in as it arrives, with source tags |
| [`dont-know`](dont-know.md) | The AI has no answer: what it searched, what is missing and who might know |
| [`assumptions`](assumptions.md) | What the agent took for granted in an answer: changing one updates the answer and shows what is different |
| [`claim-check`](claim-check.md) | Every claim in an AI-written text, marked as backed up, contradicted or not checked |
| [`evidence-map`](evidence-map.md) | A whole answer at once: which source holds up which claim, what rests on a single source, and where nothing does |
| [`search-trail`](search-trail.md) | How the agent looked for an answer: what it searched, read or only skimmed, where paths ended, and the places it never looked |
| [`change-of-mind`](change-of-mind.md) | One agent’s view of one question over time: when it changed its mind, what it had read, and which shifts nothing explains |
| [`option-space`](option-space.md) | Dozens of AI ideas on a map whose directions people name: where they crowd, and a new one for an empty spot |
| [`stale-sources`](stale-sources.md) | An answer that relies on something old, or on something that changed since: what is different and what it affects |
| [`number-trace`](number-trace.md) | Any number in an answer: the calculation, the rows behind it, and whether it is right |
| [`conflicting-sources`](conflicting-sources.md) | Two documents that disagree: both passages, what each one leads to, and which one counts |

## Approvals and questions

Where a person decides, edits or takes over.

| Name | Use it for |
|---|---|
| [`approval-bar`](approval-bar.md) | Asking a person before the agent acts, with time to stop it |
| [`approval-inbox`](approval-inbox.md) | Everything that waits for a person, by deadline and risk, with safe requests approved together |
| [`two-person-approval`](two-person-approval.md) | A risky action that needs two people: the second one sees what the first one checked, and what nobody did |
| [`plan-review`](plan-review.md) | What the agent intends to do: changing or removing steps before it starts |
| [`dry-run`](dry-run.md) | Trying an action on test data: what each step would do, and where the real thing could differ |
| [`affected-list`](affected-list.md) | Who and what an action touches, with the unusual ones first, before a person approves it |
| [`draft-review`](draft-review.md) | Reading and changing what the agent wants to send, before approving |
| [`change-walkthrough`](change-walkthrough.md) | A big code change as a story over the real diff, with everything the agent never mentioned |
| [`redline-room`](redline-room.md) | A contract two sides and their agents negotiate: whose words are whose, who agreed, and which clauses a change affects |
| [`document-check`](document-check.md) | Checking what the agent read in an invoice or contract, next to where it read it |
| [`photo-check`](photo-check.md) | Going over what the agent marked on a photo, and the parts it did not look at or could not make out |
| [`record-changes`](record-changes.md) | Accepting or rejecting each value the agent wants to change in your data |
| [`agent-question`](agent-question.md) | The agent stops to ask, and shows what each answer leads to |
| [`human-handoff`](human-handoff.md) | The agent gives up and a person takes over: what is open, changed, known and tried |

## Inbox and overview

Everything that comes in, runs or waits.

| Name | Use it for |
|---|---|
| [`run-list`](run-list.md) | A sidebar of runs, grouped by what needs a person |
| [`agent-board`](agent-board.md) | All running agents at once, with the ones that need you or are stuck at the top |
| [`request-sorting`](request-sorting.md) | Mail, chats and tickets come in live and an agent sends each to a team: why, what it held because it wasn’t sure, and what may be in the wrong place |
| [`task-queue`](task-queue.md) | What runs, what comes next and what is blocked, in an order a person can change |
| [`away-recap`](away-recap.md) | What happened while you were away: what needs you, what failed, what got done |

## History and replay

Past runs, recordings, and ways to go back.

| Name | Use it for |
|---|---|
| [`run-history`](run-history.md) | Every past run: how it ended, what it cost, who approved it, what nobody checked |
| [`decision-receipt`](decision-receipt.md) | A record to share: what was approved, by whom, on what evidence, and what nobody had checked |
| [`incident-view`](incident-view.md) | An agent went wrong: what still goes on, what it affected, what happened and why |
| [`mistake-trace`](mistake-trace.md) | A wrong answer followed back to the step it started in, and on to everything else that used it |
| [`screen-replay`](screen-replay.md) | A recording of the agent’s screen: every click and keystroke, the moments worth checking, and where nothing was recorded |
| [`in-view`](in-view.md) | Everything the agent had in view at each step, drawn to scale, and what was gone when it answered |
| [`call-review`](call-review.md) | A phone call of a voice agent: who spoke when, what it promised or got wrong, where it talked over the person, and what nobody could hear |
| [`checkpoints`](checkpoints.md) | Going back to an earlier point in a run, after seeing what that can’t undo |
| [`two-futures`](two-futures.md) | One step of a run changed and played again: what would have been different, and what is only chance |
| [`undo-log`](undo-log.md) | What the agent did, which single actions can still be undone, and for how long |

## Settings and quality

What an agent may do, what it remembers, and how well it does.

| Name | Use it for |
|---|---|
| [`agent-permissions`](agent-permissions.md) | What an agent may do alone, must ask for, or never does |
| [`autonomy-setting`](autonomy-setting.md) | One slider for how much an agent does alone, with last week’s actions moving to show the effect before you save |
| [`sure-or-right`](sure-or-right.md) | How sure the agent said it was, against how often it was right, with a line to choose what skips review |
| [`access-request`](access-request.md) | The agent asks for access to one thing, for a limited time, and a person can take it back |
| [`agent-profile`](agent-profile.md) | One agent: what it may do, what it can reach, how often people had to correct it |
| [`test-results`](test-results.md) | Whether a new prompt or model is better, case by case, and what nobody could check |
| [`flow-studio`](flow-studio.md) | A workflow editor that tests every edit with yesterday’s real work before it is published |
| [`crowd-test`](crowd-test.md) | Hundreds of simulated customers in your agent: where they get stuck, which kind, and what nobody checked |
| [`spot-check`](spot-check.md) | How much of the AI's work is wrong, from a random sample a person checks, and how sure that is |
| [`corrections-log`](corrections-log.md) | What people fixed in the AI’s work, and which mistakes keep coming back |
| [`memory-review`](memory-review.md) | What the agent remembers, where it learned it, and fixing or deleting it |

## Several together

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
