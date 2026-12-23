import { describe, expect, it } from "vitest"
import {
  COURSE_MATERIAL_TYPES,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_MB,
  COURSE_MATERIAL_ALLOWED_EXTENSIONS,
  COURSE_MATERIAL_ALLOWED_MIME_TYPES,
  COURSE_MATERIAL_MIME_BY_EXT,
  COURSE_MATERIAL_ACCEPT,
  courseMaterialTypePillLabels,
  courseMaterialTypeOptions,
  academicPeriodOptions,
} from "../../src/types/course-material.js"
import { formatBytes } from "../../src/utils/course-material.js"
import {
  courseMaterialTypeSchema,
  semesterSchema,
  validateFile,
  academicPeriodSchema,
  listCourseMaterialsQuerySchema,
  courseMaterialUploadIntentSchema,
  confirmCourseMaterialUploadSchema,
  updateCourseMaterialSchema,
  normalizeCourseMaterialMimeType,
} from "../../src/validation/course-material.js"

describe("Course Material types and constants", () => {
  it("defines expected COURSE_MATERIAL_TYPES domain values", () => {
    expect(COURSE_MATERIAL_TYPES).toEqual([
      "exam",
      "notes",
      "slides",
      "assignment",
      "lab",
      "other",
    ])
  })

  it("validates valid course material types and rejects invalid ones", () => {
    for (const type of COURSE_MATERIAL_TYPES) {
      expect(courseMaterialTypeSchema.safeParse(type).success).toBe(true)
    }
    expect(courseMaterialTypeSchema.safeParse("textbook").success).toBe(false)
    expect(courseMaterialTypeSchema.safeParse("").success).toBe(false)
    expect(courseMaterialTypeSchema.safeParse("   ").success).toBe(false)
    expect(courseMaterialTypeSchema.safeParse(null).success).toBe(false)
  })

  it("defines expected file size, extension, and MIME constants", () => {
    expect(MAX_FILE_SIZE_MB).toBe(50)
    expect(MAX_FILE_SIZE_BYTES).toBe(50 * 1024 * 1024)
    expect(COURSE_MATERIAL_ALLOWED_EXTENSIONS).toEqual([
      ".pdf",
      ".docx",
      ".pptx",
    ])
    expect(COURSE_MATERIAL_ALLOWED_EXTENSIONS).not.toContain(".png")
    expect(COURSE_MATERIAL_ALLOWED_EXTENSIONS).not.toContain(".jpg")
    expect(COURSE_MATERIAL_ALLOWED_EXTENSIONS).not.toContain(".jpeg")
    expect(COURSE_MATERIAL_ALLOWED_EXTENSIONS).not.toContain(".webp")
    expect(COURSE_MATERIAL_ACCEPT).toBe(".pdf,.docx,.pptx")
    expect(COURSE_MATERIAL_ALLOWED_MIME_TYPES).toEqual([
      COURSE_MATERIAL_MIME_BY_EXT[".pdf"],
      COURSE_MATERIAL_MIME_BY_EXT[".docx"],
      COURSE_MATERIAL_MIME_BY_EXT[".pptx"],
    ])
  })

  it("defines course material options and pill labels", () => {
    expect(courseMaterialTypePillLabels.exam).toBe("Exam")
    expect(courseMaterialTypePillLabels.notes).toBe("Notes")
    expect(courseMaterialTypePillLabels.slides).toBe("Slides")
    expect(courseMaterialTypePillLabels.assignment).toBe("Assignment")
    expect(courseMaterialTypePillLabels.lab).toBe("Lab")
    expect(courseMaterialTypePillLabels.other).toBe("Other")

    expect(courseMaterialTypeOptions).toHaveLength(6)
    expect(courseMaterialTypeOptions.map((o) => o.value)).toEqual([
      ...COURSE_MATERIAL_TYPES,
    ])
  })
})

describe("semesterSchema", () => {
  it("accepts valid string and numeric semesters and normalizes numbers", () => {
    expect(semesterSchema.safeParse("1")).toEqual({ success: true, data: "1" })
    expect(semesterSchema.safeParse("2")).toEqual({ success: true, data: "2" })
    expect(semesterSchema.safeParse("summer")).toEqual({
      success: true,
      data: "summer",
    })
    expect(semesterSchema.safeParse(1)).toEqual({ success: true, data: "1" })
    expect(semesterSchema.safeParse(2)).toEqual({ success: true, data: "2" })
  })

  it("rejects out-of-range or invalid semesters", () => {
    for (const invalid of ["0", "3", 0, 3, "fall", "spring", "", "   ", null]) {
      expect(semesterSchema.safeParse(invalid).success).toBe(false)
    }
  })
})

describe("academicPeriodSchema and academicPeriodOptions", () => {
  it("validates well-formed Academic Period strings including trimmed input", () => {
    const validPeriods = [
      "2000/2001 semester 1",
      "2025/2026 semester 1",
      "2026/2027 semester 1",
      "2026/2027 semester 2",
      "2026/2027 summer",
      "2099/2100 summer",
      "  2026/2027 semester 1  ",
    ]
    for (const period of validPeriods) {
      expect(academicPeriodSchema.safeParse(period).success).toBe(true)
    }
  })

  it("rejects malformed Academic Period formats, semesters, and years", () => {
    const invalidPeriods = [
      "",
      "   ",
      "invalid",
      "2026",
      "2026/2027",
      "2026-2027 semester 1",
      "2026/2027 semester 0",
      "2026/2027 semester 3",
      "2026/2027 Semester 1",
      "2026/2027 Summer",
      "2026/2027 fall",
      "2026/2027 spring",
      "26/2027 semester 1",
      "2026/27 semester 1",
      "20260/2027 semester 1",
      "2026/20270 semester 1",
      "abcd/efgh semester 1",
      "2026/2027  semester 1",
    ]
    for (const invalid of invalidPeriods) {
      expect(academicPeriodSchema.safeParse(invalid).success).toBe(false)
    }
  })

  it("generates curated rolling Academic Period options", () => {
    const fixedDate = new Date(2026, 0, 1)
    const options = academicPeriodOptions(fixedDate)
    expect(options).toHaveLength(18) // 6 years * 3 terms
    expect(options[0]?.value).toBe("2026/2027 semester 1")
    expect(options[1]?.value).toBe("2026/2027 semester 2")
    expect(options[2]?.value).toBe("2026/2027 summer")
    expect(options[options.length - 1]?.value).toBe("2021/2022 summer")
  })
})

describe("formatBytes", () => {
  it("formats byte numbers accurately", () => {
    expect(formatBytes(0)).toBe("0 B")
    expect(formatBytes(512)).toBe("512 B")
    expect(formatBytes(1024)).toBe("1 KB")
    expect(formatBytes(1536)).toBe("1.5 KB")
    expect(formatBytes(50 * 1024 * 1024)).toBe("50 MB")
    expect(formatBytes(1024 * 1024 * 1024)).toBe("1 GB")
  })
})

describe("validateFile", () => {
  it("rejects empty and negative file sizes", () => {
    const emptyRes = validateFile({
      name: "notes.pdf",
      size: 0,
      type: "application/pdf",
    })
    expect(emptyRes.valid).toBe(false)
    expect(emptyRes.error ?? "").toMatch(/empty/i)

    const negativeRes = validateFile({
      name: "notes.pdf",
      size: -1,
      type: "application/pdf",
    })
    expect(negativeRes.valid).toBe(false)
    expect(negativeRes.error ?? "").toMatch(/negative/i)
  })

  it("accepts exact maximum file size and rejects over-limit files", () => {
    const exactMax = validateFile({
      name: "exact-max.pdf",
      size: MAX_FILE_SIZE_BYTES,
      type: "application/pdf",
    })
    expect(exactMax.valid).toBe(true)

    const overRes = validateFile({
      name: "huge.pdf",
      size: MAX_FILE_SIZE_BYTES + 1,
      type: "application/pdf",
    })
    expect(overRes.valid).toBe(false)
    expect(overRes.error ?? "").toMatch(
      /exceeds the maximum allowed limit of 50 MB/i
    )
  })

  it("enforces strict extension-to-MIME pairing and rejects images", () => {
    for (const ext of COURSE_MATERIAL_ALLOWED_EXTENSIONS) {
      const emptyMime = validateFile({
        name: `material${ext}`,
        size: 1024,
        type: "",
      })
      expect(emptyMime.valid).toBe(true)
      expect(emptyMime.normalizedMimeType).toBe(
        COURSE_MATERIAL_MIME_BY_EXT[ext]
      )

      const octetMime = validateFile({
        name: `material${ext}`,
        size: 1024,
        type: "application/octet-stream",
      })
      expect(octetMime.valid).toBe(true)
      expect(octetMime.normalizedMimeType).toBe(
        COURSE_MATERIAL_MIME_BY_EXT[ext]
      )

      const exactMime = validateFile({
        name: `material${ext}`,
        size: 1024,
        type: COURSE_MATERIAL_MIME_BY_EXT[ext],
      })
      expect(exactMime.valid).toBe(true)
    }

    // Rejects mismatched extension and MIME
    expect(
      validateFile({
        name: "spoofed.pdf",
        size: 1024,
        type: "image/png",
      }).valid
    ).toBe(false)
    expect(
      validateFile({
        name: "spoofed.docx",
        size: 1024,
        type: "application/pdf",
      }).valid
    ).toBe(false)

    // Rejects extensionless file even with allowlisted MIME
    expect(
      validateFile({
        name: "material-without-ext",
        size: 1024,
        type: "application/pdf",
      }).valid
    ).toBe(false)

    // Rejects image Course Materials
    for (const imgExt of [".png", ".jpg", ".jpeg", ".webp"]) {
      expect(
        validateFile({
          name: `diagram${imgExt}`,
          size: 1024,
          type: imgExt === ".png" ? "image/png" : "image/jpeg",
        }).valid
      ).toBe(false)
    }

    expect(
      normalizeCourseMaterialMimeType("EXAM.PDF", "application/octet-stream")
    ).toBe("application/pdf")
    expect(normalizeCourseMaterialMimeType("notes.pdf", "image/png")).toBeNull()

    const uppercaseExt = validateFile({
      name: "EXAM_FINAL.PDF",
      size: 2048,
      type: "",
    })
    expect(uppercaseExt.valid).toBe(true)

    const specialCharsName = validateFile({
      name: "CS-101 Midtërm (2026) #1 & Notes!.pdf",
      size: 2048,
      type: "application/pdf",
    })
    expect(specialCharsName.valid).toBe(true)

    const exeRes = validateFile({
      name: "virus.exe",
      size: 1024,
      type: "application/x-msdownload",
    })
    expect(exeRes.valid).toBe(false)
    expect(exeRes.error ?? "").toMatch(/unsupported format/i)

    const noExtBadMime = validateFile({
      name: "README",
      size: 1024,
      type: "text/plain",
    })
    expect(noExtBadMime.valid).toBe(false)
    expect(noExtBadMime.error ?? "").toMatch(/unsupported format/i)
  })
})

describe("listCourseMaterialsQuerySchema", () => {
  it("validates queries with uniform filters, sort, cursor, and bounded limit", () => {
    const valid = listCourseMaterialsQuerySchema.safeParse({
      courseMaterialType: "exam",
      universityId: "uni_1",
      departmentId: "dept_cs",
      courseId: "course_1",
      sort: "oldest",
      cursor: "abc123",
      limit: "25",
    })
    expect(valid.success).toBe(true)
    if (valid.success) {
      expect(valid.data).toEqual({
        courseMaterialType: "exam",
        universityId: "uni_1",
        departmentId: "dept_cs",
        courseId: "course_1",
        sort: "oldest",
        cursor: "abc123",
        limit: 25,
      })
    }

    const blanks = listCourseMaterialsQuerySchema.safeParse({
      courseMaterialType: "   ",
      universityId: "",
      departmentId: "  ",
      courseId: "",
      sort: "  ",
      cursor: " ",
      limit: "",
    })
    expect(blanks.success).toBe(true)
    if (blanks.success) {
      expect(blanks.data).toEqual({
        courseMaterialType: undefined,
        universityId: undefined,
        departmentId: undefined,
        courseId: undefined,
        sort: "newest",
        cursor: undefined,
        limit: 18,
      })
    }

    expect(
      listCourseMaterialsQuerySchema.safeParse({
        courseMaterialType: "invalid-type",
      }).success
    ).toBe(false)
    expect(
      listCourseMaterialsQuerySchema.safeParse({ sort: "popular" }).success
    ).toBe(false)
    expect(
      listCourseMaterialsQuerySchema.safeParse({ limit: "0" }).success
    ).toBe(false)
    expect(
      listCourseMaterialsQuerySchema.safeParse({ limit: "51" }).success
    ).toBe(false)
    expect(
      listCourseMaterialsQuerySchema.safeParse({ limit: "2.5" }).success
    ).toBe(false)
  })
})

describe("courseMaterialUploadIntentSchema and confirmCourseMaterialUploadSchema", () => {
  it("validates upload intent payload and rejects mismatched/image/empty/oversized files", () => {
    const valid = courseMaterialUploadIntentSchema.safeParse({
      title: "  Midterm Exam 2026  ",
      courseId: "  course_1  ",
      courseMaterialType: "exam",
      academicPeriod: "2025/2026 semester 1",
      fileName: "midterm.pdf",
      mimeType: "application/pdf",
      fileSize: 1024,
    })
    expect(valid.success).toBe(true)

    const imageReject = courseMaterialUploadIntentSchema.safeParse({
      title: "Image",
      courseId: "course_1",
      courseMaterialType: "notes",
      academicPeriod: "2025/2026 semester 1",
      fileName: "photo.png",
      mimeType: "image/png",
      fileSize: 1024,
    })
    expect(imageReject.success).toBe(false)

    const mismatchReject = courseMaterialUploadIntentSchema.safeParse({
      title: "Mismatch",
      courseId: "course_1",
      courseMaterialType: "notes",
      academicPeriod: "2025/2026 semester 1",
      fileName: "notes.pdf",
      mimeType: "image/png",
      fileSize: 1024,
    })
    expect(mismatchReject.success).toBe(false)

    const emptyReject = courseMaterialUploadIntentSchema.safeParse({
      title: "Empty",
      courseId: "course_1",
      courseMaterialType: "notes",
      academicPeriod: "2025/2026 semester 1",
      fileName: "empty.pdf",
      mimeType: "application/pdf",
      fileSize: 0,
    })
    expect(emptyReject.success).toBe(false)

    const oversizedReject = courseMaterialUploadIntentSchema.safeParse({
      title: "Big",
      courseId: "course_1",
      courseMaterialType: "notes",
      academicPeriod: "2025/2026 semester 1",
      fileName: "big.pdf",
      mimeType: "application/pdf",
      fileSize: MAX_FILE_SIZE_BYTES + 1,
    })
    expect(oversizedReject.success).toBe(false)
  })

  it("validates confirm upload payload", () => {
    expect(
      confirmCourseMaterialUploadSchema.safeParse({
        uploadToken: "token.sig",
        title: "Midterm Exam 2026",
        courseId: "course_1",
        courseMaterialType: "exam",
        academicPeriod: "2025/2026 semester 1",
      }).success
    ).toBe(true)

    expect(
      confirmCourseMaterialUploadSchema.safeParse({
        uploadToken: "   ",
        title: "Midterm Exam 2026",
        courseId: "course_1",
        courseMaterialType: "exam",
        academicPeriod: "2025/2026 semester 1",
      }).success
    ).toBe(false)
  })

  it("validates partial Course Material metadata update payloads", () => {
    const trimmed = updateCourseMaterialSchema.safeParse({
      title: "  Updated title  ",
      courseId: "  course_2  ",
      academicPeriod: " 2025/2026 semester 2 ",
      courseMaterialType: "notes",
    })
    expect(trimmed.success).toBe(true)
    if (trimmed.success) {
      expect(trimmed.data).toEqual({
        title: "Updated title",
        courseId: "course_2",
        academicPeriod: "2025/2026 semester 2",
        courseMaterialType: "notes",
      })
    }

    expect(
      updateCourseMaterialSchema.safeParse({ courseMaterialType: "assignment" })
        .success
    ).toBe(true)
    expect(updateCourseMaterialSchema.safeParse({}).success).toBe(false)
    expect(updateCourseMaterialSchema.safeParse({ title: "   " }).success).toBe(
      false
    )
    expect(
      updateCourseMaterialSchema.safeParse({ courseId: "  " }).success
    ).toBe(false)
    expect(
      updateCourseMaterialSchema.safeParse({ courseMaterialType: "book" })
        .success
    ).toBe(false)
    expect(
      updateCourseMaterialSchema.safeParse({ academicPeriod: "2025 fall" })
        .success
    ).toBe(false)
  })
})
