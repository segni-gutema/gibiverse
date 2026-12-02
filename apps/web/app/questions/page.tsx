import { MessageSquareQuote } from "lucide-react"
import { AskQuestionButton } from "@/components/ask-question-button"
import { getServerClient } from "@/lib/server-api-client"
import { QuestionCatalogClient } from "./question-catalog-client"

export const dynamic = "force-dynamic"

export default async function QuestionsPage() {
  const client = await getServerClient()
  const [univRes, courseRes, questionsRes] = await Promise.all([
    client.api.universities.$get().catch(() => null),
    client.api.courses.$get({ query: {} }).catch(() => null),
    client.api.questions.$get({ query: {} }).catch(() => null),
  ])

  const universities = univRes && univRes.ok ? await univRes.json() : []
  const courses = courseRes && courseRes.ok ? await courseRes.json() : []
  const questions =
    questionsRes && questionsRes.ok ? await questionsRes.json() : []

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <MessageSquareQuote className="size-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              Course Q&amp;A
            </h1>
            <p className="text-sm text-muted-foreground">
              Browse academic questions by course and ask peers for help.
            </p>
          </div>
        </div>
        <AskQuestionButton universities={universities} courses={courses} />
      </div>

      <QuestionCatalogClient
        universities={universities}
        courses={courses}
        initialQuestions={questions}
      />
    </div>
  )
}
