"use client"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@gibiverse/ui/components/dialog"
import { AnswerEditForm } from "@/components/answer-edit-form"
import type { AnswerItem } from "@/app/questions/presentation"
import type { DashboardAnswerItem } from "@gibiverse/shared/types"

export function AnswerEditDialog({
  open,
  onOpenChange,
  answer,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  answer: DashboardAnswerItem | null
  onSaved: (updated: AnswerItem) => void
}) {
  const formAnswer: AnswerItem | null = answer
    ? {
        id: answer.id,
        questionId: answer.questionId,
        body: answer.body,
        studentId: null,
        studentName: answer.studentName,
        createdAt: answer.createdAt,
        updatedAt: answer.updatedAt,
        editedAt: answer.editedAt,
        isAccepted: answer.isAccepted,
        attachments: answer.attachments,
      }
    : null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
        data-testid="answer-edit-dialog"
      >
        <DialogHeader>
          <DialogTitle>Edit Answer</DialogTitle>
          <DialogDescription>
            {answer
              ? `Update your answer to “${answer.questionTitle}”.`
              : "Update your answer text or image Attachments."}
          </DialogDescription>
        </DialogHeader>

        {answer && formAnswer ? (
          <AnswerEditForm
            key={answer.id}
            questionId={answer.questionId}
            questionTitle={answer.questionTitle}
            answer={formAnswer}
            skipRouterRefresh
            onCancel={() => onOpenChange(false)}
            onSaved={(updated) => {
              onOpenChange(false)
              onSaved(updated)
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
