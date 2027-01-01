# Change Walkthrough

For a big code change by a coding agent, when a developer has to know what it did, including what nobody asked for. Installs the walkthrough with its parts, the `diff` package, and the files in `lib/change-walkthrough` with the rules. Those have no React in them, so your server can use them too.

```tsx
<ChangeWalkthrough
  title="Double payments"
  request="Stop customers from paying twice."
  diff={diff}
  account={readAccount(answer, parseDiff(diff)).account}
  results={[{ claimId: "tests", by: "Test run 4182", passed: true, diffId: diffId(parseDiff(diff)) }]}
  onFinish={({ patch, undecided }) => finish(patch, undecided)}
/>
```

- **Nothing the agent says is taken as true.** Its account is laid over the real diff, and every change it doesn’t mention stays marked.
- `diff` is the output of `git diff`. Ask the agent for its account with `accountInstructions`. `readAccount` also reads a commit message or the text of a pull request, but finds less in it.
- Take `request` from your own records, not from the agent.
- A claim counts as shown only if the diff itself proves it, or if something else checked it. Send test runs in `results` with the `diffId` of the version they ran on. Without it, a result doesn’t count.
- It points out changes that are easy to miss, such as tests that were turned off, hidden errors or a new package. It looks for known patterns, so **no mark doesn’t mean that a change is safe.**
- `onFinish` gives you a patch that takes out what the person rejected. Run it with `git apply`. Changes in `byHand` have to be taken out by a person.
- Set `writing` while the account is still coming in. Until it is complete, nothing counts as left out.
- It is 46rem tall. Give it another height with `className`, at least 34rem.
