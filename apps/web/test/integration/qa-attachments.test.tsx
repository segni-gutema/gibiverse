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
import { AskQuestionForm } from "../../components/ask-question-form.js"
import { AttachmentGallery } from "../../components/attachment-gallery.js"
import { MarkdownComposer } from "../../components/markdown-composer.js"
import { QuestionDiscussion } from "../../components/question-discussion.js"
import type { QuestionDetail } from "../../app/questions/presentation.js"
import { SAMPLE_UNIVERSITIES } from "../fixtures.js"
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

vi.mock("@/lib/auth-client", () => ({
  useSession: () => ({
    data: {
      user: {
        id: "student-author-1",
        name: "Abebe Bikila",
        email: "abebe@aau.edu.et",
      },
    },
    isPending: false,
  }),
}))

setupMswServer()

beforeEach(() => {
  routerMock.push.mockReset()
  routerMock.replace.mockReset()
  routerMock.refresh.mockReset()
  server.use(
    http.get("*/api/courses/:id", ({ params }) =>
      HttpResponse.json({
        id: params.id,
        code: "CS101",
        name: "Introduction to Computer Science",
        universityId: "uni_aau",
        universityName: "Addis Ababa University",
        departmentId: "dept_cs",
        departmentName: "Computer Science",
        materialsCount: 0,
        questionsCount: 0,
      })
    )
  )
})

function createPngFile(name: string, size = 4) {
  return new File([new Uint8Array(size).fill(1)], name, {
    type: "image/png",
  })
}

function registerAttachmentUploadHandlers() {
  const intents: Array<Record<string, unknown>> = []
  const puts: Array<{
    contentType: string | null
    contentLength: string | null
    size: number
  }> = []

  server.use(
    http.post(
      "*/api/questions/attachments/upload-intent",
      async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>
        intents.push(body)
        const fileName = String(body.fileName ?? "image.png")
        return HttpResponse.json({
          uploadUrl: `/api/files/pending%2Fqa-attachments%2F${encodeURIComponent(fileName)}?sig=abc`,
          uploadToken: `token-${fileName}.sig`,
          expiresAt: new Date(Date.now() + 900_000).toISOString(),
        })
      }
    ),
    http.put("*/api/files/*", async ({ request }) => {
      const body = await request.arrayBuffer()
      puts.push({
        contentType: request.headers.get("content-type"),
        contentLength: request.headers.get("content-length"),
        size: body.byteLength,
      })
      return new HttpResponse(null, { status: 200 })
    })
  )

  return { intents, puts }
}

describe("MarkdownComposer Attachment tray", () => {
  test("uploads chips via upload-intent and PUT, edits alt text, removes chips, hides Add image at 4, and rejects invalid files", async () => {
    const user = userEvent.setup({ delay: null, applyAccept: false })
    const { intents, puts } = registerAttachmentUploadHandlers()

    render(
      <MarkdownComposer
        value=""
        onChange={() => {}}
        attachmentAltTextFallback={(index) =>
          `Attachment ${index + 1} for Test Question`
        }
      />
    )

    const files = [
      createPngFile("one.png"),
      createPngFile("two.png"),
      createPngFile("three.png"),
      createPngFile("four.png"),
    ]
    await user.upload(screen.getByTestId("attachment-file-input"), files)

    await waitFor(() => expect(intents).toHaveLength(4))
    await waitFor(() => expect(puts).toHaveLength(4))
    await waitFor(() =>
      expect(screen.queryAllByLabelText("Uploading image")).toHaveLength(0)
    )

    expect(intents.map((item) => item.fileName).sort()).toEqual([
      "four.png",
      "one.png",
      "three.png",
      "two.png",
    ])
    expect(puts.every((item) => item.contentType === "image/png")).toBe(true)
    expect(puts.every((item) => item.size === 4)).toBe(true)
    expect(screen.getAllByTestId(/^attachment-chip-\d+$/)).toHaveLength(4)
    expect(screen.queryByTestId("attachment-add-tile")).not.toBeInTheDocument()

    await user.click(
      screen.getByRole("button", { name: "Select image 1: one.png" })
    )
    const altInput = screen.getByTestId("attachment-alt-input")
    await user.type(altInput, "First diagram")
    expect(
      screen
        .getByRole("button", { name: "Select image 1: one.png" })
        .querySelector("img")
    ).toHaveAttribute("alt", "First diagram")

    await user.click(screen.getByRole("button", { name: "Remove two.png" }))
    expect(screen.getAllByTestId(/^attachment-chip-\d+$/)).toHaveLength(3)
    expect(
      screen.getByRole("button", { name: "Select image 2: three.png" })
    ).toBeInTheDocument()
    expect(screen.getByTestId("attachment-add-tile")).toBeInTheDocument()

    await user.upload(
      screen.getByTestId("attachment-file-input"),
      new File([new Uint8Array([1, 2])], "anim.gif", { type: "image/gif" })
    )
    expect(await screen.findByRole("alert")).toHaveTextContent(/unsupported/i)
    expect(intents).toHaveLength(4)
    expect(screen.getAllByTestId(/^attachment-chip-\d+$/)).toHaveLength(3)
  })

  test("AskQuestionForm submits uploaded images with alt text and omits blank alt text", async () => {
    const user = userEvent.setup({ delay: null })
    const { intents, puts } = registerAttachmentUploadHandlers()
    const capturedBodies: Array<{
      attachments?: Array<{ uploadToken: string; altText?: string }>
    }> = []

    server.use(
      http.post("*/api/questions", async ({ request }) => {
        capturedBodies.push(
          (await request.json()) as {
            attachments?: Array<{ uploadToken: string; altText?: string }>
          }
        )
        return HttpResponse.json({ id: "q-new-attach" }, { status: 201 })
      })
    )

    render(
      <AskQuestionForm
        universities={SAMPLE_UNIVERSITIES}
        initialCourseId="course_cs101"
        initialUniversityId="uni_aau"
      />
    )

    await waitFor(() =>
      expect(screen.getByTestId("course-combobox")).toHaveValue(
        "CS101 — Introduction to Computer Science"
      )
    )
    await user.type(screen.getByLabelText(/title/i), "Circuit diagrams")
    await user.type(screen.getByLabelText(/question body/i), "See the images.")

    await user.upload(screen.getByTestId("attachment-file-input"), [
      createPngFile("diagram-1.png", 12),
      createPngFile("diagram-2.png", 16),
    ])

    await waitFor(() => expect(intents).toHaveLength(2))
    await waitFor(() => expect(puts).toHaveLength(2))
    await waitFor(() =>
      expect(screen.queryAllByLabelText("Uploading image")).toHaveLength(0)
    )
    expect(intents).toContainEqual(
      expect.objectContaining({
        fileName: "diagram-1.png",
        mimeType: "image/png",
        fileSize: 12,
      })
    )

    await user.click(
      screen.getByRole("button", { name: "Select image 1: diagram-1.png" })
    )
    await user.type(screen.getByTestId("attachment-alt-input"), "  Wiring  ")
    await user.click(screen.getByRole("button", { name: /post question/i }))

    await waitFor(() =>
      expect(routerMock.push).toHaveBeenCalledWith("/questions")
    )
    expect(capturedBodies).toHaveLength(1)
    expect(capturedBodies[0]?.attachments).toEqual([
      { uploadToken: "token-diagram-1.png.sig", altText: "Wiring" },
      { uploadToken: "token-diagram-2.png.sig" },
    ])
  })
})

describe("AttachmentGallery single and multi-image views", () => {
  test("renders a single aspect-preserved image with a caption only when alt text exists", () => {
    const attachment = {
      id: "att-single",
      url: "/img/single.png",
      expiresAt: new Date(Date.now() + 900_000).toISOString(),
      mimeType: "image/png",
      fileSize: 128,
      altText: null,
      sortOrder: 0,
    }
    const { unmount } = render(
      <AttachmentGallery
        attachments={[attachment]}
        fallback={{ kind: "question", title: "Circuit theory" }}
      />
    )

    const image = screen.getByTestId("attachment-image-0")
    expect(image).toHaveAttribute("src", "/img/single.png")
    expect(image).toHaveAttribute("alt", "Attachment 1 for Circuit theory")
    expect(image).toHaveAttribute("loading", "lazy")
    expect(image).toHaveAttribute("decoding", "async")
    expect(image.className).toContain("object-contain")
    expect(image.className).toContain("max-h-[420px]")
    expect(screen.queryByText("No alt text")).not.toBeInTheDocument()
    expect(
      screen.getByTestId("attachment-figure-0").querySelector("figcaption")
    ).toBeNull()

    fireEvent.click(screen.getByTestId("attachment-open-0"))
    expect(screen.getByRole("dialog")).toBeInTheDocument()
    expect(screen.getByTestId("lightbox-image")).toHaveAttribute(
      "src",
      "/img/single.png"
    )
    expect(screen.getByText("1 / 1")).toBeInTheDocument()
    expect(screen.getByTestId("lightbox-caption")).toHaveTextContent(
      "Attachment 1 for Circuit theory"
    )
    expect(screen.queryByTestId("lightbox-prev")).not.toBeInTheDocument()
    expect(screen.queryByTestId("lightbox-next")).not.toBeInTheDocument()
    const originalLink = screen.getByTestId("lightbox-open-original")
    expect(originalLink).toHaveAttribute("href", "/img/single.png")
    expect(originalLink).toHaveAttribute("target", "_blank")
    expect(originalLink).toHaveAttribute("rel", "noopener noreferrer")
    unmount()

    render(
      <AttachmentGallery
        attachments={[{ ...attachment, altText: "A labeled diagram" }]}
        fallback={{ kind: "question", title: "Circuit theory" }}
      />
    )
    const captionedImage = screen.getByTestId("attachment-image-0")
    expect(captionedImage).toHaveAttribute("alt", "A labeled diagram")
    expect(
      screen.getByTestId("attachment-figure-0").querySelector("figcaption")
    ).toHaveTextContent("A labeled diagram")
  })

  test("renders a two-column grid for multiple images and supports lightbox arrows, overlay buttons, counter, caption, and Open original", async () => {
    const user = userEvent.setup({ delay: null })
    const attachments = [
      {
        id: "att-b",
        url: "/img/second.png",
        expiresAt: new Date(Date.now() + 900_000).toISOString(),
        mimeType: "image/png",
        fileSize: 200,
        altText: "Second diagram",
        sortOrder: 1,
      },
      {
        id: "att-a",
        url: "/img/first.png",
        expiresAt: new Date(Date.now() + 900_000).toISOString(),
        mimeType: "image/png",
        fileSize: 100,
        altText: null,
        sortOrder: 0,
      },
    ]

    render(
      <AttachmentGallery
        attachments={attachments}
        fallback={{ kind: "question", title: "Circuit theory" }}
      />
    )

    const figure0 = screen.getByTestId("attachment-figure-0")
    const figure1 = screen.getByTestId("attachment-figure-1")
    expect(
      screen.getByTestId("attachment-gallery").querySelector(".grid")
    ).toHaveClass("grid", "gap-3", "sm:grid-cols-2")
    expect(within(figure0).getByTestId("attachment-image-0")).toHaveAttribute(
      "src",
      "/img/first.png"
    )
    expect(within(figure0).getByTestId("attachment-image-0")).toHaveAttribute(
      "alt",
      "Attachment 1 for Circuit theory"
    )
    expect(within(figure0).getByText("No alt text")).toHaveClass("italic")
    expect(within(figure0).getByTestId("attachment-open-0")).toHaveClass(
      "aspect-[4/3]"
    )
    expect(within(figure0).getByTestId("attachment-image-0")).toHaveClass(
      "object-cover"
    )
    expect(within(figure1).getByTestId("attachment-image-1")).toHaveAttribute(
      "src",
      "/img/second.png"
    )
    expect(within(figure1).getByText("Second diagram")).toBeInTheDocument()

    await user.click(screen.getByTestId("attachment-open-0"))
    expect(screen.getByRole("dialog")).toBeInTheDocument()
    expect(screen.getByTestId("lightbox-image")).toHaveAttribute(
      "src",
      "/img/first.png"
    )
    expect(screen.getByText("1 / 2")).toBeInTheDocument()
    expect(screen.getByTestId("lightbox-caption")).toHaveTextContent(
      "Attachment 1 for Circuit theory"
    )
    expect(screen.getByTestId("lightbox-prev")).toBeDisabled()
    expect(screen.getByTestId("lightbox-next")).not.toBeDisabled()

    fireEvent.keyDown(document, { key: "ArrowRight" })
    expect(screen.getByTestId("lightbox-image")).toHaveAttribute(
      "src",
      "/img/second.png"
    )
    expect(screen.getByText("2 / 2")).toBeInTheDocument()
    expect(screen.getByTestId("lightbox-caption")).toHaveTextContent(
      "Second diagram"
    )
    expect(screen.getByTestId("lightbox-prev")).not.toBeDisabled()
    expect(screen.getByTestId("lightbox-next")).toBeDisabled()
    expect(screen.getByTestId("lightbox-open-original")).toHaveAttribute(
      "href",
      "/img/second.png"
    )

    fireEvent.keyDown(document, { key: "ArrowRight" })
    expect(screen.getByText("2 / 2")).toBeInTheDocument()
    fireEvent.keyDown(document, { key: "ArrowLeft" })
    expect(screen.getByText("1 / 2")).toBeInTheDocument()
    expect(screen.getByTestId("lightbox-image")).toHaveAttribute(
      "src",
      "/img/first.png"
    )

    await user.click(screen.getByTestId("lightbox-next"))
    expect(screen.getByText("2 / 2")).toBeInTheDocument()
    await user.click(screen.getByTestId("lightbox-prev"))
    expect(screen.getByText("1 / 2")).toBeInTheDocument()
    expect(screen.getByTestId("lightbox-open-original")).toHaveAttribute(
      "href",
      "/img/first.png"
    )
  })
})

describe("QuestionDiscussion Attachment galleries", () => {
  test("renders question and Answer Attachments below their bodies with fallback alt text", () => {
    const question: QuestionDetail = {
      id: "q-attach",
      courseId: "course_cs101",
      courseCode: "CS101",
      courseName: "Introduction to Computer Science",
      universityId: "uni_aau",
      studentId: "student-author-1",
      studentName: "Abebe Bikila",
      title: "How does this circuit work?",
      body: "Please see the diagram.",
      answerCount: 1,
      acceptedAnswerId: null,
      createdAt: "2026-12-01T10:00:00.000Z",
      updatedAt: "2026-12-01T10:00:00.000Z",
      editedAt: null,
      attachments: [
        {
          id: "q-att-1",
          url: "/img/question.png",
          expiresAt: new Date(Date.now() + 900_000).toISOString(),
          mimeType: "image/png",
          fileSize: 321,
          altText: "Question circuit diagram",
          sortOrder: 0,
        },
      ],
      answers: [
        {
          id: "ans-1",
          questionId: "q-attach",
          studentId: "student-peer-2",
          studentName: "Tigist Haile",
          body: "See the answer diagram.",
          isAccepted: false,
          createdAt: "2026-12-01T11:00:00.000Z",
          updatedAt: "2026-12-01T11:00:00.000Z",
          editedAt: null,
          attachments: [
            {
              id: "ans-att-1",
              url: "/img/answer.png",
              expiresAt: new Date(Date.now() + 900_000).toISOString(),
              mimeType: "image/jpeg",
              fileSize: 654,
              altText: null,
              sortOrder: 0,
            },
          ],
        },
      ],
    }

    render(<QuestionDiscussion initialQuestion={question} />)

    const questionGallery = screen.getByTestId("question-attachment-gallery")
    expect(
      within(questionGallery).getByTestId("attachment-image-0")
    ).toHaveAttribute("alt", "Question circuit diagram")
    expect(
      within(questionGallery).getByText("Question circuit diagram")
    ).toBeInTheDocument()

    const answerGallery = screen.getByTestId("answer-attachment-gallery-ans-1")
    expect(
      within(answerGallery).getByTestId("attachment-image-0")
    ).toHaveAttribute("alt", "Attachment 1 for answer by Tigist Haile")
    expect(
      within(answerGallery).queryByText("No alt text")
    ).not.toBeInTheDocument()
    expect(
      within(answerGallery)
        .getByTestId("attachment-figure-0")
        .querySelector("figcaption")
    ).toBeNull()
  })
})
