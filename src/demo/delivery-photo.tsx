import { useId } from "react"

import type { PhotoArea } from "@/registry/default/lib/photo-check"

export const photoSize = { width: 1200, height: 900 }

/** Turns a place on the drawing below into fractions of the photo. */
export const on = (x: number, y: number, width: number, height: number): PhotoArea => ({
  x: x / photoSize.width,
  y: y / photoSize.height,
  width: width / photoSize.width,
  height: height / photoSize.height,
})

type BoxProps = { x: number; y: number; w: number; h: number; id: string; depth?: number }

/** A cardboard box, seen a little from the right and from above. */
function Box({ x, y, w, h, id, depth = 1 }: BoxProps) {
  const dx = 74 * depth
  const dy = -40 * depth
  const middle = x + w / 2
  return (
    <g>
      <path d={`M${x} ${y}l${dx} ${dy}h${w}l${-dx} ${-dy}z`} fill={`url(#${id}-top)`} />
      <path d={`M${x + w} ${y}l${dx} ${dy}v${h}l${-dx} ${-dy}z`} fill={`url(#${id}-side)`} />
      <rect x={x} y={y} width={w} height={h} fill={`url(#${id}-front)`} />
      {/* Tape over the top, down the front. */}
      <path d={`M${middle - 15} ${y}l${dx} ${dy}h30l${-dx} ${-dy}z`} fill="#d9c8a6" opacity="0.75" />
      <rect x={middle - 15} y={y} width="30" height={h * 0.3} fill="#cdb98f" opacity="0.8" />
      <path d={`M${x} ${y}h${w}`} stroke="#e8cda3" strokeWidth="2" opacity="0.8" />
      <path d={`M${x + w} ${y}v${h}`} stroke="#e2c497" strokeWidth="1.5" opacity="0.6" />
      <path d={`M${x} ${y + h}h${w}l${dx} ${dy}`} stroke="#2f2114" strokeWidth="3" fill="none" opacity="0.55" />
    </g>
  )
}

const upright = (x: number, y: number) => (
  <g transform={`translate(${x} ${y})`} fill="none" stroke="#4b3521" strokeWidth="4" opacity="0.7">
    <path d="M0 34V8M-8 16l8-9 8 9M22 34V8M14 16l8-9 8 9M-10 40h42" />
  </g>
)

/** A drawn stand-in for a photo of a delivery at a loading dock. */
export function DeliveryPhoto() {
  const id = useId()
  const fill = (name: string) => `url(#${id}-${name})`

  return (
    <svg viewBox={`0 0 ${photoSize.width} ${photoSize.height}`} role="img" aria-label="Four cardboard boxes on a pallet in a warehouse">
      <defs>
        <linearGradient id={`${id}-front`} x1="0" y1="0" x2="0.3" y2="1">
          <stop stopColor="#c69c6a" />
          <stop offset="1" stopColor="#a47a4c" />
        </linearGradient>
        <linearGradient id={`${id}-side`} x1="0" x2="1">
          <stop stopColor="#8a6440" />
          <stop offset="1" stopColor="#6d4d30" />
        </linearGradient>
        <linearGradient id={`${id}-top`} x1="0" y1="1" x2="0.4" y2="0">
          <stop stopColor="#d9b383" />
          <stop offset="1" stopColor="#c49c6c" />
        </linearGradient>
        <linearGradient id={`${id}-wall`} x1="0" x2="1">
          <stop stopColor="#6f7375" />
          <stop offset="0.55" stopColor="#a3a7a6" />
          <stop offset="1" stopColor="#8c9090" />
        </linearGradient>
        <linearGradient id={`${id}-floor`} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#7d7e7b" />
          <stop offset="1" stopColor="#a09f99" />
        </linearGradient>
        <radialGradient id={`${id}-wet`}>
          <stop stopColor="#4a301a" stopOpacity="0.85" />
          <stop offset="0.8" stopColor="#5a3b21" stopOpacity="0.7" />
          <stop offset="0.95" stopColor="#3f2814" stopOpacity="0.75" />
          <stop offset="1" stopColor="#3f2814" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-dark`} x1="0" x2="1">
          <stop stopColor="#050506" stopOpacity="0.92" />
          <stop offset="0.8" stopColor="#050506" stopOpacity="0.9" />
          <stop offset="1" stopColor="#050506" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${id}-corners`} cx="0.52" cy="0.48" r="0.72">
          <stop offset="0.55" stopOpacity="0" />
          <stop offset="1" stopOpacity="0.45" />
        </radialGradient>
        <filter id={`${id}-soft`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
        <filter id={`${id}-moving`} x="-40%" y="-20%" width="180%" height="140%">
          <feGaussianBlur stdDeviation="26 5" />
        </filter>
        <filter id={`${id}-ragged`} x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="7" />
          <feDisplacementMap in="SourceGraphic" scale="15" />
        </filter>
        <filter id={`${id}-grain`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="3" />
          <feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0.9 0.9 0 0 -0.72" />
        </filter>
      </defs>

      {/* The hall */}
      <rect width="1200" height="430" fill={fill("wall")} />
      <g stroke="#5f6364" strokeWidth="2" opacity="0.45">
        {[60, 120, 180, 240, 300, 360].map((y) => (
          <path key={y} d={`M300 ${y}H860`} />
        ))}
      </g>
      <path d="M296 0V430M864 0V430" stroke="#4c5051" strokeWidth="12" />
      <rect y="428" width="1200" height="472" fill={fill("floor")} />
      <rect y="420" width="1200" height="14" fill="#55585a" />
      <path d="M560 434L330 900M1010 434L1200 640" stroke="#c9c4a8" strokeWidth="9" opacity="0.5" />
      <ellipse cx="600" cy="820" rx="420" ry="60" fill="#dedbd0" opacity="0.28" filter={fill("soft")} />

      {/* Someone drives past on the right */}
      <g filter={fill("moving")}>
        <rect x="960" y="250" width="190" height="260" rx="20" fill="#5d6b74" />
        <rect x="985" y="280" width="120" height="110" fill="#22282c" />
        <rect x="930" y="470" width="260" height="110" rx="14" fill="#444f56" />
        <circle cx="985" cy="590" r="42" fill="#1d1f21" />
        <circle cx="1140" cy="590" r="42" fill="#1d1f21" />
        <rect x="905" y="150" width="26" height="440" fill="#30363a" />
        <rect x="830" y="560" width="110" height="12" fill="#30363a" />
      </g>

      {/* The pallet */}
      <path d="M300 790h600l90-60v36l-80 74H310z" fill="#1c1a17" opacity="0.6" filter={fill("soft")} />
      <path d="M322 742l74-40h560l-74 40z" fill="#8d7450" />
      <path d="M882 742l74-40v52l-74 42z" fill="#5a462d" />
      <rect x="322" y="742" width="560" height="14" fill="#a98b61" />
      <rect x="322" y="756" width="560" height="28" fill="#241c13" />
      {[322, 566, 812].map((x) => (
        <rect key={x} x={x} y="756" width="70" height="28" fill="#80663f" />
      ))}
      <rect x="322" y="784" width="560" height="13" fill="#97794f" />

      {/* The boxes */}
      <Box id={id} x={334} y={542} w={262} h={200} />
      <Box id={id} x={604} y={542} w={262} h={200} />
      <Box id={id} x={342} y={358} w={262} h={184} />
      <Box id={id} x={640} y={402} w={196} h={140} depth={0.8} />
      {upright(362, 474)}
      {upright(362, 562)}
      {upright(812, 562)}
      <g transform="translate(494 440)">
        <rect width="88" height="62" fill="#ece9e0" />
        <path d="M10 14h44M10 24h60M10 34h34" stroke="#55534d" strokeWidth="3" />
        <path d="M10 52h3m4 0h6m4 0h2m5 0h8m3 0h3m5 0h7m4 0h3m4 0h6" stroke="#33312d" strokeWidth="13" />
      </g>

      {/* A corner that was hit */}
      <path d="M338 352l60-2 26 10-14 28-30 14-18 34-26 14z" fill="#8f6a42" />
      <path d="M342 358l44 30-10 14-34 44z" fill="#59401f" />
      <path d="M386 388l38-28-30-4-52 2z" fill="#e0bd8d" />
      <path d="M376 402l-34 6 34-6 10-14 24 0" fill="none" stroke="#3b2814" strokeWidth="3" />
      <path d="M410 388l22 16M376 402l10 28M362 436l22 8" stroke="#6b4c2b" strokeWidth="2.5" opacity="0.8" />
      <path d="M334 350l12-14 40 14-14 8z" fill="#c69f6f" />

      {/* A hole */}
      <path d="M672 634l22-16 18 8 30-14 16 14 26 2-10 20 14 14-30 8-18 18-24-12-26 4 4-20z" fill="#e2c69c" />
      <path d="M684 636l14-8 16 8 28-12 12 12 18 2-8 14 6 10-24 4-16 14-20-10-20 2 4-16z" fill="#1d130a" />
      <path d="M702 650l34-12 16 14-22 12z" fill="#d8dadb" opacity="0.8" />
      <path d="M742 614l12-26M668 636l-20 4M770 672l14 16" stroke="#6b4c2b" strokeWidth="3" />

      {/* A wet patch that rises from the bottom */}
      <g filter={fill("ragged")}>
        <path d="M346 742v-52q28-34 66-22 34-30 70-2 36 2 40 40l6 36z" fill="#5f4123" opacity="0.7" />
        <path d="M346 690q28-34 66-22 34-30 70-2 36 2 40 40" fill="none" stroke="#35220f" strokeWidth="4" opacity="0.7" />
      </g>
      <ellipse cx="438" cy="806" rx="92" ry="12" fill="#3c3d3c" opacity="0.5" />

      {/* Light on the tape. It looks like a tear at first. */}
      <path d="M716 404l24 0 6 36-12-5-7 8-11-6z" fill="#fffdf4" opacity="0.92" />

      {/* A loose strap on the floor */}
      <path d="M940 838q50-60 110-24t-10 50 60-30 90 14" fill="none" stroke="#1f2426" strokeWidth="9" opacity="0.85" />
      <path d="M940 836q50-60 110-24t-10 50 60-30 90 14" fill="none" stroke="#7e898c" strokeWidth="2" opacity="0.8" />

      {/* A box that fell off, in the shadow under the shelf */}
      <g transform="rotate(-14 130 690)">
        <Box id={id} x={44} y={632} w={150} h={112} depth={0.6} />
        <path d="M44 632l40 34 26-14 28 30 30-24 26 12v-38z" fill="#4a3018" />
        <path d="M84 666l26-14 28 30" fill="none" stroke="#efd3a6" strokeWidth="4" />
      </g>
      <path d="M0 250h262v26H0zM238 0h24v800h-24z" fill="#3f474c" />
      <rect y="276" width="300" height="624" fill={fill("dark")} />
      <rect width="262" height="250" fill="#0a0b0c" opacity="0.5" />
      <g opacity="0.75">
        <rect x="20" y="130" width="92" height="120" fill="#6d5539" />
        <rect x="120" y="96" width="104" height="154" fill="#7d6242" />
      </g>

      <rect width="1200" height="900" fill={fill("corners")} />
      <rect width="1200" height="900" filter={fill("grain")} opacity="0.3" />
    </svg>
  )
}
