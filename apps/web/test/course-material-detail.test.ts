import test from "node:test"
import assert from "node:assert/strict"
import {
  resolvePreviewType,
  courseMaterialDownloadUrl,
  courseMaterialPreviewUrl,
} from "../app/course-materials/presentation.js"
import CourseMaterialDetailPage from "../app/course-materials/[id]/page.js"
import { setupDom } from "./dom.js"

test("courseMaterialPreviewUrl and courseMaterialDownloadUrl point at streaming endpoints", () => {
  assert.strictEqual(
    courseMaterialPreviewUrl("abc"),
    "/api/course-materials/abc/preview"
  )
  assert.strictEqual(
    courseMaterialDownloadUrl("abc"),
    "/api/course-materials/abc/download"
  )
})

test("resolvePreviewType maps MIME and extensions to preview modes", () => {
  assert.strictEqual(resolvePreviewType("notes.pdf", "application/pdf"), "pdf")
  assert.strictEqual(
    resolvePreviewType(
      "notes.docx",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ),
    "docx"
  )
  assert.strictEqual(resolvePreviewType("figure.png", "image/png"), "image")
  assert.strictEqual(
    resolvePreviewType(
      "deck.pptx",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    ),
    "download-only"
  )
})

test("CourseMaterialDetailPage renders universityName and departmentName from a single detail fetch", async () => {
  const requestedUrls: string[] = []
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (input) => {
    const url = typeof input === "string" ? input : input.toString()
    requestedUrls.push(url)
    return new Response(
      JSON.stringify({
        id: "cm-astu-1",
        title: "Software Architecture Notes",
        courseMaterialType: "notes",
        academicPeriod: "2024/2025 semester 2",
        fileName: "notes.pdf",
        mimeType: "application/pdf",
        fileSize: 2048,
        createdAt: "2026-11-11T12:00:00.000Z",
        courseId: "c-2",
        courseCode: "SE301",
        courseName: "Software Architecture",
        universityId: "u-astu",
        universityName: "Adama Science and Technology University",
        departmentName: "Software Engineering",
        studentId: "s-1",
        studentName: "Abebe Bikila",
      }),
      {
        status: 200,
        headers: { "content-type": "application/json" },
      }
    )
  }

  const dom = setupDom()
  const prevSelf = (globalThis as { self?: unknown }).self
  ;(globalThis as { self?: unknown }).self = dom.window
  try {
    const element = await CourseMaterialDetailPage({
      params: Promise.resolve({ id: "cm-astu-1" }),
    })

    assert.strictEqual(requestedUrls.length, 1)
    assert.match(requestedUrls[0] ?? "", /\/api\/course-materials\/cm-astu-1$/)

    await dom.render(element)

    const text = dom.container.textContent ?? ""
    assert.match(text, /Adama Science and Technology University/)
    assert.match(text, /Software Engineering/)
    assert.doesNotMatch(text, /Gibiverse University/)
    assert.doesNotMatch(text, /Computer Science/)
  } finally {
    ;(globalThis as { self?: unknown }).self = prevSelf
    globalThis.fetch = originalFetch
    await dom.cleanup()
  }
})
