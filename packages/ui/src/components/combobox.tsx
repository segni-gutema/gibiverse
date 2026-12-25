"use client"

import * as React from "react"
import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox"
import { Check, ChevronsUpDown, Loader2, X } from "lucide-react"
import { cn } from "cn"

export type ComboboxOption = {
  value: string
  label: string
  hint?: string
}

export type ComboboxProps = {
  id?: string
  options: readonly ComboboxOption[]
  value: string | null
  onValueChange: (value: string | null) => void
  /** Label for the current value when it is not present in `options`. */
  selectedLabel?: string | null
  /** Controlled search query. */
  query?: string
  onQueryChange?: (query: string) => void
  onOpenChange?: (open: boolean) => void
  placeholder?: string
  disabled?: boolean
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  hasMore?: boolean
  loadingMessage?: string
  emptyMessage?: string
  truncationMessage?: string
  clearable?: boolean
  className?: string
  inputClassName?: string
  "data-testid"?: string
  "aria-label"?: string
}

export function Combobox({
  id,
  options,
  value,
  onValueChange,
  selectedLabel,
  query: controlledQuery,
  onQueryChange,
  onOpenChange,
  placeholder = "Select…",
  disabled = false,
  loading = false,
  error = null,
  onRetry,
  hasMore = false,
  loadingMessage = "Loading…",
  emptyMessage = "No matches found",
  truncationMessage = "Showing first 20 matches — keep typing to narrow",
  clearable = true,
  className,
  inputClassName,
  "data-testid": testId,
  "aria-label": ariaLabel,
}: ComboboxProps) {
  const [uncontrolledQuery, setUncontrolledQuery] = React.useState("")
  const [open, setOpen] = React.useState(false)
  const query = controlledQuery ?? uncontrolledQuery

  const updateQuery = React.useCallback(
    (next: string) => {
      if (controlledQuery === undefined) {
        setUncontrolledQuery(next)
      }
      onQueryChange?.(next)
    },
    [controlledQuery, onQueryChange]
  )

  const items = React.useMemo(
    () =>
      ComboboxPrimitive.createItems(options, {
        getValue: (option) => option.value,
        getLabel: (option) => option.label,
      }),
    [options]
  )

  const selectedOption = options.find((option) => option.value === value)
  const displayLabel = selectedOption?.label ?? selectedLabel ?? ""
  const inputValue = open ? query : displayLabel

  return (
    <ComboboxPrimitive.Root
      items={items}
      value={value}
      onValueChange={(next) => {
        onValueChange(next)
        updateQuery("")
      }}
      inputValue={inputValue}
      onInputValueChange={(next) => {
        if (open) updateQuery(next)
      }}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen)
        updateQuery("")
        onOpenChange?.(nextOpen)
      }}
      filter={null}
      disabled={disabled}
    >
      <ComboboxPrimitive.InputGroup
        className={cn(
          "relative flex h-8 w-full items-center gap-1 rounded-lg border border-input bg-transparent pr-1.5 pl-2.5 text-sm transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30 data-disabled:cursor-not-allowed data-disabled:bg-input/50 data-disabled:opacity-50",
          className
        )}
      >
        <ComboboxPrimitive.Input
          id={id}
          placeholder={placeholder}
          aria-label={ariaLabel}
          className={cn(
            "min-w-0 flex-1 bg-transparent py-1 text-sm outline-none placeholder:text-muted-foreground",
            inputClassName
          )}
          data-testid={testId}
        />
        {loading ? (
          <Loader2
            className="size-3.5 shrink-0 animate-spin text-muted-foreground"
            data-testid={testId ? `${testId}-loading` : undefined}
          />
        ) : null}
        {clearable && value && !disabled ? (
          <ComboboxPrimitive.Clear
            className="flex size-5 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="Clear selection"
            data-testid={testId ? `${testId}-clear` : undefined}
          >
            <X className="size-3.5" />
          </ComboboxPrimitive.Clear>
        ) : null}
        <ComboboxPrimitive.Trigger
          className="flex size-5 shrink-0 items-center justify-center rounded-md text-muted-foreground/80 transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none"
          aria-label="Toggle options"
          data-testid={testId ? `${testId}-trigger` : undefined}
        >
          <ChevronsUpDown className="size-3.5" />
        </ComboboxPrimitive.Trigger>
      </ComboboxPrimitive.InputGroup>

      <ComboboxPrimitive.Portal>
        <ComboboxPrimitive.Positioner
          side="bottom"
          sideOffset={4}
          align="start"
          className="isolate z-50"
        >
          <ComboboxPrimitive.Popup
            className="w-(--anchor-width) min-w-[15rem] origin-(--transform-origin) overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-md outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
            data-testid={testId ? `${testId}-listbox` : undefined}
          >
            {loading && options.length === 0 ? (
              <div
                className="flex items-center gap-2 px-2.5 py-2 text-sm text-muted-foreground"
                data-testid={testId ? `${testId}-loading-message` : undefined}
              >
                <Loader2 className="size-3.5 animate-spin" />
                <span>{loadingMessage}</span>
              </div>
            ) : error ? (
              <div
                role="alert"
                className="flex flex-col items-start gap-1.5 px-2.5 py-2 text-sm"
                data-testid={testId ? `${testId}-error` : undefined}
              >
                <span className="text-destructive">{error}</span>
                {onRetry ? (
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={onRetry}
                    className="text-xs font-medium text-primary underline underline-offset-2"
                    data-testid={testId ? `${testId}-retry` : undefined}
                  >
                    Try again
                  </button>
                ) : null}
              </div>
            ) : options.length === 0 ? (
              <div
                className="px-2.5 py-2 text-sm text-muted-foreground"
                data-testid={testId ? `${testId}-empty` : undefined}
              >
                {emptyMessage}
              </div>
            ) : (
              <ComboboxPrimitive.List className="max-h-64 overflow-y-auto overscroll-contain p-1">
                {(option: ComboboxOption) => (
                  <ComboboxPrimitive.Item
                    key={option.value}
                    value={option.value}
                    className="relative flex w-full cursor-default items-start justify-between gap-2 rounded-md py-1.5 pr-2 pl-2 text-left text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                    data-testid={
                      testId ? `${testId}-option-${option.value}` : undefined
                    }
                  >
                    <span className="min-w-0">
                      <span className="block truncate">{option.label}</span>
                      {option.hint ? (
                        <span className="block truncate text-xs text-muted-foreground">
                          {option.hint}
                        </span>
                      ) : null}
                    </span>
                    <ComboboxPrimitive.ItemIndicator className="mt-0.5 flex size-3.5 shrink-0 items-center justify-center text-primary">
                      <Check className="size-3.5" />
                    </ComboboxPrimitive.ItemIndicator>
                  </ComboboxPrimitive.Item>
                )}
              </ComboboxPrimitive.List>
            )}

            {hasMore && !loading && !error && options.length > 0 ? (
              <p
                className="border-t border-border px-2.5 py-1.5 text-[11px] text-muted-foreground"
                data-testid={testId ? `${testId}-truncation` : undefined}
              >
                {truncationMessage}
              </p>
            ) : null}
          </ComboboxPrimitive.Popup>
        </ComboboxPrimitive.Positioner>
      </ComboboxPrimitive.Portal>
    </ComboboxPrimitive.Root>
  )
}
