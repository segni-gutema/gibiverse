"use client"

import * as React from "react"
import { Check, CheckCircle2 } from "lucide-react"
import { Badge } from "@gibiverse/ui/components/badge"
import { Button } from "@gibiverse/ui/components/button"
import { AnswerComposer } from "./answer-composer"
import { AttachmentGallery } from "./attachment-gallery"
import { client } from "@gibiverse/api-client"
import {
  canAcceptAnswer,
  formatDetailDate,
  isAnswerAccepted,
  type AnswerItem,
} from "@/app/questions/presentation"
import { useSession } from "@/lib/auth-client"

export type AnswerMetadata = Omit<AnswerItem, "body">

interface AnswerListProps {
  questionId: string
  questionStudentId: string | null
  initialAcceptedAnswerId: string | null
  answers: AnswerMetadata[]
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

  const { data: session } = useSession()
  const currentUserId = session?.user?.id
  const isAuthor = canAcceptAnswer(questionStudentId, currentUserId)

  async function handleToggleAccepted(answerId: string) {
    if (!isAuthor || acceptingId) return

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

  return (
    <section className="mt-10 space-y-6" aria-labelledby="answers-heading">
      <div className="flex items-center justify-between">
        <h2
          id="answers-heading"
          className="text-xl font-bold tracking-tight text-foreground"
        >
          {answers.length} {answers.length === 1 ? "Answer" : "Answers"}
        </h2>
      </div>

      {acceptError ? (
        <p className="text-xs font-medium text-destructive" role="alert">
          {acceptError}
        </p>
      ) : null}

      {answers.length === 0 ? (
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
          {answers.map((ans, idx) => {
            const isAccepted = isAnswerAccepted(acceptedAnswerId, ans.id)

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
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-foreground">
                        {ans.studentName}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        answered {formatDetailDate(ans.createdAt)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        (#{idx + 1})
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {isAccepted ? (
                        <Badge
                          className="gap-1 bg-emerald-600 text-white hover:bg-emerald-600"
                          data-testid={`accepted-badge-${ans.id}`}
                        >
                          <Check className="size-3" aria-hidden="true" />
                          Accepted Answer
                        </Badge>
                      ) : null}

                      {isAuthor ? (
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
                    </div>
                  </div>

                  <div
                    className="mt-4 text-sm"
                    data-testid={`answer-body-${ans.id}`}
                  >
                    {renderedBodies[ans.id]}
                  </div>

                  <AttachmentGallery
                    attachments={ans.attachments}
                    fallback={{
                      kind: "answer",
                      authorName: ans.studentName,
                    }}
                    testId={`answer-attachment-gallery-${ans.id}`}
                  />
                </div>
              </article>
            )
          })}
        </div>
      )}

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
