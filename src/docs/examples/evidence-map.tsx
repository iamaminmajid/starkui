// docs: answers | Evidence map
import { EvidenceMap } from "@/registry/default/components/evidence-map"
import type { Claim } from "@/registry/default/lib/claims"

const text = "A bamboo lid costs €3.10. Bamboo is harder than beech. It swells 40% less when it gets wet. Customers won’t notice the difference."

const claims: Claim[] = [
  { id: "price", text: "A bamboo lid costs €3.10.", verdict: "supported", evidence: [{ sourceId: "offer", quote: "Bamboo lid: €3.10 each" }] },
  {
    id: "hard",
    text: "Bamboo is harder than beech.",
    verdict: "supported",
    evidence: [
      { sourceId: "lab", quote: "bamboo 4.0, beech 3.4" },
      { sourceId: "offer", quote: "harder than beech" },
    ],
  },
  {
    id: "swell",
    text: "It swells 40% less when it gets wet.",
    verdict: "supported",
    evidence: [
      { sourceId: "brochure", quote: "swells 40% less" },
      { sourceId: "magazine", quote: "swells 40% less" },
    ],
  },
  { id: "notice", text: "Customers won’t notice the difference.", verdict: "unchecked", note: "Nobody has asked customers yet." },
]

export default function Example() {
  return (
    <EvidenceMap
      text={text}
      claims={claims}
      sources={[
        { id: "offer", title: "Supplier’s offer", meta: "12 Dec" },
        { id: "lab", title: "Lab test", meta: "2024" },
        { id: "brochure", title: "Brochure" },
        // Copied from the brochure, so both count as one source.
        { id: "magazine", title: "Trade magazine", basedOn: "brochure" },
      ]}
      sourceTexts={{
        offer: "Bamboo lid: €3.10 each. It is harder than beech.",
        lab: "Hardness: bamboo 4.0, beech 3.4.",
        brochure: "Our bamboo swells 40% less.",
        magazine: "The maker says it swells 40% less.",
      }}
    />
  )
}
