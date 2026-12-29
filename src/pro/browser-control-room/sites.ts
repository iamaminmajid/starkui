// Made-up websites. Each one is a real page with its own small logic, in its own frame.
// The agents and you use them the same way: through what is on the page.

export type Site = { address: string; mount: (doc: Document) => void }

const base = `
*{box-sizing:border-box;margin:0}
html,body{height:100%;overflow:hidden}
body{font:16px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--ink);background:var(--page)}
button,input,select{font:inherit;color:inherit}
button{cursor:pointer;border:0;border-radius:var(--round,6px);background:var(--brand);color:var(--on,#fff);padding:10px 18px;font-weight:600}
button:disabled{opacity:.45;cursor:default}
input,select{height:46px;width:100%;border:1.5px solid var(--line);border-radius:var(--round,6px);background:var(--field,#fff);padding:0 14px}
input:focus,button:focus-visible{outline:3px solid var(--brand);outline-offset:2px}
label{display:block;font-size:14px;font-weight:600}label input,label select{margin-top:6px;font-weight:400;font-size:16px}
header{display:flex;align-items:center;gap:28px;height:76px;padding:0 48px}
header b{font-size:22px;letter-spacing:-.02em;margin-right:auto}
main{padding:36px 48px}h1{font-size:34px;line-height:1.15;letter-spacing:-.025em}
table{width:100%;border-collapse:collapse}td,th{padding:11px 14px;text-align:left;border-bottom:1px solid var(--line)}th{font-size:13px;opacity:.65}
.quiet{opacity:.65}.right{text-align:right}`

type Look = { page: string; ink: string; brand: string; line: string; on?: string; field?: string; round?: string; more?: string }

function put(doc: Document, look: Look, title: string, body: string) {
  const { page, ink, brand, line, on = "#fff", field = "#fff", round = "6px", more = "" } = look
  doc.head.innerHTML = `<title>${title}</title><style>:root{--page:${page};--ink:${ink};--brand:${brand};--line:${line};--on:${on};--field:${field};--round:${round}}${base}${more}</style>`
  doc.body.innerHTML = body
}
const on = (doc: Document, selector: string, react: (element: HTMLElement) => void) =>
  doc.addEventListener("click", (event) => {
    const found = (event.target as Element).closest?.<HTMLElement>(selector)
    if (found && !(found as HTMLButtonElement).disabled) react(found)
  })
const need = <T extends Element = HTMLElement>(doc: Document, selector: string) => doc.querySelector<T>(selector)!

export const codeFor = (doc: Document) => doc.body.dataset.code ?? ""

const permitLook: Look = {
  page: "#f3f6f4", ink: "#12261c", brand: "#0b5d3b", line: "#cbd8d0",
  more: `header{background:#0b5d3b;color:#fff}.sign{width:460px;margin:46px auto;background:#fff;padding:40px;border-top:6px solid #f2b632}.sign h1{font-size:28px;margin-bottom:8px}#code{height:64px;font-size:30px;letter-spacing:.35em;margin:6px 0 18px}.sign button{width:100%}#wrong{color:#a3210f;min-height:24px;margin-top:12px}table{background:#fff}td{height:58px}td button{padding:7px 16px}`,
}
const plates = ["KH 40 218", "PV 77 031", "BL 12 904", "RD 55 670", "SN 31 448", "TT 90 112", "EK 64 307", "ZA 28 859"]

/** Signs in with a code from a phone, and then has a list to work through. */
export const permits: Site = {
  address: "permits.haldencity.example",
  mount(doc) {
    const fresh = () => (doc.body.dataset.code = String(Math.floor(100000 + Math.random() * 900000)))
    const signIn = () => {
      put(doc, permitLook, "Sign in", `<header><b>City of Halden</b><span>Resident permits</span></header><form class="sign"><h1>Enter your code</h1><p class="quiet" style="margin-bottom:22px">We sent it to the phone ending in 07.</p><label for="code">6-digit code</label><input id="code" inputmode="numeric" autocomplete="off" maxlength="7"><button id="go">Continue</button><p id="wrong"></p></form>`)
      fresh()
    }
    signIn()
    doc.addEventListener("submit", (event) => {
      event.preventDefault()
      const typed = need<HTMLInputElement>(doc, "#code").value.replace(/\D/g, "")
      if (typed !== codeFor(doc)) return void (need(doc, "#wrong").textContent = "That code is not right.")
      put(doc, permitLook, "Permits", `<header><b>City of Halden</b><span>Resident permits</span><span>Signed in</span></header><main><h1>Permits that run out in January</h1><table style="margin-top:24px"><tr><th>Number plate</th><th>Zone</th><th>Status</th><th></th></tr>${plates
        .map((plate, index) => `<tr><td><b>${plate}</b></td><td>Zone ${1 + (index % 4)}</td><td class="status">Runs out 31 Jan</td><td class="right"><button data-row aria-label="Renew ${plate}">Renew</button></td></tr>`)
        .join("")}</table></main>`)
    })
    on(doc, "[data-row]", (button) => {
      const row = button.closest("tr")!
      row.querySelector(".status")!.textContent = "Renewed until 31 Jan 2028"
      button.remove()
    })
  },
}

/** A form that only accepts a signature drawn by hand. */
export const claim: Site = {
  address: "claims.ostrahome.example/new",
  mount(doc) {
    put(
      doc,
      { page: "#fbf7ef", ink: "#2b2118", brand: "#b5371f", line: "#ddcfb9", round: "2px", more: `header{border-bottom:1px solid #ddcfb9}header b{font-family:Georgia,serif;font-size:28px}h1{font-family:Georgia,serif;font-weight:400;font-size:40px}form{display:grid;grid-template-columns:1fr 1fr;gap:20px 28px;margin-top:26px}#sign{display:block;width:100%;height:170px;background:#fff;border:1.5px dashed #b09a79;touch-action:none;cursor:crosshair}.wide{grid-column:1/3}#say{color:#b5371f}` },
      "New claim",
      `<header><b>Ostra Home</b><span>Claims</span><span>Help</span></header><main><h1>Water damage claim</h1><form><label>Policy number<input id="policy"></label><label>Date of damage<input id="date"></label><label>Room<input id="room"></label><label>Estimated cost<input id="cost"></label><div class="wide"><label id="signlabel">Signature of the policy holder</label><svg id="sign" role="img" aria-label="Signature" viewBox="0 0 1184 170" style="margin-top:6px"><path fill="none" stroke="#1b2a6b" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" d=""/></svg></div><p id="say"></p><div class="right"><button id="send">Send claim</button></div></form></main>`
    )
    const pad = need<SVGSVGElement>(doc, "#sign")
    const ink = pad.querySelector("path")!
    let drawing = false
    const point = (event: PointerEvent) => {
      const { left, top, width } = pad.getBoundingClientRect()
      const size = 1184 / (width || 1184)
      return `${Math.round((event.clientX - left) * size)} ${Math.round((event.clientY - top) * size)}`
    }
    pad.addEventListener("pointerdown", (event) => {
      drawing = true
      pad.setPointerCapture?.(event.pointerId)
      ink.setAttribute("d", `${ink.getAttribute("d")}M${point(event)}`)
    })
    pad.addEventListener("pointermove", (event) => drawing && ink.setAttribute("d", `${ink.getAttribute("d")}L${point(event)}`))
    for (const end of ["pointerup", "pointercancel"]) pad.addEventListener(end, () => (drawing = false))
    doc.addEventListener("submit", (event) => {
      event.preventDefault()
      const empty = [...doc.querySelectorAll("input")].some((input) => !input.value)
      if (empty || !isSigned(doc)) return void (need(doc, "#say").textContent = empty ? "Fill in every field." : "Please sign first.")
      need(doc, "main").innerHTML = `<h1 style="margin-top:120px">We have your claim</h1><p style="font-size:20px;margin-top:14px">Your number is <b id="number">OH-55-2071</b>. We answer within five working days.</p>`
    })
  },
}
export const isSigned = (doc: Document) => (doc.querySelector("#sign path")?.getAttribute("d") ?? "").split("L").length > 8

/** Pickup times for a truck. The free ones all have a catch. */
export const slots: Site = {
  address: "dock.norrlandfreight.example/pickup",
  mount(doc) {
    const days = ["Mon 4", "Tue 5", "Wed 6", "Thu 7", "Fri 8"]
    const hours = ["06:30", "08:00", "10:00", "12:00", "14:00", "16:00"]
    const free: Record<string, string> = { "3-0": "+ €45", "4-4": "Free" }
    put(
      doc,
      { page: "#e9eef5", ink: "#0e1f38", brand: "#1450c8", line: "#c3cfdf", round: "4px", more: `header{background:#fff}header b{font-style:italic;font-weight:900;font-size:26px;color:#1450c8}.grid{display:grid;grid-template-columns:90px repeat(5,1fr);gap:8px;margin:22px 0}.grid>*{height:64px;display:grid;place-items:center;border-radius:4px}.full{background:#d7dfea;color:#7d8ba0}.slot{background:#fff;color:#0e1f38;border:2px solid #1450c8}.slot[aria-pressed=true]{background:#1450c8;color:#fff}.bar{display:flex;align-items:center;justify-content:space-between}` },
      "Pickup",
      `<header><b>Norrland Freight</b><span>Order 88-1204</span><span>3 pallets</span></header><main><h1>Choose a pickup time</h1><div class="grid"><span></span>${days.map((day) => `<b>${day}</b>`).join("")}${hours
        .map((hour, y) => `<span>${hour}</span>${days.map((day, x) => (free[`${x}-${y}`] ? `<button class="slot" aria-pressed="false" data-slot-time="${day} Jan, ${hour}" aria-label="${day} January, ${hour}">${free[`${x}-${y}`]}</button>` : `<span class="full">Full</span>`)).join("")}`)
        .join("")}</div><div class="bar"><span id="picked">No time chosen</span><button id="book" disabled>Book pickup</button></div></main>`
    )
    on(doc, ".slot", (slot) => {
      doc.querySelectorAll(".slot").forEach((other) => other.setAttribute("aria-pressed", String(other === slot)))
      need(doc, "#picked").textContent = slot.dataset.slotTime!
      need<HTMLButtonElement>(doc, "#book").disabled = false
    })
    on(doc, "#book", () => {
      const time = need(doc, "#picked").textContent
      need(doc, "main").innerHTML = `<h1 style="margin-top:110px">Pickup booked</h1><p style="font-size:22px;margin-top:12px"><b id="booked">${time}</b>, dock 4. Reference NF-30418.</p>`
    })
  },
}

type ListLook = { address: string; name: string; heading: string; action: string; after: string; rows: string[][]; look: Look }

/** A long list with one button per row. When all rows are done, it turns the page. */
const list = ({ address, name, heading, action, after, rows, look }: ListLook): Site => ({
  address,
  mount(doc) {
    let page = 0
    const show = () => {
      put(doc, look, heading, `<header><b>${name}</b><span>Overview</span><span>Account</span></header><main><h1>${heading}</h1><table style="margin-top:20px">${rows
        .map((cells, index) => `<tr>${cells.map((cell, column) => `<td>${column === 0 ? cell.replace("#", String(2000 + page * rows.length + index)) : cell}</td>`).join("")}<td class="right"><button data-row aria-label="${action} ${cells[0]!.replace("#", String(2000 + page * rows.length + index))}">${action}</button></td></tr>`)
        .join("")}</table><p class="right" style="margin-top:18px"><button id="next">Older</button></p></main>`)
    }
    show()
    on(doc, "[data-row]", (button) => {
      button.closest("tr")!.setAttribute("data-done", "")
      button.replaceWith(Object.assign(doc.createElement("span"), { className: "quiet", textContent: after }))
    })
    on(doc, "#next", () => {
      page += 1
      show()
    })
  },
})

export const water = list({
  address: "my.brightwater.example/bills",
  name: "Brightwater",
  heading: "Your bills",
  action: "Download",
  after: "Saved",
  rows: ["€212.40", "€198.05", "€240.10", "€187.92", "€204.33", "€221.75", "€193.60", "€210.08"].map((sum, index) => [`Bill #`, `${28 - index * 3} Nov 2026`, sum]),
  look: { page: "#ffffff", ink: "#0d2a3a", brand: "#0085a8", line: "#d3e6ec", round: "99px", more: `header{background:linear-gradient(90deg,#00799a,#17b3c4);color:#fff}td{height:58px}td button{padding:7px 18px}` },
})

export const phone = list({
  address: "business.vespertel.example/lines",
  name: "VESPER",
  heading: "Lines nobody used since June",
  action: "Pause",
  after: "Paused",
  rows: ["Warehouse 2", "Front desk", "Van 7", "Old fax", "Spare", "Lift alarm test", "Van 3", "Trainee"].map((place, index) => [`Line #`, place, `€${9 + (index % 3) * 4}.00 a month`]),
  look: { page: "#101312", ink: "#e9efe9", brand: "#c6f04d", on: "#101312", line: "#2a312d", round: "3px", more: `header b{letter-spacing:.24em;font-weight:500}h1{font-weight:400;font-size:44px}td{height:56px}td button{padding:6px 16px}` },
})

export const tenders = list({
  address: "tenders.corvidcounty.example",
  name: "Corvid County Tenders",
  heading: "Open tenders",
  action: "Save",
  after: "On your list",
  rows: ["School kitchen repairs", "Snow clearing, north", "Library shelving", "Bus stop shelters", "Playground surfaces", "Street light service", "Office cleaning", "Tree survey"].map((job, index) => [`T-#`, `<b>${job}</b>`, `Closes ${9 + index * 2} Jan`]),
  look: { page: "#fffdf7", ink: "#1a1a1a", brand: "#1a1a1a", line: "#1a1a1a", round: "0", more: `header{border-bottom:4px double #1a1a1a}header b,h1{font-family:Georgia,serif}td{height:57px;font-family:Georgia,serif}td button{padding:7px 16px}` },
})

type ShopLook = { address: string; name: string; heading: string; items: [string, string, string][]; action: string; look: Look }

const shop = ({ address, name, heading, items, action, look }: ShopLook): Site => ({
  address,
  mount(doc) {
    put(doc, { ...look, more: `.shelf{display:grid;grid-template-columns:repeat(4,1fr);gap:18px;margin-top:22px}.item{background:var(--card,#fff);border-radius:var(--round);padding:14px;display:flex;flex-direction:column;gap:3px}.item i{display:block;height:112px;border-radius:calc(var(--round) - 2px);margin-bottom:8px}.item button{margin-top:8px;padding:8px}.item[data-done]{outline:3px solid var(--brand)}${look.more ?? ""}` }, heading, `<header><b>${name}</b><span>Orders</span><span id="cart">Basket: 0</span></header><main><h1>${heading}</h1><div class="shelf">${items
      .map(([item, price, colour]) => `<div class="item"><i style="background:${colour}"></i><b>${item}</b><span class="price">${price}</span><button data-row aria-label="${action} ${item}" ${price === "Sold out" ? "disabled" : ""}>${action}</button></div>`)
      .join("")}</div></main>`)
    on(doc, ".item button", (button) => {
      button.closest(".item")!.setAttribute("data-done", "")
      button.removeAttribute("data-row")
      ;(button as HTMLButtonElement).disabled = true
      button.textContent = "Added"
      need(doc, "#cart").textContent = `Basket: ${doc.querySelectorAll(".item[data-done]").length}`
    })
  },
})
const round = (colour: string, back: string) => `radial-gradient(circle at 50% 55%,${colour} 0 34%,transparent 35%),${back}`
const bars = (colour: string, back: string) => `linear-gradient(90deg,transparent 38%,${colour} 38% 62%,transparent 62%),${back}`

export const parts = shop({
  address: "shop.kestrelparts.example/bearings",
  name: "Kestrel Parts",
  heading: "Bearings and seals",
  action: "Compare",
  items: [["Bearing 6204", "€4.10", round("#5d6670", "#dfe3e6")], ["Bearing 6306", "€7.85", round("#39424c", "#dfe3e6")], ["Seal 35×52", "€1.95", round("#c2410c", "#f1e4da")], ["Seal 40×62", "€2.20", round("#8a3a12", "#f1e4da")], ["Shaft 20 mm", "€18.40", bars("#77808a", "#e6e9eb")], ["Shaft 25 mm", "€23.10", bars("#59626c", "#e6e9eb")], ["Belt A-42", "€6.70", round("#1f2429", "#d8dcdf")], ["Grease 400 g", "€9.30", bars("#d99a1c", "#f5ecd8")]],
  look: { page: "#eceef0", ink: "#1d2328", brand: "#d9480f", line: "#ccd2d7", round: "8px", more: `header{background:#1d2328;color:#fff}` },
})

export const groceries = shop({
  address: "order.fennelwholesale.example",
  name: "fennel",
  heading: "Your weekly order",
  action: "Add",
  items: [["Tomatoes, 5 kg", "€11.20", round("#d5402b", "#fbe6dc")], ["Lemons, 3 kg", "€7.40", round("#f0c419", "#fdf6d8")], ["Oat milk, 1 l × 12", "Sold out", bars("#c9b48a", "#f4eee0")], ["Oat milk, 2 l × 6", "€13.90", bars("#b59a68", "#f4eee0")], ["Flour, 10 kg", "€8.60", bars("#e7dcc3", "#c7b896")], ["Olives, 2 kg", "€14.10", round("#6b7a2c", "#eaeed5")], ["Coffee, 6 kg", "€71.00", round("#4a2c1a", "#e9dccf")], ["Basil, 12 pots", "€10.80", round("#2f8f46", "#dff0df")]],
  look: { page: "#f2f5e6", ink: "#23331a", brand: "#3d7a2a", line: "#cfdabb", round: "16px", more: `header b{font-size:34px;color:#3d7a2a;letter-spacing:-.05em}` },
})

export const rates: Site = {
  address: "extranet.marlowhotel.example/rates",
  mount(doc) {
    put(
      doc,
      { page: "#1c2a3a", ink: "#f4ead7", brand: "#e0b25c", on: "#1c2a3a", line: "#39495c", field: "#26374a", round: "3px", more: `header b{font-family:Georgia,serif;font-weight:400;font-size:28px;color:#e0b25c}h1{font-family:Georgia,serif;font-weight:400}.month{display:grid;grid-template-columns:repeat(7,1fr);gap:8px;margin-top:20px}.day{height:94px;background:#26374a;color:#f4ead7;text-align:left;padding:10px 12px;display:flex;flex-direction:column;justify-content:space-between;font-weight:400}.day strong{font-size:20px}.day[data-done]{background:#e0b25c;color:#1c2a3a}` },
      "Rates",
      `<header><b>The Marlow</b><span>Rooms</span><span>Rates</span></header><main><h1>February, double room</h1><div class="month">${Array.from({ length: 28 }, (_, day) => `<button class="day" ${day % 7 > 3 ? "data-row" : ""} aria-label="${day + 1} February"><span>${day + 1}</span><strong>€${day % 7 > 3 ? 129 : 109}</strong></button>`).join("")}</div></main>`
    )
    on(doc, ".day[data-row]", (day) => {
      day.removeAttribute("data-row")
      day.setAttribute("data-done", "")
      day.querySelector("strong")!.textContent = "€149"
    })
  },
}

/** Sends the form without a word about whether it worked. */
export const jobAd: Site = {
  address: "post.lanternjobs.example",
  mount(doc) {
    put(
      doc,
      { page: "#ffd84d", ink: "#1c1a10", brand: "#1c1a10", line: "#1c1a10", round: "12px", more: `main{display:grid;grid-template-columns:1fr 620px;gap:60px}h1{font-size:68px;line-height:.98;font-weight:800;margin-top:20px}form{background:#fff;border-radius:24px;padding:34px;display:grid;gap:18px}` },
      "Post a job",
      `<header><b>Lantern Jobs</b><span>For employers</span></header><main><h1>Find someone good.</h1><form><label>Job title<input id="title"></label><label>City<input id="city"></label><label>Pay per hour<input id="pay"></label><label>Start date<input id="start"></label><label>Contact email<input id="email"></label><button id="send">Post job</button></form></main>`
    )
    doc.addEventListener("submit", (event) => {
      event.preventDefault()
      if ([...doc.querySelectorAll("input")].some((input) => !input.value)) return
      doc.querySelectorAll("input").forEach((input) => (input.value = ""))
      doc.body.dataset.sent = "yes"
    })
  },
}

const companies: Record<string, [string, string]> = {
  "Aldwin Timber": ["Active", "Since 1994"], "Brisk Laundry": ["Active", "Since 2011"], "Cobalt Bikes": ["Closed", "Since 2016"], "Dunmore Glass": ["Active", "Since 1978"],
  "Elmtree Catering": ["Active", "Since 2020"], "Fjord Paper": ["Active", "Since 2003"], "Gantry Lifts": ["Closed", "Since 1999"], "Hollis Print": ["Active", "Since 2008"],
}
export const companyNames = Object.keys(companies)

export const registry: Site = {
  address: "registry.ministry.example/search",
  mount(doc) {
    put(
      doc,
      { page: "#fff", ink: "#111", brand: "#7a1522", line: "#bbb", round: "0", more: `header{border-top:10px solid #7a1522;background:#f1f1f1}form{display:grid;grid-template-columns:1fr 160px;gap:12px;margin:20px 0 26px}form button{height:46px;padding:0}#found div{display:grid;grid-template-columns:1fr 160px 160px;padding:13px 16px;border-bottom:1px solid #ddd;font-size:18px}#found div:first-child{background:#f8eeee}` },
      "Company registry",
      `<header><b>National Company Registry</b><span>Search</span><span>Forms</span></header><main><h1>Find a company</h1><form><input id="name" aria-label="Company name"><button id="search">Search</button></form><div id="found"></div></main>`
    )
    doc.addEventListener("submit", (event) => {
      event.preventDefault()
      const input = need<HTMLInputElement>(doc, "#name")
      const [state, since] = companies[input.value] ?? ["Not found", ""]
      const row = doc.createElement("div")
      row.dataset.name = input.value
      for (const [text, tag] of [[input.value, "b"], [state, "span"], [since, "span"]] as const) row.append(Object.assign(doc.createElement(tag), { textContent: text }))
      need(doc, "#found").prepend(row)
      input.value = ""
    })
  },
}

const ships: [number, number, string][] = [[210, 190, "PEL 114"], [420, 330, "PEL 208"], [640, 210, "PEL 317"], [820, 400, "PEL 090"], [560, 480, "PEL 552"], [980, 240, "PEL 431"], [300, 470, "PEL 276"], [1060, 510, "PEL 618"]]

export const harbour: Site = {
  address: "track.pelicanlines.example/map",
  mount(doc) {
    put(
      doc,
      { page: "#bfe0ea", ink: "#0c3040", brand: "#0c3040", line: "#8fc0cf", more: `header{position:absolute;z-index:2;left:24px;top:24px;background:#fff;border-radius:12px;padding:0 26px;box-shadow:0 6px 24px #0c304033}svg{position:absolute;inset:0;width:100%;height:100%}.ship{position:absolute;padding:7px 12px;border-radius:99px;background:#fff;color:#0c3040;transform:translate(-50%,-50%);font-size:15px}.ship[data-done]{background:#0c3040;color:#fff}#card{position:absolute;right:24px;bottom:24px;width:330px;background:#fff;border-radius:14px;padding:22px 24px;box-shadow:0 6px 24px #0c304033}` },
      "Map",
      `<header><b>Pelican Lines</b><span>Containers</span></header><svg viewBox="0 0 1280 800" preserveAspectRatio="none"><path fill="#e8e2c9" d="M0 560C160 520 220 620 380 600S600 700 760 660 1010 720 1280 610V800H0ZM700 0C740 90 860 80 900 150S1100 120 1280 170V0ZM0 0H170C180 90 90 130 0 140Z"/><path fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="4 10" d="M210 190L420 330 640 210 820 400 560 480 980 240M300 470L560 480 1060 510"/></svg>${ships.map(([x, y, name]) => `<button class="ship" data-row style="left:${x}px;top:${y}px">${name}</button>`).join("")}<div id="card"><b>Pick a container</b></div>`
    )
    on(doc, ".ship", (ship) => {
      ship.setAttribute("data-done", "")
      ship.removeAttribute("data-row")
      need(doc, "#card").innerHTML = `<b>${ship.textContent}</b><p>Arrives ${12 + (ship.textContent!.charCodeAt(4) % 9)} January</p>`
    })
  },
}
