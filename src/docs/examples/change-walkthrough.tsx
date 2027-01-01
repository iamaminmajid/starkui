// docs: approving
import { ChangeWalkthrough } from "@/registry/default/components/change-walkthrough"
import type { AgentAccount } from "@/registry/default/lib/change-walkthrough/walkthrough"

// The output of `git diff`.
const diff = `diff --git a/src/search.ts b/src/search.ts
index 1a2b3c4..5d6e7f8 100644
--- a/src/search.ts
+++ b/src/search.ts
@@ -1,6 +1,8 @@
 import { find } from "./index"
 
 export async function search(words: string) {
-  return find(words)
+  const clean = words.trim().toLowerCase()
+  if (clean === "") return []
+  return find(clean)
 }
 
diff --git a/src/limits.ts b/src/limits.ts
index 2b3c4d5..6e7f8a9 100644
--- a/src/limits.ts
+++ b/src/limits.ts
@@ -1,3 +1,3 @@
 export const pageSize = 20
-export const maxRequests = 60
+export const maxRequests = 600
 export const timeout = 5000
diff --git a/tests/search.test.ts b/tests/search.test.ts
index 3c4d5e6..7f8a9b0 100644
--- a/tests/search.test.ts
+++ b/tests/search.test.ts
@@ -4,3 +4,7 @@ import { search } from "../src/search"
 test("finds a lamp", async () => {
   expect(await search("lamp")).toHaveLength(3)
 })
+
+test("ignores spaces and capitals", async () => {
+  expect(await search(" Lamp ")).toHaveLength(3)
+})
`

// What the agent says it did. It never mentions the new limit.
const account: AgentAccount = {
  steps: [
    { id: "clean", title: "Clean up what people type", why: "Spaces and capitals gave no results.", asked: "ignore spaces and capitals", covers: [{ path: "src/search.ts", quote: "trim().toLowerCase()" }] },
    { id: "test", title: "Add a test for it", covers: [{ path: "tests/search.test.ts" }] },
  ],
  claims: [
    { text: "No new packages", check: { type: "no-new-packages" } },
    { id: "tests", text: "All tests pass" },
  ],
}

export default function Example() {
  return (
    <ChangeWalkthrough
      title="Search"
      request="Make the search ignore spaces and capitals."
      diff={diff}
      account={account}
      onFinish={(outcome) => console.log(outcome.patch)}
      className="h-160"
    />
  )
}
