# Affected List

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
