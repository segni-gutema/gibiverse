"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Button } from "@gibiverse/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@gibiverse/ui/components/dialog"
import { Input } from "@gibiverse/ui/components/input"
import { Label } from "@gibiverse/ui/components/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@gibiverse/ui/components/select"
import { client } from "@gibiverse/api-client"
import {
  COURSE_MATERIAL_TYPES,
  academicPeriodOptions,
  courseMaterialTypeOptions,
  type Course,
  type CourseMaterialType,
  type University,
} from "@gibiverse/shared/types"
import { formatAcademicPeriod } from "@gibiverse/shared/utils"
import { updateCourseMaterialSchema } from "@gibiverse/shared/validation"
import { CoursePicker } from "@/components/course-picker"

export type EditableCourseMaterial = {
  id: string
  title: string
  courseMaterialType: string
  academicPeriod: string
  courseId: string
  universityId: string
  fileName: string
}

function toCourseMaterialType(value: string): CourseMaterialType {
  return COURSE_MATERIAL_TYPES.find((type) => type === value) ?? "other"
}

export function CourseMaterialEditDialog({
  open,
  onOpenChange,
  courseMaterial,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  courseMaterial: EditableCourseMaterial
}) {
  const router = useRouter()
  const [title, setTitle] = React.useState(courseMaterial.title)
  const [courseMaterialType, setCourseMaterialType] =
    React.useState<CourseMaterialType>(
      toCourseMaterialType(courseMaterial.courseMaterialType)
    )
  const [academicPeriod, setAcademicPeriod] = React.useState(
    courseMaterial.academicPeriod
  )
  const [universityId, setUniversityId] = React.useState<string | null>(
    courseMaterial.universityId
  )
  const [courseId, setCourseId] = React.useState<string | null>(
    courseMaterial.courseId
  )

  const [universities, setUniversities] = React.useState<University[] | null>(
    null
  )
  const [courses, setCourses] = React.useState<Course[] | null>(null)
  const [optionsError, setOptionsError] = React.useState(false)
  const [loadAttempt, setLoadAttempt] = React.useState(0)

  const [error, setError] = React.useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const [prevOpen, setPrevOpen] = React.useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) {
      setTitle(courseMaterial.title)
      setCourseMaterialType(
        toCourseMaterialType(courseMaterial.courseMaterialType)
      )
      setAcademicPeriod(courseMaterial.academicPeriod)
      setUniversityId(courseMaterial.universityId)
      setCourseId(courseMaterial.courseId)
      setError(null)
      setIsSubmitting(false)
    }
  }

  const periodOptions = React.useMemo(() => {
    const options = academicPeriodOptions()
    if (
      options.some((option) => option.value === courseMaterial.academicPeriod)
    ) {
      return options
    }
    return [
      {
        value: courseMaterial.academicPeriod,
        label: formatAcademicPeriod(courseMaterial.academicPeriod),
      },
      ...options,
    ]
  }, [courseMaterial.academicPeriod])

  const optionsReady =
    universities !== null && courses !== null && !optionsError
  const isLoadingOptions =
    open && !optionsError && (universities === null || courses === null)

  React.useEffect(() => {
    if (!open) return
    if (universities !== null && courses !== null) return
    if (optionsError) return

    let cancelled = false

    async function loadOptions() {
      try {
        const [universitiesRes, coursesRes] = await Promise.all([
          client.api.universities.$get(),
          client.api.courses.$get({ query: {} }),
        ])
        if (!universitiesRes.ok || !coursesRes.ok) {
          throw new Error("Could not load courses")
        }
        const [universityData, courseData] = await Promise.all([
          universitiesRes.json(),
          coursesRes.json(),
        ])
        if (!cancelled) {
          setUniversities(universityData)
          setCourses(courseData)
          setOptionsError(false)
        }
      } catch {
        if (!cancelled) {
          setOptionsError(true)
        }
      }
    }

    void loadOptions()
    return () => {
      cancelled = true
    }
  }, [open, universities, courses, optionsError, loadAttempt])

  function handleOpenChange(next: boolean) {
    if (!next) {
      setError(null)
    }
    onOpenChange(next)
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validation = updateCourseMaterialSchema.safeParse({
      title,
      courseMaterialType,
      academicPeriod,
      courseId: courseId ?? "",
    })
    if (!validation.success) {
      setError(
        validation.error.issues[0]?.message ?? "Please check the form fields."
      )
      return
    }

    setIsSubmitting(true)
    setError(null)
    try {
      const res = await client.api["course-materials"][":id"].$patch({
        param: { id: courseMaterial.id },
        json: validation.data,
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string
        } | null
        throw new Error(body?.error || "Could not update course material")
      }
      handleOpenChange(false)
      router.refresh()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update course material"
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit Course Material</DialogTitle>
          <DialogDescription>
            Update the Course Material metadata. The uploaded file cannot be
            replaced.
          </DialogDescription>
        </DialogHeader>

        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-2">
            <Label htmlFor="edit-course-material-title">Title</Label>
            <Input
              id="edit-course-material-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Midterm Exam 2024"
              required
            />
          </div>

          <CoursePicker
            universities={universities ?? []}
            courses={courses ?? []}
            universityId={universityId}
            courseId={courseId}
            onUniversityChange={(next) => {
              setUniversityId(next)
              setCourseId(null)
            }}
            onCourseChange={setCourseId}
            disabled={!optionsReady}
          />

          {isLoadingOptions ? (
            <p className="text-xs text-muted-foreground">
              Loading universities and courses…
            </p>
          ) : null}

          {optionsError ? (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              <span>Could not load universities and courses.</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setOptionsError(false)
                  setLoadAttempt((attempt) => attempt + 1)
                }}
              >
                Retry
              </Button>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-course-material-type">
                Course Material Type
              </Label>
              <Select
                value={courseMaterialType}
                onValueChange={(value) => {
                  if (value) {
                    setCourseMaterialType(toCourseMaterialType(value))
                  }
                }}
              >
                <SelectTrigger
                  id="edit-course-material-type"
                  className="w-full"
                  data-testid="edit-course-material-type-trigger"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {courseMaterialTypeOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-academic-period">Academic Period</Label>
              <Select
                value={academicPeriod}
                onValueChange={(value) => {
                  if (value) setAcademicPeriod(value)
                }}
              >
                <SelectTrigger
                  id="edit-academic-period"
                  className="w-full"
                  data-testid="edit-academic-period-trigger"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {periodOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            Uploaded file{" "}
            <span className="font-medium text-foreground">
              {courseMaterial.fileName}
            </span>{" "}
            cannot be replaced. Delete this Course Material and upload a new
            file to change the binary.
          </p>

          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => handleOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving…" : "Save Changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
