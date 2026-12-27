/** Pictures drawn in code. They stand in for what an image model would make, so the demo needs no model and no files. */

export type Lake = {
  kind: "lake"
  time: "dawn" | "noon" | "night"
  /** Shapes of the mountains. */
  seed: number
  /** Shapes of the clouds. */
  sky: number
  boat?: { x: number; color: string }
  cabin?: boolean
  mist?: boolean
}
export type Poster = { kind: "poster"; ink: string; paper: string; accent: string; seed: number; date: string }
export type Jug = { kind: "jug"; glaze: string; wall: string; pears: number; seed: number }
export type Scene = Lake | Poster | Jug

export const sizes = { lake: { width: 1200, height: 800 }, poster: { width: 800, height: 1120 }, jug: { width: 1000, height: 1000 } }

/** The same seed always draws the same picture. */
function dice(seed: number) {
  let state = seed * 7919 + 17
  return () => {
    state = (state * 16807) % 2147483647
    return state / 2147483647
  }
}

const n = (value: number) => Math.round(value * 10) / 10

const lakes = {
  dawn: {
    sky: ["#7f93a8", "#d9b9a4", "#f3d9b8"],
    light: "#fff1d2",
    ridges: ["#a9a3a8", "#75818c", "#43545c"],
    trees: "#22343a",
    water: ["#e6cdb4", "#8d9aa3", "#3f545e"],
    cloud: "#fbe3cd",
  },
  noon: {
    sky: ["#4f86ad", "#95bfd6", "#d6e7ea"],
    light: "#fffdf2",
    ridges: ["#a3bac4", "#66868d", "#3d5d56"],
    trees: "#1f3f35",
    water: ["#bcd8de", "#5e94a6", "#28576a"],
    cloud: "#ffffff",
  },
  night: {
    sky: ["#0a121f", "#17283c", "#334b5e"],
    light: "#eef2e6",
    ridges: ["#2c4153", "#1b2c3a", "#101d27"],
    trees: "#080f14",
    water: ["#3b5466", "#172a3a", "#080f17"],
    cloud: "#5c7284",
  },
}

/** A mountain ridge: big peaks with smaller and smaller ones on them. */
function ridge(random: () => number, base: number, height: number, peaks: number) {
  const waves = [1, 2.3, 5.1, 11.7, 24].map((frequency, index) => ({ frequency: frequency * peaks, size: height / 1.9 ** index, shift: random() * 9 }))
  const points: string[] = []
  for (let x = 0; x <= 1200; x += 8) {
    const y = waves.reduce((sum, { frequency, size, shift }) => sum + Math.abs(((x / 1200) * frequency + shift) % 2 - 1) * size, 0)
    points.push(`${x} ${n(base - y / 1.6)}`)
  }
  return `M0 ${base + 60}L${points.join("L")}L1200 ${base + 60}Z`
}

function pines(random: () => number, base: number, from: number, to: number, tall: number) {
  let path = ""
  for (let x = from; x < to; x += 7 + random() * 13) {
    const h = tall * (0.45 + random() * 0.75) * (0.7 + 0.3 * Math.sin(x / 90))
    const w = h * 0.19
    path += `M${n(x)} ${n(base - h)}l${n(w * 0.55)} ${n(h * 0.42)}h${n(-w * 0.22)}l${n(w * 0.67)} ${n(h * 0.58)}h${n(-w * 2)}l${n(w * 0.67)} ${n(-h * 0.58)}h${n(-w * 0.22)}Z`
  }
  return path
}

function lake({ time, seed, sky, boat, cabin, mist }: Lake) {
  const c = lakes[time]
  const random = dice(seed)
  const wind = dice(sky + 40)
  const shore = 470
  const sun = 260 + random() * 640
  const sunY = time === "night" ? 120 : time === "dawn" ? 300 : 90
  const clouds = Array.from({ length: 9 }, () => {
    const x = wind() * 1200
    const y = 40 + wind() * 210
    const w = 90 + wind() * 230
    return `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(w)}" ry="${n(7 + wind() * 15)}"/><ellipse cx="${n(x + w * 0.25)}" cy="${n(y - 11)}" rx="${n(w * 0.45)}" ry="${n(8 + wind() * 13)}"/>`
  }).join("")
  const stars = time === "night" ? Array.from({ length: 90 }, () => `<circle cx="${n(random() * 1200)}" cy="${n(random() * 330)}" r="${n(0.7 + random() * 1.3)}" opacity="${n(0.3 + random() * 0.7)}"/>`).join("") : ""
  const far = ridge(random, 420, 190, 2.1)
  const middle = ridge(random, 455, 120, 2.9)
  const near = ridge(random, 474, 52, 1.7)
  const house = cabin
    ? `<g transform="translate(905 418)"><path d="M0 22h86v36H0z" fill="${time === "night" ? "#1d1a17" : "#6d4f3b"}"/><path d="M-9 25 43-9l52 34z" fill="${time === "night" ? "#0c0d0e" : "#372e2b"}"/><path d="M62-4v-19h10v26z" fill="#2c2624"/><path d="M12 32h15v13H12zM56 32h15v13H56z" fill="#ffd98a"/><path d="M35 34h13v24H35z" fill="#2c211b"/></g>`
    : ""
  const land = `<path d="${far}" fill="url(#far)"/><path d="${middle}" fill="${c.ridges[1]}"/><path d="${near}" fill="${c.ridges[2]}"/><path d="${pines(random, shore + 6, -10, 420, 88)}${pines(random, shore + 6, 760, 1210, 74)}${pines(random, shore + 5, 420, 760, 34)}" fill="${c.trees}"/>${house}<path d="M0 ${shore}h1200v8H0z" fill="${c.trees}"/>`
  const ripples = Array.from({ length: 70 }, () => {
    const y = shore + 22 + random() ** 1.7 * 300
    const w = 14 + ((y - shore) / 330) * 130 * random()
    return `M${n(random() * 1200)} ${n(y)}h${n(w)}`
  }).join("")
  const glints = Array.from({ length: 34 }, () => {
    const y = shore + 12 + random() * 310
    const w = 12 + random() * (26 + (y - shore) * 0.16)
    return `M${n(sun - w / 2 + (random() - 0.5) * (y - shore) * 0.28)} ${n(y)}h${n(w)}`
  }).join("")
  const hull = "M-92-16Q-60 26 0 27t92-43Q60-3 0-3t-92-13Z"
  const rowing = boat
    ? `<g transform="translate(${boat.x} 640)"><g transform="scale(1 -.72) translate(0 -58)" opacity=".38"><path d="${hull}" fill="${boat.color}"/></g><ellipse cy="27" rx="86" ry="6" fill="#000" opacity=".22"/><path d="M-90-15Q0 8 90-15 58 2 0 3-58 2-90-15" fill="#2b211b"/><path d="M-46-9h13v9h-13zM28-9h13v9H28z" fill="#a98a68"/><path d="${hull}" fill="${boat.color}"/><path d="M-90-15Q-58-1 0-1t90-14" stroke="#fff" stroke-opacity=".5" stroke-width="3" fill="none"/><path d="M-82-4Q-50 22 0 23t82-27Q50 34 0 32-52 34-82-4" fill="#000" opacity=".2"/><path d="M-8-8 88 24l16 2-14-8L-4-13Z" fill="#c2a37e"/></g>`
    : ""
  const fog = mist
    ? `<g fill="${c.cloud}" filter="url(#fog)"><ellipse cx="240" cy="462" rx="400" ry="30" opacity=".75"/><ellipse cx="880" cy="476" rx="460" ry="26" opacity=".7"/><ellipse cx="620" cy="530" rx="380" ry="16" opacity=".4"/></g>`
    : ""
  return {
    defs: `<linearGradient id="sky" x2="0" y2="1">${c.sky.map((color, index) => `<stop offset="${[0, 0.62, 1][index]}" stop-color="${color}"/>`).join("")}</linearGradient><linearGradient id="far" x2="0" y2="1"><stop stop-color="${c.ridges[0]}"/><stop offset="1" stop-color="${c.sky[2]}"/></linearGradient><linearGradient id="water" x2="0" y2="1">${c.water.map((color, index) => `<stop offset="${index / 2}" stop-color="${color}" stop-opacity="${[0.35, 0.72, 0.96][index]}"/>`).join("")}</linearGradient><radialGradient id="glow"><stop stop-color="${c.light}" stop-opacity=".75"/><stop offset="1" stop-color="${c.light}" stop-opacity="0"/></radialGradient><filter id="soft" x="-20%" y="-80%" width="140%" height="260%"><feGaussianBlur stdDeviation="11"/></filter><filter id="fog" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="24 13"/></filter><filter id="wave"><feGaussianBlur stdDeviation="3 1.4"/></filter>`,
    body: `<rect width="1200" height="480" fill="url(#sky)"/><g fill="#fff">${stars}</g><circle cx="${n(sun)}" cy="${sunY}" r="${time === "night" ? 170 : 330}" fill="url(#glow)"/><circle cx="${n(sun)}" cy="${sunY}" r="${time === "night" ? 24 : 32}" fill="${c.light}"/><g fill="${c.cloud}" opacity=".62" filter="url(#soft)">${clouds}</g><g id="land">${land}</g><rect y="${shore + 6}" width="1200" height="330" fill="${c.sky[2]}"/><g clip-path="inset(${shore + 6}px 0 0 0)"><g transform="matrix(1 0 0 -.86 0 ${n((shore + 6) * 1.86)})" filter="url(#wave)">${land}</g></g><rect y="${shore + 6}" width="1200" height="330" fill="url(#water)"/><path d="${ripples}" stroke="${c.cloud}" stroke-width="1.6" opacity=".28" stroke-linecap="round"/><path d="${glints}" stroke="${c.light}" stroke-width="2.6" opacity=".6" stroke-linecap="round"/>${fog}${rowing}`,
  }
}

function poster({ ink, paper, accent, seed, date }: Poster) {
  const random = dice(seed)
  const waves = Array.from({ length: 9 }, (_, row) => {
    const y = 640 + row * 46
    const lift = 13 + random() * 13
    let path = `M-20 ${y}`
    for (let x = -20; x < 820; x += 84) path += `q21 ${n(-lift)} 42 0t42 0`
    return `<path d="${path}V1130H-20Z" fill="${row % 2 ? paper : ink}"/>`
  }).join("")
  const sun = 330 + random() * 150
  return {
    defs: "",
    body: `<rect width="800" height="1120" fill="${paper}"/><circle cx="${n(sun)}" cy="560" r="236" fill="${accent}"/>${waves}<g fill="${ink}" font-family="Onest Variable, Avenir Next, Helvetica Neue, Arial, sans-serif" font-weight="700"><text x="56" y="150" font-size="118" letter-spacing="-5">Lake day</text><text x="60" y="206" font-size="34" letter-spacing="-.5">${date}</text></g>`,
  }
}

function jug({ glaze, wall, pears, seed }: Jug) {
  const random = dice(seed)
  const lean = (random() - 0.5) * 26
  const pear = (x: number, y: number, size: number, turn: number, color: string) =>
    `<g transform="translate(${x} ${y}) rotate(${n(turn)}) scale(${size})"><path d="M0-96c22 0 27 22 31 47 5 28 33 36 33 72 0 40-29 61-64 61s-64-21-64-61c0-36 28-44 33-72 4-25 9-47 31-47Z" fill="${color}"/><path d="M-32 58C-60 28-38-6-24-24c12-17 9-38 17-55-14 6-18 22-21 41-5 28-36 36-36 72 0 40 29 50 64 50-10-4-22-12-32-26Z" fill="#000" opacity=".16"/><ellipse cx="24" cy="20" rx="11" ry="23" fill="#fff" opacity=".3" transform="rotate(-14 24 20)"/><path d="M0-94q2-22 14-32" stroke="#4a3626" stroke-width="7" stroke-linecap="round" fill="none"/></g>`
  const fruit = [pear(690, 700, 1.05, 8 + lean / 3, "#b9a945"), pear(812, 726, 0.9, 74 + lean, "#c58b3c"), pear(590, 752, 0.92, -12 - lean, "#98a04a")].slice(0, pears).join("")
  const body = "M300 330c-6 60-96 116-96 246 0 122 74 206 184 206s184-84 184-206c0-130-90-186-96-246l12-62H284Z"
  return {
    defs: `<linearGradient id="wall" x2="1" y2=".7"><stop stop-color="#fff" stop-opacity=".55"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-opacity=".2"/></linearGradient><linearGradient id="table" x2="0" y2="1"><stop stop-color="#b79d82"/><stop offset="1" stop-color="#836a53"/></linearGradient><linearGradient id="side" x2="1"><stop stop-color="#fff" stop-opacity=".34"/><stop offset=".35" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-opacity=".48"/></linearGradient><filter id="shade" x="-30%" y="-100%" width="160%" height="300%"><feGaussianBlur stdDeviation="16 8"/></filter>`,
    body: `<rect width="1000" height="1000" fill="${wall}"/><rect width="1000" height="1000" fill="url(#wall)"/><rect y="650" width="1000" height="350" fill="url(#table)"/><path d="M0 650h1000v5H0z" fill="#000" opacity=".12"/><g fill="#1d120a" opacity=".42" filter="url(#shade)"><ellipse cx="500" cy="782" rx="250" ry="28"/><ellipse cx="760" cy="792" rx="190" ry="20"/></g><path d="M470 356c96-34 172 20 158 116-9 64-54 104-100 122l-14-42c30-14 58-42 64-82 8-52-30-88-88-70Z" fill="${glaze}"/><path d="M470 356c96-34 172 20 158 116-9 64-54 104-100 122l-6-18c42-20 82-54 88-106 10-80-52-118-134-94Z" fill="#000" opacity=".22"/><path d="${body}" fill="${glaze}"/><path d="${body}" fill="url(#side)"/><path d="M204 576c0-34 6-62 16-86 60 26 276 26 336 0 10 24 16 52 16 86-70 34-298 34-368 0Z" fill="#fff" opacity=".2"/><ellipse cx="388" cy="268" rx="104" ry="20" fill="#1b1512"/><ellipse cx="388" cy="268" rx="104" ry="20" fill="none" stroke="${glaze}" stroke-width="12"/><path d="M268 470c-26 44-34 104-20 160" stroke="#fff" stroke-opacity=".5" stroke-width="15" stroke-linecap="round" fill="none"/>${fruit}`,
  }
}

const drawn = new Map<string, string>()

/** Address of the picture. `blur` stands for a version that is not finished: the higher, the earlier. */
export function draw(scene: Scene, blur = 0): string {
  const key = JSON.stringify([scene, blur])
  const known = drawn.get(key)
  if (known) return known
  const { width, height } = sizes[scene.kind]
  const { defs, body } = scene.kind === "lake" ? lake(scene) : scene.kind === "poster" ? poster(scene) : jug(scene)
  const grain =
    scene.kind === "poster"
      ? ""
      : `<filter id="grain"><feTurbulence baseFrequency=".8" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 .9 -.28"/></filter>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs>${defs}${grain}<filter id="early" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${blur}"/></filter></defs>${blur ? `<rect width="100%" height="100%" fill="#8b8f92"/><g filter="url(#early)">${body}</g>` : `${body}${grain && `<rect width="100%" height="100%" filter="url(#grain)" opacity=".16" style="mix-blend-mode:overlay"/>`}`}</svg>`
  const src = `data:image/svg+xml,${encodeURIComponent(svg)}`
  drawn.set(key, src)
  return src
}
