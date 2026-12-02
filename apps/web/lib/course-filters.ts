import type { Course } from "@gibiverse/shared/types"

/** Pure helper: courses belonging to a university (empty when no university). */
export function filterCoursesByUniversity(
  courses: Course[],
  universityId: string | null | undefined
): Course[] {
  if (!universityId) return []
  return courses.filter((course) => course.universityId === universityId)
}
