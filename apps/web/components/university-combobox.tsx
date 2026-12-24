"use client"

import * as React from "react"
import { GraduationCap } from "lucide-react"
import { Combobox } from "@gibiverse/ui/components/combobox"
import { Label } from "@gibiverse/ui/components/label"
import { cn } from "@gibiverse/ui/lib/utils"
import type { University } from "@gibiverse/shared/types"

export type UniversityComboboxProps = {
  universities: University[]
  value: string | null
  onChange: (value: string | null) => void
  id?: string
  label?: string
  placeholder?: string
  disabled?: boolean
  className?: string
  testId?: string
}

export function UniversityCombobox({
  universities,
  value,
  onChange,
  id,
  label = "University",
  placeholder = "Select university",
  disabled = false,
  className,
  testId = "university-combobox",
}: UniversityComboboxProps) {
  const generatedId = React.useId()
  const inputId = id ?? generatedId
  const [query, setQuery] = React.useState("")

  const options = React.useMemo(() => {
    const normalized = query.trim().toLowerCase()
    const matched = normalized
      ? universities.filter((university) =>
          university.name.toLowerCase().includes(normalized)
        )
      : universities
    return matched.map((university) => ({
      value: university.id,
      label: university.name,
    }))
  }, [universities, query])

  return (
    <div
      className={cn("flex min-w-0 flex-col gap-1.5 sm:w-64", className)}
      data-testid={`${testId}-field`}
    >
      <Label
        htmlFor={inputId}
        className="flex items-center gap-1.5 text-xs font-semibold text-foreground/80"
      >
        <GraduationCap className="size-3.5 text-primary" />
        <span>{label}</span>
      </Label>
      <Combobox
        id={inputId}
        options={options}
        value={value}
        onValueChange={onChange}
        query={query}
        onQueryChange={setQuery}
        placeholder={placeholder}
        disabled={disabled}
        emptyMessage="No universities found"
        aria-label={label}
        data-testid={testId}
      />
    </div>
  )
}
