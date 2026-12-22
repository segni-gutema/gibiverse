import { expect, test } from "vitest"
import {
  resolvePreviewType,
  courseMaterialDownloadUrl,
  courseMaterialPreviewUrl,
} from "../../app/course-materials/presentation.js"

test("courseMaterialPreviewUrl and courseMaterialDownloadUrl point at v2 endpoints", () => {
  expect(courseMaterialPreviewUrl("abc")).toBe(
    "/api/course-materials/abc/preview-url"
  )
  expect(courseMaterialDownloadUrl("abc")).toBe(
    "/api/course-materials/abc/download"
  )
})

test("resolvePreviewType maps MIME and extensions to v2 preview modes", () => {
  expect(resolvePreviewType("notes.pdf", "application/pdf")).toBe("pdf")
  expect(
    resolvePreviewType(
      "notes.docx",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )
  ).toBe("docx")
  expect(resolvePreviewType("figure.png", "image/png")).toBe("download-only")
  expect(
    resolvePreviewType(
      "deck.pptx",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    )
  ).toBe("download-only")
})
