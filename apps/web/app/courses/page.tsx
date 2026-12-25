import { Library } from "lucide-react"
import { CatalogErrorState } from "@/components/catalog-error-state"
import {
  getServerClient,
  readJsonArrayOrEmpty,
  readOffsetPageStrict,
} from "@/lib/server-api-client"
import { CourseDirectoryClient } from "./course-directory-client"
import {
  DEFAULT_COURSE_DIRECTORY_FILTERS,
  COURSE_DIRECTORY_PAGE_SIZE,
  parseCourseDirectorySearchParams,
  type CourseSummary,
  type Department,
  type University,
} from "./presentation"
import type { OffsetPage } from "@gibiverse/shared/types"

export const dynamic = "force-dynamic"

export default async function CoursesPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>
} = {}) {
  const initialFilters = parseCourseDirectorySearchParams(
    searchParams ? await searchParams : {}
  )

  let universities: University[] = []
  let departments: Department[] = []
  let initialPage: OffsetPage<CourseSummary> = {
    items: [],
    page: initialFilters.page,
    pageSize: COURSE_DIRECTORY_PAGE_SIZE,
    total: 0,
    totalPages: 1,
    hasMore: false,
  }
  let coursesFailed: boolean

  try {
    const client = await getServerClient()
    const [univRes, deptRes, courseRes] = await Promise.all([
      client.api.universities.$get().catch(() => null),
      client.api.departments.$get({ query: {} }).catch(() => null),
      client.api.courses
        .$get({
          query: {
            q: initialFilters.q || undefined,
            universityId: initialFilters.universityId || undefined,
            departmentId: initialFilters.departmentId || undefined,
            sort: initialFilters.sort,
            page: String(initialFilters.page),
            pageSize: String(COURSE_DIRECTORY_PAGE_SIZE),
          },
        })
        .catch(() => null),
    ])

    const [parsedUniversities, parsedDepartments, parsedCourses] =
      await Promise.all([
        readJsonArrayOrEmpty<University>(univRes),
        readJsonArrayOrEmpty<Department>(deptRes),
        readOffsetPageStrict<CourseSummary>(courseRes),
      ])

    universities = parsedUniversities
    departments = parsedDepartments
    initialPage = parsedCourses.data
    coursesFailed = parsedCourses.failed
  } catch {
    coursesFailed = true
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-8 flex items-start gap-3">
        <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Library className="size-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Course Directory
          </h1>
          <p className="text-sm text-muted-foreground">
            Browse courses, explore materials, and participate in academic
            Q&amp;A.
          </p>
        </div>
      </div>

      {coursesFailed ? (
        <CatalogErrorState
          title="Could not load Courses"
          description="We couldn't reach the server to load the latest Courses. Please refresh the page or try again in a moment."
          retryHref="/courses"
          testId="courses-error-state"
        />
      ) : (
        <CourseDirectoryClient
          universities={universities}
          departments={departments}
          initialPage={initialPage}
          initialFilters={initialFilters ?? DEFAULT_COURSE_DIRECTORY_FILTERS}
        />
      )}
    </div>
  )
}
