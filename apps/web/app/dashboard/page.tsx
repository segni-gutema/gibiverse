import {
  DASHBOARD_PAGE_SIZE,
  type DashboardAnswerItem,
  type DashboardCourseMaterialItem,
  type DashboardListResponse,
  type DashboardQuestionItem,
} from "@gibiverse/shared/types"
import { CatalogErrorState } from "@/components/catalog-error-state"
import { getServerClient } from "@/lib/server-api-client"
import { DashboardClient } from "./dashboard-client"
import {
  emptyDashboardList,
  parseDashboardAnswersParams,
  parseDashboardMaterialsParams,
  parseDashboardQuestionsParams,
  parseDashboardTab,
  type DashboardInitialData,
} from "./presentation"

export const dynamic = "force-dynamic"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const params = await searchParams
  const activeTab = parseDashboardTab(params.tab)

  const materialsFilters = parseDashboardMaterialsParams(params)
  const questionsFilters = parseDashboardQuestionsParams(params)
  const answersFilters = parseDashboardAnswersParams(params)

  let initialData: DashboardInitialData
  let failed = false

  try {
    const client = await getServerClient()

    if (activeTab === "questions") {
      const res = await client.api.dashboard.questions
        .$get({
          query: {
            q: questionsFilters.q || undefined,
            course: questionsFilters.course || undefined,
            status: questionsFilters.status,
            sort: questionsFilters.sort,
            page: String(questionsFilters.page),
            pageSize: String(DASHBOARD_PAGE_SIZE),
          },
        })
        .catch(() => null)
      if (!res?.ok) {
        failed = true
        initialData = {
          tab: "questions",
          data: emptyDashboardList<DashboardQuestionItem>(
            questionsFilters.page
          ),
        }
      } else {
        const data =
          (await res.json()) as DashboardListResponse<DashboardQuestionItem>
        initialData = { tab: "questions", data }
      }
    } else if (activeTab === "answers") {
      const res = await client.api.dashboard.answers
        .$get({
          query: {
            q: answersFilters.q || undefined,
            course: answersFilters.course || undefined,
            status: answersFilters.status,
            sort: answersFilters.sort,
            page: String(answersFilters.page),
            pageSize: String(DASHBOARD_PAGE_SIZE),
          },
        })
        .catch(() => null)
      if (!res?.ok) {
        failed = true
        initialData = {
          tab: "answers",
          data: emptyDashboardList<DashboardAnswerItem>(answersFilters.page),
        }
      } else {
        const data =
          (await res.json()) as DashboardListResponse<DashboardAnswerItem>
        initialData = { tab: "answers", data }
      }
    } else {
      const res = await client.api.dashboard["course-materials"]
        .$get({
          query: {
            q: materialsFilters.q || undefined,
            course: materialsFilters.course || undefined,
            type:
              materialsFilters.type !== "all"
                ? materialsFilters.type
                : undefined,
            sort: materialsFilters.sort,
            page: String(materialsFilters.page),
            pageSize: String(DASHBOARD_PAGE_SIZE),
          },
        })
        .catch(() => null)
      if (!res?.ok) {
        failed = true
        initialData = {
          tab: "materials",
          data: emptyDashboardList<DashboardCourseMaterialItem>(
            materialsFilters.page
          ),
        }
      } else {
        const data =
          (await res.json()) as DashboardListResponse<DashboardCourseMaterialItem>
        initialData = { tab: "materials", data }
      }
    }
  } catch {
    failed = true
    initialData = {
      tab: "materials",
      data: emptyDashboardList<DashboardCourseMaterialItem>(1),
    }
  }

  if (failed) {
    return (
      <CatalogErrorState
        title="Could not load Dashboard"
        description="We couldn't reach the server to load your contributions. Please refresh the page or try again in a moment."
        retryHref="/dashboard"
        testId="dashboard-error-state"
      />
    )
  }

  return (
    <DashboardClient
      initialData={initialData}
      initialMaterialsFilters={materialsFilters}
      initialQuestionsFilters={questionsFilters}
      initialAnswersFilters={answersFilters}
    />
  )
}
