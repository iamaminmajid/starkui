import type { ReactNode } from "react"

import type { ScreenBox } from "@/registry/default/lib/screen-replay"

/** A made-up supplier site, drawn in code at 960 by 600. It keeps its light colors, like a real recording would. */
export const screenSize = { width: 960, height: 600 }

const box = (x: number, y: number, width: number, height: number): ScreenBox => ({ x, y, width, height })

/** Shared with the recording, so the pointer lands exactly on what is drawn. */
export const spots = {
  email: box(320, 232, 320, 42),
  password: box(320, 312, 320, 42),
  signIn: box(320, 378, 320, 44),
  largeLid: box(330, 156, 270, 320),
  quantity: box(520, 286, 96, 42),
  bulkPrice: box(632, 286, 168, 42),
  addToCart: box(520, 356, 280, 46),
  checkout: box(640, 368, 240, 46),
  bremen: box(80, 176, 390, 96),
  toPayment: box(80, 420, 240, 46),
  card: box(80, 196, 400, 42),
  expiry: box(80, 276, 190, 42),
  code: box(290, 276, 190, 42),
  placeOrder: box(560, 408, 320, 48),
}

const place = ({ x, y, width, height }: ScreenBox) => ({ left: x, top: y, width, height })

function Site({ signedIn = true, cart = 0, children }: { signedIn?: boolean; cart?: number; children: ReactNode }) {
  return (
    <div className="relative overflow-hidden bg-[#f7f6f3] text-[15px]/6 text-[#22252a]">
      <div className="flex h-16 items-center gap-8 border-b border-black/10 bg-white px-20">
        <span className="text-[19px] font-bold tracking-tight text-[#1f4d3f]">Lids &amp; Boxes</span>
        {signedIn && (
          <>
            <span>Boxes</span>
            <span>Lids</span>
            <span>Labels</span>
            <span className="ml-auto">Cart ({cart})</span>
          </>
        )}
      </div>
      {children}
    </div>
  )
}

function Heading({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <div className="absolute text-[24px]/8 font-semibold tracking-tight" style={{ left: x, top: y }}>
      {children}
    </div>
  )
}

function Field({ at, label }: { at: ScreenBox; label: string }) {
  return (
    <>
      <div className="absolute text-[13px]/5 text-black/65" style={{ left: at.x, top: at.y - 24 }}>
        {label}
      </div>
      <div className="absolute rounded-md border border-black/30 bg-white" style={place(at)} />
    </>
  )
}

function Button({ at, quiet, children }: { at: ScreenBox; quiet?: boolean; children: ReactNode }) {
  return (
    <div
      className={`absolute flex items-center justify-center rounded-md font-medium ${quiet ? "border border-black/30 bg-white" : "bg-[#1f4d3f] text-white"}`}
      style={place(at)}
    >
      {children}
    </div>
  )
}

function Lid({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 120 80" width={size} className="fill-none stroke-[#1f4d3f] stroke-2">
      <path d="M12 34 60 14l48 20-48 22z" className="fill-[#dfe9e3]" />
      <path d="M12 34v9l48 23 48-23v-9M60 56v10" />
      <path d="M36 34 60 24l24 10-24 11z" />
    </svg>
  )
}

function Sum({ x, y, width, rows }: { x: number; y: number; width: number; rows: [string, string][] }) {
  return (
    <div className="absolute rounded-lg border border-black/10 bg-white px-5 py-3" style={{ left: x, top: y, width }}>
      {rows.map(([label, value], index) => (
        <div key={label} className={`flex justify-between gap-4 py-1.5 ${index === rows.length - 1 ? "font-semibold" : ""}`}>
          <span>{label}</span>
          <span className="text-right">{value}</span>
        </div>
      ))}
    </div>
  )
}

export const screens = {
  signIn: (
    <Site signedIn={false}>
      <Heading x={320} y={140}>
        Sign in to your account
      </Heading>
      <Field at={spots.email} label="Email" />
      <Field at={spots.password} label="Password" />
      <Button at={spots.signIn}>Sign in</Button>
    </Site>
  ),
  lids: (
    <Site>
      <Heading x={80} y={96}>
        Lids for storage sets
      </Heading>
      {[
        { name: "Medium lid", size: "40 × 30 cm, €2.10", x: 40, art: 120 },
        { name: "Large lid", size: "60 × 40 cm, €2.80", x: 330, art: 160 },
        { name: "Extra large lid", size: "80 × 60 cm, €4.40", x: 620, art: 190 },
      ].map(({ name, size, x, art }) => (
        <div key={name} className="absolute rounded-lg border border-black/10 bg-white p-5" style={place(box(x, 156, 270, 320))}>
          <div className="flex h-52 items-center justify-center">
            <Lid size={art} />
          </div>
          <div className="font-semibold">{name}</div>
          <div className="text-black/65">{size}</div>
        </div>
      ))}
    </Site>
  ),
  product: (
    <Site>
      <div className="absolute flex items-center justify-center rounded-lg border border-black/10 bg-white" style={place(box(80, 112, 380, 380))}>
        <Lid size={270} />
      </div>
      <Heading x={520} y={112}>
        Large lid
      </Heading>
      <div className="absolute w-80" style={{ left: 520, top: 152 }}>
        60 × 40 cm, fits all large storage sets.
        <div className="mt-2 text-[20px] font-semibold">€2.80 each</div>
      </div>
      <Field at={spots.quantity} label="Quantity" />
      <Button at={spots.bulkPrice} quiet>
        Check bulk price
      </Button>
      <Button at={spots.addToCart}>Add to cart</Button>
    </Site>
  ),
  cart: (
    <Site cart={40}>
      <Heading x={80} y={96}>
        Your cart
      </Heading>
      <div className="absolute flex items-center gap-6 rounded-lg border border-black/10 bg-white px-6" style={place(box(80, 152, 800, 120))}>
        <Lid size={90} />
        <div className="mr-auto">
          <div className="font-semibold">Large lid</div>
          <div className="text-black/65">40 at €2.80</div>
        </div>
        <span className="font-semibold">€112.00</span>
      </div>
      <Sum x={640} y={292} width={240} rows={[["Total", "€112.00"]]} />
      <Button at={spots.checkout}>Checkout</Button>
    </Site>
  ),
  address: (
    <Site cart={40}>
      <Heading x={80} y={96}>
        Where should it go?
      </Heading>
      {[
        ["Halle 4, Bremen", "Used for the last order", 176],
        ["Shop, Leipzig", "Added in October", 288],
      ].map(([name, note, y]) => (
        <div key={name} className="absolute rounded-lg border border-black/20 bg-white px-5 py-5" style={place(box(80, Number(y), 390, 96))}>
          <div className="font-semibold">{name}</div>
          <div className="text-black/65">{note}</div>
        </div>
      ))}
      <Button at={spots.toPayment}>Continue to payment</Button>
    </Site>
  ),
  payment: (
    <Site cart={40}>
      <Heading x={80} y={96}>
        Payment
      </Heading>
      <Field at={spots.card} label="Card number" />
      <Field at={spots.expiry} label="Expiry date" />
      <Field at={spots.code} label="Security code" />
      <Sum
        x={560}
        y={152}
        width={320}
        rows={[
          ["40 large lids", "€112.00"],
          ["Delivery", "Free"],
          ["Deliver to", "Halle 4, Bremen"],
          ["Total", "€112.00"],
        ]}
      />
      <Button at={spots.placeOrder}>Place order</Button>
    </Site>
  ),
  done: (
    <Site>
      <Heading x={80} y={120}>
        Thank you, we have your order
      </Heading>
      <div className="absolute" style={{ left: 80, top: 160 }}>
        Order 48213. It leaves our warehouse on 29 December.
      </div>
      <Sum
        x={80}
        y={216}
        width={400}
        rows={[
          ["40 large lids", "€112.00"],
          ["Deliver to", "Halle 4, Bremen"],
          ["Paid", "€112.00"],
        ]}
      />
    </Site>
  ),
}
