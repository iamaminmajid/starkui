# Self-Building Dashboard

For questions about your data that need more than one number. An agent picks the charts, and people move, pin and change them. Installs the dashboard with its parts, and the files in `lib/self-building-dashboard` with the data and layout rules.

```tsx
<SelfBuildingDashboard
  title="Night trains"
  datasets={[
    {
      id: "trips",
      one: "trip",
      many: "trips",
      until: "2026-12-29",
      fields: [
        { id: "date", label: "date", type: "date" },
        { id: "delay", label: "delay", type: "number", about: "Minutes late at the last stop" },
      ],
      rows: trips,
    },
  ]}
  build={async function* (request, signal) {
    for await (const call of askAgent(request, dashboardTools(datasets), signal)) {
      const event = eventFromCall(call.name, call.input)
      if (event) yield event
    }
  }}
  asks={["How punctual are we?"]}
  defaultValue={saved}
  onChange={save}
/>
```

- **The agent says what to show, never what the numbers are.** Every number is calculated from your rows in the browser.
- A number the agent brings itself goes in `said`. It always shows as not checked. So do loose numbers in a note.
- `dashboardTools` gives you tool definitions with your own fields in them, and `buildInstructions` a text for your prompt. A piece that makes no sense is left out, and the dashboard says why.
- What a person moved, pinned or changed is theirs. The agent can only suggest a change to it, and the person decides.
- A person’s check counts for the numbers on the screen at that moment. When the data changes, it has to be checked again.
- All rows are in the browser, so send only what this person may see. If you send a part, set `total`, and the dashboard says so.
- `onChange` also runs while the agent builds. The value is plain data, so you can store it as JSON.
- Give it a height with `className`. Without one, it is as tall as the screen.
