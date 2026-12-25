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
import { client } from "@gibiverse/api-client"

export function QuestionDeleteDialog({
  open,
  onOpenChange,
  question,
  onDeleted,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  question: { id: string; title: string; answerCount: number }
  onDeleted?: (id: string) => void
}) {
  const router = useRouter()
  const [error, setError] = React.useState<string | null>(null)
  const [isDeleting, setIsDeleting] = React.useState(false)

  const [prevOpen, setPrevOpen] = React.useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) {
      setError(null)
      setIsDeleting(false)
    }
  }

  const hasAnswers = question.answerCount > 0

  function handleOpenChange(next: boolean) {
    if (!next) {
      setError(null)
    }
    onOpenChange(next)
  }

  async function handleDelete() {
    if (hasAnswers) return
    setIsDeleting(true)
    setError(null)
    try {
      const res = await client.api.questions[":id"].$delete({
        param: { id: question.id },
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string
        } | null
        throw new Error(body?.error || "Could not delete question")
      }
      const deletedId = question.id
      handleOpenChange(false)
      if (onDeleted) {
        onDeleted(deletedId)
      } else {
        router.push("/questions")
        router.refresh()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete question")
      setIsDeleting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="sm:max-w-md"
        data-testid="question-delete-dialog"
      >
        <DialogHeader>
          <DialogTitle>Delete Question</DialogTitle>
          <DialogDescription>
            Are you sure you want to delete “{question.title}”? This permanently
            removes the question and its Attachments. This action cannot be
            undone.
          </DialogDescription>
        </DialogHeader>

        {hasAnswers ? (
          <p
            className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            role="alert"
            data-testid="question-delete-conflict-message"
          >
            Cannot delete a question that has answers
          </p>
        ) : null}

        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={isDeleting}
            onClick={() => handleOpenChange(false)}
            data-testid="question-delete-cancel"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isDeleting || hasAnswers}
            onClick={() => void handleDelete()}
            data-testid="question-delete-confirm"
          >
            {isDeleting ? "Deleting…" : "Delete Permanently"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
