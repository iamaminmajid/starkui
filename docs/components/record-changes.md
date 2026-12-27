# Record Changes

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
