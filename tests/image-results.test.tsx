import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { useState } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { ImageResults, type ImageResultsProps } from "@/registry/default/components/image-results"
import {
  differentSettings,
  familyOf,
  fitImageArea,
  imageAreaBetween,
  numberImages,
  pathTo,
  rowsOf,
  settingsOf,
  shapeOf,
  strayChanges,
  type ImageRound,
  type MadeImage,
} from "@/registry/default/lib/image-results"

const made = (id: string, more: Partial<MadeImage> = {}): MadeImage => ({ id, width: 300, height: 200, status: "done", src: `/${id}.png`, ...more })
const first: ImageRound = { id: "r1", prompt: "A boat on a lake", settings: [{ name: "Quality", value: "High" }], images: [made("a"), made("b", { settings: [{ name: "Seed", value: "2" }] })] }
const part = { x: 0.2, y: 0.2, width: 0.2, height: 0.2 }
const changed: ImageRound = { id: "r2", kind: "change", from: "a", prompt: "Make it red", area: part, images: [made("c")] }

beforeEach(() => {
  // Makes every picture 1000 by 500 pixels.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 1000, height: 500 } as DOMRect)
  HTMLElement.prototype.setPointerCapture = () => {}
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const show = (rounds: ImageRound[], props: Partial<ImageResultsProps> = {}) => render(<ImageResults title="Boats" rounds={rounds} {...props} />)
const get = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name })
const press = (name: string | RegExp) => fireEvent.click(get(name))
const type = (text: string) => fireEvent.change(screen.getByLabelText("What should be different?"), { target: { value: text } })
const surface = () => screen.getByRole("application", { name: "Part to change" })
const box = () => surface().querySelector<HTMLElement>("[data-box]")
const point = (type: string, target: Element, x: number, y: number) =>
  // jsdom has no pointer events with a position.
  fireEvent(target, new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }))

test("splits pictures into even rows", () => {
  expect(rowsOf([1.5, 1.5, 1.5, 1.5], 3, 4)).toEqual([[0, 1], [2, 3]])
  expect(rowsOf([1, 1, 1, 1], 3, 4)).toEqual([[0, 1, 2, 3]])
  expect(rowsOf([0.7, 0.7, 0.7, 0.7], 2.4, 2)).toEqual([[0, 1], [2, 3]])
  expect(rowsOf([], 3, 4)).toEqual([])
  expect(shapeOf({ width: 0, height: 0 })).toBe(1)
  expect(shapeOf({ width: NaN, height: 10 })).toBe(1)
})

test("a picture's own settings win, and a missing one is not the same as an equal one", () => {
  const [a, b] = numberImages([{ ...first, images: [made("a", { settings: [{ name: "Quality", value: "Low" }] }), first.images[1]!] }])
  expect(settingsOf(a!)).toEqual([{ name: "Quality", value: "Low" }])
  expect(differentSettings(settingsOf(a!), settingsOf(b!))).toEqual([
    { name: "Quality", a: "Low", b: "High" },
    { name: "Seed", a: undefined, b: "2" },
  ])
})

test("follows a picture back to the first one and lays out its family", () => {
  const deeper: ImageRound = { id: "r3", kind: "variations", from: "c", prompt: "A boat", images: [made("d"), made("e")] }
  const other: ImageRound = { id: "r4", kind: "change", from: "a", prompt: "Night", images: [made("f")] }
  const images = numberImages([first, changed, deeper, other])
  expect(pathTo(images, "e").map((item) => item.image.id)).toEqual(["a", "c", "e"])
  // Picture b made nothing and came from nothing, so it is not part of this family.
  expect(familyOf(images, "e").map(({ image, column, row }) => [image.id, column, row])).toEqual([["a", 0, 0], ["c", 1, 0], ["d", 2, 0], ["e", 2, 1], ["f", 1, 2]])
  // Wrong data must not hang the page.
  const loop = numberImages([{ ...first, from: "c" }, changed])
  expect(pathTo(loop, "c")).toHaveLength(2)
  expect(familyOf(loop, "c").length).toBeGreaterThan(1)
  expect(familyOf(images, "missing")).toEqual([])
})

test("keeps a marked part on the picture", () => {
  expect(imageAreaBetween({ x: 0.5, y: 0.6 }, { x: 0.2, y: 0.1 })).toEqual({ x: 0.2, y: 0.1, width: 0.3, height: 0.5 })
  expect(imageAreaBetween({ x: 1, y: 1 }, { x: 1.4, y: 2 })).toEqual({ x: 0.96, y: 0.96, width: 0.04, height: 0.04 })
  expect(fitImageArea({ x: -1, y: 0, width: 3, height: 0.5 })).toEqual({ x: 0, y: 0, width: 1, height: 0.5 })
})

test("finds what changed outside the marked part, but not inside it", () => {
  const width = 40
  const height = 40
  const before = new Uint8ClampedArray(width * height * 4).fill(100)
  const paint = (x0: number, y0: number, x1: number, y1: number) => {
    const after = before.slice()
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) after.fill(200, (y * width + x) * 4, (y * width + x) * 4 + 4)
    return after
  }
  const area = { x: 0, y: 0, width: 0.3, height: 0.3 }
  const check = (after: Uint8ClampedArray) => strayChanges({ width, height, before, after }, area)
  expect(check(before)).toEqual({ places: [], share: 0 })
  expect(check(paint(0, 0, 12, 12)).places).toEqual([])
  const stray = check(paint(24, 32, 32, 36))
  expect(stray.places).toHaveLength(1)
  expect(stray.places[0]).toMatchObject({ x: 0.6, y: 0.8 })
  expect(stray.places[0]!.width).toBeCloseTo(0.2)
  expect(stray.share).toBeCloseTo(32 / (1600 - 256))
})

test("keeps the place of a picture free from the start and never shows an unfinished one as done", () => {
  const { container, rerender } = show([{ ...first, images: [made("a", { status: "waiting", src: undefined })] }])
  const frame = () => get(/Open picture 1/).parentElement!
  expect(frame().style.aspectRatio).toBe("1.5 / 1")
  expect(container.querySelector("img")).toBeNull()
  const width = frame().parentElement!.getAttribute("style")
  rerender(<ImageResults title="Boats" rounds={[{ ...first, images: [made("a", { status: "making", src: "/early.png", progress: 0.4 })] }]} />)
  expect(get("Open picture 1, Making, 40%")).toBeTruthy()
  expect(container.querySelector("img")!.getAttribute("alt")).toBe("")
  fireEvent.load(container.querySelector("img")!)
  rerender(<ImageResults title="Boats" rounds={[{ ...first, images: [made("a", { alt: "A red boat" })] }]} />)
  // The early version stays below until the real one has loaded.
  expect([...container.querySelectorAll("img")].map((image) => image.getAttribute("src"))).toEqual(["/early.png", "/a.png"])
  expect(screen.getByRole("img", { name: "A red boat" })).toBeTruthy()
  expect(frame().parentElement!.getAttribute("style")).toBe(width)
  expect(screen.getByRole("status").textContent).toBe("Picture 1 is ready.")
})

test("says when a finished picture can't be loaded", () => {
  const { container } = show([{ ...first, images: [made("a")] }])
  fireEvent.error(container.querySelector("img")!)
  expect(screen.getByText(/can’t be loaded/)).toBeTruthy()
})

test("shows why a picture failed or was blocked, and offers what helps", () => {
  const onRetry = vi.fn()
  const onReword = vi.fn()
  show([{ ...first, images: [made("a"), made("b", { status: "failed", src: undefined, reason: "Out of time." }), made("c", { status: "blocked", src: "/seen.png" })] }], { onRetry, onReword })
  expect(screen.getByText("1 of 3 ready")).toBeTruthy()
  expect(screen.getByText("Out of time.")).toBeTruthy()
  expect(screen.getByText("The model gave no reason.")).toBeTruthy()
  // A blocked picture is never shown, even if its address was sent.
  expect(document.querySelector('img[src="/seen.png"]')).toBeNull()
  press("Try picture 2 again")
  press("Change the words for picture 3")
  expect(onRetry).toHaveBeenCalledWith("b")
  expect(onReword).toHaveBeenCalledWith("c")
  expect(screen.queryByRole("button", { name: "Try picture 3 again" })).toBeNull()
})

test("opens a picture, goes through them with the arrow keys and gives the focus back", () => {
  show([first])
  press("Open picture 1")
  expect(document.activeElement!.textContent).toBe("Picture 1 of 2")
  fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" })
  expect(document.activeElement!.textContent).toBe("Picture 2 of 2")
  expect(screen.getByText("High")).toBeTruthy()
  fireEvent.keyDown(document.activeElement!, { key: "Escape" })
  expect(document.activeElement).toBe(get("Open picture 2"))
  // Without functions there is nothing to ask for.
  press("Open picture 2")
  for (const name of ["Variations", "Change"]) expect(screen.queryByRole("button", { name })).toBeNull()
})

function App({ late = false, fail = false }: { late?: boolean; fail?: boolean }) {
  const [rounds, setRounds] = useState([first])
  const add = async (round: ImageRound) => {
    if (late) await Promise.resolve()
    if (fail) throw new Error("offline")
    setRounds((now) => [...now, round])
  }
  return (
    <ImageResults
      title="Boats"
      rounds={rounds}
      onChangeImage={(from, { text, area }) => add({ id: "new", kind: "change", from, prompt: text, area, images: [made("n", { status: "making", src: undefined })] })}
      onVariations={(from) => add({ id: "more", kind: "variations", from, prompt: "A boat", images: [made("v"), made("w")] })}
      changeIdeas={["Make it red"]}
    />
  )
}

test.each([false, true])("marks a part with the keyboard, asks for a change and follows it (late: %s)", async (late) => {
  const { container } = render(<App late={late} />)
  press("Open picture 1")
  press("Change")
  expect(document.activeElement).toBe(surface())
  expect(get("Change all of it").disabled).toBe(true)
  fireEvent.keyDown(surface(), { key: "ArrowRight" })
  expect(box()!.style.left).toBe("37.5%")
  fireEvent.keyDown(surface(), { key: "ArrowRight" })
  fireEvent.keyDown(surface(), { key: "ArrowDown", shiftKey: true })
  expect(box()!.style).toMatchObject({ left: "38.5%", height: "26%" })
  fireEvent.keyDown(surface(), { key: "Enter" })
  expect(document.activeElement).toBe(screen.getByLabelText("What should be different?"))
  press("Make it red")
  press("Change this part")
  await waitFor(() => expect(document.activeElement!.textContent).toBe("Picture 3 of 3"))
  expect(screen.getByText("In the marked part")).toBeTruthy()
  // Until the new one arrives, the old one is there with only the marked part at work.
  expect(container.querySelector("[data-slot=image-results-picture] img")!.getAttribute("src")).toBe("/a.png")
  expect(container.querySelector<HTMLElement>("[data-slot=image-results-picture] [data-slot=image-results-working]")!.style.left).toBe("38.5%")
  // The way back is in the settings and in the family.
  fireEvent.click(screen.getAllByRole("button", { name: "Picture 1" })[0]!)
  expect(screen.getByRole("heading", { name: "Picture 1 of 3" })).toBeTruthy()
})

test("draws, moves and resizes the box with a pointer, and can remove it", () => {
  render(<App />)
  press("Open picture 1")
  press("Change")
  point("pointerdown", surface(), 200, 100)
  point("pointermove", surface(), 400, 200)
  point("pointerup", surface(), 400, 200)
  expect(box()!.style).toMatchObject({ left: "20%", top: "20%", width: "20%", height: "20%" })
  point("pointerdown", box()!, 300, 150)
  point("pointermove", surface(), 400, 150)
  point("pointerup", surface(), 400, 150)
  expect(box()!.style.left).toBe("30%")
  point("pointerdown", box()!.querySelector("[data-corner=nw]")!, 300, 100)
  point("pointermove", surface(), 100, 50)
  point("pointerup", surface(), 100, 50)
  expect(box()!.style).toMatchObject({ left: "10%", top: "10%", width: "40%", height: "30%" })
  press("Remove the box")
  expect(box()).toBeNull()
  point("pointerdown", surface(), 500, 250)
  point("pointerup", surface(), 500, 250)
  expect(box()!.style.left).toBe("37.5%")
})

test("keeps what was typed and says so when a request does not go through", async () => {
  render(<App fail />)
  press("Open picture 1")
  press("Change")
  type("Blue")
  press("Change all of it")
  expect((await screen.findByRole("alert")).textContent).toMatch(/did not go through/)
  expect(screen.getByDisplayValue("Blue")).toBeTruthy()
  fireEvent.keyDown(surface(), { key: "Escape" })
  expect(document.activeElement).toBe(get("Change"))
})

test("goes to the new round after asking for variations", async () => {
  render(<App />)
  press("Open picture 2")
  press("Variations")
  await waitFor(() => expect(document.activeElement!.textContent).toBe("Variations of picture 2"))
  press("Open picture 4, a variation of picture 2")
  const family = within(screen.getByRole("list"))
  expect(family.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual(["Picture 2", "Picture 3, a variation of picture 2", "Picture 4, a variation of picture 2"])
})

test("compares with the picture before, by slider or side by side", () => {
  const wide: ImageRound = { id: "r3", prompt: "A pier", images: [made("p", { width: 900 })] }
  const { container } = show([first, changed, wide])
  press("Open picture 3, changed from picture 1")
  press("Compare")
  const slider = screen.getByRole<HTMLInputElement>("slider", { name: "How much of picture 1 shows" })
  // It starts at the marked part.
  expect(slider.value).toBe("30")
  fireEvent.change(slider, { target: { value: "80" } })
  expect(slider.getAttribute("aria-valuetext")).toBe("80% picture 1, 20% picture 3")
  expect(screen.getByRole("row", { name: /Quality High Not reported/ })).toBeTruthy()
  press("Side by side")
  expect(container.querySelectorAll("[data-slot=image-results-side]")).toHaveLength(2)
  press("Slider")
  fireEvent.click(screen.getByRole("radio", { name: "Picture 4" }))
  // Different shapes can't lie on top of each other.
  expect(screen.queryByRole("slider")).toBeNull()
  expect(get("Slider").disabled).toBe(true)
  press("Done")
  expect(document.activeElement).toBe(get("Compare"))
})

test("does not claim that the rest stayed the same when it could not look", async () => {
  // jsdom can't read pictures, like a browser with a picture from another address.
  show([first, { ...changed, images: [made("c", { unchecked: ["The name on the boat"] })] }])
  press("Open picture 3, changed from picture 1")
  expect(screen.getByText("The name on the boat")).toBeTruthy()
  expect(await screen.findByText(/if anything changed outside the marked part/)).toBeTruthy()
  press("Compare them yourself")
  expect(screen.getByRole("slider")).toBeTruthy()
})

test("shows what else changed", async () => {
  let call = 0
  vi.stubGlobal("Image", class { crossOrigin = ""; src = ""; decode = async () => {} })
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => {
    const value = call++ * 120
    return { fillRect() {}, drawImage() {}, getImageData: (_x: number, _y: number, width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4).fill(value) }) }
  }) as never)
  const { container } = show([first, changed])
  press("Open picture 3, changed from picture 1")
  expect(await screen.findByText(/about 100% of the rest looks different too/)).toBeTruthy()
  press("Show where")
  expect(container.querySelectorAll("[data-slot=image-results-stray] > rect").length).toBeGreaterThan(0)
  vi.unstubAllGlobals()
})

test("stops a round and says when settings are missing", () => {
  const onStop = vi.fn()
  show([{ ...changed, from: "gone", images: [made("c", { status: "making", src: undefined })] }], { onStop })
  press("Stop")
  expect(onStop).toHaveBeenCalledWith("r2")
  press(/Open picture 1/)
  expect(screen.getByText("The model did not report its settings.")).toBeTruthy()
  expect(screen.getByText("A picture that is not here anymore")).toBeTruthy()
})
