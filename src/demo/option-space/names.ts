import { type Direction, type Idea, type Judgment } from "@/registry/default/lib/option-space/option-space-lib"
import type { Judge, Make } from "@/registry/default/lib/option-space/use-option-space"

// Every name has five hand-written scores from 0 to 9: bold, invented, warm, serious, modern.
// Length and sound are really measured from the letters.
const first = `
Nightline 10263 The night, and a line on the map
Night Rail 00272 Says exactly what it is
Sleeper Line 10362 The usual word for these trains
Dream Rail 21534 Sleeping, on rails
Overnight 11173 You arrive the next day
Moon Express 21432 Travels while the moon is out
Starline 22343 Stars and a route
Night Express 10261 A fast train, at night
Slumber Rail 21641 An old word for sleep
Dreamtrack 32535 A track made of dreams
Moonlight Rail 11541 Rails that shine at night
Evening Star 11641 The first light you see at night
Silver Moon 21441 A calm full moon
Rest and Rail 11543 Two things you get
Sleepwell 21735 What you wish somebody
Good Night Rail 11734 What you say before bed
Twilight Line 22452 The hour it leaves
Stardust 33533 What is left of a star
Nightway 11254 The way through the night
Restline 11354 A line to rest on
Sunrise Rail 11743 The hour it arrives
Dreamway 22635 A way through a dream
Quiet Rail 10465 What people hope for
City Sleeper 10354 From city to city, asleep
Blue Hour 22453 The light just before night
Night Coach 00361 The carriage you sleep in
Moonrise 22543 The moon as you leave
Star Sleeper 21433 Stars and a bed
Pillow Rail 31724 The part you remember
Soft Landing 32745 How the night should end
Nocturne 23461 A piece of music for the night
Lull 44745 The quiet between two sounds
Berth 41251 The bed on a train
Drift 43546 How you fall asleep
Hush 53656 What you say to a loud room
Somna 37466 Built on the Latin word for sleep
Luma 27557 Built on the Latin word for light
Velora 28457 Sounds like speed, means nothing
Owl 62635 Awake while you sleep
Ember 53836 What still glows late at night`

const spare = `
Kip 64726 A British word for a short sleep
Snooze Cruise 72905 A holiday in one line
Zzz 98808 The sound on the side of the train
Wolf Hour 85161 The hour between night and dawn
No Hotel 91247 The night you don’t pay for
Tomorrow 63656 Where the train is going
Elsewhere 65546 Where you wake up
Blackout 92155 Curtains closed, lights off
Pyjama Party 81905 Dress code included
Horizontal 86267 How you travel here
Nachtkind 68442 German for a child of the night
Dozy 54917 Half asleep already
Ondra 39557 Invented, with a wave in it
Tuk 79827 The sound of wheels on a joint
Sova 47646 An owl in several Slavic languages
Umbra 66171 The darkest part of a shadow
Noctis Grand 45380 Latin, with brass handles
The Long Blink 87635 Close your eyes in one city, open them in another
Bed on Wheels 80806 Nothing left to explain
Hinterland 65361 The country you pass in the dark
Moth 75435 Goes to the light at night
Kilometre Zero 74163 Where every line starts
Compagnie de Minuit 57580 French, with a dining car
Loom 65456 Something large in the dark
Undertow 86254 It takes you with it
Quill 56541 A feather and an old pen
Nod 74736 Agreeing, or falling asleep
Orrery 59460 A clockwork model of the planets
Vesper 46571 The evening bell
Halcyon 48641 A bird that calmed the sea
Zug Zug 97716 German for train, twice
Mumble 65816 What sleepers do
Ultramarine 66355 The deepest blue
Ravn 78158 Raven, in Danish
Kaleido 58628 Never the same view twice
Lanternjaw 89422 A face for the front of the train
Big Spoon 93917 The one on the outside
Slow Thunder 86452 How it sounds from a village
Tessel 39367 A small piece of a pattern
Aurelle 38651 Gold, more or less
Oola 69917 A yawn, written down
Brisk 72247 The opposite of a lounge
Midnight Milk 83814 What you drink at that hour
Grand Sleeper 21571 As it was a hundred years ago
Station to Station 32352 One bed, two cities
Old Faithful 31740 It always comes
Hearthline 34831 A fire, and a route
Nightcap 41822 One last drink
Bunkmate 51824 Whoever has the top bed
Rail Hotel 20364 A hotel that moves
Hibernate 63446 Sleep until it is over
Sandman 52632 He brings the sleep
Tin Whistle 53731 How trains used to leave
Overland 32252 Not by plane
The Night Office 53361 Who runs the dark`

type Name = { text: string; note: string; scores: number[] }
const read = (list: string): Name[] =>
  list
    .trim()
    .split("\n")
    .map((line) => {
      const [, text, digits, note] = line.match(/^(.+?) (\d{5}) (.+)$/)!
      return { text: text!, note: note!, scores: [...digits!].map((digit) => (Number(digit) + 0.5) / 10) }
    })
const firstNames = read(first)
const spareNames = read(spare)
const known = new Map([...firstNames, ...spareNames].map((name) => [name.text.toLowerCase(), name]))

const clamp = (value: number, low = 0.03, high = 0.97) => Math.min(high, Math.max(low, value))
const letters = (text: string) => text.toLowerCase().replace(/[^\p{L}]/gu, "")
const hardLetters = /[kptbdgqxz]/g
const softLetters = /[lmnrwjhfvsaeiouy]/g

/** The same text always gives the same number from 0 to 1. */
export function chance(text: string) {
  let hash = 2166136261
  for (const letter of text) hash = Math.imul(hash ^ letter.codePointAt(0)!, 16777619)
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507)
  return ((hash ^ (hash >>> 13)) >>> 0) / 4294967296
}

type Trait = { low: string[]; high: string[]; read: (text: string) => { at: number; give: number; why: string } | null }
const written = (index: number, whys: [string, string, string]): Trait["read"] => (text) => {
  const name = known.get(text.toLowerCase())
  if (!name) return null
  const at = name.scores[index]!
  return { at, give: 0.05 + chance(text + index) * 0.13, why: whys[at < 0.35 ? 0 : at < 0.65 ? 1 : 2] }
}
const traits: Trait[] = [
  { low: ["safe", "expected", "careful", "quiet", "calm", "ordinary", "normal"], high: ["bold", "daring", "surprising", "loud", "strange", "weird", "wild"], read: written(0, ["Many travel companies have a name like this.", "Familiar, with a small twist.", "Nobody expects this from a railway."]) },
  { low: ["plain", "literal", "clear", "real", "simple"], high: ["invented", "abstract", "poetic", "mysterious", "vague"], read: written(1, ["You know what they sell.", "It hints at the night without saying train.", "The name alone tells you nothing."]) },
  { low: ["cold", "cool", "distant"], high: ["warm", "cosy", "cozy", "friendly", "kind"], read: written(2, ["Metal, dark or distance.", "Neither close nor cold.", "It makes you think of a bed or a voice."]) },
  { low: ["playful", "funny", "fun", "silly", "casual"], high: ["serious", "formal", "grand", "elegant"], read: written(3, ["It wants you to smile.", "It would work on a ticket and on a poster.", "You could carve it above a station door."]) },
  { low: ["old", "classic", "traditional", "past"], high: ["modern", "new", "young", "future"], read: written(4, ["It could be from 1925.", "Hard to date.", "It sounds like an app."]) },
  {
    low: ["short", "small", "brief"],
    high: ["long", "big"],
    read: (text) => {
      const count = letters(text).length
      return count === 0 ? null : { at: clamp((count - 2) / 14), give: 0, why: `${count} letters.` }
    },
  },
  {
    low: ["soft", "round", "gentle", "smooth"],
    high: ["hard", "sharp", "rough", "crisp"],
    read: (text) => {
      const hard = letters(text).match(hardLetters)?.length ?? 0
      const soft = letters(text).match(softLetters)?.length ?? 0
      return hard + soft === 0 ? null : { at: clamp((hard / (hard + soft)) * 1.9), give: 0.08, why: hard === 0 ? "No hard letters." : `${hard} hard ${hard === 1 ? "letter" : "letters"} out of ${hard + soft}.` }
    },
  },
]

export const nameDirections: Direction[] = [
  { from: "plain", to: "invented" },
  { from: "short", to: "long" },
  { from: "soft", to: "hard" },
  { from: "cold", to: "warm" },
  { from: "playful", to: "serious" },
  { from: "old", to: "modern" },
]

/** Finds the trait someone means. The words at both ends have to belong to the same one. */
export function readDirection({ from, to }: Direction) {
  const [a, b] = [from.trim().toLowerCase(), to.trim().toLowerCase()]
  for (const trait of traits) {
    if (trait.low.includes(a) && trait.high.includes(b)) return { trait, turned: false }
    if (trait.high.includes(a) && trait.low.includes(b)) return { trait, turned: true }
  }
  return null
}

function judgeName(text: string, direction: Direction): Judgment | null {
  const found = readDirection(direction)
  const result = found?.trait.read(text)
  if (!result) return null
  const at = clamp(result.at + (result.give === 0 ? 0 : (chance(text + found!.trait.low[0]) - 0.5) * 0.09))
  return { ...result, at: found!.turned ? 1 - at : at }
}

const place = (idea: Idea, directions: Direction[]): Idea => ({ ...idea, places: directions.map((direction) => ({ ...direction, ai: judgeName(idea.text, direction) })) })
export const startDirections = { across: { from: "safe", to: "bold" }, up: nameDirections[0]! }
export const startNames: Idea[] = firstNames.map(({ text, note }, index) => place({ id: `n${index}`, text, note, by: "ai" }, [startDirections.across, startDirections.up]))

export const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener("abort", () => (clearTimeout(timer), resolve()), { once: true })
  })

/** Moves a judgment by what people corrected, most of all by corrections nearby. */
export function learn(at: number, corrections: { was: number; at: number }[]) {
  let [sum, weight] = [0, 0.35]
  for (const correction of corrections) {
    const close = Math.exp(-((correction.was - at) ** 2) / 0.05)
    sum += (correction.at - correction.was) * close
    weight += close
  }
  return clamp(at + sum / weight)
}

export const judgeNames: Judge = async function* ({ direction, ideas, examples, signal }) {
  await wait(ideas.length === 1 ? 700 : 500, signal)
  const corrections = examples.flatMap(({ idea, at }) => {
    const was = judgeName(idea.text, direction)
    return was ? [{ was: was.at, at }] : []
  })
  for (const idea of [...ideas].sort((a, b) => chance(a.text) - chance(b.text))) {
    if (signal.aborted) return
    const judgment = judgeName(idea.text, direction)
    yield judgment ? { id: idea.id, ...judgment, at: learn(judgment.at, corrections) } : { id: idea.id, at: null }
    await wait(55, signal)
  }
}

export const makeName: Make = async function* ({ spot, directions, ideas, signal }) {
  const used = new Set(ideas.map((idea) => idea.text.toLowerCase()))
  const off = ({ text }: Name) => {
    const [across, up] = [judgeName(text, directions.across), judgeName(text, directions.up)]
    return Math.hypot(across ? across.at - spot.across : 0.5, up ? up.at - spot.up : 0.5)
  }
  const best = spareNames.filter(({ text }) => !used.has(text.toLowerCase())).sort((a, b) => off(a) - off(b))[0]
  await wait(700, signal)
  if (!best) return
  for (let end = 1; end <= best.text.length; end++) {
    if (signal.aborted) return
    yield { text: best.text.slice(0, end) }
    await wait(45, signal)
  }
  yield { text: best.text, note: best.note }
}

export const spareCount = spareNames.length
