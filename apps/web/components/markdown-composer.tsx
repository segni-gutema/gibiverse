"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import {
  AlertCircle,
  Bold,
  Braces,
  Code,
  Eye,
  ImagePlus,
  Italic,
  List,
  Loader2,
  PenLine,
  Sigma,
  Terminal,
  X,
} from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"
import { Input } from "@gibiverse/ui/components/input"
import { Label } from "@gibiverse/ui/components/label"
import { Textarea } from "@gibiverse/ui/components/textarea"
import { cn } from "@gibiverse/ui/lib/utils"
import {
  ATTACHMENT_ACCEPT,
  MAX_ATTACHMENT_ALT_TEXT_LENGTH,
  MAX_ATTACHMENTS_PER_TARGET,
  type AttachmentSummary,
} from "@gibiverse/shared/types"
import {
  validateAttachmentFile,
  type AttachmentUpdate,
  type AttachmentUploadInput,
} from "@gibiverse/shared/validation"
import { uploadAttachment } from "@/lib/upload-attachment"

const MarkdownPreview = dynamic(
  () => import("./markdown-preview").then((mod) => mod.MarkdownPreview),
  {
    loading: () => (
      <p className="text-sm text-muted-foreground italic">Loading preview…</p>
    ),
    ssr: false,
  }
)

export type ComposerAttachmentStatus = "uploading" | "ready" | "error"

export type ComposerAttachment = {
  id: string
  file?: File | null
  previewUrl: string | null
  fileName: string
  mimeType: string
  fileSize: number
  uploadToken: string | null
  status: ComposerAttachmentStatus
  error?: string
  altText: string
  existingAttachmentId?: string | null
  originalAltText?: string | null
}

export type ComposerAttachmentEditPayload = {
  newAttachments: AttachmentUploadInput[]
  removeAttachmentIds: string[]
  updatedAttachments: AttachmentUpdate[]
}

export function composerAttachmentToUploadInput(
  attachment: ComposerAttachment
): AttachmentUploadInput | null {
  if (attachment.status !== "ready" || !attachment.uploadToken) return null
  const altText = attachment.altText.trim()
  return {
    uploadToken: attachment.uploadToken,
    ...(altText ? { altText } : {}),
  }
}

export function attachmentSummaryToComposerAttachment(
  attachment: Pick<
    AttachmentSummary,
    "id" | "url" | "mimeType" | "fileSize" | "altText" | "sortOrder"
  >,
  index = 0
): ComposerAttachment {
  const altText = attachment.altText ?? ""
  return {
    id: attachment.id,
    file: null,
    previewUrl: attachment.url,
    fileName: altText.trim() || `Attachment ${index + 1}`,
    mimeType: attachment.mimeType,
    fileSize: attachment.fileSize,
    uploadToken: null,
    status: "ready",
    altText,
    existingAttachmentId: attachment.id,
    originalAltText: altText,
  }
}

export function composerAttachmentsToEditPayload(params: {
  initialAttachments: ComposerAttachment[]
  attachments: ComposerAttachment[]
}): ComposerAttachmentEditPayload {
  const currentExistingIds = new Set(
    params.attachments
      .map((attachment) => attachment.existingAttachmentId)
      .filter((id): id is string => typeof id === "string")
  )

  const removeAttachmentIds = params.initialAttachments
    .map((attachment) => attachment.existingAttachmentId)
    .filter(
      (id): id is string =>
        typeof id === "string" && !currentExistingIds.has(id)
    )

  const updatedAttachments: AttachmentUpdate[] = []
  for (const attachment of params.attachments) {
    if (!attachment.existingAttachmentId) continue
    const normalizedAltText = attachment.altText.trim()
    const originalAltText = (attachment.originalAltText ?? "").trim()
    if (normalizedAltText === originalAltText) continue
    updatedAttachments.push({
      id: attachment.existingAttachmentId,
      altText: normalizedAltText.length > 0 ? normalizedAltText : null,
    })
  }

  const newAttachments = params.attachments
    .map(composerAttachmentToUploadInput)
    .filter(
      (attachment): attachment is AttachmentUploadInput => attachment !== null
    )

  return {
    newAttachments,
    removeAttachmentIds,
    updatedAttachments,
  }
}

function createAttachmentId(index: number): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID()
  }
  return `attachment-${Date.now()}-${index}`
}

function createPreviewUrl(file: File): string | null {
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return null
  }
  return URL.createObjectURL(file)
}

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
  attachments?: ComposerAttachment[]
  onAttachmentsChange?: (attachments: ComposerAttachment[]) => void
  attachmentAltTextFallback?: (index: number) => string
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
  attachments: attachmentsProp,
  onAttachmentsChange,
  attachmentAltTextFallback,
}: MarkdownComposerProps) {
  const generatedId = React.useId()
  const inputId = id ?? generatedId
  const [activeTab, setActiveTab] = React.useState<"write" | "preview">("write")
  const textareaRef = React.useRef<HTMLTextAreaElement>(null)
  const fileInputRef = React.useRef<HTMLInputElement>(null)

  const [internalAttachments, setInternalAttachments] = React.useState<
    ComposerAttachment[]
  >([])
  const isControlled = attachmentsProp !== undefined
  const attachments = attachmentsProp ?? internalAttachments
  const attachmentsRef = React.useRef(attachments)
  React.useEffect(() => {
    attachmentsRef.current = attachments
  }, [attachments])

  const [selectedAttachmentId, setSelectedAttachmentId] = React.useState<
    string | null
  >(null)
  const [attachmentError, setAttachmentError] = React.useState<string | null>(
    null
  )

  const updateAttachments = React.useCallback(
    (updater: (previous: ComposerAttachment[]) => ComposerAttachment[]) => {
      const next = updater(attachmentsRef.current)
      attachmentsRef.current = next
      if (!isControlled) {
        setInternalAttachments(next)
      }
      onAttachmentsChange?.(next)
    },
    [isControlled, onAttachmentsChange]
  )

  React.useEffect(() => {
    return () => {
      for (const attachment of attachmentsRef.current) {
        if (
          attachment.file &&
          attachment.previewUrl &&
          typeof URL.revokeObjectURL === "function"
        ) {
          URL.revokeObjectURL(attachment.previewUrl)
        }
      }
    }
  }, [])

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

  function handleAttachmentFiles(files: FileList | null) {
    const selectedFiles = files ? Array.from(files) : []
    if (selectedFiles.length === 0) return

    const remainingSlots =
      MAX_ATTACHMENTS_PER_TARGET - attachmentsRef.current.length
    if (remainingSlots <= 0) {
      setAttachmentError(
        `You can attach up to ${MAX_ATTACHMENTS_PER_TARGET} images.`
      )
      return
    }

    const acceptedFiles = selectedFiles.slice(0, remainingSlots)
    let nextError: string | null =
      selectedFiles.length > remainingSlots
        ? `You can attach up to ${MAX_ATTACHMENTS_PER_TARGET} images.`
        : null

    const newAttachments: ComposerAttachment[] = []
    acceptedFiles.forEach((file, index) => {
      const validation = validateAttachmentFile({
        name: file.name,
        size: file.size,
        type: file.type,
      })
      if (!validation.valid || !validation.normalizedMimeType) {
        nextError = validation.error ?? "Invalid Attachment"
        return
      }
      newAttachments.push({
        id: createAttachmentId(index),
        file,
        previewUrl: createPreviewUrl(file),
        fileName: file.name,
        mimeType: validation.normalizedMimeType,
        fileSize: file.size,
        uploadToken: null,
        status: "uploading",
        altText: "",
        existingAttachmentId: null,
        originalAltText: null,
      })
    })

    setAttachmentError(nextError)
    if (newAttachments.length === 0) return

    updateAttachments((previous) => [...previous, ...newAttachments])

    for (const attachment of newAttachments) {
      const file = attachment.file
      if (!file) continue
      void uploadAttachment(file)
        .then((uploaded) => {
          updateAttachments((previous) =>
            previous.map((item) =>
              item.id === attachment.id
                ? {
                    ...item,
                    uploadToken: uploaded.uploadToken,
                    status: "ready",
                    error: undefined,
                  }
                : item
            )
          )
        })
        .catch((uploadError: unknown) => {
          const message =
            uploadError instanceof Error
              ? uploadError.message
              : "Could not upload image"
          updateAttachments((previous) =>
            previous.map((item) =>
              item.id === attachment.id
                ? { ...item, status: "error", error: message }
                : item
            )
          )
          setAttachmentError(message)
        })
    }
  }

  function handleRemoveAttachment(attachmentId: string) {
    const target = attachmentsRef.current.find(
      (item) => item.id === attachmentId
    )
    if (
      target?.file &&
      target.previewUrl &&
      typeof URL.revokeObjectURL === "function"
    ) {
      URL.revokeObjectURL(target.previewUrl)
    }
    updateAttachments((previous) =>
      previous.filter((item) => item.id !== attachmentId)
    )
    setSelectedAttachmentId((previous) =>
      previous === attachmentId ? null : previous
    )
    setAttachmentError(null)
  }

  function handleAltTextChange(attachmentId: string, nextAltText: string) {
    updateAttachments((previous) =>
      previous.map((item) =>
        item.id === attachmentId ? { ...item, altText: nextAltText } : item
      )
    )
  }

  const selectedAttachment =
    attachments.find((item) => item.id === selectedAttachmentId) ?? null
  const showAddTile = attachments.length < MAX_ATTACHMENTS_PER_TARGET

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

        <div
          className="flex flex-col gap-2 border-t border-border bg-muted/10 p-3"
          data-testid="composer-attachments"
        >
          <div className="flex flex-wrap items-start gap-2">
            {attachments.map((attachment, index) => {
              const fallbackAlt = attachmentAltTextFallback
                ? attachmentAltTextFallback(index)
                : attachment.fileName
              const altText = attachment.altText.trim() || fallbackAlt
              const isSelected = attachment.id === selectedAttachmentId
              const isUploading = attachment.status === "uploading"
              const isError = attachment.status === "error"

              return (
                <div
                  key={attachment.id}
                  className={cn(
                    "relative size-20 shrink-0 overflow-hidden rounded-lg border bg-muted",
                    isSelected
                      ? "border-primary ring-2 ring-primary/40"
                      : "border-border"
                  )}
                  data-testid={`attachment-chip-${index}`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedAttachmentId(attachment.id)}
                    className="size-full cursor-pointer focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    aria-label={`Select image ${index + 1}: ${attachment.fileName}`}
                    aria-pressed={isSelected}
                    disabled={disabled}
                  >
                    {attachment.previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- blob previews need plain <img>
                      <img
                        src={attachment.previewUrl}
                        alt={altText}
                        className="size-full object-cover"
                      />
                    ) : (
                      <span className="flex size-full items-center justify-center text-xs text-muted-foreground">
                        {attachment.fileName}
                      </span>
                    )}
                  </button>

                  {isUploading ? (
                    <span
                      className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/60"
                      aria-label="Uploading image"
                    >
                      <Loader2 className="size-4 animate-spin text-foreground" />
                    </span>
                  ) : null}

                  {isError ? (
                    <span
                      className="pointer-events-none absolute inset-0 flex items-center justify-center bg-destructive/20"
                      title={attachment.error ?? "Upload failed"}
                    >
                      <AlertCircle className="size-4 text-destructive" />
                    </span>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => handleRemoveAttachment(attachment.id)}
                    className="absolute top-1 right-1 inline-flex size-5 items-center justify-center rounded-full bg-foreground text-background shadow-sm transition-colors hover:bg-foreground/80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    aria-label={`Remove ${attachment.fileName}`}
                    data-testid={`attachment-chip-remove-${index}`}
                    disabled={disabled}
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                </div>
              )
            })}

            {showAddTile ? (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ATTACHMENT_ACCEPT}
                  multiple
                  className="sr-only"
                  onChange={(event) => {
                    handleAttachmentFiles(event.target.files)
                    event.target.value = ""
                  }}
                  disabled={disabled}
                  data-testid="attachment-file-input"
                  aria-label="Add image"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex size-20 shrink-0 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border bg-background/70 text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  disabled={disabled}
                  data-testid="attachment-add-tile"
                >
                  <ImagePlus className="size-4" aria-hidden="true" />
                  <span className="text-[11px] font-medium">Add image</span>
                </button>
              </>
            ) : null}
          </div>

          {selectedAttachment ? (
            <div className="flex max-w-md flex-col gap-1.5">
              <Label
                htmlFor={`${inputId}-attachment-alt`}
                className="text-xs font-semibold text-foreground/80"
              >
                Alt text
              </Label>
              <Input
                id={`${inputId}-attachment-alt`}
                value={selectedAttachment.altText}
                onChange={(event) =>
                  handleAltTextChange(selectedAttachment.id, event.target.value)
                }
                placeholder="Describe this image (optional)"
                maxLength={MAX_ATTACHMENT_ALT_TEXT_LENGTH}
                disabled={disabled}
                data-testid="attachment-alt-input"
              />
            </div>
          ) : null}

          {attachmentError ? (
            <p className="text-xs font-medium text-destructive" role="alert">
              {attachmentError}
            </p>
          ) : null}
        </div>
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
