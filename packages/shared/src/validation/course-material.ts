import { z } from "zod"
import {
  COURSE_MATERIAL_ALLOWED_EXTENSIONS,
  COURSE_MATERIAL_MIME_BY_EXT,
  COURSE_MATERIAL_SORT_OPTIONS,
  COURSE_MATERIAL_TYPES,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_MB,
  ACADEMIC_PERIOD_REGEX,
  type CourseMaterialExtension,
} from "../types/course-material"
import { DEFAULT_COURSE_MATERIALS_PAGE_SIZE } from "../types/pagination"
import { formatBytes } from "../utils/course-material"
import { optionalLimitQueryParam, optionalQueryString } from "./common"

export const courseMaterialSortSchema = z.enum(COURSE_MATERIAL_SORT_OPTIONS, {
  message: "Invalid sort",
})

export const courseMaterialTypeSchema = z.enum(COURSE_MATERIAL_TYPES, {
  message: "Invalid course material type",
})

export const semesterSchema = z.union(
  [
    z.literal("1"),
    z.literal("2"),
    z.literal("summer"),
    z.literal(1).transform(() => "1" as const),
    z.literal(2).transform(() => "2" as const),
  ],
  {
    message: "Invalid semester",
  }
)

export const academicPeriodSchema = z
  .string()
  .trim()
  .regex(
    ACADEMIC_PERIOD_REGEX,
    "Invalid academic period format (expected e.g. '2026/2027 semester 1' or '2026/2027 summer')"
  )

export type FileLike = {
  name: string
  size: number
  type: string
}

export interface FileValidationResult {
  valid: boolean
  error?: string
  normalizedMimeType?: string
  extension?: CourseMaterialExtension
}

export function getCourseMaterialExtension(
  fileName: string
): CourseMaterialExtension | null {
  const lower = fileName.trim().toLowerCase()
  for (const ext of COURSE_MATERIAL_ALLOWED_EXTENSIONS) {
    if (lower.endsWith(ext)) {
      return ext
    }
  }
  return null
}

export function normalizeCourseMaterialMimeType(
  fileName: string,
  mimeType: string
): string | null {
  const ext = getCourseMaterialExtension(fileName)
  if (!ext) return null
  const expectedMime = COURSE_MATERIAL_MIME_BY_EXT[ext]
  const normalizedInput = mimeType.trim().toLowerCase()
  if (
    normalizedInput === "" ||
    normalizedInput === "application/octet-stream" ||
    normalizedInput === expectedMime
  ) {
    return expectedMime
  }
  return null
}

export function validateFile(file: FileLike): FileValidationResult {
  if (file.size < 0) {
    return { valid: false, error: "File size cannot be negative." }
  }

  if (file.size === 0) {
    return { valid: false, error: "File is empty (0 bytes)." }
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `File size (${formatBytes(file.size)}) exceeds the maximum allowed limit of ${MAX_FILE_SIZE_MB} MB.`,
    }
  }

  const trimmedName = file.name.trim()
  const lower = trimmedName.toLowerCase()
  const lastDot = lower.lastIndexOf(".")
  const rawExtension = lastDot >= 0 ? lower.slice(lastDot) : "unknown"
  const ext = getCourseMaterialExtension(trimmedName)

  if (!ext) {
    return {
      valid: false,
      error: `Unsupported format (${rawExtension || "unknown"}). Allowed formats: PDF, DOCX, PPTX.`,
    }
  }

  const normalizedMimeType = normalizeCourseMaterialMimeType(
    trimmedName,
    file.type
  )
  if (!normalizedMimeType) {
    const expectedMime = COURSE_MATERIAL_MIME_BY_EXT[ext]
    return {
      valid: false,
      error: `File MIME type (${file.type}) does not match extension ${ext} (expected ${expectedMime}).`,
    }
  }

  return {
    valid: true,
    extension: ext,
    normalizedMimeType,
  }
}

export const listCourseMaterialsQuerySchema = z.object({
  courseMaterialType: optionalQueryString.pipe(
    courseMaterialTypeSchema.optional()
  ),
  universityId: optionalQueryString,
  departmentId: optionalQueryString,
  courseId: optionalQueryString,
  sort: optionalQueryString.pipe(courseMaterialSortSchema.default("newest")),
  cursor: optionalQueryString,
  limit: optionalLimitQueryParam(DEFAULT_COURSE_MATERIALS_PAGE_SIZE),
})

export type ListCourseMaterialsQuery = z.infer<
  typeof listCourseMaterialsQuerySchema
>

export const courseMaterialUploadIntentSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required"),
    courseId: z.string().trim().min(1, "Course is required"),
    courseMaterialType: courseMaterialTypeSchema,
    academicPeriod: academicPeriodSchema,
    fileName: z.string().trim().min(1, "File name is required"),
    mimeType: z.string().trim(),
    fileSize: z
      .number()
      .int("File size must be a whole number of bytes")
      .min(1, "File is empty (0 bytes).")
      .max(
        MAX_FILE_SIZE_BYTES,
        `File size exceeds the maximum allowed limit of ${MAX_FILE_SIZE_MB} MB.`
      ),
  })
  .superRefine((data, ctx) => {
    const fileValidation = validateFile({
      name: data.fileName,
      size: data.fileSize,
      type: data.mimeType,
    })
    if (!fileValidation.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: fileValidation.error ?? "Invalid file",
        path: ["fileName"],
      })
    }
  })

export type CourseMaterialUploadIntentInput = z.infer<
  typeof courseMaterialUploadIntentSchema
>

export const confirmCourseMaterialUploadSchema = z.object({
  uploadToken: z.string().trim().min(1, "Upload token is required"),
  title: z.string().trim().min(1, "Title is required"),
  courseId: z.string().trim().min(1, "Course is required"),
  courseMaterialType: courseMaterialTypeSchema,
  academicPeriod: academicPeriodSchema,
})

export type ConfirmCourseMaterialUploadInput = z.infer<
  typeof confirmCourseMaterialUploadSchema
>

export const updateCourseMaterialSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").optional(),
    courseMaterialType: courseMaterialTypeSchema.optional(),
    academicPeriod: academicPeriodSchema.optional(),
    courseId: z.string().trim().min(1, "Course is required").optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.courseMaterialType !== undefined ||
      data.academicPeriod !== undefined ||
      data.courseId !== undefined,
    { message: "At least one editable field is required" }
  )

export type UpdateCourseMaterialInput = z.infer<
  typeof updateCourseMaterialSchema
>
