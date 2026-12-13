import { MessageSquareQuote } from "lucide-react"
import { AskQuestionButton } from "@/components/ask-question-button"
import { CatalogErrorState } from "@/components/catalog-error-state"
import {
  getServerClient,
  readJsonArrayOrEmpty,
  readJsonArrayStrict,
} from "@/lib/server-api-client"
import { QuestionCatalogClient } from "./question-catalog-client"
import type { CatalogQuestion } from "./presentation"
import type { Course, University } from "@gibiverse/shared/types"

export const dynamic = "force-dynamic"

export default async function QuestionsPage() {
  let universities: University[] = []
  let courses: Course[] = []
  let questions: CatalogQuestion[] = []
  let questionsFailed: boolean

  try {
    const client = await getServerClient()
    const [univRes, courseRes, questionsRes] = await Promise.all([
      client.api.universities.$get().catch(() => null),
      client.api.courses.$get({ query: {} }).catch(() => null),
      client.api.questions.$get({ query: {} }).catch(() => null),
    ])

    const [parsedUniversities, parsedCourses, parsedQuestions] =
      await Promise.all([
        readJsonArrayOrEmpty<University>(univRes),
        readJsonArrayOrEmpty<Course>(courseRes),
        readJsonArrayStrict<CatalogQuestion>(questionsRes),
      ])

    universities = parsedUniversities
    courses = parsedCourses
    questions = parsedQuestions.data
    questionsFailed = parsedQuestions.failed
  } catch {
    questionsFailed = true
  }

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

      {questionsFailed ? (
        <CatalogErrorState
          title="Could not load Questions"
          description="We couldn't reach the server to load the latest Questions. Please refresh the page or try again in a moment."
          retryHref="/questions"
          testId="questions-error-state"
        />
      ) : (
        <QuestionCatalogClient
          universities={universities}
          courses={courses}
          initialQuestions={questions}
        />
      )}
    </div>
  )
}
