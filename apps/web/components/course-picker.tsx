"use client"

import * as React from "react"
import { UniversityCombobox } from "@/components/university-combobox"
import { CourseCombobox } from "@/components/course-combobox"
import type { University } from "@gibiverse/shared/types"

export type CoursePickerProps = {
  universities: University[]
  universityId?: string | null
  courseId?: string | null
  onUniversityChange?: (universityId: string | null) => void
  onCourseChange?: (courseId: string | null) => void
  disabled?: boolean
  /** Optional pre-resolved label for the selected course. */
  selectedCourseLabel?: string | null
}

export function CoursePicker({
  universities,
  universityId: controlledUniversityId,
  courseId: controlledCourseId,
  onUniversityChange,
  onCourseChange,
  disabled = false,
  selectedCourseLabel,
}: CoursePickerProps) {
  const [uncontrolledUniversityId, setUncontrolledUniversityId] =
    React.useState<string | null>(null)
  const [uncontrolledCourseId, setUncontrolledCourseId] = React.useState<
    string | null
  >(null)

  const universityId =
    controlledUniversityId !== undefined
      ? controlledUniversityId
      : uncontrolledUniversityId
  const courseId =
    controlledCourseId !== undefined ? controlledCourseId : uncontrolledCourseId

  const handleUniversityChange = (next: string | null) => {
    if (controlledUniversityId === undefined) {
      setUncontrolledUniversityId(next)
    }
    if (controlledCourseId === undefined) {
      setUncontrolledCourseId(null)
    }
    onUniversityChange?.(next)
    onCourseChange?.(null)
  }

  const handleCourseChange = (next: string | null) => {
    if (controlledCourseId === undefined) {
      setUncontrolledCourseId(next)
    }
    onCourseChange?.(next)
  }

  return (
    <div
      className="flex flex-col gap-4 sm:flex-row sm:items-end"
      data-testid="course-picker"
    >
      <UniversityCombobox
        universities={universities}
        value={universityId}
        onChange={handleUniversityChange}
        disabled={disabled}
        placeholder="Select university"
      />
      <CourseCombobox
        universityId={universityId}
        value={courseId}
        onChange={handleCourseChange}
        selectedLabel={selectedCourseLabel}
        disabled={disabled}
      />
    </div>
  )
}
