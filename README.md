<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/iamaminmajid/starkui/main/docs/logo-dark.svg">
    <img alt="" width="32" height="32" align="top" src="https://raw.githubusercontent.com/iamaminmajid/starkui/main/docs/logo-light.svg">
  </picture>
  StarkUI
</h1>

Free React components for AI products, from the prompt box to teams of agents. Built on shadcn and Tailwind CSS v4.

[Install](#install) · [Website](https://starkui.com) · [Docs](https://starkui.com/docs/) · [Demo](https://starkui.com/demo/) · [All components](docs/components/README.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/iamaminmajid/starkui/main/docs/readme-dark.png">
  <img alt="StarkUI, React components for AI products: an agent with its helpers, four agents voting, two agents working side by side and an approval bar" src="https://raw.githubusercontent.com/iamaminmajid/starkui/main/docs/readme-light.png">
</picture>

## Install

Your project needs React 19, Tailwind CSS v4 and [shadcn](https://ui.shadcn.com/docs/installation). Then add any component:

```bash
npx shadcn@latest add @starkui/approval-bar
```

Or add all of them at once with `@starkui/all`.

The code is copied into your project, and it is yours to change:

```tsx
import { ApprovalBar } from "@/components/approval-bar"

<ApprovalBar
  title="Refund €84.00"
  description="Can’t be undone."
  approveLabel="Refund"
  onApprove={() => refund(orderId)}
  onReject={() => close(orderId)}
/>
```

Components use your own shadcn colors. For the look in the picture, add `@starkui/theme`. **It replaces your current shadcn colors.**

## What is in it

| Group | For example |
|---|---|
| Everyday parts | Conversation, prompt box, voice input, file attachments, model picker |
| Agents at work | Live steps, tool calls, run timeline, spending limit |
| Agents working together | Agent team, live lanes, shared document, votes |
| Answers and sources | Streaming answers, source tags, claim check, number trace |
| Approvals and questions | Approval bar, plan review, drafts, handoff to a person |
| Inbox and overview | Run list, agent board, request sorting, task queue |
| History and replay | Run history, screen replay, checkpoints, undo log |
| Settings and quality | Permissions, autonomy setting, test results, memory review |

Everything works in light and dark mode and on phones. Orange only means that something needs a person or was not checked.

These are screens. They don’t call a model or run an agent, and **your server has to enforce approvals, access and limits.** [What your server has to do](https://starkui.com/docs/your-part/)

## Work on StarkUI

You need Node 22.18 or newer.

```bash
npm install
npm run dev
```

Open the address that the terminal shows. The docs are at `/docs/` and the demo at `/demo/`. Run `npm test` and `npm run build` before you send a change. [How to add a component](docs/README.md)

## License

[MIT](LICENSE). You can use StarkUI in your own products, also commercial ones, as long as you keep the license text with it.
