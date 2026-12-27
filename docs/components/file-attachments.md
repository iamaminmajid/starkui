# File Attachments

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
