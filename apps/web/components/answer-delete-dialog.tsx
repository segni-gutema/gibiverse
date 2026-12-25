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

export function AnswerDeleteDialog({
  open,
  onOpenChange,
  questionId,
  answer,
  isAccepted,
  onDeleted,
  skipRouterRefresh = false,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  questionId: string
  answer: { id: string; studentName: string } | null
  isAccepted: boolean
  onDeleted?: (answerId: string) => void
  skipRouterRefresh?: boolean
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

  function handleOpenChange(next: boolean) {
    if (!next) {
      setError(null)
    }
    onOpenChange(next)
  }

  async function handleDelete() {
    if (!answer) return
    setIsDeleting(true)
    setError(null)
    try {
      const res = await client.api.questions[":id"].answers[
        ":answerId"
      ].$delete({
        param: { id: questionId, answerId: answer.id },
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string
        } | null
        throw new Error(body?.error || "Could not delete answer")
      }
      const deletedAnswerId = answer.id
      handleOpenChange(false)
      onDeleted?.(deletedAnswerId)
      if (!skipRouterRefresh) {
        router.refresh()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete answer")
      setIsDeleting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="answer-delete-dialog">
        <DialogHeader>
          <DialogTitle>Delete Answer</DialogTitle>
          <DialogDescription>
            {isAccepted
              ? "This answer is currently the Accepted Answer. Deleting it will clear the Accepted Answer status from this question. This permanently removes the answer and its Attachments. This action cannot be undone."
              : `Are you sure you want to delete the answer by ${
                  answer?.studentName ?? "this student"
                }? This permanently removes the answer and its Attachments. This action cannot be undone.`}
          </DialogDescription>
        </DialogHeader>

        {isAccepted ? (
          <p
            className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200"
            data-testid="accepted-answer-delete-warning"
          >
            The Accepted Answer status will be cleared.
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
            data-testid="answer-delete-cancel"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isDeleting}
            onClick={() => void handleDelete()}
            data-testid="answer-delete-confirm"
          >
            {isDeleting ? "Deleting…" : "Delete Permanently"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
