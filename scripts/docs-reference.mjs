// Reads the props, data types and functions of every component from its source, for the documentation.
// Only the syntax is read, not the types behind it, so it stays fast.
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { Node, Project, SyntaxKind } from "ts-morph"

/** One line, without comments. Line breaks between the fields of an object become semicolons. */
const tidy = (text) =>
  text
    .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")
    .replace(/([^\s{(|&;,<=>])[ \t]*\n\s*(?=[\w"'])/g, "$1; ")
    .replace(/\s+/g, " ")
    .replace(/^ ?\| /, "")
    .replace(/\bReact\.(ReactNode)\b/g, "$1")
    .trim()

/** The text of a JSDoc comment. */
const note = (node) =>
  (Node.isJSDocable(node) ? node.getJsDocs() : [])
    .map((doc) => doc.getDescription().replace(/\s*\n\s*/g, " ").trim())
    .join(" ")

/** The fields of an object written inside another type, if one of them has a comment that would get lost. */
function innerFields(node) {
  if (!node) return
  const inner = node.getKind() === SyntaxKind.TypeLiteral ? node : node.getFirstDescendantByKind(SyntaxKind.TypeLiteral)
  const { fields } = inner ? readType(inner) : { fields: [] }
  return fields.some((field) => field.note) ? fields : undefined
}

/** A type written as an object, an intersection or a union, split into its own fields and what it builds on. */
function readType(node, aliases = new Map(), into = { fields: [], from: [] }) {
  if (Node.isTypeLiteral(node) || Node.isInterfaceDeclaration(node)) {
    for (const member of node.getMembers().filter(Node.isPropertySignature)) {
      const type = member.getTypeNode()
      const field = {
        name: member.getName(),
        type: tidy(type?.getText() ?? "unknown"),
        required: !member.hasQuestionToken(),
        note: note(member),
        fields: innerFields(type),
      }
      // A later part of an intersection can narrow a field of an earlier one.
      const same = into.fields.findIndex((other) => other.name === field.name)
      if (same < 0) into.fields.push(field)
      else into.fields[same] = { ...field, note: field.note || into.fields[same].note }
    }
  } else if (Node.isIntersectionTypeNode(node)) node.getTypeNodes().forEach((part) => readType(part, aliases, into))
  else if (Node.isParenthesizedTypeNode(node)) readType(node.getTypeNode(), aliases, into)
  else if (Node.isTypeLiteral(aliases.get(node.getText()))) readType(aliases.get(node.getText()), aliases, into)
  else into.from.push(tidy(node.getText()))
  return into
}

/** The defaults in `function X({ size = 1 }: XProps)`. */
function readDefaults(fn) {
  const binding = fn.getParameters()[0]?.getNameNode()
  if (!binding || !Node.isObjectBindingPattern(binding)) return {}
  return Object.fromEntries(
    binding
      .getElements()
      .filter((element) => element.getInitializer())
      .map((element) => [element.getPropertyNameNode()?.getText() ?? element.getName(), tidy(element.getInitializer().getText())])
  )
}

/** Types that `node` builds on but that the file doesn't export, so nobody could look them up. */
const hiddenTypes = (file, node) => {
  const names = new Set(node.getDescendantsOfKind(SyntaxKind.Identifier).map((item) => item.getText()))
  return file.getTypeAliases().filter((type) => !type.hasExportKeyword() && names.has(type.getName()))
}

function readFile(file, aliases) {
  const components = []
  const functions = []
  const types = []
  const used = new Set()

  for (const fn of file.getFunctions().filter((item) => item.hasExportKeyword())) {
    const name = fn.getName()
    if (!/^[A-Z]/.test(name)) {
      const parameters = fn.getParameters().map((p) => tidy(p.getText())).join(", ")
      const returns = fn.getReturnTypeNode()?.getText()
      functions.push({ name, signature: `${name}(${parameters})${returns ? `: ${tidy(returns)}` : ""}`, note: note(fn) })
      continue
    }
    const typeNode = fn.getParameters()[0]?.getTypeNode()
    const alias = typeNode && file.getTypeAlias(typeNode.getText())
    if (alias) used.add(alias.getName())
    const { fields, from } = typeNode ? readType(alias ? alias.getTypeNode() : typeNode, aliases) : { fields: [], from: [] }
    const defaults = readDefaults(fn)
    components.push({ name, note: note(fn), props: fields.map((field) => ({ ...field, default: defaults[field.name] })), from })
  }

  for (const statement of file.getVariableStatements().filter((item) => item.hasExportKeyword()))
    for (const declaration of statement.getDeclarations()) {
      const value = declaration.getInitializer()
      const isFunction = value && Node.isArrowFunction(value)
      const typeNode = declaration.getTypeNode()
      functions.push({
        name: declaration.getName(),
        signature: isFunction
          ? `${declaration.getName()}(${value.getParameters().map((p) => tidy(p.getText())).join(", ")})${value.getReturnTypeNode() ? `: ${tidy(value.getReturnTypeNode().getText())}` : ""}`
          : `${declaration.getName()}${typeNode ? `: ${tidy(typeNode.getText())}` : ""}`,
        note: note(statement),
      })
    }

  for (const type of [...file.getTypeAliases(), ...file.getInterfaces()].filter((item) => item.hasExportKeyword())) {
    if (used.has(type.getName())) continue
    const node = Node.isInterfaceDeclaration(type) ? type : type.getTypeNode()
    const { fields, from } = readType(node, aliases)
    // Unions of several shapes read better as code than as a list.
    const isPlain = fields.length > 0 && from.every((part) => /^[\w.<>", |]+$/.test(part))
    types.push(
      isPlain
        ? { name: type.getName(), note: note(type), fields, from }
        : { name: type.getName(), note: note(type), fields: [], from: [], code: [type, ...hiddenTypes(file, node)].map((part) => part.getText().replace(/^export /, "")).join("\n\n") }
    )
  }
  return { components, functions, types }
}

/**
 * Larger components keep their inner parts in a folder with their name, such as lib/living-sheet.
 * Of those, only what the guide uses or a shown prop or type needs is for other people.
 */
function withoutInnerParts({ components, types, functions }, guide) {
  const isNamed = (text, { name }) => new RegExp(`\\b${name}\\b`).test(text)
  const shown = components.filter((part) => !part.isInner || isNamed(guide, part))
  const kept = new Set([...types, ...functions].filter((part) => !part.isInner || isNamed(guide, part)))
  let text = ""
  for (let size = -1; size !== kept.size; ) {
    size = kept.size
    text = JSON.stringify([shown, [...kept]], (key, value) => (key === "note" || key === "file" ? undefined : value))
    for (const type of types) if (isNamed(text, type)) kept.add(type)
  }
  const plain = ({ isInner, ...part }) => part
  return { components: shown.map(plain), types: types.filter((type) => kept.has(type)).map(plain), functions: functions.filter((fn) => kept.has(fn)).map(plain) }
}

export function readReference(root = process.cwd()) {
  const { items } = JSON.parse(readFileSync(join(root, "registry.json"), "utf8"))
  const project = new Project({ skipAddingFilesFromTsConfig: true, skipFileDependencyResolution: true, compilerOptions: { jsx: 4 } })
  const reference = {}
  for (const item of items.filter((entry) => entry.type === "registry:component")) {
    const files = item.files
      .map((file) => join(root, file.path))
      .filter(existsSync)
      .map((path) => project.addSourceFileAtPath(path))
    // What a component's props build on, if it is a type from the same component.
    const aliases = new Map(files.flatMap((file) => file.getTypeAliases().map((type) => [type.getName(), type.getTypeNode()])))
    const parts = files.map((file) => {
      const path = file.getFilePath()
      const from = { isLib: file.getExtension() !== ".tsx", isInner: path.includes(`/${item.name}/`), file: path.replace(/^.*\/registry\/default\//, "").replace(/\.tsx?$/, "") }
      return { from, ...readFile(file, aliases) }
    })
    const types = parts.flatMap((part) => part.types.map((type) => ({ ...type, ...part.from })))
    const guide = join(root, `docs/components/${item.name}.md`)
    const all = {
      components: parts.flatMap((part) => part.components.map((entry) => ({ ...entry, isInner: part.from.isInner, file: part.from.file }))),
      // The screen can narrow a type of the rules file under the same name. The one with fields says more.
      types: types.filter((type) => type.fields.length > 0 || !types.some((other) => other !== type && other.name === type.name)),
      functions: parts.flatMap((part) => part.functions.map((fn) => ({ ...fn, ...part.from }))),
    }
    reference[item.name] = withoutInnerParts(all, existsSync(guide) ? (readFileSync(guide, "utf8").match(/```[\s\S]*?```|`[^`]+`/g) ?? []).join("\n") : "")
  }
  return reference
}
