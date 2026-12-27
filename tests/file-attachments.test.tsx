import { useState } from "react"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { AttachButton, AttachmentRow, FileAttachments, type FileAttachmentsProps } from "@/registry/default/components/file-attachments"
import { PromptBox } from "@/registry/default/components/prompt-box"
import {
  attachmentStatus,
  checkFiles,
  describeAttachment,
  describeParts,
  describeRules,
  describeWaiting,
  formatSize,
  isAllowed,
  keepProgress,
  newAttachment,
  orderAttachments,
  readCoverage,
  summarizeAttachments,
  type Attachment,
  type FileReading,
} from "@/registry/default/lib/file-attachments"
import { newDraft, type PromptDraft } from "@/registry/default/lib/prompt-draft"

afterEach(cleanup)

const file = (name: string, content = name, type = "") => new File([content], name, { type })
const uploaded = (reading?: FileReading, extra: Partial<Attachment> = {}): Attachment => ({ id: "a", name: "Lease.pdf", size: 2_000_000, upload: { state: "done" }, reading, ...extra })
const statusOf = (reading?: FileReading) => attachmentStatus(uploaded(reading))
const rules = { types: { PDF: ".pdf", pictures: "image/*" }, maxSize: 20, maxFiles: 3 }

test("uploaded never counts as read, and read only counts when all of it was", () => {
  expect(attachmentStatus({ upload: { state: "uploading", sent: 5 }, reading: { state: "done", read: "all" } })).toBe("uploading")
  expect(statusOf()).toBe("uploaded")
  expect(statusOf({ state: "waiting" })).toBe("unread")
  expect(statusOf({ state: "done", read: "all" })).toBe("read")
  expect(statusOf({ state: "done", read: [{ from: 1, to: 12 }], total: 12 })).toBe("read")
  expect(statusOf({ state: "done", read: [{ from: 1, to: 40 }], total: 212 })).toBe("partly")
  expect(statusOf({ state: "done", read: "all", missing: [{ reason: "Handwriting" }] })).toBe("partly")
  expect(statusOf({ state: "done", read: [], total: 3 })).toBe("nothing")
  // Done, but nobody said how much, or how long the file is.
  expect(statusOf({ state: "done" })).toBe("unclear")
  expect(statusOf({ state: "done", read: [{ from: 1, to: 40 }] })).toBe("unclear")
})

test("finds the parts that were not read", () => {
  const coverage = readCoverage({
    state: "done",
    // Out of order, overlapping, touching and beyond the end.
    read: [{ from: 8, to: 99 }, { from: 1, to: 3 }, { from: 2, to: 4 }, { from: 5, to: 5 }, { from: NaN, to: 2 }],
    total: 10,
    missing: [{ from: 9, reason: "Scan" }, { from: 9, to: 9, reason: "Again" }],
  })
  // Page 9 is in both lists, so it counts as not read.
  expect(coverage.read).toEqual([{ from: 1, to: 5 }, { from: 8, to: 8 }, { from: 10, to: 10 }])
  expect(coverage.gaps).toEqual([{ from: 6, to: 7 }, { from: 9, to: 9, reason: "Scan" }])
  expect(coverage.readCount).toBe(7)
  expect(describeParts(coverage.read)).toBe("pages 1 to 5, 8 and 10")
  expect(describeParts([{ from: 4, to: 4 }], "slide")).toBe("slide 4")
  expect(describeParts([1, 3, 5, 7, 9, 11].map((from) => ({ from, to: from })))).toBe("pages 1, 3, 5 and 3 more places")
})

test("sums up what still needs time or a person", () => {
  const files: Attachment[] = [
    uploaded({ state: "reading" }),
    uploaded({ state: "done", read: "all" }),
    uploaded({ state: "done", read: [] }),
    uploaded(undefined, { upload: { state: "failed" } }),
    uploaded(),
  ]
  expect(summarizeAttachments(files)).toEqual({ busy: 1, failed: 1, incomplete: 1, read: 1 })
})

test("writes sizes and rules in plain words", () => {
  expect([1, 999, 1000, 86_000, 999_600, 2_440_000, 25_000_000, 1.2e9].map(formatSize)).toEqual(["1 byte", "999 bytes", "1 KB", "86 KB", "1 MB", "2.4 MB", "25 MB", "1.2 GB"])
  expect(describeRules({ ...rules, maxSize: 25_000_000 })).toBe("PDF and pictures, up to 25 MB each, 3 files at most")
  expect(describeRules({})).toBe("")
})

test("knows types by ending when the browser doesn't", () => {
  expect(isAllowed(file("A.PDF"), rules.types)).toBe(true)
  expect(isAllowed(file("a.heic"), rules.types)).toBe(true)
  expect(isAllowed(file("a", "", "image/png"), rules.types)).toBe(true)
  expect(isAllowed(file("a.pdf.exe"), rules.types)).toBe(false)
  expect(isAllowed(file("image"), rules.types)).toBe(false)
  expect(isAllowed(file("a.exe"), undefined)).toBe(true)
})

test("explains every file it refuses", async () => {
  const present = [newAttachment(file("Lease.pdf", "same")), uploaded(undefined, { name: "Old.pdf", size: 3 })]
  const { accepted, refused } = await checkFiles(
    [file("song.mp3"), file("empty.pdf", ""), file("big.pdf", "x".repeat(21)), file("Lease (1).pdf", "same"), file("Lease.pdf", "diff"), file("Old.pdf", "old"), file("more.pdf")],
    present,
    rules
  )
  // The same name with other content is a different file.
  expect(accepted.map((entry) => entry.name)).toEqual(["Lease.pdf"])
  expect(refused.map((entry) => [entry.problem, entry.reason])).toEqual([
    ["type", "MP3 files can’t be added here. Use PDF or pictures."],
    ["empty", "This file is empty."],
    ["size", "It has 21 bytes. The limit is 20 bytes for one file."],
    ["double", "It has the same content as Lease.pdf, which you already added."],
    ["double", "A file with this name and size is already here. It may be the same one."],
    ["count", "You can add 3 files at most. Remove one to make room."],
  ])
  // Only a guess can be overruled.
  expect(refused.map((entry) => !!entry.file)).toEqual([false, false, false, false, true, false])
})

test("compares two files in one batch, and all sizes together", async () => {
  const twice = await checkFiles([file("a.pdf", "one"), file("b.pdf", "one")], [])
  expect(twice.refused[0]).toMatchObject({ name: "b.pdf", problem: "double" })
  const total = await checkFiles([file("a.pdf", "12345"), file("b.pdf", "123456")], [], { maxTotal: 10 })
  expect(total.refused[0]!.reason).toBe("It has 6 bytes, and only 5 bytes of 10 bytes are left for all files.")
  const gone = file("gone.pdf")
  gone.slice = () => ({ arrayBuffer: () => Promise.reject(new Error("NotFoundError")) }) as unknown as Blob
  expect((await checkFiles([gone], [])).refused[0]!.problem).toBe("unreadable")
})

test("keeps files that came in while a person changed the order", () => {
  const files = ["a", "b", "c"].map((id) => uploaded(undefined, { id }))
  expect(orderAttachments(files, ["b", "a"]).map((entry) => entry.id)).toEqual(["b", "a", "c"])
})

const calls = { added: [] as string[][], orders: [] as string[][], retries: [] as [string, string][] }
function Screen({ start = [], ...props }: { start?: Attachment[] } & Partial<FileAttachmentsProps>) {
  const [files, setFiles] = useState(start)
  return (
    <FileAttachments
      files={files}
      onAdd={(added) => {
        calls.added.push(added.map((entry) => entry.name))
        setFiles((all) => [...all, ...added.map(newAttachment)])
      }}
      onRemove={(id) => setFiles((all) => all.filter((entry) => entry.id !== id))}
      onRetry={(id, step) => calls.retries.push([id, step])}
      onOrderChange={(ids) => {
        calls.orders.push(ids)
        setFiles((all) => orderAttachments(all, ids))
      }}
      rules={rules}
      {...props}
    />
  )
}
const open = (props: React.ComponentProps<typeof Screen> = {}) => {
  Object.assign(calls, { added: [], orders: [], retries: [] })
  return render(<Screen {...props} />)
}
const items = () => within(screen.getByRole("list", { name: "Files" })).getAllByRole("listitem")
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 30)))
const transfer = (files: File[], text = "") => ({ files, types: ["Files"], getData: () => text, items: files.map((entry) => ({ kind: "file", getAsFile: () => entry })) })

const lease = uploaded({ state: "done", read: [{ from: 1, to: 40 }], total: 212, missing: [{ from: 41, to: 212, reason: "Too long." }] }, { id: "lease" })
const stock = uploaded({ state: "done", read: "all", total: 1840, unit: "row" }, { id: "stock", name: "Stock.csv" })
const terms = uploaded(undefined, { id: "terms", name: "Terms.docx", upload: { state: "failed", reason: "The connection dropped." } })

test("drops, checks and adds files, and says what it left out", async () => {
  const { container } = open()
  const root = container.querySelector("[data-slot=file-attachments]")!
  fireEvent.dragOver(root, { dataTransfer: transfer([file("a.pdf"), file("b.exe")]) })
  expect(screen.getByRole("button", { name: /Drop 2 files to add them/ })).toBeTruthy()
  fireEvent.drop(root, { dataTransfer: transfer([file("a.pdf"), file("b.exe")]) })
  await waitFor(() => expect(calls.added).toEqual([["a.pdf"]]))
  const left = await screen.findByRole("group", { name: "Not added" })
  expect(left.textContent).toContain("b.exe EXE files can’t be added here. Use PDF or pictures.")
  expect(items()[0]!.textContent).toContain("Waiting to upload")
  fireEvent.click(within(left).getByRole("button", { name: "Dismiss" }))
  expect(screen.queryByRole("group", { name: "Not added" })).toBeNull()
})

test("finds a double in a second drop that comes right after the first", async () => {
  const { container } = open()
  const root = container.querySelector("[data-slot=file-attachments]")!
  fireEvent.drop(root, { dataTransfer: transfer([file("a.pdf", "one")]) })
  fireEvent.drop(root, { dataTransfer: transfer([file("b.pdf", "one")]) })
  expect((await screen.findByRole("group", { name: "Not added" })).textContent).toContain("same content as a.pdf")
  expect(calls.added).toEqual([["a.pdf"]])
})

test("refuses a folder and adds a likely double only when asked", async () => {
  const { container } = open({ start: [uploaded(undefined, { name: "a.pdf", size: 3 })] })
  const root = container.querySelector("[data-slot=file-attachments]")!
  const folder = { kind: "file", webkitGetAsEntry: () => ({ isDirectory: true, name: "Photos" }), getAsFile: () => null }
  fireEvent.drop(root, { dataTransfer: { types: ["Files"], files: [], items: [folder] } })
  expect((await screen.findByRole("group", { name: "Not added" })).textContent).toContain("Photos This is a folder.")
  fireEvent.drop(root, { dataTransfer: transfer([file("a.pdf", "abc")]) })
  fireEvent.click(await screen.findByRole("button", { name: "Add it anyway" }))
  await waitFor(() => expect(calls.added).toEqual([["a.pdf"]]))
  expect(items()).toHaveLength(2)
})

test("pastes files, but leaves pasted text alone", async () => {
  open({
    children: (
      <>
        <AttachmentRow />
        <textarea aria-label="Message" />
        <AttachButton />
      </>
    ),
  })
  const box = screen.getByRole("textbox")
  // Cells copied from a spreadsheet come with a picture of them.
  expect(fireEvent.paste(box, { clipboardData: transfer([file("image.png", "x", "image/png")], "12\t40") })).toBe(true)
  await settle()
  expect(calls.added).toEqual([])
  expect(fireEvent.paste(box, { clipboardData: transfer([file("a.pdf")], "a.pdf") })).toBe(false)
  await waitFor(() => expect(calls.added).toEqual([["a.pdf"]]))
})

test("with a drop area, pasting works anywhere on the page", async () => {
  open()
  fireEvent.paste(document.body, { clipboardData: transfer([file("a.pdf")]) })
  await waitFor(() => expect(calls.added).toEqual([["a.pdf"]]))
})

test("a file dropped next to it doesn't replace the page", () => {
  open()
  expect(fireEvent.drop(document.body, { dataTransfer: transfer([file("a.pdf")]) })).toBe(false)
  expect(fireEvent.drop(document.body, { dataTransfer: { types: ["text/plain"] } })).toBe(true)
  expect(calls.added).toEqual([])
})

test("shows upload and reading apart, and which part was not read", () => {
  open({ start: [lease, stock, terms] })
  const [first, second, third] = items() as [HTMLElement, HTMLElement, HTMLElement]
  expect(first.textContent).toContain("Uploaded")
  expect(first.textContent).toContain("Read 40 of 212 pages")
  expect(first.textContent).toContain("Pages 41 to 212 were not read. Too long.")
  expect(second.textContent).toContain("Read, all 1,840 rows")
  expect(third.textContent).toContain("Not uploaded")
  fireEvent.click(within(third).getByRole("button", { name: "Try again: Terms.docx" }))
  expect(calls.retries).toEqual([["terms", "upload"]])
  fireEvent.click(within(first).getByRole("button", { name: /^Lease.pdf/ }))
  expect(first.querySelector("dl")!.textContent).toContain("40 of 212: pages 1 to 40")
})

test("shows a percentage only when it is known", () => {
  const { container, rerender } = open({ start: [uploaded(undefined, { upload: { state: "uploading", sent: 960_000 } })] })
  expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("48")
  expect(container.textContent).toContain("Uploading, 48%")
  rerender(<Screen key="unknown" start={[uploaded(undefined, { upload: { state: "uploading" } })]} />)
  expect(screen.getByRole("progressbar").hasAttribute("aria-valuenow")).toBe(false)
  expect(container.textContent).not.toContain("%")
  // All sent is not yet confirmed.
  rerender(<Screen key="sent" start={[uploaded(undefined, { upload: { state: "uploading", sent: 2_000_000 } })]} />)
  expect(container.textContent).toContain("Finishing the upload")
  expect(container.textContent).not.toContain("Uploaded")
})

test("moves files with the keyboard and with buttons, and keeps the focus", () => {
  open({ start: [lease, stock, terms] })
  const grip = () => screen.getByRole("button", { name: /^Move Lease.pdf/ })
  grip().focus()
  fireEvent.keyDown(grip(), { key: "ArrowUp" })
  fireEvent.keyDown(grip(), { key: "ArrowDown" })
  expect(calls.orders).toEqual([["stock", "lease", "terms"]])
  expect(document.activeElement).toBe(grip())
  fireEvent.click(screen.getByRole("button", { name: /^Lease.pdf/ }))
  fireEvent.click(screen.getByRole("button", { name: "Later" }))
  expect(calls.orders.at(-1)).toEqual(["stock", "terms", "lease"])
  expect(screen.getByRole("button", { name: "Later" }).getAttribute("aria-disabled")).toBe("true")
})

test("removing a file moves the focus to the next one, then to adding", async () => {
  open({ start: [lease, stock] })
  const remove = (name: string) => {
    const button = screen.getByRole("button", { name: `Remove ${name}` })
    button.focus()
    fireEvent.click(button)
  }
  remove("Lease.pdf")
  expect(document.activeElement!.textContent).toContain("Stock.csv")
  remove("Stock.csv")
  expect(document.activeElement!.getAttribute("data-slot")).toBe("file-drop-area")
})

test("the row in a prompt box names the problem, and opens it", () => {
  open({ start: [stock, lease], children: <AttachmentRow /> })
  const note = screen.getByRole("button", { name: /Lease.pdf: Pages 41 to 212 were not read/ })
  fireEvent.click(note)
  expect(screen.getByRole("button", { name: /^Lease.pdf/ }).getAttribute("aria-expanded")).toBe("true")
  expect(screen.getByText("Not read")).toBeTruthy()
})

test("the note about refused files goes with the message", async () => {
  const view = (files: Attachment[]) => <FileAttachments files={files} onAdd={vi.fn()} onRemove={vi.fn()} rules={rules} />
  const { container, rerender } = render(view([stock]))
  fireEvent.drop(container.querySelector("[data-slot=file-attachments]")!, { dataTransfer: transfer([file("b.exe")]) })
  await screen.findByRole("group", { name: "Not added" })
  rerender(view([]))
  expect(screen.queryByRole("group", { name: "Not added" })).toBeNull()
})

test("nothing can be changed once it is locked", async () => {
  const { container } = open({ start: [lease, terms], locked: true })
  expect(screen.queryByRole("button", { name: /Remove|Move|Try again|Drop/ })).toBeNull()
  fireEvent.drop(container.querySelector("[data-slot=file-attachments]")!, { dataTransfer: transfer([file("a.pdf")]) })
  await settle()
  expect(calls.added).toEqual([])
})

test("tells screen readers what changed, but not every percent", () => {
  const view = (upload: Attachment["upload"], reading?: FileReading) => (
    <FileAttachments files={[uploaded(reading, { upload })]} onAdd={vi.fn()} onRemove={vi.fn()} />
  )
  const { rerender } = render(view({ state: "uploading", sent: 1 }))
  const said = () => screen.getAllByRole("status")[0]!.textContent
  rerender(view({ state: "uploading", sent: 900_000 }))
  expect(said()).toBe("")
  rerender(view({ state: "done" }))
  expect(said()).toBe("Lease.pdf: Uploaded.")
  rerender(view({ state: "done" }, { state: "done", read: [{ from: 1, to: 2 }], total: 3 }))
  expect(said()).toBe("Lease.pdf: Read 2 of 3 pages. Page 3 was not read.")
})

test("says why a message waits, and keeps progress while someone types", () => {
  const sending = uploaded(undefined, { upload: { state: "uploading" } })
  expect(describeWaiting([sending, stock])).toBe("Uploading Lease.pdf")
  expect(describeWaiting([uploaded({ state: "reading" })])).toBe("Reading Lease.pdf")
  expect(describeWaiting([sending, uploaded({ state: "waiting" })])).toBe("Waiting for 2 files")
  expect(describeWaiting([lease, terms])).toBeUndefined()
  expect(describeAttachment(lease)).toBe("Read 40 of 212 pages")
  // The draft of the field is older than the upload.
  expect(keepProgress([sending], [uploaded(), stock])).toEqual([uploaded()])
})

test("files in a prompt box hold the message, go out with it, and come back if it fails", async () => {
  const onSend = vi.fn<(message: PromptDraft<Attachment>) => Promise<void>>().mockRejectedValue(new Error("Offline"))
  let finish = () => {}
  function Box() {
    const [draft, setDraft] = useState(() => newDraft<Attachment>())
    const change = (next: (files: Attachment[]) => Attachment[]) => setDraft((now) => ({ ...now, attachments: next(now.attachments) }))
    finish = () => change((files) => files.map((entry) => ({ ...entry, upload: { state: "done" } })))
    return (
      <FileAttachments files={draft.attachments} onAdd={(added) => change((files) => [...files, ...added.map(newAttachment)])} onRemove={(id) => change((files) => files.filter((entry) => entry.id !== id))}>
        <PromptBox<Attachment> draft={draft} onDraftChange={setDraft} onSend={onSend} attachments={<AttachmentRow />} attachButton={<AttachButton />} blocked={describeWaiting(draft.attachments)} />
      </FileAttachments>
    )
  }
  render(<Box />)
  // No file means no empty space above the text.
  expect(document.querySelector("[data-slot=attachment-row]")).toBeNull()
  fireEvent.paste(screen.getByRole("textbox"), { clipboardData: transfer([file("a.pdf")]) })
  await waitFor(() => expect(items()).toHaveLength(1))
  fireEvent.click(screen.getByRole("button", { name: "Send" }))
  expect(onSend).not.toHaveBeenCalled()
  act(finish)
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Send" })))
  expect(onSend.mock.calls[0]![0].attachments).toMatchObject([{ name: "a.pdf", upload: { state: "done" } }])
  expect(items()[0]!.textContent).toContain("a.pdf")
})
