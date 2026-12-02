import { UploadCourseMaterialButton } from "@/components/upload-course-material-button"
import { getServerClient } from "@/lib/server-api-client"

export const dynamic = "force-dynamic"

export default async function CourseMaterialsUploadPage() {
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
        <h1 className="text-2xl font-bold text-foreground">
          Upload Course Material
        </h1>
        <p className="text-sm text-muted-foreground">
          Share academic course materials with your course.
        </p>
      </div>
      <UploadCourseMaterialButton
        universities={universities}
        courses={courses}
        autoOpen
      />
    </div>
  )
}
