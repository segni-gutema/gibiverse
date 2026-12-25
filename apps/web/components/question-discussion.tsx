import * as React from "react"
import Link from "next/link"
import { ArrowLeft, MessageCircle } from "lucide-react"
import { Badge } from "@gibiverse/ui/components/badge"
import { Button } from "@gibiverse/ui/components/button"
import { AnswerList } from "./answer-list"
import { AttachmentGallery } from "./attachment-gallery"
import { MarkdownContent } from "./markdown-content"
import { QuestionActions } from "./question-actions"
import {
  formatDetailDate,
  type QuestionDetail,
} from "@/app/questions/presentation"

interface QuestionDiscussionProps {
  initialQuestion: QuestionDetail
}

/**
 * Server Component question/answer reader: Markdown and LaTeX render in RSC
 * while acceptance and answering stay in small client islands.
 */
export function QuestionDiscussion({
  initialQuestion,
}: QuestionDiscussionProps) {
  const question = initialQuestion

  const renderedBodies: Record<string, React.ReactNode> = {}
  for (const answer of question.answers) {
    renderedBodies[answer.id] = (
      <MarkdownContent content={answer.body} className="text-sm" />
    )
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <Button
        variant="ghost"
        className="mb-6"
        nativeButton={false}
        render={<Link href="/questions" />}
      >
        <ArrowLeft data-icon="inline-start" />
        Back to questions
      </Button>

      <article
        className="flex flex-col gap-5 rounded-xl border bg-card p-6 shadow-xs sm:p-8"
        data-testid="question-main-article"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{question.courseCode}</Badge>
            <span className="text-xs text-muted-foreground">
              {question.courseName}
            </span>
          </div>

          <h1 className="mt-3 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {question.title}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-4 border-b pb-4 text-xs text-muted-foreground">
            <span>
              Asked by{" "}
              <strong className="text-foreground">
                {question.studentName}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <time dateTime={question.createdAt}>
              {formatDetailDate(question.createdAt)}
            </time>
            {question.editedAt ? (
              <>
                <span aria-hidden="true">·</span>
                <span data-testid="question-edited-indicator">
                  Edited {formatDetailDate(question.editedAt)}
                </span>
              </>
            ) : null}
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <MessageCircle className="size-3.5" aria-hidden="true" />
              <span>{question.answerCount} answers</span>
            </span>
            <span className="ml-auto">
              <QuestionActions
                question={{
                  id: question.id,
                  title: question.title,
                  body: question.body,
                  courseId: question.courseId,
                  universityId: question.universityId,
                  attachments: question.attachments,
                  studentId: question.studentId,
                  answerCount: question.answerCount,
                }}
              />
            </span>
          </div>

          <div className="mt-6" data-testid="question-body">
            <MarkdownContent content={question.body} className="text-base" />
          </div>

          <AttachmentGallery
            attachments={question.attachments}
            fallback={{ kind: "question", title: question.title }}
            testId="question-attachment-gallery"
          />
        </div>
      </article>

      <AnswerList
        questionId={question.id}
        questionStudentId={question.studentId}
        initialAcceptedAnswerId={question.acceptedAnswerId}
        answers={question.answers}
        renderedBodies={renderedBodies}
        questionTitle={question.title}
      />
    </div>
  )
}
