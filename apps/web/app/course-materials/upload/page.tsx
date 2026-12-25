import { UploadCourseMaterialButton } from "@/components/upload-course-material-button"
import { getServerClient } from "@/lib/server-api-client"
import type { University } from "@gibiverse/shared/types"

export const dynamic = "force-dynamic"

function firstParam(value: string | string[] | undefined): string | undefined {
  if (typeof value === "string") return value.trim() || undefined
  if (Array.isArray(value)) return value[0]?.trim() || undefined
  return undefined
}

export default async function CourseMaterialsUploadPage({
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
        <h1 className="text-2xl font-bold text-foreground">
          Upload Course Material
        </h1>
        <p className="text-sm text-muted-foreground">
          Share academic course materials with your course.
        </p>
      </div>
      <UploadCourseMaterialButton
        universities={universities}
        autoOpen
        initialCourseId={initialCourseId}
        initialUniversityId={initialUniversityId}
      />
    </div>
  )
}
