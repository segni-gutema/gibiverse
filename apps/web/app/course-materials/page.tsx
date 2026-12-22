import { BookOpen } from "lucide-react"
import { CatalogErrorState } from "@/components/catalog-error-state"
import { UploadCourseMaterialButton } from "@/components/upload-course-material-button"
import {
  getServerClient,
  readJsonArrayOrEmpty,
  readKeysetPageStrict,
} from "@/lib/server-api-client"
import { CourseMaterialCatalogClient } from "./course-material-catalog-client"
import {
  parseCourseMaterialSearchParams,
  type CatalogCourseMaterial,
} from "./presentation"
import type { Course, KeysetPage, University } from "@gibiverse/shared/types"

export const dynamic = "force-dynamic"

export default async function CourseMaterialsPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>
} = {}) {
  const initialFilters = parseCourseMaterialSearchParams(
    searchParams ? await searchParams : {}
  )

  let universities: University[] = []
  let courses: Course[] = []
  let initialPage: KeysetPage<CatalogCourseMaterial> = {
    items: [],
    nextCursor: null,
    hasMore: false,
  }
  let materialsFailed: boolean

  try {
    const client = await getServerClient()
    const [univRes, courseRes, materialsRes] = await Promise.all([
      client.api.universities.$get().catch(() => null),
      client.api.courses.$get({ query: {} }).catch(() => null),
      client.api["course-materials"]
        .$get({
          query: {
            courseMaterialType: initialFilters.courseMaterialType || undefined,
            universityId: initialFilters.universityId || undefined,
            departmentId: initialFilters.departmentId || undefined,
            courseId: initialFilters.courseId || undefined,
            sort: initialFilters.sort,
          },
        })
        .catch(() => null),
    ])

    const [parsedUniversities, parsedCourses, parsedMaterials] =
      await Promise.all([
        readJsonArrayOrEmpty<University>(univRes),
        readJsonArrayOrEmpty<Course>(courseRes),
        readKeysetPageStrict<CatalogCourseMaterial>(materialsRes),
      ])

    universities = parsedUniversities
    courses = parsedCourses
    initialPage = parsedMaterials.data
    materialsFailed = parsedMaterials.failed
  } catch {
    materialsFailed = true
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <BookOpen className="size-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              Course Materials
            </h1>
            <p className="text-sm text-muted-foreground">
              Explore past exams, lecture notes, slides, and assignments across
              courses.
            </p>
          </div>
        </div>
        <UploadCourseMaterialButton
          universities={universities}
          courses={courses}
        />
      </div>

      {materialsFailed ? (
        <CatalogErrorState
          title="Could not load Course Materials"
          description="We couldn't reach the server to load the latest Course Materials. Please refresh the page or try again in a moment."
          retryHref="/course-materials"
          testId="course-materials-error-state"
        />
      ) : (
        <CourseMaterialCatalogClient
          universities={universities}
          courses={courses}
          initialCourseMaterials={initialPage.items}
          initialNextCursor={initialPage.nextCursor}
          initialHasMore={initialPage.hasMore}
          initialFilters={initialFilters}
        />
      )}
    </div>
  )
}
