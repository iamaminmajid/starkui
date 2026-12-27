# Run List

```tsx
<RunList>
  <RunGroup label="Needs you">
    <RunItem title="Refund Mira Osei" detail="Support, 4 min ago" status="attention" onClick={() => open("r1")} />
  </RunGroup>
  <RunGroup label="Running">
    <RunItem title="Match payments" detail="Step 3 of 5" status="working" active />
  </RunGroup>
</RunList>
```

- It only shows runs. Your app groups them, sorts them and leaves out empty groups.
- **Use `status="attention"` only when a person has to do something.** It is the only status in orange.
- Set `active` on the run that is open now.
- For runs that hang or wait for each other, use `agent-board`. For runs that have ended, use `run-history`.
