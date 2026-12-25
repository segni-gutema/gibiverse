import { notFound } from "next/navigation"
import {
  getServerClient,
  readJsonArrayOrEmpty,
  readKeysetPageStrict,
} from "@/lib/server-api-client"
import { CourseDetailsClient } from "./course-details-client"
import type {
  CourseDetailsData,
  CourseMaterialSummary,
  KeysetPage,
  QuestionSummary,
  University,
} from "@gibiverse/shared/types"

export const dynamic = "force-dynamic"

const HUB_MATERIALS_PAGE_SIZE = 18
const HUB_QUESTIONS_PAGE_SIZE = 20

export default async function CourseDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
  const { id } = await params
  const query = searchParams ? await searchParams : {}
  const rawTab = Array.isArray(query.tab) ? query.tab[0] : query.tab
  const initialTab: "materials" | "qa" =
    rawTab?.trim() === "qa" ? "qa" : "materials"

  let course: CourseDetailsData | null = null
  let universities: University[] = []
  let initialMaterials: KeysetPage<CourseMaterialSummary> | null = null
  let initialQuestions: KeysetPage<QuestionSummary> | null = null

  try {
    const client = await getServerClient()
    const [courseRes, univRes, materialsRes, questionsRes] = await Promise.all([
      client.api.courses[":id"].$get({ param: { id } }).catch(() => null),
      client.api.universities.$get().catch(() => null),
      initialTab === "materials"
        ? client.api["course-materials"]
            .$get({
              query: {
                courseId: id,
                limit: String(HUB_MATERIALS_PAGE_SIZE),
              },
            })
            .catch(() => null)
        : Promise.resolve(null),
      initialTab === "qa"
        ? client.api.questions
            .$get({
              query: {
                courseId: id,
                limit: String(HUB_QUESTIONS_PAGE_SIZE),
              },
            })
            .catch(() => null)
        : Promise.resolve(null),
    ])

    if (!courseRes || !courseRes.ok) {
      notFound()
    }

    course = (await courseRes.json()) as CourseDetailsData
    universities = await readJsonArrayOrEmpty<University>(univRes)

    if (initialTab === "materials") {
      const parsed =
        await readKeysetPageStrict<CourseMaterialSummary>(materialsRes)
      initialMaterials = parsed.failed ? null : parsed.data
    } else {
      const parsed = await readKeysetPageStrict<QuestionSummary>(questionsRes)
      initialQuestions = parsed.failed ? null : parsed.data
    }
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "digest" in err &&
      typeof (err as { digest: string }).digest === "string" &&
      (err as { digest: string }).digest.startsWith("NEXT_NOT_FOUND")
    ) {
      throw err
    }
    notFound()
  }

  if (!course) {
    notFound()
  }

  return (
    <CourseDetailsClient
      course={course}
      universities={universities}
      initialTab={initialTab}
      initialMaterials={initialMaterials}
      initialQuestions={initialQuestions}
    />
  )
}
