// docs: answers
import { SourceList, SourcesProvider, SourceTag, type Source } from "@/registry/default/components/sources"

const sources: Source[] = [
  { id: "email", title: "Email", meta: "Today", excerpt: "“The lid arrived cracked right through.”" },
  { id: "terms", title: "Terms", meta: "Section 4", excerpt: "Damage has to be reported within 14 days." },
  { id: "stock", title: "Warehouse", excerpt: "No answer after 3 tries.", checked: false },
]

export default function Example() {
  return (
    <SourcesProvider sources={sources}>
      <p className="text-[0.96875rem]/7">
        The lid is cracked <SourceTag sourceId="email" /> and was reported in time. <SourceTag sourceId="terms" /> I don’t
        know if a new one is in stock. <SourceTag sourceId="stock" />
      </p>
      <SourceList className="mt-5" />
    </SourcesProvider>
  )
}
