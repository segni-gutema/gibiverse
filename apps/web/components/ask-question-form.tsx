"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Send } from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"
import { Input } from "@gibiverse/ui/components/input"
import { Label } from "@gibiverse/ui/components/label"
import { CoursePicker } from "@/components/course-picker"
import {
  MarkdownComposer,
  composerAttachmentToUploadInput,
  type ComposerAttachment,
} from "@/components/markdown-composer"
import { questionAttachmentFallbackAltText } from "@/lib/attachments"
import { client } from "@gibiverse/api-client"
import {
  MAX_QA_BODY_LENGTH,
  MAX_QUESTION_TITLE_LENGTH,
  type University,
} from "@gibiverse/shared/types"
import { askQuestionSchema } from "@gibiverse/shared/validation"

export type AskQuestionFormProps = {
  universities: University[]
  initialCourseId?: string
  initialUniversityId?: string
}

export function AskQuestionForm({
  universities,
  initialCourseId,
  initialUniversityId,
}: AskQuestionFormProps) {
  const router = useRouter()
  const [title, setTitle] = React.useState("")
  const [body, setBody] = React.useState("")
  const [courseId, setCourseId] = React.useState<string | null>(
    initialCourseId ?? null
  )
  const [universityId, setUniversityId] = React.useState<string | null>(
    initialUniversityId ?? null
  )
  const [error, setError] = React.useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [attachments, setAttachments] = React.useState<ComposerAttachment[]>([])

  const isUploadingAttachment = attachments.some(
    (attachment) => attachment.status === "uploading"
  )
  const hasAttachmentError = attachments.some(
    (attachment) => attachment.status === "error"
  )

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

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

    const validation = askQuestionSchema.safeParse({
      courseId: courseId ?? "",
      title,
      body,
      ...(attachmentPayload.length > 0
        ? { attachments: attachmentPayload }
        : {}),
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
      const res = await client.api.questions.$post({
        json: validation.data,
      })
      if (!res.ok) {
        const errorData = (await res.json().catch(() => null)) as {
          error?: string
        } | null
        throw new Error(errorData?.error || "Could not post question")
      }
      setAttachments([])
      router.push("/questions")
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not post question")
      setIsSubmitting(false)
    }
  }

  return (
    <form
      className="flex w-full max-w-3xl flex-col gap-5 rounded-xl border border-border bg-card p-5 shadow-xs sm:p-6"
      onSubmit={handleSubmit}
      data-testid="ask-question-form"
    >
      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-foreground/80">Course</span>
        <CoursePicker
          universities={universities}
          universityId={universityId}
          courseId={courseId}
          onUniversityChange={(next) => {
            setUniversityId(next)
            setCourseId(null)
          }}
          onCourseChange={setCourseId}
          disabled={isSubmitting}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label
          htmlFor="question-title"
          className="text-xs font-semibold text-foreground/80"
        >
          Title
        </Label>
        <Input
          id="question-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="e.g. How do I approach recurrence relations?"
          maxLength={MAX_QUESTION_TITLE_LENGTH}
          disabled={isSubmitting}
          required
        />
      </div>

      <MarkdownComposer
        id="question-body"
        label="Question body"
        value={body}
        onChange={setBody}
        placeholder="Describe what you are stuck on and what you have tried."
        rows={10}
        maxLength={MAX_QA_BODY_LENGTH}
        disabled={isSubmitting}
        textareaTestId="question-body-input"
        previewTestId="question-preview-pane"
        writeTabTestId="question-tab-write"
        previewTabTestId="question-tab-preview"
        attachments={attachments}
        onAttachmentsChange={setAttachments}
        attachmentAltTextFallback={(index) =>
          questionAttachmentFallbackAltText(index, title)
        }
      />

      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => router.push("/questions")}
          disabled={isSubmitting}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={isSubmitting || isUploadingAttachment || hasAttachmentError}
        >
          <Send className="size-3.5" data-icon="inline-start" />
          {isSubmitting ? "Posting…" : "Post Question"}
        </Button>
      </div>
    </form>
  )
}
