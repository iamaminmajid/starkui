import {
  hasQuote,
  readClaims,
  type CheckedText,
  type Claim,
  type ClaimSource,
  type ReadClaim,
} from "@/registry/default/lib/claims"

export type MapSource = ClaimSource & {
  /** Short extra, such as a date or "Section 3". */
  meta?: string
  /**
   * What this source took its facts from: the id of another source, or a name such as "Press release, 3 November".
   * Sources that go back to the same thing count once.
   */
  basedOn?: string
}

/** One or more sources that go back to the same thing. The map draws one line to it, however many copies there are. */
export type Origin = {
  key: string
  title: string
  sources: MapSource[]
  /** False when none of its sources could be checked. */
  checked: boolean
  /** Ids of the claims it backs up. */
  backs: string[]
  /** Ids of the claims that rest on nothing else. */
  alone: string[]
}

export type EvidenceProblem = "unsure" | "unchecked-source" | "no-quote" | "wrong-quote"

export type EvidencePassage = {
  source: MapSource
  quote?: string
  /** Why this passage does not count. */
  problem?: EvidenceProblem
  /** True when the quote was found in the full text of the source. */
  lookedUp: boolean
}

/** "holds" backs the claim up, "against" says something else, "broken" does not count. */
export type EvidenceLink = { origin: string; kind: "holds" | "against" | "broken"; passages: EvidencePassage[] }

/** What a claim stands on. "shared" means two or more independent sources. */
export type Footing = "none" | "against" | "single" | "shared" | "settled"

export type MapClaim = { claim: ReadClaim; footing: Footing; links: EvidenceLink[] }

export type EvidenceReading = {
  /** In the order of the text, including the parts the checker skipped. */
  claims: MapClaim[]
  /** In the order that keeps the lines short. */
  origins: Origin[]
  /** Claims whose words are not in the text. */
  missing: Claim[]
  /** Sources whose quotes count although nobody looked them up, because the full text was not given. */
  notLookedUp: MapSource[]
}

export type ReadEvidenceOptions = {
  sources: MapSource[]
  /** Full text of each source by id. With it, every quote is looked up instead of trusted. */
  sourceTexts?: Record<string, string>
}

/** Follows `basedOn` to where the facts first came from. */
export function findOrigin(source: MapSource, sources: MapSource[]): { key: string; title: string } {
  const path = [source]
  for (;;) {
    const last = path.at(-1)!
    const from = last.basedOn?.trim()
    if (!from) return { key: last.id, title: last.title }
    const next = sources.find((item) => item.id === from)
    if (!next) return { key: `origin:${from.toLowerCase()}`, title: from }
    const seen = path.indexOf(next)
    if (seen !== -1) {
      // Sources that point at each other are one origin, whichever of them you start from.
      const first = path.slice(seen).sort((a, b) => (a.id < b.id ? -1 : 1))[0]!
      return { key: first.id, title: first.title }
    }
    path.push(next)
  }
}

function readPassage(claim: Claim, source: MapSource, quote: string | undefined, texts: ReadEvidenceOptions["sourceTexts"]): EvidencePassage {
  const text = texts && Object.hasOwn(texts, source.id) ? texts[source.id] : undefined
  const problem = (): EvidenceProblem | undefined => {
    if (source.checked === false) return "unchecked-source"
    if (claim.verdict !== "supported" && claim.verdict !== "contradicted") return "unsure"
    if (text === undefined) return undefined
    if (!quote?.trim()) return "no-quote"
    return hasQuote(text, quote) ? undefined : "wrong-quote"
  }
  const found = problem()
  return { source, quote, problem: found, lookedUp: text !== undefined && !found }
}

const mean = (numbers: number[]) => numbers.reduce((sum, value) => sum + value, 0) / numbers.length

/** Works out what every claim in a text stands on. Uses the same claims and the same rules as `readClaims`. */
export function readEvidence(checked: CheckedText, { sources, sourceTexts }: ReadEvidenceOptions): EvidenceReading {
  const reading = readClaims(checked, { sources, sourceTexts })
  const originOf = new Map(sources.map((source) => [source.id, findOrigin(source, sources)]))
  const byId = new Map(sources.map((source) => [source.id, source]))

  const claims = reading.claims.map((claim): MapClaim => {
    // After a correction the text says what the source says.
    const good = claim.verdict === "contradicted" && claim.settled?.how !== "corrected" ? "against" : "holds"
    const passages = (claim.evidence ?? []).flatMap(({ sourceId, quote }) => {
      const source = byId.get(sourceId)
      return source ? [readPassage(claim, source, quote, sourceTexts)] : []
    })
    const links = new Map<string, EvidenceLink>()
    for (const passage of passages) {
      const origin = originOf.get(passage.source.id)!.key
      const link = links.get(origin)
      // One passage that counts is enough for the line. The others stay visible in the details.
      const kind = passage.problem ? (link?.kind ?? "broken") : good
      links.set(origin, { origin, kind, passages: [...(link?.passages ?? []), passage] })
    }
    const all = [...links.values()]
    const holds = all.filter((link) => link.kind === "holds").length
    const footing: Footing = claim.settled
      ? "settled"
      : all.some((link) => link.kind === "against")
        ? "against"
        : holds === 0
          ? "none"
          : holds === 1
            ? "single"
            : "shared"
    return { claim, footing, links: all }
  })

  const origins = new Map<string, Origin>()
  for (const source of sources) {
    const { key, title } = originOf.get(source.id)!
    const origin = origins.get(key) ?? { key, title, sources: [], checked: false, backs: [], alone: [] }
    // The original comes first, then what copied it.
    if (source.id === key) origin.sources.unshift(source)
    else origin.sources.push(source)
    origin.checked ||= source.checked !== false
    origins.set(key, origin)
  }

  const places = new Map<string, number[]>()
  claims.forEach(({ claim, footing, links }, index) => {
    for (const { origin, kind } of links) {
      if (kind !== "holds") continue
      origins.get(origin)!.backs.push(claim.id)
      if (footing === "single") origins.get(origin)!.alone.push(claim.id)
    }
    // The sources named in the text count too, so little moves while verdicts are still coming in.
    const named = claim.cited.flatMap((id) => originOf.get(id)?.key ?? [])
    for (const key of new Set([...links.map((link) => link.origin), ...named])) {
      places.set(key, [...(places.get(key) ?? []), index])
    }
  })
  const place = (origin: Origin) => {
    const found = places.get(origin.key)
    return found ? mean(found) : claims.length
  }

  const counted = claims.flatMap(({ links }) => links.flatMap((link) => link.passages)).filter((passage) => !passage.problem && !passage.lookedUp)
  return {
    claims,
    origins: [...origins.values()].sort((a, b) => place(a) - place(b)),
    missing: reading.missing,
    notLookedUp: [...new Set(counted.map((passage) => passage.source))],
  }
}

/** Ids of the claims that would have nothing left if these origins turned out to be wrong. */
export function fallsWithout({ claims }: Pick<EvidenceReading, "claims">, without: readonly string[]) {
  return claims
    .filter(({ footing, links }) => {
      if (footing !== "single" && footing !== "shared") return false
      return links.every((link) => link.kind !== "holds" || without.includes(link.origin))
    })
    .map(({ claim }) => claim.id)
}
