"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Button } from "@gibiverse/ui/components/button"
import {
  MarkdownComposer,
  attachmentSummaryToComposerAttachment,
  composerAttachmentsToEditPayload,
  type ComposerAttachment,
} from "@/components/markdown-composer"
import { answerAttachmentFallbackAltText } from "@/lib/attachments"
import { client } from "@gibiverse/api-client"
import { MAX_QA_BODY_LENGTH } from "@gibiverse/shared/types"
import { updateAnswerSchema } from "@gibiverse/shared/validation"
import type { AnswerItem } from "@/app/questions/presentation"

export type AnswerEditFormProps = {
  questionId: string
  questionTitle: string
  answer: AnswerItem
  onCancel: () => void
  onSaved: (answer: AnswerItem) => void
  skipRouterRefresh?: boolean
}

export function AnswerEditForm({
  questionId,
  questionTitle,
  answer,
  onCancel,
  onSaved,
  skipRouterRefresh = false,
}: AnswerEditFormProps) {
  const router = useRouter()
  const [body, setBody] = React.useState(answer.body)
  const [initialAttachments] = React.useState<ComposerAttachment[]>(() =>
    answer.attachments.map((attachment, index) =>
      attachmentSummaryToComposerAttachment(attachment, index)
    )
  )
  const [attachments, setAttachments] = React.useState<ComposerAttachment[]>(
    () => initialAttachments
  )
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const isUploadingAttachment = attachments.some(
    (attachment) => attachment.status === "uploading"
  )
  const hasAttachmentError = attachments.some(
    (attachment) => attachment.status === "error"
  )

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (isUploadingAttachment) {
      setError("Wait for images to finish uploading.")
      return
    }
    if (hasAttachmentError) {
      setError("Remove the failed image before saving.")
      return
    }

    const attachmentPayload = composerAttachmentsToEditPayload({
      initialAttachments,
      attachments,
    })
    const validation = updateAnswerSchema.safeParse({
      body,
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
      const res = await client.api.questions[":id"].answers[":answerId"].$patch(
        {
          param: { id: questionId, answerId: answer.id },
          json: validation.data,
        }
      )
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string
        } | null
        throw new Error(data?.error || "Could not update answer")
      }
      const updated = (await res.json()) as AnswerItem
      onSaved(updated)
      if (!skipRouterRefresh) {
        router.refresh()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update answer")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-4 space-y-4"
      data-testid={`answer-edit-form-${answer.id}`}
    >
      <MarkdownComposer
        id={`answer-edit-body-${answer.id}`}
        label="Answer body"
        value={body}
        onChange={setBody}
        placeholder="Edit your answer using Markdown and LaTeX…"
        rows={6}
        maxLength={MAX_QA_BODY_LENGTH}
        disabled={isSubmitting}
        textareaTestId="answer-edit-body-input"
        previewTestId="answer-edit-preview-pane"
        writeTabTestId="answer-edit-tab-write"
        previewTabTestId="answer-edit-tab-preview"
        attachments={attachments}
        onAttachmentsChange={setAttachments}
        attachmentAltTextFallback={(index) =>
          answerAttachmentFallbackAltText(
            index,
            answer.studentName || questionTitle || "student"
          )
        }
      />

      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={isSubmitting}
          onClick={onCancel}
          data-testid="answer-edit-cancel"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={
            isSubmitting ||
            !body.trim() ||
            isUploadingAttachment ||
            hasAttachmentError
          }
          data-testid="answer-edit-submit"
        >
          {isSubmitting ? "Saving…" : "Save Changes"}
        </Button>
      </div>
    </form>
  )
}
