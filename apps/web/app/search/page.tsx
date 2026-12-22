import { Search } from "lucide-react"
import { CatalogErrorState } from "@/components/catalog-error-state"
import {
  getServerClient,
  readJsonArrayOrEmpty,
  readJsonObjectStrict,
} from "@/lib/server-api-client"
import {
  courseMaterialTypeSchema,
  searchSortSchema,
  type Course,
  type Department,
  type University,
} from "@gibiverse/shared/types"
import {
  buildSearchPageUrl,
  emptySearchResponse,
  parseSearchPage,
  type SearchFilterParams,
  type SearchResponse,
  type SearchType,
} from "./presentation"
import { SearchClient } from "./search-client"

export const dynamic = "force-dynamic"

type SearchPageProps = {
  searchParams: Promise<{
    q?: string
    type?: string
    universityId?: string
    departmentId?: string
    courseId?: string
    courseMaterialType?: string
    unanswered?: string
    sort?: string
    page?: string
  }>
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const params = await searchParams
  const query = params.q?.trim() || ""
  const rawType = params.type?.trim()
  const type: SearchType =
    rawType === "course-materials" ||
    rawType === "questions" ||
    rawType === "courses"
      ? rawType
      : "all"

  const parsedMaterialType = courseMaterialTypeSchema.safeParse(
    params.courseMaterialType?.trim()
  )
  const parsedSort = searchSortSchema.safeParse(params.sort?.trim())
  const page = type === "all" ? 1 : parseSearchPage(params.page)
  const unanswered =
    type === "questions" && params.unanswered?.trim().toLowerCase() === "true"

  const initialFilters: SearchFilterParams = {
    universityId: type !== "all" ? params.universityId?.trim() || null : null,
    departmentId:
      type === "courses" ? params.departmentId?.trim() || null : null,
    courseId:
      type === "course-materials" || type === "questions"
        ? params.courseId?.trim() || null
        : null,
    courseMaterialType:
      type === "course-materials" && parsedMaterialType.success
        ? parsedMaterialType.data
        : null,
    unanswered: type === "questions" ? unanswered : null,
    sort: type !== "all" && parsedSort.success ? parsedSort.data : null,
    page: type === "all" ? null : page,
  }

  let data: SearchResponse = emptySearchResponse(type)
  let universities: University[] = []
  let departments: Department[] = []
  let courses: Course[] = []
  let searchFailed = false

  try {
    const client = await getServerClient()
    const [univRes, deptRes, courseRes, searchRes] = await Promise.all([
      client.api.universities.$get().catch(() => null),
      client.api.departments.$get({ query: {} }).catch(() => null),
      client.api.courses.$get({ query: {} }).catch(() => null),
      query
        ? client.api.search
            .$get({
              query: {
                q: query,
                type,
                universityId: initialFilters.universityId || undefined,
                departmentId: initialFilters.departmentId || undefined,
                courseId: initialFilters.courseId || undefined,
                courseMaterialType: parsedMaterialType.success
                  ? parsedMaterialType.data
                  : undefined,
                unanswered: unanswered ? "true" : undefined,
                sort: parsedSort.success ? parsedSort.data : undefined,
                page: type === "all" ? undefined : String(page),
              },
            })
            .catch(() => null)
        : Promise.resolve(null),
    ])

    const [parsedUniversities, parsedDepartments, parsedCourses] =
      await Promise.all([
        readJsonArrayOrEmpty<University>(univRes),
        readJsonArrayOrEmpty<Department>(deptRes),
        readJsonArrayOrEmpty<Course>(courseRes),
      ])

    universities = parsedUniversities
    departments = parsedDepartments
    courses = parsedCourses

    if (query) {
      const parsedSearch = await readJsonObjectStrict<SearchResponse>(searchRes)
      if (parsedSearch.failed || !parsedSearch.data) {
        searchFailed = true
      } else {
        data = parsedSearch.data
      }
    }
  } catch {
    if (query) {
      searchFailed = true
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex items-center gap-3">
        <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Search className="size-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Platform Search
          </h1>
          <p className="text-sm text-muted-foreground">
            Search course materials, questions, and courses across the platform.
          </p>
        </div>
      </div>

      {searchFailed ? (
        <CatalogErrorState
          title="Could not load Search results"
          description="We couldn't reach the server to complete your search. Please refresh the page or try again in a moment."
          retryHref={buildSearchPageUrl(query, type, initialFilters)}
          testId="search-error-state"
        />
      ) : (
        <SearchClient
          initialQuery={query}
          initialType={type}
          initialData={data}
          initialFilters={initialFilters}
          universities={universities}
          departments={departments}
          courses={courses}
        />
      )}
    </div>
  )
}
