"use client"

import * as React from "react"
import { Pencil, Trash2 } from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"
import { useSession } from "@/lib/auth-client"
import { QuestionDeleteDialog } from "@/components/question-delete-dialog"
import {
  QuestionEditDialog,
  type EditableQuestion,
} from "@/components/question-edit-dialog"

export type QuestionActionsProps = {
  question: EditableQuestion & { studentId: string | null; answerCount: number }
}

export function QuestionActions({ question }: QuestionActionsProps) {
  const { data: session } = useSession()
  const [editOpen, setEditOpen] = React.useState(false)
  const [deleteOpen, setDeleteOpen] = React.useState(false)

  const isAuthor =
    Boolean(session?.user?.id) && session?.user?.id === question.studentId

  if (!isAuthor) {
    return null
  }

  const hasAnswers = question.answerCount > 0

  return (
    <div
      className="flex flex-wrap items-center gap-2"
      data-testid="question-author-actions"
    >
      <Button
        type="button"
        variant="outline"
        size="xs"
        onClick={() => setEditOpen(true)}
        data-testid="question-edit-button"
      >
        <Pencil data-icon="inline-start" />
        Edit
      </Button>
      <Button
        type="button"
        variant="destructive"
        size="xs"
        disabled={hasAnswers}
        onClick={() => setDeleteOpen(true)}
        data-testid="question-delete-button"
      >
        <Trash2 data-icon="inline-start" />
        Delete
      </Button>
      {hasAnswers ? (
        <span
          className="text-xs text-muted-foreground"
          data-testid="question-delete-disabled-reason"
        >
          Cannot delete a question that has answers
        </span>
      ) : null}

      <QuestionEditDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        question={question}
      />
      <QuestionDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        question={question}
      />
    </div>
  )
}
