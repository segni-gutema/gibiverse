import { expect, test } from "vitest"
import { MAX_FILE_SIZE_BYTES } from "@gibiverse/shared/types"
import {
  validateFile,
  sanitizeTitleFromFilename,
  detectCourseMaterialType,
} from "../../lib/course-material-validation"

function makeFile(overrides: {
  name?: string
  size?: number
  type?: string
}): File {
  const name = overrides.name ?? "notes.pdf"
  const type = overrides.type ?? "application/pdf"
  const size = overrides.size ?? 1024
  const buffer = Buffer.alloc(size, 1)
  return new File([buffer], name, { type })
}

test("rejects empty files (0 bytes)", () => {
  const result = validateFile(makeFile({ size: 0, name: "empty.pdf" }))
  expect(result.valid).toBe(false)
  expect(result.error ?? "").toMatch(/empty/i)
})

test("rejects files larger than 50 MB", () => {
  const result = validateFile(
    makeFile({ size: MAX_FILE_SIZE_BYTES + 1, name: "huge.pdf" })
  )
  expect(result.valid).toBe(false)
  expect(result.error ?? "").toMatch(/50\s*MB/i)
})

test("rejects unsupported extensions, images, and mismatched MIME types", () => {
  const exe = validateFile(
    makeFile({
      name: "malware.exe",
      type: "application/x-msdownload",
      size: 100,
    })
  )
  expect(exe.valid).toBe(false)
  expect(exe.error ?? "").toMatch(/unsupported/i)

  for (const img of [
    { name: "diagram.png", type: "image/png" },
    { name: "photo.jpg", type: "image/jpeg" },
    { name: "photo.jpeg", type: "image/jpeg" },
    { name: "shot.webp", type: "image/webp" },
  ]) {
    const res = validateFile(makeFile({ ...img, size: 1024 }))
    expect(res.valid, `expected ${img.name} to be rejected`).toBe(false)
  }

  const mismatch = validateFile(
    makeFile({ name: "fake.pdf", type: "image/png", size: 100 })
  )
  expect(mismatch.valid).toBe(false)
})

test("accepts allowed Course Material formats within size limits", () => {
  const cases = [
    { name: "exam.pdf", type: "application/pdf" },
    {
      name: "notes.docx",
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    },
    {
      name: "deck.pptx",
      type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    },
    { name: "notes.pdf", type: "application/octet-stream" },
  ] as const

  for (const fileCase of cases) {
    const result = validateFile(makeFile({ ...fileCase, size: 2048 }))
    expect(result.valid, `expected ${fileCase.name} to be valid`).toBe(true)
  }
})

test("resolves formatLabel and previewType for supported files", () => {
  const pdfRes = validateFile(
    makeFile({ name: "exam.pdf", type: "application/pdf" })
  )
  expect(pdfRes.previewType).toBe("pdf")
  expect(pdfRes.formatLabel).toBe("PDF Document")

  const docxRes = validateFile(
    makeFile({
      name: "notes.docx",
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    })
  )
  expect(docxRes.previewType).toBe("docx")
  expect(docxRes.formatLabel).toBe("Word Document")

  const pptxRes = validateFile(
    makeFile({
      name: "slides.pptx",
      type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    })
  )
  expect(pptxRes.previewType).toBe("download-only")
  expect(pptxRes.formatLabel).toBe("PowerPoint Presentation (Download-only)")
})

test("sanitizeTitleFromFilename removes extensions and capitalizes words", () => {
  expect(sanitizeTitleFromFilename("cs101_midterm_exam_2024.pdf")).toBe(
    "Cs101 Midterm Exam 2024"
  )
  expect(
    sanitizeTitleFromFilename("lecture-05-database-normalization.docx")
  ).toBe("Lecture 05 Database Normalization")
})

test("detectCourseMaterialType detects course material type from filename keywords", () => {
  expect(detectCourseMaterialType("midterm-exam.pdf")).toBe("exam")
  expect(detectCourseMaterialType("quiz1-practice.pdf")).toBe("exam")
  expect(detectCourseMaterialType("lecture-slides-ch03.pptx")).toBe("slides")
  expect(detectCourseMaterialType("chapter-summary-notes.pdf")).toBe("notes")
  expect(detectCourseMaterialType("homework-1-assignment.docx")).toBe(
    "assignment"
  )
  expect(detectCourseMaterialType("lab02-experiment.pdf")).toBe("lab")
  expect(detectCourseMaterialType("general-document.pdf")).toBe("other")
})
