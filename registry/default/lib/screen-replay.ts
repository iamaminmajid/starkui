// What was on the screen at each moment of a recording. No React in here, so your server can use the same file.
// Everything is worked out from one time, so playing, dragging and jumping always show the same thing.

/** A place on the recorded screen, in its own pixels. */
export type ScreenBox = { x: number; y: number; width: number; height: number }

type StepBase = {
  id: string
  /** Seconds since the recording started. */
  at: number
  /** What was clicked or filled in, as the screen calls it, such as "Place order". */
  name?: string
  target?: ScreenBox
  /** The exact spot, if it was not the middle of the target. */
  point?: { x: number; y: number }
  /** Why a person should look at this moment, such as "This sends the order." */
  check?: string
  /** What the agent could not verify when it did this. */
  doubt?: string
}

export type ReplayStep =
  | (StepBase & { kind: "open"; address: string })
  | (StepBase & {
      kind: "click"
      /** Whether the screen showed a result. Leave it out to look for a new frame before the next step. */
      result?: "seen" | "none"
    })
  | (StepBase & { kind: "key"; keys: string; result?: "seen" | "none" })
  | (StepBase & { kind: "scroll"; direction?: "up" | "down" })
  | (StepBase & {
      kind: "type"
      /** Leave it out for passwords and payment details, so they never reach the browser. */
      text?: string
      /** When the typing ended. */
      until?: number
      /** True hides it, false shows it. Without either, it is hidden if the field looks private or has no name. */
      secret?: boolean
    })

export type ReplayFrame = {
  /** Shown from this second on, until the next frame. */
  at: number
  /** Frames of the same page share this. Private fields stay covered as long as the page is the same. */
  page: string
  address?: string
  /** More places to cover, such as a saved card number. */
  covered?: ScreenBox[]
}

export type ReplayGap = {
  from: number
  to: number
  /** Why there is no recording, such as "The recorder lost the connection." */
  reason?: string
}

export type ReplayInput<Frame extends ReplayFrame = ReplayFrame> = {
  steps: ReplayStep[]
  frames: Frame[]
  gaps?: ReplayGap[]
  /** Length in seconds. Defaults to shortly after the last thing that was recorded. */
  duration?: number
}

export type Replay<Frame extends ReplayFrame = ReplayFrame> = {
  steps: ReplayStep[]
  frames: Frame[]
  gaps: ReplayGap[]
  duration: number
}

/** How long the pointer takes to get somewhere. */
const travel = 0.7
/** How long a click or a new screen stays before waiting is skipped. */
const dwell = 1.2
/** Waiting shorter than this is played as it was. */
const shortWait = 1.5

const byTime = <Item extends { at: number }>(items: Item[]) =>
  items.filter((item) => Number.isFinite(item.at)).sort((a, b) => a.at - b.at)

export function endOfStep(step: ReplayStep) {
  if (step.kind !== "type") return step.at
  return Math.max(step.at, step.until ?? step.at + Math.min(4, Math.max(0.6, (step.text?.length ?? 8) * 0.08)))
}

/** Sorts everything and finds every moment without a picture. */
export function readReplay<Frame extends ReplayFrame>(input: ReplayInput<Frame>): Replay<Frame> {
  const steps = byTime(input.steps)
  const frames = byTime(input.frames)
  const given = (input.gaps ?? []).filter((gap) => gap.to > gap.from)
  const last = Math.max(0, ...steps.map(endOfStep), ...frames.map((frame) => frame.at), ...given.map((gap) => gap.to))
  const duration = input.duration !== undefined && input.duration > 0 ? input.duration : last + dwell

  // The picture from before a gap may be out of date afterwards, so the gap only ends with a new frame.
  const found = given.map((gap) => ({ ...gap, to: frames.find((frame) => frame.at >= gap.to)?.at ?? duration }))
  const first = frames[0]?.at ?? duration
  if (first > 0) found.push({ from: 0, to: first })

  const gaps: ReplayGap[] = []
  for (const gap of found.sort((a, b) => a.from - b.from)) {
    const from = Math.max(0, gap.from)
    const to = Math.min(duration, gap.to)
    if (to <= from) continue
    const before = gaps.at(-1)
    if (before && from <= before.to) {
      before.to = Math.max(before.to, to)
      before.reason ??= gap.reason
    } else gaps.push({ ...gap, from, to })
  }
  return { steps, frames, gaps, duration }
}

export const gapAt = ({ gaps, duration }: Replay, time: number) =>
  // The very last moment still belongs to a gap that runs to the end.
  gaps.find((gap) => time >= gap.from && (time < gap.to || gap.to >= duration))

export const frameAt = <Frame extends ReplayFrame>({ frames }: Replay<Frame>, time: number) =>
  frames.findLast((frame) => frame.at <= time)

export const stepAt = ({ steps }: Replay, time: number) => steps.findLast((step) => step.at <= time)

const privateField =
  /passwor[dt]|passcode|passphrase|\bpin\b|\bcv[cv]2?\b|security (code|number|answer)|\bcard\b|card ?number|expir|\biban\b|account (number|no)|sort code|routing|one[- ]time|verification code|\botp\b|\b2fa\b|secret|token|api[- ]?key|\bssn\b/i

/** 13 to 19 digits that add up the way card numbers do. */
function isCardNumber(text: string) {
  return (text.match(/\d(?:[ -]?\d){12,18}/g) ?? []).some((match) => {
    const digits = [...match.replace(/\D/g, "")].reverse().map(Number)
    const sum = digits.reduce((total, digit, index) => {
      const value = index % 2 ? digit * 2 : digit
      return total + (value > 9 ? value - 9 : value)
    }, 0)
    return sum % 10 === 0
  })
}

/** Whether typed text may be shown. "missing" means that nobody recorded it. */
export function typedState(step: ReplayStep & { kind: "type" }): "shown" | "hidden" | "missing" {
  const { secret, text, name } = step
  if (secret === true) return "hidden"
  if (secret === undefined && ((name && privateField.test(name)) || (text !== undefined && (!name || isCardNumber(text))))) return "hidden"
  return text === undefined ? "missing" : "shown"
}

/** Removes everything that would be hidden. Run this on your server, so it never gets sent to a browser. */
export function removeSecrets(steps: ReplayStep[]): ReplayStep[] {
  return steps.map((step) => {
    if (step.kind !== "type" || typedState(step) !== "hidden") return step
    const { text: _, ...rest } = step
    return { ...rest, secret: true }
  })
}

const quoteShort = (text: string) => {
  const line = text.replace(/\s+/g, " ").trim()
  return `“${line.length > 48 ? `${line.slice(0, 47).trimEnd()}…` : line}”`
}

export function pointOf({ point, target }: ReplayStep) {
  return point ?? (target ? { x: target.x + target.width / 2, y: target.y + target.height / 2 } : undefined)
}

/** One line about a step. Never contains hidden text. */
export function describeStep(step: ReplayStep): string {
  const name = step.name && `“${step.name}”`
  switch (step.kind) {
    case "open":
      return `Opened ${step.address}`
    case "click":
      return name ? `Clicked ${name}` : "Clicked something without a name"
    case "key":
      return `Pressed ${step.keys}${name ? ` in ${name}` : ""}`
    case "scroll":
      return `Scrolled ${step.direction ?? "the page"}`
    case "type": {
      const where = name ?? "a field without a name"
      return typedState(step) === "shown" && step.text ? `Typed ${quoteShort(step.text)} into ${where}` : `Filled in ${where}`
    }
  }
}

/** What the screen showed after a click or a key. Undefined for steps that aren't meant to change it. */
export function resultOf(step: ReplayStep, replay: Replay): "seen" | "none" | "unrecorded" | undefined {
  if (step.kind !== "click" && step.kind !== "key") return undefined
  if (gapAt(replay, step.at)) return "unrecorded"
  if (step.result) return step.result
  const next = replay.steps.find((other) => other.at > step.at)?.at ?? replay.duration
  const gap = replay.gaps.find((item) => item.from > step.at && item.from <= next)
  const frame = replay.frames.find((item) => item.at > step.at && item.at <= next)
  if (frame && (!gap || frame.at < gap.from)) return "seen"
  return gap ? "unrecorded" : "none"
}

export type ReplayPoint = {
  /** The id of the step, or "gap:" and the second it starts. */
  id: string
  at: number
  label: string
  reasons: string[]
  /** True if something could not be seen or verified, not just worth a look. */
  unverified: boolean
}

export const gapId = (gap: ReplayGap) => `gap:${gap.from}`

/** Every moment a person should look at: what was marked, and what the recording can't prove. */
export function pointsToCheck(replay: Replay): ReplayPoint[] {
  const points: ReplayPoint[] = replay.gaps.map((gap) => ({
    id: gapId(gap),
    at: gap.from,
    label: `No recording for ${formatLength(gap.to - gap.from)}`,
    reasons: [gap.reason ?? "Nobody recorded why."],
    unverified: true,
  }))
  for (const step of replay.steps) {
    const unverified: string[] = []
    const inGap = gapAt(replay, step.at) !== undefined
    if (!inGap && resultOf(step, replay) === "none") unverified.push("Nothing changed on the screen afterwards.")
    if (step.kind === "click" && !pointOf(step) && !inGap) unverified.push("Where it clicked was not recorded.")
    if (step.kind === "type" && typedState(step) === "missing") unverified.push("What it typed was not recorded.")
    if (step.doubt) unverified.push(`Not checked: ${step.doubt}`)
    if (step.check && inGap) unverified.push("This is only in the agent’s log, not on the recording.")
    if (step.check && !inGap && resultOf(step, replay) === "unrecorded") unverified.push("The recording stops before a result shows.")
    if (!step.check && unverified.length === 0) continue
    points.push({
      id: step.id,
      at: step.at,
      label: describeStep(step),
      reasons: [...(step.check ? [step.check] : []), ...unverified],
      unverified: unverified.length > 0,
    })
  }
  return points.sort((a, b) => a.at - b.at)
}

const ease = (share: number) => 1 - (1 - share) ** 3

/** Where the pointer is. It sets off shortly before each step, and arrives exactly on time. */
export function pointerAt({ steps }: Replay, time: number) {
  const stops = steps.flatMap((step) => {
    const point = step.kind === "click" || step.kind === "type" ? pointOf(step) : undefined
    return point ? [{ at: step.at, leaves: endOfStep(step), point }] : []
  })
  const index = stops.findLastIndex((stop) => stop.at <= time)
  const here = stops[index]
  const next = stops[index + 1]
  if (!next) return here?.point
  const start = Math.max(next.at - travel, here?.leaves ?? 0)
  if (!here) return next.point
  if (time <= start) return here.point
  const share = ease((time - start) / (next.at - start))
  return { x: here.point.x + (next.point.x - here.point.x) * share, y: here.point.y + (next.point.y - here.point.y) * share }
}

/** What to keep in view: the place of the step that is happening or about to happen. */
export function focusAt({ steps }: Replay, time: number) {
  const step = steps.findLast((item) => item.at - travel <= time && pointOf(item))
  return step && pointOf(step)
}

export type TypedText = { id: string; box: ScreenBox; state: "shown" | "hidden" | "missing"; text: string; typing: boolean }

/** What stands in the fields, on top of the frame. Hidden text is never part of it. */
export function typedAt(replay: Replay, time: number): TypedText[] {
  const frame = frameAt(replay, time)
  if (!frame) return []
  const fields = new Map<string, TypedText>()
  for (const [index, box] of (frame.covered ?? []).entries()) {
    fields.set(`${box.x},${box.y}`, { id: `covered-${index}`, box, state: "hidden", text: "", typing: false })
  }
  for (const step of replay.steps) {
    if (step.kind !== "type" || !step.target || step.at > time) continue
    const state = typedState(step)
    const gap = gapAt(replay, step.at)
    const page = (gap ? frameAt(replay, gap.to) : frameAt(replay, step.at))?.page
    // A new frame already has the text in it. A private field stays covered there too.
    if (state === "hidden" ? page !== frame.page : step.at < frame.at) continue
    const end = endOfStep(step)
    const share = end > step.at ? Math.min(1, (time - step.at) / (end - step.at)) : 1
    const key = `${step.target.x},${step.target.y}`
    if (state !== "hidden" && fields.get(key)?.state === "hidden") continue
    const letters = [...(step.text ?? "")]
    fields.set(key, {
      id: step.id,
      box: step.target,
      state,
      text: state === "shown" ? letters.slice(0, Math.ceil(letters.length * share)).join("") : "",
      typing: time < end,
    })
  }
  return [...fields.values()]
}

type Stretch = { from: number; to: number; kind: "action" | "waiting" | "gap" }

/** Splits the recording into what is played as it was and what is played faster. */
export function stretchesOf(replay: Replay): Stretch[] {
  const { duration } = replay
  const busy: Stretch[] = [
    ...replay.gaps.map((gap): Stretch => ({ from: gap.from, to: gap.to, kind: "gap" })),
    ...[...replay.steps.map((step) => [step.at - travel, endOfStep(step) + dwell]), ...replay.frames.map((frame) => [frame.at, frame.at + dwell])].map(
      ([from, to]): Stretch => ({ from: from!, to: to!, kind: "action" })
    ),
  ]
  const edges = [...new Set([0, duration, ...busy.flatMap(({ from, to }) => [from, to])])]
    .filter((edge) => edge >= 0 && edge <= duration)
    .sort((a, b) => a - b)
  const result: Stretch[] = []
  for (const [index, from] of edges.slice(0, -1).entries()) {
    const to = edges[index + 1]!
    const middle = (from + to) / 2
    const over = busy.filter((item) => item.from <= middle && middle < item.to)
    const kind = over.some((item) => item.kind === "gap") ? "gap" : over.length > 0 ? "action" : "waiting"
    const before = result.at(-1)
    if (before?.kind === kind) before.to = to
    else result.push({ from, to, kind })
  }
  return result.map((item) => (item.kind === "waiting" && item.to - item.from < shortWait ? { ...item, kind: "action" } : item))
}

/** The time after playing for some seconds. Waiting takes one second, and a gap at most three, so nobody misses it. */
export function advance(stretches: Stretch[], time: number, seconds: number, speed = 1) {
  let now = time
  let left = seconds * speed
  for (const { from, to, kind } of stretches) {
    if (now >= to || left <= 0) continue
    const length = to - from
    const rate = kind === "waiting" ? Math.max(1, length) : kind === "gap" ? Math.max(1, length / 3) : 1
    const step = Math.min(to - now, left * rate)
    left -= step / rate
    // Lands exactly on the edge, or rounding could keep it just short of it.
    now = step >= to - now ? to : now + step
  }
  return now
}

/** 72.4 becomes "1:12". */
export function formatClock(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds + 1e-6))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`
}

/** 72.4 becomes "1 min 12 s". */
export function formatLength(seconds: number) {
  const whole = Math.max(1, Math.round(seconds))
  const minutes = Math.floor(whole / 60)
  return [minutes > 0 && `${minutes} min`, (whole % 60 > 0 || minutes === 0) && `${whole % 60} s`].filter(Boolean).join(" ")
}
