/** Where the camera looks: a point on the plane, and how close it is. */
export type Camera = { x: number; y: number; s: number }
export type Pose = Camera & { rx: number; rz: number; left: number; top: number }

export const depth = 2600
export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))
export const mix = (from: number, to: number, share: number) => from + (to - from) * share
/** Slow at both ends. */
export const ease = (share: number) => share * share * share * (share * (share * 6 - 15) + 10)

export const toTransform = ({ x, y, s, rx, rz, left, top }: Pose) =>
  `translate3d(${left}px, ${top}px, 0) scale3d(${s}, ${s}, ${s}) rotateX(${rx}deg) rotateZ(${rz}deg) translate3d(${-x}px, ${-y}px, 0)`

/** Where a point of the plane shows up on the screen. The same math the browser does, without asking it 60 times a second. */
export function project({ x, y, s, rx, rz, left, top }: Pose, point: { x: number; y: number; z: number }, screen: { w: number; h: number }) {
  const [a, b] = [(rx * Math.PI) / 180, (rz * Math.PI) / 180]
  const [px, py] = [point.x - x, point.y - y]
  const [tx, ty] = [px * Math.cos(b) - py * Math.sin(b), px * Math.sin(b) + py * Math.cos(b)]
  const flat = { x: left + tx * s, y: top + (ty * Math.cos(a) - point.z * Math.sin(a)) * s }
  const near = depth / (depth - (ty * Math.sin(a) + point.z * Math.cos(a)) * s)
  return { x: screen.w / 2 + (flat.x - screen.w / 2) * near, y: screen.h / 2 + (flat.y - screen.h / 2) * near }
}

/** Between two views, so that what the camera flies to stays in one direction instead of swinging by. */
export function between(from: Camera, to: Camera, share: number): Camera {
  const s = Math.exp(mix(Math.log(from.s), Math.log(to.s), share))
  const way = Math.abs(from.s - to.s) < 0.001 ? share : 1 - (1 / s - 1 / to.s) / (1 / from.s - 1 / to.s)
  return { x: mix(from.x, to.x, way), y: mix(from.y, to.y, way), s }
}
