import * as React from "react"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { http, HttpResponse } from "msw"
import { beforeEach, describe, expect, test, vi } from "vitest"
import { DocxPreview } from "../../components/course-material-preview/docx-preview.js"
import { PdfPreview } from "../../components/course-material-preview/pdf-preview.js"
import { createDeferred, server, setupMswServer } from "./msw-server.js"

const mammothMock = vi.hoisted(() => ({
  convertToHtml: vi.fn(),
}))

vi.mock("mammoth", () => ({
  default: mammothMock,
}))

const pdfState = vi.hoisted(() => ({
  mode: "success" as "success" | "error",
  numPages: 3,
}))

vi.mock("react-pdf", () => ({
  pdfjs: {
    GlobalWorkerOptions: { workerSrc: "" },
  },
  Document: ({
    children,
    loading,
    onLoadSuccess,
    onLoadError,
  }: {
    children?: React.ReactNode
    loading?: React.ReactNode
    onLoadSuccess?: (info: { numPages: number }) => void
    onLoadError?: (err: Error) => void
  }) => {
    const [status, setStatus] = React.useState<"loading" | "ready" | "error">(
      "loading"
    )
    const loadedRef = React.useRef(false)

    React.useEffect(() => {
      if (loadedRef.current) return
      loadedRef.current = true
      if (pdfState.mode === "error") {
        setStatus("error")
        onLoadError?.(new Error("Corrupt PDF"))
        return
      }
      setStatus("ready")
      onLoadSuccess?.({ numPages: pdfState.numPages })
    }, [onLoadError, onLoadSuccess])

    if (status === "loading") return <>{loading}</>
    if (status === "error") return null
    return <div data-testid="mock-pdf-document">{children}</div>
  },
  Page: ({ pageNumber }: { pageNumber: number }) => (
    <div data-testid="mock-pdf-page">PDF Page {pageNumber}</div>
  ),
}))

setupMswServer()

beforeEach(() => {
  mammothMock.convertToHtml.mockReset()
  pdfState.mode = "success"
  pdfState.numPages = 3
})

describe("DocxPreview (MSW + mammoth + DOMPurify)", () => {
  test("shows loading indicator while fetching and renders sanitized HTML with XSS stripped", async () => {
    const deferred = createDeferred()

    server.use(
      http.get("*/api/course-materials/cm-docx-1/preview", async () => {
        await deferred.promise
        return new HttpResponse(new Uint8Array([80, 75, 3, 4]).buffer, {
          status: 200,
          headers: {
            "content-type":
              "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          },
        })
      })
    )

    mammothMock.convertToHtml.mockResolvedValue({
      value: `
        <h1>Linear Algebra Notes</h1>
        <p>Safe paragraph</p>
        <script>window.__xss = true</script>
        <img src="x" onerror="alert(1)" alt="broken" />
        <a href="javascript:alert(2)">Bad link</a>
        <a href="https://gibiverse.example">Good link</a>
      `,
    })

    render(<DocxPreview fileUrl="/api/course-materials/cm-docx-1/preview" />)

    expect(screen.getByText(/loading preview/i)).toBeInTheDocument()

    deferred.resolve()

    const heading = await screen.findByRole("heading", {
      name: "Linear Algebra Notes",
    })
    expect(heading).toBeInTheDocument()
    expect(screen.getByText("Safe paragraph")).toBeInTheDocument()

    const container = screen.getByTestId("preview-docx")
    expect(container.querySelector("script")).toBeNull()
    const img = container.querySelector("img")
    expect(img?.getAttribute("onerror")).toBeNull()
    const badLink = screen.getByText("Bad link")
    expect(badLink.getAttribute("href")).toBeNull()
    const goodLink = screen.getByText("Good link")
    expect(goodLink.getAttribute("href")).toBe("https://gibiverse.example")
  })

  test("renders fallback error message on HTTP 500 fetch failure", async () => {
    server.use(
      http.get("*/api/course-materials/cm-docx-500/preview", () =>
        HttpResponse.json({ error: "Server down" }, { status: 500 })
      )
    )

    render(<DocxPreview fileUrl="/api/course-materials/cm-docx-500/preview" />)

    expect(
      await screen.findByText("Could not load this DOCX preview.")
    ).toBeInTheDocument()
    expect(mammothMock.convertToHtml).not.toHaveBeenCalled()
  })

  test("renders fallback error message on network error", async () => {
    server.use(
      http.get("*/api/course-materials/cm-docx-net/preview", () =>
        HttpResponse.error()
      )
    )

    render(<DocxPreview fileUrl="/api/course-materials/cm-docx-net/preview" />)

    expect(
      await screen.findByText("Could not load this DOCX preview.")
    ).toBeInTheDocument()
  })

  test("renders fallback error message when mammoth fails on corrupt DOCX data", async () => {
    server.use(
      http.get(
        "*/api/course-materials/cm-docx-corrupt/preview",
        () =>
          new HttpResponse(new Uint8Array([0, 1, 2, 3]).buffer, {
            status: 200,
            headers: { "content-type": "application/octet-stream" },
          })
      )
    )

    mammothMock.convertToHtml.mockRejectedValue(
      new Error("Could not find central directory")
    )

    render(
      <DocxPreview fileUrl="/api/course-materials/cm-docx-corrupt/preview" />
    )

    expect(
      await screen.findByText("Could not load this DOCX preview.")
    ).toBeInTheDocument()
  })
})

describe("PdfPreview (react-pdf integration)", () => {
  test("renders PDF pages and handles Previous/Next pagination bounds", async () => {
    const user = userEvent.setup()

    render(<PdfPreview fileUrl="/api/course-materials/cm-pdf-1/preview" />)

    await waitFor(() => {
      expect(screen.getByText("Page 1 of 3")).toBeInTheDocument()
    })
    expect(screen.getByTestId("mock-pdf-page")).toHaveTextContent("PDF Page 1")

    const prevButton = screen.getByRole("button", { name: "Previous" })
    const nextButton = screen.getByRole("button", { name: "Next" })
    expect(prevButton).toBeDisabled()
    expect(nextButton).not.toBeDisabled()

    await user.click(nextButton)
    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument()
    expect(prevButton).not.toBeDisabled()

    await user.click(nextButton)
    expect(screen.getByText("Page 3 of 3")).toBeInTheDocument()
    expect(nextButton).toBeDisabled()

    await user.click(prevButton)
    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument()
  })

  test("renders fallback error message when PDF fails to load", async () => {
    pdfState.mode = "error"

    render(<PdfPreview fileUrl="/api/course-materials/cm-pdf-bad/preview" />)

    expect(
      await screen.findByText("Could not load this PDF preview.")
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Next" })
    ).not.toBeInTheDocument()
  })
})
