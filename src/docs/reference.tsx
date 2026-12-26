import { Fragment } from "react"

import { Code, Text } from "@/docs/parts"
import type { ComponentReference, ReferenceField, ReferenceType } from "@/docs/reference-types"

/** Turns the names of types on this page into links. */
function TypeText({ text, types }: { text: string; types: ReferenceType[] }) {
  return text.split(/\b/).map((part, index) =>
    types.some((type) => type.name === part) ? (
      <a key={index} href={`#type-${part}`} className="text-foreground underline decoration-muted-foreground/50 underline-offset-3 hover:decoration-current">
        {part}
      </a>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    )
  )
}

function Fields({ fields, types }: { fields: ReferenceField[]; types: ReferenceType[] }) {
  return (
    <dl className="divide-y">
      {/* What you have to pass comes first. */}
      {[...fields].sort((a, b) => Number(b.required) - Number(a.required)).map((field) => (
        <div key={field.name} className="px-4 py-3">
          <dt className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 font-mono text-[0.8125rem]/5.5">
            <span className="font-semibold">{field.name}</span>
            <span className="min-w-0 wrap-break-word text-muted-foreground">
              <TypeText text={field.type} types={types} />
            </span>
            <span className="ml-auto font-sans text-xs text-muted-foreground">
              {field.required ? "Required" : field.default !== undefined ? <>Default: <code className="font-mono">{field.default}</code></> : "Optional"}
            </span>
          </dt>
          {(field.note || field.fields) && (
            <dd className="mt-1 text-sm/5.5">
              {field.note && <Text className="text-sm/5.5">{field.note}</Text>}
              {field.fields && (
                <ul className="mt-2 space-y-1.5 border-l pl-3.5 text-[0.8125rem]/5">
                  {field.fields.map((inner) => (
                    <li key={inner.name}>
                      <code className="font-mono font-semibold">{inner.name}</code>
                      {inner.note && <span className="text-muted-foreground"> {inner.note}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </dd>
          )}
        </div>
      ))}
    </dl>
  )
}

const box = "overflow-hidden rounded-xl border bg-card"

/** "Omit<React.ComponentProps<"div">, …>" in words. */
function describeBase(from: string[]) {
  const text = from.join(" ")
  const element = text.match(/ComponentProps<"(\w+)">/)?.[1]
  if (element) return `Also takes the usual props of a \`<${element}>\`, such as \`className\`.`
  const component = text.match(/\b([A-Z]\w+)Props\b/)?.[1]
  return component ? `Also takes the props of \`${component}\`.` : ""
}

export function Props({ reference }: { reference: ComponentReference }) {
  return reference.components.map((component) => (
    <div key={component.name} className="space-y-2.5">
      <h3 id={`props-${component.name}`} className="scroll-mt-18 font-mono text-sm font-semibold">
        {component.name}
      </h3>
      {component.note && <Text className="text-sm/5.5">{component.note}</Text>}
      {component.props.length > 0 && (
        <div className={box}>
          <Fields fields={component.props} types={reference.types} />
        </div>
      )}
      {describeBase(component.from) && <Text className="text-[0.8125rem]/5 text-muted-foreground">{describeBase(component.from)}</Text>}
    </div>
  ))
}

export function Types({ reference }: { reference: ComponentReference }) {
  return reference.types.map((type) => (
    <div key={type.name} className="space-y-2">
      <h3 id={`type-${type.name}`} className="scroll-mt-18 font-mono text-sm font-semibold">
        {type.name}
      </h3>
      {type.note && <Text className="text-sm/5.5">{type.note}</Text>}
      {type.code ? (
        <Code code={type.code} />
      ) : (
        <div className={box}>
          <Fields fields={type.fields} types={reference.types} />
        </div>
      )}
      {type.from.length > 0 && !type.code && (
        <p className="text-[0.8125rem]/5 text-muted-foreground">
          Also has the fields of{" "}
          <code className="font-mono">
            <TypeText text={type.from.join(", ")} types={reference.types} />
          </code>
          .
        </p>
      )}
    </div>
  ))
}

export function Functions({ reference }: { reference: ComponentReference }) {
  return (
    <ul className={`${box} divide-y`}>
      {reference.functions.map((item) => (
        <li key={item.name} className="px-4 py-3">
          <code className="font-mono text-[0.8125rem]/5.5 wrap-break-word text-muted-foreground">
            <span className="font-semibold text-foreground">{item.name}</span>
            <TypeText text={item.signature.slice(item.name.length)} types={reference.types} />
          </code>
          {item.note && <Text className="mt-1 text-sm/5.5">{item.note}</Text>}
        </li>
      ))}
    </ul>
  )
}

