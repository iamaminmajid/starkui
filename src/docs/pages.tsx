import { useState } from "react"
import { ArrowRight, RotateCcw } from "lucide-react"

import LanesExample from "@/docs/examples/live-lanes"
import { groups, byName, ordered } from "@/docs/catalog"
import { Command, iconButton } from "@/docs/command"
import { Code, link, PageTitle, Section, Text } from "@/docs/parts"
import { PageLink } from "@/docs/router"
import { findItem, isLocal, namespace, registryCommand, site } from "@/docs/site"
import { cn } from "@/lib/utils"

export function Introduction() {
  return (
    <>
      <PageTitle title="Introduction">{site.tagline}</PageTitle>
      <Text>
        {`An AI product is a conversation and everything that grows out of it. People write, attach files and pick a model. Agents work for minutes or hours, share tasks, ask questions and leave results behind. All of that needs a screen. ${site.name} has ${ordered.length} free components for it. You install them with shadcn, and the code is then yours to change.`}
      </Text>
      <div className="mt-7 rounded-2xl border bg-sidebar/60 px-3 py-6 sm:p-7">
        <LanesExample />
      </div>
      <p className="mt-2.5 text-[0.8125rem]/5 text-muted-foreground">
        Three agents at work, as{" "}
        <PageLink to="components/live-lanes" className={link}>
          live lanes
        </PageLink>
        . Made-up data.
      </p>
      <Section id="inside" title="What is in it">
        <dl className="divide-y overflow-hidden rounded-xl border bg-card text-sm/5.5">
          {groups.map((group) => (
            <div key={group.id} className="grid gap-x-5 px-4 py-3 sm:grid-cols-[13rem_minmax(0,1fr)]">
              <dt className="font-medium">
                {group.label} <span className="font-normal text-muted-foreground">{group.names.length}</span>
              </dt>
              <dd className="text-muted-foreground">{group.about}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Section id="ideas" title="The ideas behind it">
        <Text>
          {`- **Movement means work.** Things move because an agent does something or something new arrived. Nothing moves as decoration.
- **Orange has one meaning.** It marks what needs a person or what nobody checked. Everything else is gray, so you see it at once.
- **What is missing gets shown.** Leave out something you don’t know, and the component says that it isn’t known. It never guesses that all is fine.
- **An approval is specific.** Buttons name the action, and there is time to stop it. If what the person saw changes, the answer no longer counts.
- **The rules are not only on the screen.** Most components come with a file without React, so your server can check the same things.`}
        </Text>
      </Section>
      <Section id="not-included" title="What it does not do">
        <Text>
          {`These are screens. They don’t call a model, run an agent, store anything or check who is logged in. A button only calls your function. All names and numbers in the examples are made up.

What has to happen after that is on one page: what your server has to do.`}
        </Text>
        <PageLink to="your-part" className={cn(link, "inline-flex items-center gap-1.5 text-sm")}>
          Your server’s part <ArrowRight aria-hidden className="size-4 stroke-[1.75]" />
        </PageLink>
      </Section>
      <Section id="license" title="License">
        <p className="text-[0.9375rem]/6.5">
          {site.name} is under the{" "}
          <a href="/license.txt" className={link}>
            MIT license
          </a>
          . You can use it in your own products, also commercial ones, as long as you keep the license text with it.
        </p>
      </Section>

      <Section id="start" title="Where to start">
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {[
            { to: "installation", title: "Install it", text: "One command in a shadcn project." },
            { to: "components", title: "Look at the components", text: "Grouped by what you need them for." },
            { to: "theming", title: "Fit it to your design", text: "Colors, dark mode and motion." },
          ].map((entry) => (
            <li key={entry.to}>
              <PageLink to={entry.to} className="flex items-center gap-3 px-4 py-3 text-sm transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
                <span className="mr-auto">
                  <span className="block font-medium">{entry.title}</span>
                  <span className="text-[0.8125rem]/5 text-muted-foreground">{entry.text}</span>
                </span>
                <ArrowRight aria-hidden className="size-4 stroke-[1.75] text-muted-foreground" />
              </PageLink>
            </li>
          ))}
        </ul>
      </Section>
    </>
  )
}

export function Installation() {
  return (
    <>
      <PageTitle title="Installation">Your project needs React 19, Tailwind CSS v4 and shadcn.</PageTitle>
      {isLocal && (
        <div className="rounded-xl border bg-muted/60 px-4 py-3 text-sm/5.5">
          <strong className="font-semibold">You are looking at your own copy.</strong> The addresses below only work on this computer, while
          the copy is running. On the live site, they are the public ones.
        </div>
      )}
      <Section id="shadcn" title="1. Set up shadcn">
        <Text>Skip this if your project already has a `components.json`.</Text>
        <Command run="init" />
      </Section>
      <Section id="add" title="2. Add a component">
        <Command add="approval-bar" />
        <Text>
          {`shadcn copies the files into your project and installs the packages they need. The extra colors and motion come along by themselves.`}
        </Text>
        <Code code={byUsage} />
      </Section>
      <Section id="all" title="Or add all of them">
        <Text>
          {`One command for all ${ordered.length} components. It copies every file into your project, so add single ones if you only need a few. It can take a minute or two. Your shadcn colors stay as they are.`}
        </Text>
        <Command add="all" />
      </Section>
      <Section id="look" title="Optional: the full look">
        <Text>
          {`Components use your own shadcn colors. To get the grays you see here, install the theme too. **It replaces your current shadcn colors**, so commit your work first.`}
        </Text>
        <Command add="theme" />
        <Text>
          {`The font here is Onest. It is not part of the theme. Install \`@fontsource-variable/onest\` if you want it.`}
        </Text>
      </Section>
      <Section id="registry" title="Optional: shorter names">
        <Text>{`Run this once per project if you would rather write \`${namespace}/approval-bar\`:`}</Text>
        <Command run={registryCommand} />
      </Section>
      <Section id="updates" title="Updates">
        <Text>
          {`The files are yours, so nothing changes by itself. To get a newer version, add the component again. shadcn asks before it replaces a file, and your own changes in that file are lost if you agree.`}
        </Text>
      </Section>
    </>
  )
}

const byUsage = `import { ApprovalBar } from "@/components/approval-bar"

<ApprovalBar
  title="Refund €84.00"
  description="Can’t be undone."
  approveLabel="Refund"
  onApprove={() => refund(orderId)}
/>`

export function YourPart() {
  return (
    <>
      <PageTitle title="Your server’s part">
        A screen can ask, show and warn. It can’t protect anything, because everything in a browser can be changed.
      </PageTitle>
      <Section id="before" title="Before an action">
        <Text>
          {`- **Check the permission again.** Hiding a button is not a rule. Ask your server who may do this, every time.
- **Take the person and the time from the server.** Use its login and its clock, not what the browser sends.
- **Act on what the person saw.** If the amount, the text or the list changed after they said yes, ask again.
- **Do it once.** Two clicks, two tabs or a retry can send the same request twice. Give each request an id and ignore the second one.`}
        </Text>
      </Section>
      <Section id="after" title="After an action">
        <Text>
          {`- **Say it worked only when you know.** When a request gets no answer, it may still have gone through. The components have a state for that, so use it.
- **Pass new data back.** Buttons call your function and wait. Return a promise, and reject it when something fails.
- **Store who checked what.** Otherwise a check is gone after a reload.`}
        </Text>
      </Section>
      <Section id="shared-rules" title="Use the same rules">
        <Text>
          {`Most components install a second file in \`lib\`. It has the types and rules, and no React. Import it on your server too, so both sides agree.`}
        </Text>
        <Code
          title="On your server"
          code={`import { canRun } from "@/lib/two-person-approval"

// Load all three from your own storage, never from the browser.
if (!canRun(request, approvals, rejection)) throw new Error("Needs two people")`}
        />
      </Section>
      <Section id="unknown" title="What nobody knows">
        <Text>
          {`Most data has optional fields such as \`cost\`, \`effect\` or \`source\`. **Leave them out when you don’t know.** The component then says so. Don’t fill them with 0, an empty list or a guess from the model, because that reads as a fact.

The same goes for things the model says about itself, such as how risky a step is or whether it can be undone. Set those in your own code.`}
        </Text>
      </Section>
    </>
  )
}

const colorNotes: Record<string, string> = {
  attention: "Needs you, or not checked. Nothing else.",
  "attention-foreground": "Text on top of it.",
  "attention-soft": "Its quiet background.",
  success: "Done. Only for small marks.",
}

const motions = [
  { name: "agent-in", text: "A new line in a list", className: "animate-agent-in" },
  { name: "agent-rise", text: "A card that asks for something", className: "animate-agent-rise" },
  { name: "agent-word", text: "Words of an answer as they arrive", className: "animate-agent-word" },
]

function Motion() {
  const [plays, setPlays] = useState(0)
  return (
    <div className="rounded-xl border bg-card">
      <ul className="divide-y">
        {motions.map((motion) => (
          <li key={motion.name} className="grid items-center gap-x-4 gap-y-2 px-4 py-3 text-sm sm:grid-cols-[1fr_auto]">
            <span>
              <code className="font-mono text-[0.8125rem] font-semibold">animate-{motion.name}</code>
              <span className="block text-[0.8125rem]/5 text-muted-foreground">{motion.text}</span>
            </span>
            <span key={plays} className={cn("w-fit rounded-lg border bg-background px-3 py-1.5 text-[0.8125rem] shadow-xs motion-reduce:animate-none", motion.className)}>
              Found the order
            </span>
          </li>
        ))}
      </ul>
      <div className="flex items-center border-t py-1 pr-1.5 pl-4 text-[0.8125rem] text-muted-foreground">
        <span className="mr-auto">All of it stops for people who turned motion off.</span>
        <button type="button" aria-label="Play the motion again" title="Play again" onClick={() => setPlays(plays + 1)} className={iconButton}>
          <RotateCcw aria-hidden />
        </button>
      </div>
    </div>
  )
}

function Swatches({ names, light, dark }: { names: string[]; light: Record<string, string>; dark: Record<string, string> }) {
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div aria-hidden className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] gap-3 border-b px-4 py-2 text-xs text-muted-foreground sm:grid-cols-[minmax(0,1fr)_9rem_9rem]">
        <span>Name</span>
        <span>Light</span>
        <span>Dark</span>
      </div>
      <ul className="divide-y">
        {names.map((name) => (
          <li key={name} className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] items-center gap-3 px-4 py-2.5 text-[0.8125rem]/5 sm:grid-cols-[minmax(0,1fr)_9rem_9rem]">
            <span className="min-w-0">
              <code className="font-mono font-semibold wrap-break-word">--{name}</code>
              {colorNotes[name] && <span className="block text-muted-foreground">{colorNotes[name]}</span>}
            </span>
            {[
              { value: light[name], paper: "bg-white", mode: "Light" },
              { value: dark[name], paper: "bg-black", mode: "Dark" },
            ].map(({ value, paper, mode }) => (
              <span key={mode} className="flex min-w-0 items-center gap-2">
                <span aria-hidden className={cn("size-5 shrink-0 overflow-hidden rounded-md border", paper)}>
                  <span className="block size-full" style={{ background: value }} />
                </span>
                <code className="truncate font-mono text-xs text-muted-foreground max-sm:sr-only">
                  <span className="sr-only">{mode}: </span>
                  {value}
                </code>
              </span>
            ))}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Theming() {
  const tokens = findItem("tokens")?.cssVars
  const theme = findItem("theme")?.cssVars
  const isColor = (value: string) => /^(#|rgb|hsl|oklch)/.test(value)
  const colors = (vars?: Record<string, string>) => Object.keys(vars ?? {}).filter((name) => isColor(vars![name]!) && !name.startsWith("lift"))

  return (
    <>
      <PageTitle title="Theming">Components take their colors from your shadcn theme and add only a few of their own.</PageTitle>
      <Section id="added" title="What comes with every component">
        <Text>{`These are installed with the first component as \`tokens\`. Your own colors stay as they are.`}</Text>
        <Swatches names={colors(tokens?.light)} light={tokens?.light ?? {}} dark={tokens?.dark ?? {}} />
      </Section>
      <Section id="change" title="Change the accent">
        <Text>
          {`Set the variables again in your own CSS, after the ones shadcn added. Set all three for both modes, and check that the text is easy to read on each background.`}
        </Text>
        <Code
          title="Your global CSS"
          language="css"
          code={`:root {
  --attention: #a3480f;
  --attention-foreground: #ffffff;
  --attention-soft: #fdf1e7;
}

.dark {
  --attention: #f2a065;
  --attention-foreground: #1a0d07;
  --attention-soft: #2c1c10;
}`}
        />
        <Text>
          {`**Don’t use this color for anything else**, such as links or your main button. It only works as a signal while it is rare.`}
        </Text>
      </Section>
      <Section id="dark" title="Dark mode">
        <Text>{`Dark mode starts when \`<html>\` or another parent has the class \`dark\`, as in any shadcn project.`}</Text>
      </Section>
      <Section id="motion" title="Motion">
        <Text>Motion shows that the agent works or that something new arrived. It is never decoration.</Text>
        <Motion />
      </Section>
      <Section id="theme" title="The full look">
        <Text>{`Optional. The \`theme\` item holds the grays you see here. **It replaces your current shadcn colors.**`}</Text>
        <Command add="theme" />
        <Swatches names={colors(theme?.light)} light={theme?.light ?? {}} dark={theme?.dark ?? {}} />
      </Section>
    </>
  )
}

export function AllComponents() {
  return (
    <>
      <PageTitle title="Components">{`${ordered.length} components, grouped by what you need them for.`}</PageTitle>
      {groups.map((group) => (
        <Section key={group.id} id={group.id} title={group.label}>
          <p className="-mt-2 text-sm text-muted-foreground">{group.about}</p>
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {group.names.map((name) => {
              const item = byName.get(name)
              return (
                item && (
                  <li key={name}>
                    <PageLink
                      to={`components/${name}`}
                      className="grid gap-x-5 px-4 py-3 text-sm/5.5 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:grid-cols-[11rem_minmax(0,1fr)]"
                    >
                      <span className="font-medium">{item.title}</span>
                      <span className="text-muted-foreground">{item.description}</span>
                    </PageLink>
                  </li>
                )
              )
            })}
          </ul>
        </Section>
      ))}
    </>
  )
}
