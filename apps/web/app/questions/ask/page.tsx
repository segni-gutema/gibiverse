import { AskQuestionButton } from "@/components/ask-question-button"
import { getServerClient } from "@/lib/server-api-client"

export const dynamic = "force-dynamic"

export default async function AskQuestionPage() {
  const client = await getServerClient()
  const [univRes, courseRes] = await Promise.all([
    client.api.universities.$get().catch(() => null),
    client.api.courses.$get({ query: {} }).catch(() => null),
  ])

  const universities = univRes && univRes.ok ? await univRes.json() : []
  const courses = courseRes && courseRes.ok ? await courseRes.json() : []

  return (
    <div className="mx-auto flex max-w-7xl flex-col items-start gap-4 px-4 py-12 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Ask a Question</h1>
        <p className="text-sm text-muted-foreground">
          Post an academic question tied to a course.
        </p>
      </div>
      <AskQuestionButton
        universities={universities}
        courses={courses}
        autoOpen
      />
    </div>
  )
}
