/** Where an answer is. "cut-off" ended too early, for example at a length limit. "failed" ended with an error. */
export type AnswerStatus = "waiting" | "streaming" | "done" | "stopped" | "cut-off" | "failed"

export type AnswerRating = "good" | "bad"

export type ConversationMessage = {
  id: string
  /**
   * The message this one follows, or null for the first one. Messages with the same parent are versions of each other.
   * Left out: it follows the message before it in the list.
   */
  parentId?: string | null
  from: "person" | "ai"
  /** Everything received so far. */
  text: string
  /** Only for answers. Left out: done. */
  status?: AnswerStatus
  /** Why an answer was cut off or failed, in words for the person, such as "It reached the length limit." */
  reason?: string
  rating?: AnswerRating | null
  /** Shown next to the message, such as "10:42". */
  time?: string
}

/** Which version is on screen, by parent. A choice ends when a newer version arrives, so nobody misses it. */
export type ShownVersions = Record<string, { id: string; newest: string }>

export type ThreadEntry<M extends ConversationMessage = ConversationMessage> = {
  message: M
  parentId: string | null
  /** All versions of this message, oldest first. Has one id if it was never changed. */
  versions: string[]
}

const keyOf = (parentId: string | null) => parentId ?? ""

/** Finds each parent. One that is unknown or comes later in the list would hide the message, so the one before it counts. */
function readParents(messages: ConversationMessage[]) {
  const parents = new Map<string, string | null>()
  let before: string | null = null
  for (const { id, parentId } of messages) {
    parents.set(id, parentId === null || (parentId !== undefined && parents.has(parentId)) ? parentId : before)
    before = id
  }
  return parents
}

/**
 * The messages on screen, from first to last: one version of each.
 * Send exactly these to the model, so it never sees a version the person replaced.
 */
export function readThread<M extends ConversationMessage>(messages: M[], shown: ShownVersions = {}): ThreadEntry<M>[] {
  const parents = readParents(messages)
  const children = new Map<string, M[]>()
  for (const message of messages) {
    const key = keyOf(parents.get(message.id)!)
    const list = children.get(key)
    if (list) list.push(message)
    else children.set(key, [message])
  }

  const thread: ThreadEntry<M>[] = []
  let parentId: string | null = null
  for (;;) {
    const versions: M[] | undefined = children.get(keyOf(parentId))
    if (!versions) return thread
    const newest = versions[versions.length - 1]!
    const choice = shown[keyOf(parentId)]
    const message: M = (choice?.newest === newest.id && versions.find((version) => version.id === choice.id)) || newest
    thread.push({ message, parentId, versions: versions.map((version) => version.id) })
    parentId = message.id
  }
}

/** The message that `id` follows. Give a new version the same one. */
export function parentOf(messages: ConversationMessage[], id: string): string | null {
  return readParents(messages).get(id) ?? null
}

/** Puts one version on screen, with everything that was said after it. */
export function showVersion(messages: ConversationMessage[], shown: ShownVersions, id: string): ShownVersions {
  const parents = readParents(messages)
  if (!parents.has(id)) return shown
  const parentId = parents.get(id)!
  const newest = messages.filter((message) => parents.get(message.id) === parentId).at(-1)!
  return { ...shown, [keyOf(parentId)]: { id, newest: newest.id } }
}

/** True while an answer is still on its way. */
export function isAnswering(message: ConversationMessage | undefined) {
  return message?.from === "ai" && (message.status === "waiting" || message.status === "streaming")
}
