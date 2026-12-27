import type { ReactNode } from "react"

/** Getting the file to your server. Only say what you know: leave out `sent` when you can't measure it. */
export type FileUpload =
  | { state: "waiting" }
  /** `sent` is in bytes. */
  | { state: "uploading"; sent?: number }
  | { state: "done" }
  | { state: "failed"; reason?: string }

export type FileUnit = "page" | "slide" | "sheet" | "row" | "line" | "minute"

/** From and to are both included. The first page is 1. */
export type FilePart = { from: number; to: number }

/** Something the AI did not read, and why. Without `from` it is about the file in general, such as "Handwriting". */
export type FileGap = { from?: number; to?: number; reason: string }

/** What the AI took in, once your server has the file. This is not the same as having uploaded it. */
export type FileReading =
  | { state: "waiting" }
  | { state: "reading"; read?: FilePart[]; total?: number; unit?: FileUnit }
  /** `read` is "all" or the parts it did read. An empty list means it could read nothing. */
  | { state: "done"; read?: "all" | FilePart[]; total?: number; unit?: FileUnit; missing?: FileGap[] }
  /** Something broke, so trying again can help. If the file itself is the problem, use "done" with an empty `read`. */
  | { state: "failed"; reason?: string }

export type Attachment = {
  id: string
  name: string
  /** In bytes. */
  size?: number
  /** The chosen file. It finds doubles by their content and gives pictures a preview. Not needed for files from earlier. */
  file?: File
  upload: FileUpload
  /** Leave it out if you don't know whether the AI reads this file. */
  reading?: FileReading
  /** A picture of the file, such as an <img> or <svg> of the first page. Image files get one by themselves. */
  preview?: ReactNode
}

export type AttachmentStatus =
  | "waiting"
  | "uploading"
  | "upload-failed"
  /** On your server. Nothing is known about reading. */
  | "uploaded"
  | "unread"
  | "reading"
  | "reading-failed"
  | "read"
  | "partly"
  | "nothing"
  /** Your server says it is done, but not how much was read. */
  | "unclear"

export type FileCoverage = {
  read: FilePart[]
  /** Parts nobody read. Empty when the total isn't known, unless your server named them. */
  gaps: (FilePart & { reason?: string })[]
  /** Reasons that are not about a certain part. */
  notes: string[]
  readCount: number
  total?: number
  unit: FileUnit
}

const isCount = (value?: number): value is number => value !== undefined && Number.isInteger(value) && value > 0

/** Sorts the parts, joins the ones that touch, and drops what can't be in the file. */
function tidy(parts: FilePart[], total = Infinity): FilePart[] {
  const tidied: FilePart[] = []
  const valid = parts
    .map(({ from, to }) => ({ from: Math.max(1, from), to: Math.min(total, to) }))
    .filter(({ from, to }) => Number.isInteger(from) && Number.isInteger(to) && from <= to)
    .sort((a, b) => a.from - b.from)
  for (const part of valid) {
    const last = tidied.at(-1)
    if (last && part.from <= last.to + 1) last.to = Math.max(last.to, part.to)
    else tidied.push({ ...part })
  }
  return tidied
}

/** `parts` without `holes`. Both have to be tidy. */
function without(parts: FilePart[], holes: FilePart[]): FilePart[] {
  return holes.reduce<FilePart[]>(
    (left, hole) =>
      left.flatMap(({ from, to }) =>
        hole.to < from || hole.from > to
          ? [{ from, to }]
          : [
              { from, to: hole.from - 1 },
              { from: hole.to + 1, to },
            ].filter((part) => part.from <= part.to)
      ),
    parts
  )
}

export const countParts = (parts: FilePart[]) => parts.reduce((sum, { from, to }) => sum + to - from + 1, 0)

/** Which parts were read and which weren't. If your server says both about a part, it counts as not read. */
export function readCoverage(reading: FileReading): FileCoverage {
  const partial = reading.state === "reading" || reading.state === "done" ? reading : undefined
  const total = isCount(partial?.total) ? partial.total : undefined
  const missing = reading.state === "done" ? (reading.missing ?? []) : []
  const whole = total ? [{ from: 1, to: total }] : []

  let named: FileCoverage["gaps"] = []
  const notes: string[] = []
  for (const { from, to = from, reason } of missing) {
    const [part] = from === undefined ? [] : tidy([{ from, to: to! }], total)
    if (!part) notes.push(reason)
    // The first reason for a part wins, so no page is listed twice.
    else named = [...named, ...without([part], named).map((rest) => ({ ...rest, reason }))]
  }

  const said = partial?.read === "all" ? whole : tidy(partial?.read ?? [], total)
  const read = without(said, named)
  const rest = without(whole, [...read, ...named])
  return {
    read,
    gaps: [...named, ...rest].sort((a, b) => a.from - b.from),
    notes,
    readCount: countParts(read),
    total,
    unit: partial?.unit ?? "page",
  }
}

export function attachmentStatus({ upload, reading }: Pick<Attachment, "upload" | "reading">): AttachmentStatus {
  if (upload.state === "failed") return "upload-failed"
  if (upload.state !== "done") return upload.state
  if (!reading) return "uploaded"
  if (reading.state === "waiting") return "unread"
  if (reading.state === "failed") return "reading-failed"
  if (reading.state === "reading") return "reading"
  if (reading.read === undefined) return "unclear"
  const { gaps, notes, readCount, total } = readCoverage(reading)
  if (reading.read !== "all" && readCount === 0) return "nothing"
  if (total && readCount === 0) return "nothing"
  if (gaps.length > 0 || notes.length > 0) return "partly"
  return reading.read === "all" || total ? "read" : "unclear"
}

/** Failed, or not fully read. A person should know before they rely on the answer. */
export const needsAttention = (status: AttachmentStatus) =>
  ["upload-failed", "reading-failed", "partly", "nothing", "unclear"].includes(status)

export type AttachmentSummary = {
  /** Still uploading or being read. Hold the message until this is 0, or say that these files are left out. */
  busy: number
  /** Not on your server, so the AI can't use them. */
  failed: number
  /** On your server, but the AI has read only a part, nothing, or an unknown amount. */
  incomplete: number
  /** Read from start to end. */
  read: number
}

export function summarizeAttachments(files: Attachment[]): AttachmentSummary {
  const statuses = files.map(attachmentStatus)
  const count = (...wanted: AttachmentStatus[]) => statuses.filter((status) => wanted.includes(status)).length
  return {
    busy: count("waiting", "uploading", "unread", "reading"),
    failed: count("upload-failed"),
    incomplete: count("reading-failed", "partly", "nothing", "unclear"),
    read: count("read"),
  }
}

const number = (value: number) => value.toLocaleString("en")

/** "2.4 MB". 1 MB is 1,000,000 bytes, as in Finder. */
export function formatSize(bytes: number): string {
  if (!(bytes >= 0)) return ""
  if (bytes < 1000) return `${number(Math.round(bytes))} ${Math.round(bytes) === 1 ? "byte" : "bytes"}`
  const units = ["KB", "MB", "GB", "TB"]
  let value = bytes / 1000
  let unit = 0
  while (value >= 999.5 && unit < units.length - 1) {
    value /= 1000
    unit++
  }
  return `${value < 9.95 ? Number(value.toFixed(1)) : number(Math.round(value))} ${units[unit]}`
}

export const countOf = (count: number, unit: string) => `${number(count)} ${unit}${count === 1 ? "" : "s"}`

/** "pages 1 to 40 and 44". With many parts it names the first ones and counts the rest. */
export function describeParts(parts: FilePart[], unit: FileUnit = "page", most = 4): string {
  if (parts.length === 0) return ""
  const shown = parts.length > most ? parts.slice(0, most - 1) : parts
  const words = shown.map(({ from, to }) => (from === to ? number(from) : `${number(from)} to ${number(to)}`))
  if (shown.length < parts.length) words.push(`${number(parts.length - shown.length)} more places`)
  const list = words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words[0]!
  return `${countParts(parts) === 1 ? unit : `${unit}s`} ${list}`
}

/** Known share of the upload, from 0 to 1. Undefined when nobody measured it. */
export function sentShare({ upload, size }: Attachment): number | undefined {
  if (upload.state === "done") return 1
  if (upload.state !== "uploading" || upload.sent === undefined || !size) return undefined
  return Math.min(1, Math.max(0, upload.sent / size))
}

export function describeUpload(file: Attachment): string {
  const share = sentShare(file)
  switch (file.upload.state) {
    case "waiting":
      return "Waiting to upload"
    case "failed":
      return "Not uploaded"
    case "done":
      return "Uploaded"
    case "uploading":
      // Everything is sent, but the server hasn't confirmed it.
      return share === undefined ? "Uploading" : share === 1 ? "Finishing the upload" : `Uploading, ${Math.floor(share * 100)}%`
  }
}

/** Undefined while there is nothing to say about reading. */
export function describeReading(file: Attachment): string | undefined {
  if (!file.reading) return undefined
  const { readCount, total, unit } = readCoverage(file.reading)
  switch (attachmentStatus(file)) {
    case "unread":
      return "Waiting to be read"
    case "reading":
      return total ? `Reading, ${readCount} of ${countOf(total, unit)}` : readCount > 0 ? `Reading, ${countOf(readCount, unit)} so far` : "Reading"
    case "reading-failed":
      return "Could not be read"
    case "read":
      return total && total > 1 ? `Read, all ${countOf(total, unit)}` : "Read"
    case "partly":
      return total && readCount < total ? `Read ${number(readCount)} of ${countOf(total, unit)}` : "Partly read"
    case "nothing":
      return "Nothing could be read"
    case "unclear":
      return readCount > 0 ? `Read ${countOf(readCount, unit)}, length unknown` : "Not known how much was read"
    default:
      return undefined
  }
}

/** One short line for a file, such as "Uploading, 48%" or "Read 40 of 212 pages". Reading only counts once it is uploaded. */
export const describeAttachment = (file: Attachment): string => (file.upload.state === "done" && describeReading(file)) || describeUpload(file)

/** Why a message should wait, such as "Uploading offer.pdf". Undefined when nothing is on its way. */
export function describeWaiting(files: Attachment[]): string | undefined {
  const busy = files.filter((file) => ["waiting", "uploading", "unread", "reading"].includes(attachmentStatus(file)))
  if (busy.length > 1) return `Waiting for ${number(busy.length)} files`
  return busy[0] && `${busy[0].upload.state === "done" ? "Reading" : "Uploading"} ${busy[0].name}`
}

export type FileRules = {
  /**
   * What people may add, by the name they know it by: `{ PDF: ".pdf", pictures: "image/*" }`.
   * The values are written like the `accept` of a file input.
   */
  types?: Record<string, string>
  /** In bytes, for each file. */
  maxSize?: number
  /** In bytes, for all files together. */
  maxTotal?: number
  maxFiles?: number
}

export type RefusedFile = {
  name: string
  problem: "folder" | "empty" | "type" | "size" | "double" | "count" | "total" | "unreadable"
  /** In plain words, with what to do about it. */
  reason: string
  /** Set when this is only a guess. The person can then add it anyway. */
  file?: File
}

const extensionOf = (name: string) => (/\.([^.\s]+)$/.exec(name)?.[1] ?? "").toLowerCase()

/** "PDF" for a small label. Empty when the name has no usable ending. */
export function fileEnding(name: string): string {
  const ending = extensionOf(name)
  return ending.length <= 4 ? ending.toUpperCase() : ""
}

// Browsers don't know every type, such as HEIC photos on Windows, and then report an empty one.
const endings: Record<string, string> = {
  image: "png jpg jpeg gif webp heic heif avif svg bmp tif tiff",
  audio: "mp3 wav m4a aac ogg oga flac",
  video: "mp4 mov m4v webm avi mkv",
  text: "txt md csv tsv log",
}

export function isAllowed(file: { name: string; type: string }, types: FileRules["types"]): boolean {
  if (!types) return true
  const ending = extensionOf(file.name)
  const type = file.type.toLowerCase().split(";")[0]!
  return Object.values(types)
    .flatMap((accept) => accept.split(","))
    .map((entry) => entry.trim().toLowerCase())
    .some((entry) => {
      if (entry.startsWith(".")) return entry === `.${ending}`
      if (!entry.endsWith("/*")) return entry !== "" && entry === type
      const kind = entry.slice(0, -2)
      return kind === "*" || type.startsWith(`${kind}/`) || (type === "" && (endings[kind]?.split(" ").includes(ending) ?? false))
    })
}

const listNames = (names: string[], word: string) =>
  names.length > 1 ? `${names.slice(0, -1).join(", ")} ${word} ${names.at(-1)}` : (names[0] ?? "")

/** "PDF, Word and pictures, up to 25 MB each, 10 files at most". Empty without rules. */
export function describeRules({ types, maxSize, maxTotal, maxFiles }: FileRules): string {
  return [
    types && listNames(Object.keys(types), "and"),
    maxSize !== undefined && `up to ${formatSize(maxSize)} each`,
    maxTotal !== undefined && `${formatSize(maxTotal)} together`,
    maxFiles !== undefined && `${countOf(maxFiles, "file")} at most`,
  ]
    .filter(Boolean)
    .join(", ")
}

const tooLarge = (size: number, limit: number) =>
  formatSize(size) === formatSize(limit)
    ? `It is just over the limit of ${formatSize(limit)} for one file.`
    : `It has ${formatSize(size)}. The limit is ${formatSize(limit)} for one file.`

/** Compares piece by piece, so two large files are never in memory at once. */
async function sameContent(a: File, b: File): Promise<boolean> {
  const step = 1_000_000
  for (let at = 0; at < a.size; at += step) {
    const [left, right] = await Promise.all([a, b].map(async (file) => new Uint8Array(await file.slice(at, at + step).arrayBuffer())))
    if (left!.length !== right!.length || left!.some((byte, index) => byte !== right![index])) return false
  }
  return true
}

/** Whether the browser can still open it. A dropped folder or a file that was just deleted can't be read. */
async function canOpen(file: File): Promise<boolean> {
  try {
    await file.slice(0, 1).arrayBuffer()
    return true
  } catch {
    return false
  }
}

export type FileCheck = { accepted: File[]; refused: RefusedFile[] }

/**
 * Checks new files before anything is sent. Doubles are found by content, so a renamed copy counts too,
 * and two different files may have the same name. Check type and size again on your server.
 */
export async function checkFiles(incoming: File[], present: Attachment[], rules: FileRules = {}): Promise<FileCheck> {
  const accepted: File[] = []
  const refused: RefusedFile[] = []

  for (const file of incoming) {
    const refuse = (problem: RefusedFile["problem"], reason: string, guess = false) =>
      void refused.push({ name: file.name, problem, reason, ...(guess && { file }) })

    if (!isAllowed(file, rules.types)) {
      const ending = fileEnding(file.name)
      refuse("type", `${ending ? `${ending} files` : "Files of this type"} can’t be added here. Use ${listNames(Object.keys(rules.types!), "or")}.`)
      continue
    }
    if (file.size === 0) {
      refuse("empty", "This file is empty.")
      continue
    }
    if (rules.maxSize !== undefined && file.size > rules.maxSize) {
      refuse("size", tooLarge(file.size, rules.maxSize))
      continue
    }
    if (!(await canOpen(file))) {
      refuse("unreadable", "Your browser can’t open it. It may have been moved or deleted.")
      continue
    }

    let double: string | undefined
    for (const other of [...present.map((entry) => entry.file), ...accepted]) {
      if (other?.size === file.size && (await sameContent(file, other).catch(() => false))) {
        double = other.name
        break
      }
    }
    if (double !== undefined) {
      refuse("double", double === file.name ? "You already added this file." : `It has the same content as ${double}, which you already added.`)
      continue
    }
    // Files from earlier have no content here to compare.
    if (present.some((entry) => !entry.file && entry.name === file.name && entry.size === file.size)) {
      refuse("double", "A file with this name and size is already here. It may be the same one.", true)
      continue
    }

    if (rules.maxFiles !== undefined && present.length + accepted.length >= rules.maxFiles) {
      refuse("count", `You can add ${countOf(rules.maxFiles, "file")} at most. Remove one to make room.`)
      continue
    }
    const used = [...present, ...accepted].reduce((sum, entry) => sum + (entry.size ?? 0), 0)
    if (rules.maxTotal !== undefined && used + file.size > rules.maxTotal) {
      const left = Math.max(0, rules.maxTotal - used)
      refuse("total", `It has ${formatSize(file.size)}, and only ${formatSize(left)} of ${formatSize(rules.maxTotal)} are left for all files.`)
      continue
    }
    accepted.push(file)
  }
  return { accepted, refused }
}

let made = 0

/** A list entry for a file that was just chosen. Nothing is uploaded yet. */
export function newAttachment(file: File): Attachment {
  return { id: `file-${Date.now().toString(36)}-${++made}`, name: file.name, size: file.size, file, upload: { state: "waiting" } }
}

/** Puts files in the order a person chose. Files that came in since then stay at the end. */
export function orderAttachments(files: Attachment[], ids: string[]): Attachment[] {
  const place = (file: Attachment) => (ids.includes(file.id) ? ids.indexOf(file.id) : ids.length)
  return [...files].sort((a, b) => place(a) - place(b))
}

/**
 * For a text field that hands back its draft with the files in it: takes the draft's list, but the newest state of each file.
 * Without it, a key press at the same moment can undo "uploaded".
 */
export function keepProgress(files: Attachment[], newest: Attachment[]): Attachment[] {
  return files.map((file) => newest.find((other) => other.id === file.id) ?? file)
}
