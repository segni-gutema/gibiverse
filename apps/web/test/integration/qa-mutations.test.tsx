import * as React from "react"
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { http, HttpResponse } from "msw"
import { beforeEach, describe, expect, test, vi } from "vitest"
import { QuestionActions } from "../../components/question-actions.js"
import { QuestionDeleteDialog } from "../../components/question-delete-dialog.js"
import { QuestionDiscussion } from "../../components/question-discussion.js"
import type { QuestionDetail } from "../../app/questions/presentation.js"
import { SAMPLE_COURSES, SAMPLE_UNIVERSITIES } from "../fixtures.js"
import { server, setupMswServer } from "./msw-server.js"

const routerMock = {
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  back: vi.fn(),
  forward: vi.fn(),
  prefetch: vi.fn(),
}

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
}))

const sessionState = vi.hoisted(() => ({
  userId: "student-author-1" as string | null,
}))

vi.mock("@/lib/auth-client", () => ({
  useSession: () => ({
    data: sessionState.userId
      ? {
          user: {
            id: sessionState.userId,
            name: "Abebe Bikila",
            email: "abebe@aau.edu.et",
          },
        }
      : null,
    isPending: false,
  }),
}))

setupMswServer()

const AUTHOR_ID = "student-author-1"

function registerAcademicHandlers() {
  server.use(
    http.get("*/api/universities", () =>
      HttpResponse.json(SAMPLE_UNIVERSITIES)
    ),
    http.get("*/api/courses", () =>
      HttpResponse.json({
        items: SAMPLE_COURSES,
        page: 1,
        pageSize: 20,
        total: SAMPLE_COURSES.length,
        totalPages: 1,
        hasMore: false,
      })
    ),
    http.get("*/api/courses/:id", ({ params }) => {
      const match = SAMPLE_COURSES.find((course) => course.id === params.id)
      if (!match) {
        return HttpResponse.json({ error: "Not found" }, { status: 404 })
      }
      return HttpResponse.json({
        ...match,
        universityName: "Addis Ababa University",
        departmentName: "Computer Science",
        materialsCount: 0,
        questionsCount: 0,
      })
    })
  )
}

function makeQuestionActionsFixture(overrides?: {
  answerCount?: number
  studentId?: string
}) {
  return {
    id: "q-edit-1",
    title: "How does dynamic programming work?",
    body: "Explain **memoization** and tabulation.",
    courseId: "course_cs101",
    universityId: "uni_aau",
    studentId: overrides?.studentId ?? AUTHOR_ID,
    answerCount: overrides?.answerCount ?? 0,
    attachments: [
      {
        id: "att-1",
        url: "/api/files/question-att-1.png?sig=1",
        expiresAt: new Date(Date.now() + 900_000).toISOString(),
        mimeType: "image/png",
        fileSize: 123,
        altText: "First diagram",
        sortOrder: 0,
      },
      {
        id: "att-2",
        url: "/api/files/question-att-2.jpg?sig=2",
        expiresAt: new Date(Date.now() + 900_000).toISOString(),
        mimeType: "image/jpeg",
        fileSize: 456,
        altText: null,
        sortOrder: 1,
      },
    ],
  }
}

const baseQuestion: QuestionDetail = {
  id: "q-100",
  courseId: "course_cs101",
  courseCode: "CS101",
  courseName: "Introduction to Computer Science",
  universityId: "uni_aau",
  studentId: AUTHOR_ID,
  studentName: "Abebe Bikila",
  title: "What is dynamic programming?",
  body: "Please explain **memoization** vs *tabulation* with $O(n)$.",
  answerCount: 1,
  acceptedAnswerId: "ans-1",
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  editedAt: null,
  attachments: [],
  answers: [
    {
      id: "ans-1",
      questionId: "q-100",
      studentId: AUTHOR_ID,
      studentName: "Abebe Bikila",
      body: "Memoization is top-down; tabulation is bottom-up.",
      isAccepted: true,
      createdAt: "2026-12-01T11:00:00.000Z",
      updatedAt: "2026-12-01T11:00:00.000Z",
      editedAt: null,
      attachments: [],
    },
  ],
}

beforeEach(() => {
  routerMock.push.mockReset()
  routerMock.replace.mockReset()
  routerMock.refresh.mockReset()
  sessionState.userId = AUTHOR_ID
})

describe("Question author actions visibility and delete guard", () => {
  test("shows Edit and Delete only for the Question author", () => {
    const question = makeQuestionActionsFixture()
    const view = render(<QuestionActions question={question} />)
    expect(screen.getByTestId("question-author-actions")).toBeInTheDocument()
    expect(screen.getByTestId("question-edit-button")).toBeEnabled()
    expect(screen.getByTestId("question-delete-button")).toBeEnabled()

    sessionState.userId = "other-student"
    view.rerender(<QuestionActions question={question} />)
    expect(
      screen.queryByTestId("question-author-actions")
    ).not.toBeInTheDocument()

    sessionState.userId = null
    view.rerender(<QuestionActions question={question} />)
    expect(
      screen.queryByTestId("question-author-actions")
    ).not.toBeInTheDocument()
  })

  test("disables Question delete with the required copy when answerCount > 0", () => {
    const question = makeQuestionActionsFixture({ answerCount: 2 })
    render(<QuestionActions question={question} />)

    expect(screen.getByTestId("question-delete-button")).toBeDisabled()
    expect(
      screen.getByTestId("question-delete-disabled-reason")
    ).toHaveTextContent("Cannot delete a question that has answers")
    expect(screen.getByTestId("question-edit-button")).toBeEnabled()
  })

  test("shows the conflict copy and disables confirmation inside the delete Dialog", () => {
    render(
      <QuestionDeleteDialog
        open
        onOpenChange={vi.fn()}
        question={{
          id: "q-delete-conflict",
          title: "Answered question",
          answerCount: 1,
        }}
      />
    )

    const dialog = screen.getByRole("dialog")
    expect(
      within(dialog).getByTestId("question-delete-conflict-message")
    ).toHaveTextContent("Cannot delete a question that has answers")
    expect(
      within(dialog).getByRole("button", { name: "Delete Permanently" })
    ).toBeDisabled()
  })
})

describe("Question edit Dialog (MSW PATCH flow)", () => {
  test("submits edited fields, removed Attachments, and updated alt text", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0, delay: null })
    registerAcademicHandlers()
    let patchRequest: { url: string; method: string; body: unknown } | null =
      null

    server.use(
      http.patch("*/api/questions/:id", async ({ request }) => {
        patchRequest = {
          url: request.url,
          method: request.method,
          body: await request.json(),
        }
        return HttpResponse.json({
          ...makeQuestionActionsFixture(),
          ...(patchRequest.body as Record<string, unknown>),
          editedAt: "2026-12-23T12:00:00.000Z",
          answers: [],
          acceptedAnswerId: null,
          createdAt: "2026-12-01T10:00:00.000Z",
          updatedAt: "2026-12-23T12:00:00.000Z",
        })
      })
    )

    render(<QuestionActions question={makeQuestionActionsFixture()} />)

    await user.click(screen.getByTestId("question-edit-button"))
    const dialog = await screen.findByRole("dialog")
    expect(
      within(dialog).getByRole("heading", { name: "Edit Question" })
    ).toBeInTheDocument()
    expect(screen.getByTestId("question-edit-title-input")).toHaveValue(
      "How does dynamic programming work?"
    )
    expect(screen.getByTestId("question-edit-body-input")).toHaveValue(
      "Explain **memoization** and tabulation."
    )

    await waitFor(() => {
      expect(
        screen.getByTestId("university-combobox-trigger")
      ).not.toBeDisabled()
    })

    fireEvent.change(screen.getByTestId("question-edit-title-input"), {
      target: { value: "Updated dynamic programming question" },
    })
    fireEvent.change(screen.getByTestId("question-edit-body-input"), {
      target: { value: "Updated **body** with LaTeX $O(n)$." },
    })

    const composer = screen.getByTestId("composer-attachments")
    await user.click(
      within(composer).getByRole("button", {
        name: "Select image 1: First diagram",
      })
    )
    fireEvent.change(screen.getByTestId("attachment-alt-input"), {
      target: { value: "Updated alt" },
    })
    await user.click(
      within(composer).getByRole("button", {
        name: "Remove Attachment 2",
      })
    )

    // This flow covers the full modal, Attachment tray, and PATCH cycle.
    await user.click(screen.getByTestId("question-edit-submit"))

    await waitFor(() => {
      expect(routerMock.refresh).toHaveBeenCalledTimes(1)
    })
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(patchRequest).not.toBeNull()
    expect(patchRequest!.url).toMatch(/\/api\/questions\/q-edit-1$/)
    expect(patchRequest!.method).toBe("PATCH")
    expect(patchRequest!.body).toEqual({
      title: "Updated dynamic programming question",
      body: "Updated **body** with LaTeX $O(n)$.",
      courseId: "course_cs101",
      removeAttachmentIds: ["att-2"],
      updatedAttachments: [{ id: "att-1", altText: "Updated alt" }],
    })
  })

  test("surfaces PATCH errors while keeping the edit Dialog open", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0, delay: null })
    registerAcademicHandlers()
    server.use(
      http.patch("*/api/questions/:id", () =>
        HttpResponse.json(
          { error: "Only the question author can edit this question" },
          { status: 403 }
        )
      )
    )

    render(<QuestionActions question={makeQuestionActionsFixture()} />)

    await user.click(screen.getByTestId("question-edit-button"))
    await screen.findByRole("dialog")
    await waitFor(() => {
      expect(
        screen.getByTestId("university-combobox-trigger")
      ).not.toBeDisabled()
    })
    await user.click(screen.getByTestId("question-edit-submit"))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Only the question author can edit this question"
    )
    expect(screen.getByRole("dialog")).toBeInTheDocument()
    expect(routerMock.refresh).not.toHaveBeenCalled()
  })
})

describe("Question delete Dialog (MSW DELETE flow)", () => {
  test("confirms before deleting, navigates to /questions, and refreshes", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0, delay: null })
    const confirmSpy = vi.fn()
    vi.stubGlobal("confirm", confirmSpy)
    let deleteRequest: { url: string; method: string } | null = null

    server.use(
      http.delete("*/api/questions/:id", ({ request }) => {
        deleteRequest = { url: request.url, method: request.method }
        return new HttpResponse(null, { status: 204 })
      })
    )

    render(<QuestionActions question={makeQuestionActionsFixture()} />)

    await user.click(screen.getByTestId("question-delete-button"))
    const dialog = await screen.findByRole("dialog")
    expect(
      within(dialog).getByRole("heading", { name: "Delete Question" })
    ).toBeInTheDocument()
    expect(dialog).toHaveTextContent("How does dynamic programming work?")
    expect(dialog).toHaveTextContent(/cannot be undone/i)

    await user.click(
      within(dialog).getByRole("button", { name: "Delete Permanently" })
    )

    await waitFor(() => {
      expect(routerMock.push).toHaveBeenCalledWith("/questions")
    })
    expect(routerMock.refresh).toHaveBeenCalledTimes(1)
    expect(deleteRequest).toEqual({
      url: expect.stringMatching(/\/api\/questions\/q-edit-1$/),
      method: "DELETE",
    })
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(confirmSpy).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  test("shows DELETE errors and keeps the confirmation Dialog open", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0, delay: null })
    server.use(
      http.delete("*/api/questions/:id", () =>
        HttpResponse.json(
          { error: "Only the question author can delete this question" },
          { status: 403 }
        )
      )
    )

    render(<QuestionActions question={makeQuestionActionsFixture()} />)

    await user.click(screen.getByTestId("question-delete-button"))
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Delete Permanently",
      })
    )

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Only the question author can delete this question"
    )
    expect(screen.getByRole("dialog")).toBeInTheDocument()
    expect(routerMock.push).not.toHaveBeenCalled()
  })
})

describe("Answer inline editing and delete warnings", () => {
  test("edits an Answer inline and shows the Edited indicator with the updated body", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0, delay: null })
    let patchBody: unknown = null

    server.use(
      http.patch("*/api/questions/q-100/answers/ans-1", async ({ request }) => {
        patchBody = await request.json()
        return HttpResponse.json({
          ...baseQuestion.answers[0],
          body: "Updated top-down and bottom-up explanation.",
          editedAt: "2026-12-20T12:00:00.000Z",
        })
      })
    )

    render(<QuestionDiscussion initialQuestion={baseQuestion} />)

    expect(
      screen.queryByTestId("answer-edited-indicator-ans-1")
    ).not.toBeInTheDocument()

    await user.click(screen.getByTestId("edit-answer-button-ans-1"))
    const form = await screen.findByTestId("answer-edit-form-ans-1")
    expect(within(form).getByTestId("answer-edit-body-input")).toHaveValue(
      "Memoization is top-down; tabulation is bottom-up."
    )

    await user.clear(within(form).getByTestId("answer-edit-body-input"))
    await user.type(
      within(form).getByTestId("answer-edit-body-input"),
      "Updated top-down and bottom-up explanation."
    )
    await user.click(within(form).getByTestId("answer-edit-submit"))

    await waitFor(() => {
      expect(
        screen.queryByTestId("answer-edit-form-ans-1")
      ).not.toBeInTheDocument()
    })
    expect(patchBody).toEqual({
      body: "Updated top-down and bottom-up explanation.",
    })
    expect(
      screen.getByTestId("answer-edited-indicator-ans-1")
    ).toHaveTextContent("Edited Dec 20, 2026")
    await waitFor(() => {
      expect(screen.getByTestId("answer-body-ans-1")).toHaveTextContent(
        "Updated top-down and bottom-up explanation."
      )
    })
    expect(routerMock.refresh).toHaveBeenCalledTimes(1)
  })

  test("warns when deleting an Accepted Answer, closes the Dialog, and removes it", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0, delay: null })
    const confirmSpy = vi.fn()
    vi.stubGlobal("confirm", confirmSpy)
    let deleteRequest: { url: string; method: string } | null = null

    server.use(
      http.delete("*/api/questions/q-100/answers/ans-1", ({ request }) => {
        deleteRequest = { url: request.url, method: request.method }
        return new HttpResponse(null, { status: 204 })
      })
    )

    render(<QuestionDiscussion initialQuestion={baseQuestion} />)

    await user.click(screen.getByTestId("delete-answer-button-ans-1"))
    const dialog = await screen.findByRole("dialog")
    expect(
      within(dialog).getByRole("heading", { name: "Delete Answer" })
    ).toBeInTheDocument()
    expect(dialog).toHaveTextContent(/clear the Accepted Answer status/i)
    expect(
      within(dialog).getByTestId("accepted-answer-delete-warning")
    ).toHaveTextContent("The Accepted Answer status will be cleared.")
    expect(dialog).toHaveTextContent(/cannot be undone/i)

    await user.click(
      within(dialog).getByRole("button", { name: "Delete Permanently" })
    )

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    })
    expect(deleteRequest).toEqual({
      url: expect.stringMatching(/\/api\/questions\/q-100\/answers\/ans-1$/),
      method: "DELETE",
    })
    expect(screen.queryByTestId("answer-card-ans-1")).not.toBeInTheDocument()
    expect(screen.getByTestId("no-answers-prompt")).toBeInTheDocument()
    expect(confirmSpy).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  test("keeps the delete Dialog open and surfaces errors when Answer deletion fails", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0, delay: null })
    server.use(
      http.delete("*/api/questions/q-100/answers/ans-1", () =>
        HttpResponse.json(
          { error: "Only the answer author can delete this answer" },
          { status: 403 }
        )
      )
    )

    render(<QuestionDiscussion initialQuestion={baseQuestion} />)

    await user.click(screen.getByTestId("delete-answer-button-ans-1"))
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Delete Permanently",
      })
    )

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Only the answer author can delete this answer"
    )
    expect(screen.getByRole("dialog")).toBeInTheDocument()
    expect(screen.getByTestId("answer-card-ans-1")).toBeInTheDocument()
  })
})

describe("Question and Answer Edited indicators", () => {
  test("renders Edited only when editedAt is non-null", () => {
    const view = render(<QuestionDiscussion initialQuestion={baseQuestion} />)
    expect(
      screen.queryByTestId("question-edited-indicator")
    ).not.toBeInTheDocument()
    expect(
      screen.queryByTestId("answer-edited-indicator-ans-1")
    ).not.toBeInTheDocument()

    view.rerender(
      <QuestionDiscussion
        initialQuestion={{
          ...baseQuestion,
          editedAt: "2026-12-20T12:00:00.000Z",
          answers: [
            {
              ...baseQuestion.answers[0]!,
              editedAt: "2026-12-21T12:00:00.000Z",
            },
          ],
        }}
      />
    )

    expect(screen.getByTestId("question-edited-indicator")).toHaveTextContent(
      "Edited Dec 20, 2026"
    )
    expect(
      screen.getByTestId("answer-edited-indicator-ans-1")
    ).toHaveTextContent("Edited Dec 21, 2026")
  })
})
