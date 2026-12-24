"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import {
  Bold,
  Braces,
  Code,
  Eye,
  Italic,
  List,
  PenLine,
  Sigma,
  Terminal,
} from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"
import { Label } from "@gibiverse/ui/components/label"
import { Textarea } from "@gibiverse/ui/components/textarea"
import { cn } from "@gibiverse/ui/lib/utils"

const MarkdownPreview = dynamic(
  () => import("./markdown-preview").then((mod) => mod.MarkdownPreview),
  {
    loading: () => (
      <p className="text-sm text-muted-foreground italic">Loading preview…</p>
    ),
    ssr: false,
  }
)

export type MarkdownComposerProps = {
  id?: string
  label?: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  rows?: number
  maxLength?: number
  disabled?: boolean
  error?: string | null
  className?: string
  textareaTestId?: string
  previewTestId?: string
  writeTabTestId?: string
  previewTabTestId?: string
}

export function MarkdownComposer({
  id,
  label,
  value,
  onChange,
  placeholder = "Write your answer using Markdown and LaTeX…",
  rows = 6,
  maxLength,
  disabled = false,
  error,
  className,
  textareaTestId = "markdown-composer-input",
  previewTestId = "markdown-composer-preview",
  writeTabTestId = "markdown-composer-tab-write",
  previewTabTestId = "markdown-composer-tab-preview",
}: MarkdownComposerProps) {
  const generatedId = React.useId()
  const inputId = id ?? generatedId
  const [activeTab, setActiveTab] = React.useState<"write" | "preview">("write")
  const textareaRef = React.useRef<HTMLTextAreaElement>(null)

  function applyEdit(
    start: number,
    end: number,
    replacement: string,
    selectionStart: number,
    selectionEnd: number
  ) {
    const nextValue = value.slice(0, start) + replacement + value.slice(end)
    onChange(nextValue)
    requestAnimationFrame(() => {
      const textarea = textareaRef.current
      if (!textarea) return
      textarea.focus()
      textarea.setSelectionRange(selectionStart, selectionEnd)
    })
  }

  function wrapSelection(prefix: string, suffix: string, placeholder: string) {
    const textarea = textareaRef.current
    const start = textarea?.selectionStart ?? value.length
    const end = textarea?.selectionEnd ?? value.length
    const selected = value.slice(start, end)
    const inner = selected || placeholder
    const replacement = `${prefix}${inner}${suffix}`
    applyEdit(
      start,
      end,
      replacement,
      start + prefix.length,
      start + prefix.length + inner.length
    )
  }

  function insertCodeBlock() {
    const textarea = textareaRef.current
    const start = textarea?.selectionStart ?? value.length
    const end = textarea?.selectionEnd ?? value.length
    const selected = value.slice(start, end)
    const inner = selected || "code"
    const prefix = "```\n"
    const suffix = "\n```"
    applyEdit(
      start,
      end,
      `${prefix}${inner}${suffix}`,
      start + prefix.length,
      start + prefix.length + inner.length
    )
  }

  function insertList() {
    const textarea = textareaRef.current
    const start = textarea?.selectionStart ?? value.length
    const end = textarea?.selectionEnd ?? value.length
    const selected = value.slice(start, end)

    if (selected.includes("\n")) {
      const replacement = selected
        .split("\n")
        .map((line) => (line.startsWith("- ") ? line : `- ${line}`))
        .join("\n")
      applyEdit(start, end, replacement, start, start + replacement.length)
      return
    }

    const lineStart = value.lastIndexOf("\n", Math.max(0, start - 1)) + 1
    const lineEndIndex = value.indexOf("\n", end)
    const lineEnd = lineEndIndex === -1 ? value.length : lineEndIndex
    const currentLine = value.slice(lineStart, lineEnd)

    if (currentLine.trim().length > 0) {
      const replacement = `- ${currentLine}`
      applyEdit(
        lineStart,
        lineEnd,
        replacement,
        lineStart,
        lineStart + replacement.length
      )
      return
    }

    const prefix = "- "
    applyEdit(
      start,
      start,
      prefix,
      start + prefix.length,
      start + prefix.length
    )
  }

  function insertDisplayMath() {
    wrapSelection("$$\n", "\n$$", "x^2 + y^2 = z^2")
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {label ? (
        <Label
          htmlFor={inputId}
          className="text-xs font-semibold text-foreground/80"
        >
          {label}
        </Label>
      ) : null}

      <div className="overflow-hidden rounded-lg border border-input bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/20 px-2 py-1.5">
          <div
            className="flex items-center gap-1"
            role="tablist"
            aria-label="Composer mode"
          >
            <Button
              type="button"
              role="tab"
              aria-selected={activeTab === "write"}
              variant={activeTab === "write" ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setActiveTab("write")}
              data-testid={writeTabTestId}
            >
              <PenLine className="size-3.5" data-icon="inline-start" />
              Write
            </Button>
            <Button
              type="button"
              role="tab"
              aria-selected={activeTab === "preview"}
              variant={activeTab === "preview" ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setActiveTab("preview")}
              data-testid={previewTabTestId}
            >
              <Eye className="size-3.5" data-icon="inline-start" />
              Preview
            </Button>
          </div>

          {activeTab === "write" ? (
            <div
              className="flex flex-wrap items-center gap-0.5"
              role="toolbar"
              aria-label="Formatting toolbar"
            >
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                title="Bold"
                aria-label="Bold"
                disabled={disabled}
                onClick={() => wrapSelection("**", "**", "bold text")}
              >
                <Bold className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                title="Italic"
                aria-label="Italic"
                disabled={disabled}
                onClick={() => wrapSelection("*", "*", "italic text")}
              >
                <Italic className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                title="Inline code"
                aria-label="Inline code"
                disabled={disabled}
                onClick={() => wrapSelection("`", "`", "code")}
              >
                <Code className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                title="Code block"
                aria-label="Code block"
                disabled={disabled}
                onClick={insertCodeBlock}
              >
                <Terminal className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                title="List"
                aria-label="List"
                disabled={disabled}
                onClick={insertList}
              >
                <List className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                title="Inline math"
                aria-label="Inline math"
                disabled={disabled}
                onClick={() => wrapSelection("$", "$", "x^2")}
              >
                <Sigma className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                title="Display math"
                aria-label="Display math"
                disabled={disabled}
                onClick={insertDisplayMath}
              >
                <Braces className="size-3.5" />
              </Button>
            </div>
          ) : null}
        </div>

        {activeTab === "write" ? (
          <Textarea
            ref={textareaRef}
            id={inputId}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={placeholder}
            rows={rows}
            maxLength={maxLength}
            disabled={disabled}
            className="min-h-[144px] rounded-none border-0 font-mono text-sm shadow-none focus-visible:ring-0"
            data-testid={textareaTestId}
          />
        ) : (
          <div
            className="min-h-[144px] bg-muted/10 p-4"
            data-testid={previewTestId}
          >
            {value.trim() ? (
              <MarkdownPreview content={value} />
            ) : (
              <p className="text-sm text-muted-foreground italic">
                Nothing to preview yet.
              </p>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <p>
          Markdown and LaTeX supported. Use{" "}
          <code className="rounded bg-muted px-1 py-0.5 font-mono">
            {"\\$"}
          </code>{" "}
          for a literal currency dollar sign, and{" "}
          <code className="rounded bg-muted px-1 py-0.5 font-mono">$...$</code>{" "}
          or{" "}
          <code className="rounded bg-muted px-1 py-0.5 font-mono">
            $$...$$
          </code>{" "}
          for math.
        </p>
        {maxLength ? (
          <span
            className={cn(
              "shrink-0 font-mono text-[11px]",
              value.length > maxLength ? "text-destructive" : undefined
            )}
            data-testid="markdown-composer-count"
          >
            {value.length.toLocaleString()} / {maxLength.toLocaleString()}
          </span>
        ) : null}
      </div>

      {error ? (
        <p className="text-xs font-medium text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
