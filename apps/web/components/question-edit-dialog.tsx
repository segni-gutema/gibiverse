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
  MarkdownComposer,
  attachmentSummaryToComposerAttachment,
  composerAttachmentsToEditPayload,
  type ComposerAttachment,
} from "@/components/markdown-composer"
import { CoursePicker } from "@/components/course-picker"
import { questionAttachmentFallbackAltText } from "@/lib/attachments"
import { client } from "@gibiverse/api-client"
import {
  MAX_QA_BODY_LENGTH,
  MAX_QUESTION_TITLE_LENGTH,
  type AttachmentSummary,
  type University,
} from "@gibiverse/shared/types"
import { updateQuestionSchema } from "@gibiverse/shared/validation"

export type EditableQuestion = {
  id: string
  title: string
  body: string
  courseId: string
  universityId: string
  attachments: AttachmentSummary[]
}

export function QuestionEditDialog({
  open,
  onOpenChange,
  question,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  question: EditableQuestion
  onSaved?: () => void
}) {
  const router = useRouter()
  const [title, setTitle] = React.useState(question.title)
  const [body, setBody] = React.useState(question.body)
  const [universityId, setUniversityId] = React.useState<string | null>(
    question.universityId
  )
  const [courseId, setCourseId] = React.useState<string | null>(
    question.courseId
  )

  const buildInitialAttachments = React.useCallback(
    () =>
      question.attachments.map((attachment, index) =>
        attachmentSummaryToComposerAttachment(attachment, index)
      ),
    [question.attachments]
  )
  const [initialAttachments, setInitialAttachments] = React.useState<
    ComposerAttachment[]
  >(() => buildInitialAttachments())
  const [attachments, setAttachments] = React.useState<ComposerAttachment[]>(
    () => buildInitialAttachments()
  )

  const [universities, setUniversities] = React.useState<University[] | null>(
    null
  )
  const [optionsError, setOptionsError] = React.useState(false)
  const [loadAttempt, setLoadAttempt] = React.useState(0)

  const [error, setError] = React.useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const [prevOpen, setPrevOpen] = React.useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) {
      const nextInitialAttachments = buildInitialAttachments()
      setTitle(question.title)
      setBody(question.body)
      setUniversityId(question.universityId)
      setCourseId(question.courseId)
      setInitialAttachments(nextInitialAttachments)
      setAttachments(nextInitialAttachments)
      setError(null)
      setIsSubmitting(false)
    }
  }

  const optionsReady = universities !== null && !optionsError
  const isLoadingOptions = open && !optionsError && universities === null

  React.useEffect(() => {
    if (!open) return
    if (universities !== null) return
    if (optionsError) return

    let cancelled = false

    async function loadOptions() {
      try {
        const universitiesRes = await client.api.universities.$get()
        if (!universitiesRes.ok) {
          throw new Error("Could not load universities")
        }
        const universityData = await universitiesRes.json()
        if (!cancelled) {
          setUniversities(universityData)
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
  }, [open, universities, optionsError, loadAttempt])

  function handleOpenChange(next: boolean) {
    if (!next) {
      setError(null)
    }
    onOpenChange(next)
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (attachments.some((attachment) => attachment.status === "uploading")) {
      setError("Wait for images to finish uploading.")
      return
    }
    if (attachments.some((attachment) => attachment.status === "error")) {
      setError("Remove the failed image before saving.")
      return
    }

    const attachmentPayload = composerAttachmentsToEditPayload({
      initialAttachments,
      attachments,
    })
    const validation = updateQuestionSchema.safeParse({
      title,
      body,
      courseId: courseId ?? "",
      ...(attachmentPayload.newAttachments.length > 0
        ? { newAttachments: attachmentPayload.newAttachments }
        : {}),
      ...(attachmentPayload.removeAttachmentIds.length > 0
        ? { removeAttachmentIds: attachmentPayload.removeAttachmentIds }
        : {}),
      ...(attachmentPayload.updatedAttachments.length > 0
        ? { updatedAttachments: attachmentPayload.updatedAttachments }
        : {}),
    })
    if (!validation.success) {
      setError(
        validation.error.issues[0]?.message ?? "Please check the form fields."
      )
      return
    }

    setIsSubmitting(true)
    try {
      const res = await client.api.questions[":id"].$patch({
        param: { id: question.id },
        json: validation.data,
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string
        } | null
        throw new Error(body?.error || "Could not update question")
      }
      handleOpenChange(false)
      if (onSaved) {
        onSaved()
      } else {
        router.refresh()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update question")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="sm:max-w-2xl"
        data-testid="question-edit-dialog"
      >
        <DialogHeader>
          <DialogTitle>Edit Question</DialogTitle>
          <DialogDescription>
            Update the question text, course, or image Attachments.
          </DialogDescription>
        </DialogHeader>

        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-2">
            <Label htmlFor="question-edit-title">Title</Label>
            <Input
              id="question-edit-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. How does merge sort work?"
              maxLength={MAX_QUESTION_TITLE_LENGTH}
              disabled={isSubmitting}
              required
              data-testid="question-edit-title-input"
            />
          </div>

          <div data-testid="question-edit-course-picker">
            <CoursePicker
              universities={universities ?? []}
              universityId={universityId}
              courseId={courseId}
              onUniversityChange={(next) => {
                setUniversityId(next)
                setCourseId(null)
              }}
              onCourseChange={setCourseId}
              disabled={!optionsReady || isSubmitting}
            />
          </div>

          {isLoadingOptions ? (
            <p className="text-xs text-muted-foreground">
              Loading universities…
            </p>
          ) : null}

          {optionsError ? (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              <span>Could not load universities.</span>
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

          <MarkdownComposer
            id="question-edit-body"
            label="Question body"
            value={body}
            onChange={setBody}
            placeholder="Edit your question using Markdown and LaTeX…"
            rows={7}
            maxLength={MAX_QA_BODY_LENGTH}
            disabled={isSubmitting}
            textareaTestId="question-edit-body-input"
            previewTestId="question-edit-body-preview"
            writeTabTestId="question-edit-tab-write"
            previewTabTestId="question-edit-tab-preview"
            attachments={attachments}
            onAttachmentsChange={setAttachments}
            attachmentAltTextFallback={(index) =>
              questionAttachmentFallbackAltText(index, title || question.title)
            }
          />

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
              data-testid="question-edit-cancel"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              data-testid="question-edit-submit"
            >
              {isSubmitting ? "Saving…" : "Save Changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
