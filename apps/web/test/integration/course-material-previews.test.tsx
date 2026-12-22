import * as React from "react"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { http, HttpResponse } from "msw"
import { beforeEach, describe, expect, test, vi } from "vitest"
import { CourseMaterialPreview } from "../../components/course-material-preview/index.js"
import {
  DOCX_AUTO_PREVIEW_LIMIT_BYTES,
  DocxPreview,
} from "../../components/course-material-preview/docx-preview.js"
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
  lastDocumentProps: null as Record<string, unknown> | null,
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
    file,
    options,
    externalLinkTarget,
    externalLinkRel,
  }: {
    children?: React.ReactNode
    loading?: React.ReactNode
    onLoadSuccess?: (info: { numPages: number }) => void
    onLoadError?: (err: Error) => void
    file?: unknown
    options?: unknown
    externalLinkTarget?: string
    externalLinkRel?: string
  }) => {
    const [status, setStatus] = React.useState<"loading" | "ready" | "error">(
      "loading"
    )
    const loadedRef = React.useRef(false)

    React.useEffect(() => {
      pdfState.lastDocumentProps = {
        file,
        options,
        externalLinkTarget,
        externalLinkRel,
      }
      if (loadedRef.current) return
      loadedRef.current = true
      if (pdfState.mode === "error") {
        setStatus("error")
        onLoadError?.(new Error("Corrupt PDF"))
        return
      }
      setStatus("ready")
      onLoadSuccess?.({ numPages: pdfState.numPages })
    }, [
      externalLinkRel,
      externalLinkTarget,
      file,
      onLoadError,
      onLoadSuccess,
      options,
    ])

    if (status === "loading") return <>{loading}</>
    if (status === "error") return null
    return <div data-testid="mock-pdf-document">{children}</div>
  },
  Page: ({ pageNumber, width }: { pageNumber: number; width?: number }) => (
    <div data-testid="mock-pdf-page" data-width={width}>
      PDF Page {pageNumber}
    </div>
  ),
}))

setupMswServer()

beforeEach(() => {
  mammothMock.convertToHtml.mockReset()
  pdfState.mode = "success"
  pdfState.numPages = 3
  pdfState.lastDocumentProps = null
})

describe("DocxPreview (MSW + mammoth + DOMPurify)", () => {
  test("shows loading indicator while fetching and renders strictly sanitized HTML", async () => {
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
        <p style="color:red">Safe paragraph</p>
        <script>window.__xss = true</script>
        <style>body { display: none; }</style>
        <iframe src="https://evil.example"></iframe>
        <object data="https://evil.example/a.swf"></object>
        <embed src="https://evil.example/a.swf" />
        <form action="https://evil.example"><input name="x" /></form>
        <img src="x" onerror="alert(1)" alt="broken" />
        <img src="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" alt="svg-img" />
        <img src="data:image/png;base64,iVBORw0KGgo=" alt="png-img" />
        <a href="javascript:alert(2)">Bad link</a>
        <a href="data:text/html,<script>alert(1)</script>">Data link</a>
        <a href="https://gibiverse.example">Good link</a>
        <a href="mailto:student@gibiverse.example">Mail link</a>
      `,
    })

    render(<DocxPreview fileUrl="/api/course-materials/cm-docx-1/preview" />)

    expect(screen.getByText(/loading preview/i)).toBeInTheDocument()

    deferred.resolve()

    const heading = await screen.findByRole("heading", {
      name: "Linear Algebra Notes",
    })
    expect(heading).toBeInTheDocument()
    const safeParagraph = screen.getByText("Safe paragraph")
    expect(safeParagraph).toBeInTheDocument()
    expect(safeParagraph.getAttribute("style")).toBeNull()

    const container = screen.getByTestId("preview-docx")
    expect(container.querySelector("script")).toBeNull()
    expect(container.querySelector("style")).toBeNull()
    expect(container.querySelector("iframe")).toBeNull()
    expect(container.querySelector("object")).toBeNull()
    expect(container.querySelector("embed")).toBeNull()
    expect(container.querySelector("form")).toBeNull()

    const brokenImg = screen.getByAltText("broken")
    expect(brokenImg.getAttribute("onerror")).toBeNull()
    expect(brokenImg.getAttribute("src")).toBeNull()

    const svgImg = screen.getByAltText("svg-img")
    expect(svgImg.getAttribute("src")).toBeNull()

    const pngImg = screen.getByAltText("png-img")
    expect(pngImg.getAttribute("src")).toBe(
      "data:image/png;base64,iVBORw0KGgo="
    )

    const badLink = screen.getByText("Bad link")
    expect(badLink.getAttribute("href")).toBeNull()
    expect(badLink.getAttribute("target")).toBeNull()
    expect(badLink.getAttribute("rel")).toBeNull()

    const dataLink = screen.getByText("Data link")
    expect(dataLink.getAttribute("href")).toBeNull()

    const goodLink = screen.getByText("Good link")
    expect(goodLink.getAttribute("href")).toBe("https://gibiverse.example")
    expect(goodLink.getAttribute("target")).toBe("_blank")
    expect(goodLink.getAttribute("rel")).toBe("noopener noreferrer")

    const mailLink = screen.getByText("Mail link")
    expect(mailLink.getAttribute("href")).toBe(
      "mailto:student@gibiverse.example"
    )
    expect(mailLink.getAttribute("target")).toBe("_blank")
    expect(mailLink.getAttribute("rel")).toBe("noopener noreferrer")
  })

  test("guards DOCX files over 10 MB until Preview anyway is clicked", async () => {
    const user = userEvent.setup()
    let fetchCount = 0

    server.use(
      http.get("*/api/course-materials/cm-docx-big/preview", () => {
        fetchCount += 1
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
      value: "<p>Large document loaded</p>",
    })

    render(
      <DocxPreview
        fileUrl="/api/course-materials/cm-docx-big/preview"
        fileSize={DOCX_AUTO_PREVIEW_LIMIT_BYTES + 1024}
        fileName="huge-notes.docx"
        downloadUrl="/api/course-materials/cm-docx-big/download"
      />
    )

    expect(screen.getByTestId("docx-size-guard")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Download" })).toHaveAttribute(
      "href",
      "/api/course-materials/cm-docx-big/download"
    )
    expect(fetchCount).toBe(0)

    await user.click(screen.getByRole("button", { name: "Preview anyway" }))

    expect(await screen.findByText("Large document loaded")).toBeInTheDocument()
    expect(fetchCount).toBe(1)
  })

  test("aborts in-flight fetch on unmount", async () => {
    let signal: AbortSignal | undefined
    const deferred = createDeferred()

    server.use(
      http.get(
        "*/api/course-materials/cm-docx-abort/preview",
        ({ request }) => {
          signal = request.signal
          return deferred.promise.then(
            () =>
              new HttpResponse(new Uint8Array([80, 75, 3, 4]).buffer, {
                status: 200,
              })
          )
        }
      )
    )

    const { unmount } = render(
      <DocxPreview fileUrl="/api/course-materials/cm-docx-abort/preview" />
    )

    await waitFor(() => {
      expect(signal).toBeDefined()
    })
    expect(signal?.aborted).toBe(false)

    unmount()
    expect(signal?.aborted).toBe(true)
    deferred.resolve()
  })

  test("renders fallback error message with Retry and Download on HTTP 500", async () => {
    server.use(
      http.get("*/api/course-materials/cm-docx-500/preview", () =>
        HttpResponse.json({ error: "Server down" }, { status: 500 })
      )
    )

    render(
      <DocxPreview
        fileUrl="/api/course-materials/cm-docx-500/preview"
        downloadUrl="/api/course-materials/cm-docx-500/download"
        fileName="notes.docx"
      />
    )

    expect(
      await screen.findByText("Could not load this DOCX preview.")
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Download" })).toHaveAttribute(
      "href",
      "/api/course-materials/cm-docx-500/download"
    )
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
  test("passes hardened options and external link attributes to Document", async () => {
    render(<PdfPreview fileUrl="/api/course-materials/cm-pdf-sec/preview" />)

    await waitFor(() => {
      expect(pdfState.lastDocumentProps).not.toBeNull()
    })
    expect(pdfState.lastDocumentProps?.options).toEqual({
      enableXfa: false,
    })
    expect(pdfState.lastDocumentProps?.externalLinkTarget).toBe("_blank")
    expect(pdfState.lastDocumentProps?.externalLinkRel).toBe(
      "noopener noreferrer"
    )
  })

  test("handles zoom controls, fit width, page jumping, buttons, and arrow keys", async () => {
    const user = userEvent.setup()

    render(<PdfPreview fileUrl="/api/course-materials/cm-pdf-1/preview" />)

    await waitFor(() => {
      expect(screen.getByText("Page 1 of 3")).toBeInTheDocument()
    })

    // Zoom controls
    const zoomLevel = screen.getByTestId("pdf-zoom-level")
    expect(zoomLevel).toHaveTextContent("100%")
    const fitWidthButton = screen.getByRole("button", { name: "Fit width" })
    expect(fitWidthButton).toBeDisabled()

    await user.click(screen.getByRole("button", { name: "Zoom in" }))
    expect(zoomLevel).toHaveTextContent("125%")
    expect(fitWidthButton).not.toBeDisabled()

    await user.click(screen.getByRole("button", { name: "Zoom out" }))
    expect(zoomLevel).toHaveTextContent("100%")

    await user.click(screen.getByRole("button", { name: "Zoom in" }))
    await user.click(fitWidthButton)
    expect(zoomLevel).toHaveTextContent("100%")

    // Previous/Next buttons
    const prevButton = screen.getByRole("button", { name: "Previous" })
    const nextButton = screen.getByRole("button", { name: "Next" })
    expect(prevButton).toBeDisabled()
    expect(nextButton).not.toBeDisabled()

    await user.click(nextButton)
    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument()

    // Arrow key navigation
    await user.keyboard("{ArrowRight}")
    expect(screen.getByText("Page 3 of 3")).toBeInTheDocument()
    expect(nextButton).toBeDisabled()

    await user.keyboard("{ArrowLeft}")
    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument()

    // Typing inside page number input ignores arrow-key page turns
    const pageInput = screen.getByLabelText("Page number")
    await user.click(pageInput)
    await user.keyboard("{ArrowRight}")
    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument()

    // Editable page jump
    await user.clear(pageInput)
    await user.type(pageInput, "3{Enter}")
    expect(screen.getByText("Page 3 of 3")).toBeInTheDocument()

    // Out-of-bounds page jump clamps to range
    await user.clear(pageInput)
    await user.type(pageInput, "99{Enter}")
    expect(screen.getByText("Page 3 of 3")).toBeInTheDocument()
    expect(pageInput).toHaveValue("3")
  })

  test("renders Retry and Download fallback when PDF fails to load", async () => {
    pdfState.mode = "error"

    render(
      <PdfPreview
        fileUrl="/api/course-materials/cm-pdf-bad/preview"
        downloadUrl="/api/course-materials/cm-pdf-bad/download"
        fileName="broken.pdf"
      />
    )

    expect(
      await screen.findByText("Could not load this PDF preview.")
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Download" })).toHaveAttribute(
      "href",
      "/api/course-materials/cm-pdf-bad/download"
    )
    expect(
      screen.queryByRole("button", { name: "Next" })
    ).not.toBeInTheDocument()
  })
})

describe("CourseMaterialPreview (.pptx and 1x preview-url refresh)", () => {
  test("renders clear download-only copy with PDF export tip for .pptx", () => {
    render(
      <CourseMaterialPreview
        courseMaterialId="cm-pptx-1"
        fileName="slides.pptx"
        fileSize={1024 * 500}
        previewType="download-only"
      />
    )

    expect(screen.getByTestId("preview-fallback")).toBeInTheDocument()
    expect(
      screen.getByText(/export slides as PDF for instant inline preview/i)
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Download" })).toHaveAttribute(
      "href",
      "/api/course-materials/cm-pptx-1/download"
    )
  })

  test("automatically refreshes an expired preview-url once and renders the DOCX preview", async () => {
    let previewUrlCalls = 0

    server.use(
      http.get("*/api/course-materials/cm-refresh-ok/preview-url", () => {
        previewUrlCalls += 1
        return HttpResponse.json({
          url: `/api/files/cm-refresh-ok?attempt=${previewUrlCalls}`,
          expiresAt: new Date(Date.now() + 900_000).toISOString(),
        })
      }),
      http.get("*/api/files/cm-refresh-ok", ({ request }) => {
        const url = new URL(request.url)
        if (url.searchParams.get("attempt") === "1") {
          return HttpResponse.json({ error: "Expired" }, { status: 403 })
        }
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
      value: "<p>Refreshed DOCX content</p>",
    })

    render(
      <CourseMaterialPreview
        courseMaterialId="cm-refresh-ok"
        fileName="notes.docx"
        fileSize={2048}
        previewType="docx"
      />
    )

    expect(
      await screen.findByText("Refreshed DOCX content")
    ).toBeInTheDocument()
    expect(previewUrlCalls).toBe(2)
  })

  test("stops refreshing after 1 automatic retry and falls back to Retry + Download", async () => {
    let previewUrlCalls = 0

    server.use(
      http.get("*/api/course-materials/cm-refresh-fail/preview-url", () => {
        previewUrlCalls += 1
        return HttpResponse.json({
          url: `/api/files/cm-refresh-fail?attempt=${previewUrlCalls}`,
          expiresAt: new Date(Date.now() + 900_000).toISOString(),
        })
      }),
      http.get("*/api/files/cm-refresh-fail", () =>
        HttpResponse.json({ error: "Expired" }, { status: 403 })
      )
    )

    render(
      <CourseMaterialPreview
        courseMaterialId="cm-refresh-fail"
        fileName="notes.docx"
        fileSize={2048}
        previewType="docx"
      />
    )

    expect(
      await screen.findByText(/preview link may have expired/i)
    ).toBeInTheDocument()
    expect(previewUrlCalls).toBe(2)
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Download" })).toHaveAttribute(
      "href",
      "/api/course-materials/cm-refresh-fail/download"
    )
  })
})
