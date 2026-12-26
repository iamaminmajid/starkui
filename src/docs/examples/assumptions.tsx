// docs: answers | Assumptions
import { useState } from "react"

import { AssumedAnswer, AssumptionList, AssumptionsProvider } from "@/registry/default/components/assumptions"
import { SourcesProvider } from "@/registry/default/components/sources"
import type { AssumptionAnswers } from "@/registry/default/lib/assumptions"

/** Stands in for asking your model again with other values. */
function answerWith(days: string) {
  const lowest = 54000 - Number(days) * 500
  return {
    text: `You can hire both people in March. The account never falls below **€${lowest.toLocaleString("en")}**. [[assume:terms]]`,
    assumptions: [
      {
        id: "terms",
        label: "Customers pay after",
        value: days,
        unit: "days",
        options: ["14", "30", "60"],
        reason: "It is what your invoices say.",
      },
    ],
    results: [{ label: "Lowest balance", value: `€${lowest.toLocaleString("en")}` }],
  }
}

export default function Example() {
  const [answer, setAnswer] = useState(() => answerWith("30"))
  const [answers, setAnswers] = useState<AssumptionAnswers>({})

  return (
    <SourcesProvider sources={[]}>
      <AssumptionsProvider
        assumptions={answer.assumptions}
        results={answer.results}
        answers={answers}
        onAnswersChange={setAnswers}
        onUpdate={async (values, { signal }) => {
          await new Promise((resolve) => setTimeout(resolve, 1200))
          if (!signal.aborted) setAnswer(answerWith(values.terms ?? "30"))
        }}
      >
        <AssumedAnswer text={answer.text} />
        <AssumptionList className="mt-6" />
      </AssumptionsProvider>
    </SourcesProvider>
  )
}
