import { AskQuestionButton } from "@/components/ask-question-button"
import { getServerClient } from "@/lib/server-api-client"
import type { University } from "@gibiverse/shared/types"

export const dynamic = "force-dynamic"

function firstParam(value: string | string[] | undefined): string | undefined {
  if (typeof value === "string") return value.trim() || undefined
  if (Array.isArray(value)) return value[0]?.trim() || undefined
  return undefined
}

export default async function AskQuestionPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>
} = {}) {
  const params = searchParams ? await searchParams : {}
  const initialCourseId = firstParam(params.courseId)
  const initialUniversityId = firstParam(params.universityId)

  let universities: University[] = []
  try {
    const client = await getServerClient()
    const univRes = await client.api.universities.$get().catch(() => null)
    if (univRes && univRes.ok) {
      universities = await univRes.json()
    }
  } catch {
    universities = []
  }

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
        autoOpen
        initialCourseId={initialCourseId}
        initialUniversityId={initialUniversityId}
      />
    </div>
  )
}
