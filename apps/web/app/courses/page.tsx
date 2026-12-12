import { Library } from "lucide-react"
import { CatalogErrorState } from "@/components/catalog-error-state"
import { getServerClient } from "@/lib/server-api-client"
import { CourseDirectoryClient } from "./course-directory-client"
import type { CourseSummary, Department, University } from "./presentation"

export const dynamic = "force-dynamic"

export default async function CoursesPage() {
  let universities: University[] = []
  let departments: Department[] = []
  let courses: CourseSummary[] = []
  let coursesFailed = false

  try {
    const client = await getServerClient()
    const [univRes, deptRes, courseRes] = await Promise.all([
      client.api.universities.$get().catch(() => null),
      client.api.departments.$get({ query: {} }).catch(() => null),
      client.api.courses.$get({ query: {} }).catch(() => null),
    ])

    if (univRes?.ok) {
      try {
        const data = await univRes.json()
        if (Array.isArray(data)) universities = data
      } catch {
        // Keep supporting filter list empty on invalid payload
      }
    }

    if (deptRes?.ok) {
      try {
        const data = await deptRes.json()
        if (Array.isArray(data)) departments = data
      } catch {
        // Keep supporting filter list empty on invalid payload
      }
    }

    if (courseRes?.ok) {
      try {
        const data = await courseRes.json()
        if (Array.isArray(data)) {
          courses = data as CourseSummary[]
        } else {
          coursesFailed = true
        }
      } catch {
        coursesFailed = true
      }
    } else {
      coursesFailed = true
    }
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
          courses={courses}
        />
      )}
    </div>
  )
}
