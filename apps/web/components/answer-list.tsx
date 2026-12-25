"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import { Check, CheckCircle2, Pencil, Trash2 } from "lucide-react"
import { Badge } from "@gibiverse/ui/components/badge"
import { Button } from "@gibiverse/ui/components/button"
import { AnswerComposer } from "./answer-composer"
import { AnswerDeleteDialog } from "./answer-delete-dialog"
import { AnswerEditForm } from "./answer-edit-form"
import { AttachmentGallery } from "./attachment-gallery"
import { client } from "@gibiverse/api-client"
import {
  canAcceptAnswer,
  formatDetailDate,
  isAnswerAccepted,
  type AnswerItem,
} from "@/app/questions/presentation"
import { useSession } from "@/lib/auth-client"

const AnswerEditedPreview = dynamic(
  () => import("./markdown-preview").then((mod) => mod.MarkdownPreview),
  {
    loading: () => null,
    ssr: false,
  }
)

interface AnswerListProps {
  questionId: string
  questionStudentId: string | null
  initialAcceptedAnswerId: string | null
  answers: AnswerItem[]
  renderedBodies: Record<string, React.ReactNode>
  questionTitle: string
}

export function AnswerList({
  questionId,
  questionStudentId,
  initialAcceptedAnswerId,
  answers,
  renderedBodies,
  questionTitle,
}: AnswerListProps) {
  const [acceptedAnswerId, setAcceptedAnswerId] = React.useState<string | null>(
    initialAcceptedAnswerId
  )
  const [acceptingId, setAcceptingId] = React.useState<string | null>(null)
  const [acceptError, setAcceptError] = React.useState<string | null>(null)
  const [prevAcceptedAnswerId, setPrevAcceptedAnswerId] = React.useState(
    initialAcceptedAnswerId
  )

  if (initialAcceptedAnswerId !== prevAcceptedAnswerId) {
    setPrevAcceptedAnswerId(initialAcceptedAnswerId)
    setAcceptedAnswerId(initialAcceptedAnswerId)
  }

  const [localAnswers, setLocalAnswers] = React.useState<AnswerItem[]>(answers)
  const [prevAnswers, setPrevAnswers] = React.useState<AnswerItem[]>(answers)
  if (answers !== prevAnswers) {
    setPrevAnswers(answers)
    setLocalAnswers(answers)
  }

  const [editingAnswerId, setEditingAnswerId] = React.useState<string | null>(
    null
  )
  const [deleteTarget, setDeleteTarget] = React.useState<AnswerItem | null>(
    null
  )
  const [editedBodies, setEditedBodies] = React.useState<
    Record<string, string>
  >({})

  const { data: session } = useSession()
  const currentUserId = session?.user?.id
  const isQuestionAuthor = canAcceptAnswer(questionStudentId, currentUserId)

  async function handleToggleAccepted(answerId: string) {
    if (!isQuestionAuthor || acceptingId) return

    setAcceptingId(answerId)
    setAcceptError(null)

    const targetPayloadId = acceptedAnswerId === answerId ? null : answerId

    try {
      const res = await client.api.questions[":id"].accept.$post({
        param: { id: questionId },
        json: { answerId: targetPayloadId },
      })

      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string
        } | null
        throw new Error(data?.error || "Failed to update accepted answer.")
      }

      const updated = (await res.json()) as {
        acceptedAnswerId: string | null
      }
      setAcceptedAnswerId(updated.acceptedAnswerId)
    } catch (err) {
      setAcceptError(
        err instanceof Error ? err.message : "Failed to update accepted status."
      )
    } finally {
      setAcceptingId(null)
    }
  }

  function handleAnswerSaved(updated: AnswerItem) {
    const existing = localAnswers.find((answer) => answer.id === updated.id)
    const nextBody =
      typeof updated.body === "string" ? updated.body : existing?.body
    if (nextBody !== undefined) {
      setEditedBodies((previous) => ({
        ...previous,
        [updated.id]: nextBody,
      }))
    }
    setLocalAnswers((previous) =>
      previous.map((answer) =>
        answer.id === updated.id ? { ...answer, ...updated } : answer
      )
    )
    setEditingAnswerId(null)
  }

  function handleAnswerDeleted(answerId: string) {
    setLocalAnswers((previous) =>
      previous.filter((answer) => answer.id !== answerId)
    )
    setEditedBodies((previous) => {
      const next = { ...previous }
      delete next[answerId]
      return next
    })
    setAcceptedAnswerId((previous) => (previous === answerId ? null : previous))
    if (editingAnswerId === answerId) {
      setEditingAnswerId(null)
    }
  }

  return (
    <section className="mt-10 space-y-6" aria-labelledby="answers-heading">
      <div className="flex items-center justify-between">
        <h2
          id="answers-heading"
          className="text-xl font-bold tracking-tight text-foreground"
        >
          {localAnswers.length}{" "}
          {localAnswers.length === 1 ? "Answer" : "Answers"}
        </h2>
      </div>

      {acceptError ? (
        <p className="text-xs font-medium text-destructive" role="alert">
          {acceptError}
        </p>
      ) : null}

      {localAnswers.length === 0 ? (
        <div
          className="rounded-lg border border-dashed p-8 text-center"
          data-testid="no-answers-prompt"
        >
          <p className="text-sm font-medium text-foreground">
            No answers submitted yet
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Be the first to share an answer and help out fellow students.
          </p>
        </div>
      ) : (
        <div className="space-y-4" data-testid="answers-list">
          {localAnswers.map((ans, idx) => {
            const isAccepted = isAnswerAccepted(acceptedAnswerId, ans.id)
            const isOwnAnswer =
              Boolean(currentUserId) && currentUserId === ans.studentId
            const isEditing = editingAnswerId === ans.id
            const editedBody = editedBodies[ans.id]

            return (
              <article
                key={ans.id}
                id={`answer-${ans.id}`}
                className={`flex gap-4 rounded-lg border p-5 transition-colors sm:p-6 ${
                  isAccepted
                    ? "border-emerald-500/60 bg-emerald-500/5 shadow-xs dark:bg-emerald-950/20"
                    : "bg-card"
                }`}
                data-testid={`answer-card-${ans.id}`}
                data-accepted={isAccepted ? "true" : "false"}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-foreground">
                        {ans.studentName}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        answered {formatDetailDate(ans.createdAt)}
                      </span>
                      {ans.editedAt ? (
                        <>
                          <span
                            className="text-xs text-muted-foreground"
                            aria-hidden="true"
                          >
                            ·
                          </span>
                          <span
                            className="text-xs text-muted-foreground"
                            data-testid={`answer-edited-indicator-${ans.id}`}
                          >
                            Edited {formatDetailDate(ans.editedAt)}
                          </span>
                        </>
                      ) : null}
                      <span className="text-xs text-muted-foreground">
                        (#{idx + 1})
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isAccepted ? (
                        <Badge
                          className="gap-1 bg-emerald-600 text-white hover:bg-emerald-600"
                          data-testid={`accepted-badge-${ans.id}`}
                        >
                          <Check className="size-3" aria-hidden="true" />
                          Accepted Answer
                        </Badge>
                      ) : null}

                      {isQuestionAuthor ? (
                        <Button
                          type="button"
                          variant={isAccepted ? "secondary" : "outline"}
                          size="xs"
                          disabled={acceptingId === ans.id}
                          onClick={() => handleToggleAccepted(ans.id)}
                          data-testid={`accept-button-${ans.id}`}
                          aria-label={
                            isAccepted
                              ? "Unmark accepted answer"
                              : "Mark as accepted answer"
                          }
                        >
                          <CheckCircle2
                            className={`size-3.5 ${
                              isAccepted
                                ? "text-emerald-600"
                                : "text-muted-foreground"
                            }`}
                            data-icon="inline-start"
                          />
                          {isAccepted ? "Unmark Accepted" : "Mark as Accepted"}
                        </Button>
                      ) : null}

                      {isOwnAnswer && !isEditing ? (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => setEditingAnswerId(ans.id)}
                            data-testid={`edit-answer-button-${ans.id}`}
                          >
                            <Pencil
                              className="size-3.5"
                              data-icon="inline-start"
                            />
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            size="xs"
                            onClick={() => setDeleteTarget(ans)}
                            data-testid={`delete-answer-button-${ans.id}`}
                          >
                            <Trash2
                              className="size-3.5"
                              data-icon="inline-start"
                            />
                            Delete
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>

                  {isEditing ? (
                    <AnswerEditForm
                      questionId={questionId}
                      questionTitle={questionTitle}
                      answer={ans}
                      onCancel={() => setEditingAnswerId(null)}
                      onSaved={handleAnswerSaved}
                    />
                  ) : (
                    <>
                      <div
                        className="mt-4 text-sm"
                        data-testid={`answer-body-${ans.id}`}
                      >
                        {editedBody !== undefined ? (
                          <AnswerEditedPreview
                            content={editedBody}
                            className="text-sm"
                          />
                        ) : (
                          renderedBodies[ans.id]
                        )}
                      </div>

                      <AttachmentGallery
                        attachments={ans.attachments}
                        fallback={{
                          kind: "answer",
                          authorName: ans.studentName,
                        }}
                        testId={`answer-attachment-gallery-${ans.id}`}
                      />
                    </>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      <AnswerDeleteDialog
        open={deleteTarget !== null}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null)
        }}
        questionId={questionId}
        answer={deleteTarget}
        isAccepted={
          deleteTarget
            ? isAnswerAccepted(acceptedAnswerId, deleteTarget.id)
            : false
        }
        onDeleted={handleAnswerDeleted}
      />

      <div className="mt-12 space-y-3 border-t pt-6">
        <h3 className="text-lg font-semibold text-foreground">Your Answer</h3>
        <AnswerComposer
          questionId={questionId}
          isAuthenticated={Boolean(session?.user)}
          questionTitle={questionTitle}
          authorName={session?.user?.name ?? ""}
        />
      </div>
    </section>
  )
}
