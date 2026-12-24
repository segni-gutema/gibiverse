"use client"

import * as React from "react"
import { BookOpen } from "lucide-react"
import { Combobox } from "@gibiverse/ui/components/combobox"
import { Label } from "@gibiverse/ui/components/label"
import { cn } from "@gibiverse/ui/lib/utils"
import type { Department } from "@gibiverse/shared/types"

export type DepartmentComboboxProps = {
  departments: Department[]
  universityId: string | null
  value: string | null
  onChange: (value: string | null) => void
  id?: string
  label?: string
  placeholder?: string
  disabled?: boolean
  className?: string
  testId?: string
}

export function DepartmentCombobox({
  departments,
  universityId,
  value,
  onChange,
  id,
  label = "Department",
  placeholder,
  disabled = false,
  className,
  testId = "department-combobox",
}: DepartmentComboboxProps) {
  const generatedId = React.useId()
  const inputId = id ?? generatedId
  const [query, setQuery] = React.useState("")

  const isDisabled = disabled || !universityId
  const previousUniversityId = React.useRef(universityId)

  React.useEffect(() => {
    if (previousUniversityId.current === universityId) return
    previousUniversityId.current = universityId
    if (value) onChange(null)
  }, [universityId, value, onChange])

  const options = React.useMemo(() => {
    if (!universityId) return []
    const normalized = query.trim().toLowerCase()
    return departments
      .filter((department) => department.universityId === universityId)
      .filter((department) =>
        normalized ? department.name.toLowerCase().includes(normalized) : true
      )
      .map((department) => ({
        value: department.id,
        label: department.name,
      }))
  }, [departments, universityId, query])

  return (
    <div
      className={cn("flex min-w-0 flex-col gap-1.5 sm:w-64", className)}
      data-testid={`${testId}-field`}
    >
      <Label
        htmlFor={inputId}
        className="flex items-center gap-1.5 text-xs font-semibold text-foreground/80"
      >
        <BookOpen className="size-3.5 text-primary" />
        <span>{label}</span>
      </Label>
      <Combobox
        id={inputId}
        options={options}
        value={value}
        onValueChange={onChange}
        query={query}
        onQueryChange={setQuery}
        placeholder={
          placeholder ??
          (isDisabled ? "Choose a university first" : "Select department")
        }
        disabled={isDisabled}
        emptyMessage="No departments found"
        aria-label={label}
        data-testid={testId}
      />
    </div>
  )
}
