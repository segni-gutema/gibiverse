"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Send } from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"
import {
  MarkdownComposer,
  composerAttachmentToUploadInput,
  type ComposerAttachment,
} from "./markdown-composer"
import { answerAttachmentFallbackAltText } from "@/lib/attachments"
import { client } from "@gibiverse/api-client"
import { postAnswerSchema } from "@gibiverse/shared/validation"
import { MAX_QA_BODY_LENGTH } from "@gibiverse/shared/types"
import type { AnswerItem } from "@/app/questions/presentation"

interface AnswerComposerProps {
  questionId: string
  isAuthenticated: boolean
  questionTitle?: string
  authorName?: string
  onAnswerSubmitted?: (answer: Omit<AnswerItem, "attachments">) => void
}

export function AnswerComposer({
  questionId,
  isAuthenticated,
  questionTitle = "",
  authorName = "",
  onAnswerSubmitted,
}: AnswerComposerProps) {
  const router = useRouter()
  const [body, setBody] = React.useState("")
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [composerRevision, setComposerRevision] = React.useState(0)
  const [attachments, setAttachments] = React.useState<ComposerAttachment[]>([])

  const isUploadingAttachment = attachments.some(
    (attachment) => attachment.status === "uploading"
  )
  const hasAttachmentError = attachments.some(
    (attachment) => attachment.status === "error"
  )

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (isUploadingAttachment) {
      setError("Wait for images to finish uploading.")
      return
    }
    if (hasAttachmentError) {
      setError("Remove the failed image before posting.")
      return
    }

    const attachmentPayload = attachments
      .map(composerAttachmentToUploadInput)
      .filter((attachment) => attachment !== null)

    const validation = postAnswerSchema.safeParse({
      body,
      ...(attachmentPayload.length > 0
        ? { attachments: attachmentPayload }
        : {}),
    })
    if (!validation.success) {
      setError(
        validation.error.issues[0]?.message ?? "Please enter your answer."
      )
      return
    }

    setIsSubmitting(true)
    try {
      const res = await client.api.questions[":id"].answers.$post({
        param: { id: questionId },
        json: validation.data,
      })

      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string
        } | null
        throw new Error(data?.error || "Failed to post answer.")
      }

      const created = (await res.json()) as Omit<AnswerItem, "attachments">
      setBody("")
      setAttachments([])
      setComposerRevision((revision) => revision + 1)
      onAnswerSubmitted?.(created)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to post answer.")
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isAuthenticated) {
    return (
      <div
        className="rounded-lg border border-dashed p-6 text-center"
        data-testid="answer-unauthenticated-prompt"
      >
        <p className="text-sm text-muted-foreground">
          You must be signed in to post an answer.
        </p>
        <Button
          size="sm"
          className="mt-3"
          nativeButton={false}
          render={
            <Link
              href={`/sign-in?callbackUrl=${encodeURIComponent(
                typeof window !== "undefined"
                  ? window.location.pathname
                  : `/questions/${questionId}`
              )}`}
            />
          }
        >
          Sign in to answer
        </Button>
      </div>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-lg border bg-card p-4 sm:p-6"
      data-testid="answer-composer-form"
    >
      <MarkdownComposer
        key={composerRevision}
        id="answer-body"
        value={body}
        onChange={setBody}
        placeholder="Write your answer using Markdown and LaTeX…"
        rows={6}
        maxLength={MAX_QA_BODY_LENGTH}
        disabled={isSubmitting}
        error={error}
        textareaTestId="answer-body-input"
        previewTestId="answer-preview-pane"
        writeTabTestId="tab-write"
        previewTabTestId="tab-preview"
        attachments={attachments}
        onAttachmentsChange={setAttachments}
        attachmentAltTextFallback={(index) =>
          answerAttachmentFallbackAltText(
            index,
            authorName || questionTitle || "student"
          )
        }
      />

      <div className="flex justify-end">
        <Button
          type="submit"
          disabled={
            isSubmitting ||
            !body.trim() ||
            isUploadingAttachment ||
            hasAttachmentError
          }
          data-testid="submit-answer-button"
        >
          <Send className="size-3.5" data-icon="inline-start" />
          {isSubmitting ? "Posting..." : "Post Answer"}
        </Button>
      </div>
    </form>
  )
}
