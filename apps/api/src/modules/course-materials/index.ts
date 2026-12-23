import { randomUUID } from "node:crypto"
import { and, asc, desc, eq, gt, lt, or, type SQL } from "drizzle-orm"
import {
  DEFAULT_COURSE_MATERIALS_PAGE_SIZE,
  MAX_PAGE_SIZE,
  type CourseMaterialSort,
  type CourseMaterialType,
  type KeysetPage,
} from "@gibiverse/shared/types"
import { decodeKeysetCursor, encodeKeysetCursor } from "@gibiverse/shared/utils"
import {
  academicPeriodSchema,
  courseMaterialTypeSchema,
  getCourseMaterialExtension,
  validateFile,
} from "@gibiverse/shared/validation"
import { course, department, university } from "../../db/schema/academic.js"
import { user as studentTable } from "../../db/schema/auth.js"
import { courseMaterial } from "../../db/schema/course-material.js"
import {
  err,
  ok,
  type Db,
  type Result,
  type StudentIdentity,
} from "../../lib/result.js"
import {
  formatContentDisposition,
  sanitizeFileName,
} from "../../storage/signing.js"
import type { StorageProvider } from "../../storage/types.js"
import { hasValidMagicBytes } from "./magic-bytes.js"
import { signUploadToken, verifyUploadToken } from "./upload-token.js"

const UPLOAD_URL_TTL_SECONDS = 15 * 60
const UPLOAD_TOKEN_TTL_SECONDS = 30 * 60
const READ_URL_TTL_SECONDS = 15 * 60
const MAGIC_BYTE_SAMPLE_END = 15 // bytes 0..15 inclusive = 16 bytes

export type UploadIntentInput = {
  student: StudentIdentity
  title: string
  courseId: string
  courseMaterialType: CourseMaterialType | string
  academicPeriod: string
  fileName: string
  mimeType: string
  fileSize: number
}

export type ConfirmUploadInput = {
  student: StudentIdentity
  uploadToken: string
  title: string
  courseId: string
  courseMaterialType: CourseMaterialType | string
  academicPeriod: string
}

export type UpdateCourseMaterialInput = {
  student: StudentIdentity
  courseMaterialId?: string
  title?: string
  courseMaterialType?: CourseMaterialType | string
  academicPeriod?: string
  courseId?: string
}

export type CourseMaterialDetail = {
  id: string
  title: string
  courseMaterialType: string
  academicPeriod: string
  fileName: string
  mimeType: string
  fileSize: number
  createdAt: Date
  editedAt: Date | null
  courseId: string
  courseCode: string
  courseName: string
  universityId: string
  universityName: string
  departmentName: string
  studentId: string
  studentName: string
}

export type ListFilters = {
  courseMaterialType?: CourseMaterialType | string
  universityId?: string
  departmentId?: string
  courseId?: string
  sort?: CourseMaterialSort
  cursor?: string
  limit?: number
}

export type PresignedUrlResult = {
  url: string
  expiresAt: string
}

export type UploadIntentResult = {
  uploadUrl: string
  uploadToken: string
  expiresAt: string
}

export function createCourseMaterials(deps: {
  db: Db
  storage: StorageProvider
  signingSecret: string
}) {
  const { db, storage, signingSecret } = deps

  async function ensureCourseExists(courseId: string): Promise<boolean> {
    const [existingCourse] = await db
      .select({ id: course.id })
      .from(course)
      .where(eq(course.id, courseId))
      .limit(1)
    return Boolean(existingCourse)
  }

  async function createUploadIntent(
    input: UploadIntentInput
  ): Promise<Result<UploadIntentResult>> {
    const title = input.title.trim()
    const courseId = input.courseId.trim()
    const fileName = input.fileName.trim()

    if (!title) {
      return err("validation", "Title is required")
    }
    if (!courseId) {
      return err("validation", "Course is required")
    }
    if (!courseMaterialTypeSchema.safeParse(input.courseMaterialType).success) {
      return err("validation", "Invalid course material type")
    }
    if (!academicPeriodSchema.safeParse(input.academicPeriod).success) {
      return err("validation", "Invalid academic period")
    }

    const fileValidation = validateFile({
      name: fileName,
      size: input.fileSize,
      type: input.mimeType,
    })
    if (!fileValidation.valid || !fileValidation.normalizedMimeType) {
      return err("validation", fileValidation.error ?? "Invalid file")
    }

    if (!(await ensureCourseExists(courseId))) {
      return err("validation", "Course not found")
    }

    const uploadId = randomUUID()
    const safeName = sanitizeFileName(fileName)
    const pendingKey = `pending/course-materials/${input.student.id}/${uploadId}/${safeName}`
    const normalizedMimeType = fileValidation.normalizedMimeType
    const uploadUrl = await storage.getUploadUrl(pendingKey, {
      contentType: normalizedMimeType,
      contentLength: input.fileSize,
      expiresIn: UPLOAD_URL_TTL_SECONDS,
    })

    const nowSeconds = Math.floor(Date.now() / 1000)
    const tokenExpiresAt = nowSeconds + UPLOAD_TOKEN_TTL_SECONDS
    const uploadToken = signUploadToken(
      {
        studentId: input.student.id,
        pendingKey,
        fileName,
        mimeType: normalizedMimeType,
        fileSize: input.fileSize,
        expiresAt: tokenExpiresAt,
      },
      signingSecret
    )

    const urlExpiresAt = new Date(
      (nowSeconds + UPLOAD_URL_TTL_SECONDS) * 1000
    ).toISOString()

    return ok({
      uploadUrl,
      uploadToken,
      expiresAt: urlExpiresAt,
    })
  }

  async function confirmUpload(
    input: ConfirmUploadInput
  ): Promise<Result<typeof courseMaterial.$inferSelect>> {
    const title = input.title.trim()
    const courseId = input.courseId.trim()

    if (!title) {
      return err("validation", "Title is required")
    }
    if (!courseId) {
      return err("validation", "Course is required")
    }
    if (!courseMaterialTypeSchema.safeParse(input.courseMaterialType).success) {
      return err("validation", "Invalid course material type")
    }
    if (!academicPeriodSchema.safeParse(input.academicPeriod).success) {
      return err("validation", "Invalid academic period")
    }

    const verified = verifyUploadToken(input.uploadToken, signingSecret)
    if (!verified.ok) {
      return err("validation", verified.error)
    }

    const tokenPayload = verified.payload
    if (tokenPayload.studentId !== input.student.id) {
      return err("forbidden", "Upload token does not belong to this user")
    }

    const extension = getCourseMaterialExtension(tokenPayload.fileName)
    if (!extension) {
      return err("validation", "Unsupported course material file extension")
    }

    if (!(await ensureCourseExists(courseId))) {
      return err("validation", "Course not found")
    }

    const head = await storage.head(tokenPayload.pendingKey)
    if (!head) {
      return err("validation", "Uploaded file not found in storage")
    }
    if (head.size !== tokenPayload.fileSize) {
      await storage.delete(tokenPayload.pendingKey)
      return err(
        "validation",
        "Uploaded file size does not match upload intent"
      )
    }

    const magicBytes = await storage.readRange(
      tokenPayload.pendingKey,
      0,
      MAGIC_BYTE_SAMPLE_END
    )
    if (!hasValidMagicBytes(extension, magicBytes)) {
      await storage.delete(tokenPayload.pendingKey)
      return err(
        "validation",
        "Uploaded file content does not match its declared format"
      )
    }

    const id = randomUUID()
    const safeName = sanitizeFileName(tokenPayload.fileName)
    const canonicalKey = `course-materials/${id}/${safeName}`
    const contentDisposition = formatContentDisposition(
      "attachment",
      tokenPayload.fileName
    )

    await storage.copy(tokenPayload.pendingKey, canonicalKey, {
      contentType: tokenPayload.mimeType,
      contentDisposition,
    })

    try {
      const [created] = await db
        .insert(courseMaterial)
        .values({
          id,
          title,
          courseId,
          userId: input.student.id,
          courseMaterialType: input.courseMaterialType,
          academicPeriod: input.academicPeriod,
          filePath: canonicalKey,
          fileName: tokenPayload.fileName,
          mimeType: tokenPayload.mimeType,
          fileSize: tokenPayload.fileSize,
        })
        .returning()

      try {
        await storage.delete(tokenPayload.pendingKey)
      } catch (cleanupError) {
        console.error("Failed to delete pending upload object after confirm:", {
          pendingKey: tokenPayload.pendingKey,
          error: cleanupError,
        })
      }

      return ok(created!)
    } catch (error) {
      try {
        await storage.delete(canonicalKey)
      } catch (cleanupError) {
        console.error(
          "Failed to delete promoted object after DB insert failure:",
          { canonicalKey, error: cleanupError }
        )
      }
      throw error
    }
  }

  async function list(filters: ListFilters = {}): Promise<
    Result<
      KeysetPage<{
        id: string
        title: string
        courseMaterialType: string
        academicPeriod: string
        createdAt: Date
        courseId: string
        courseCode: string
        courseName: string
        universityId: string
        universityName: string
        departmentId: string
      }>
    >
  > {
    if (
      filters.courseMaterialType &&
      !courseMaterialTypeSchema.safeParse(filters.courseMaterialType).success
    ) {
      return err("validation", "Invalid course material type")
    }

    const sort: CourseMaterialSort = filters.sort ?? "newest"
    const limit = Math.min(
      Math.max(filters.limit ?? DEFAULT_COURSE_MATERIALS_PAGE_SIZE, 1),
      MAX_PAGE_SIZE
    )

    const conditions: SQL[] = []
    if (filters.courseMaterialType) {
      conditions.push(
        eq(courseMaterial.courseMaterialType, filters.courseMaterialType)
      )
    }
    if (filters.universityId) {
      conditions.push(eq(course.universityId, filters.universityId))
    }
    if (filters.departmentId) {
      conditions.push(eq(course.departmentId, filters.departmentId))
    }
    if (filters.courseId) {
      conditions.push(eq(courseMaterial.courseId, filters.courseId))
    }

    if (filters.cursor !== undefined) {
      const decoded = decodeKeysetCursor(filters.cursor)
      if (!decoded) {
        return err("validation", "Invalid cursor")
      }
      const cursorDate = new Date(decoded.createdAt)
      const cursorCondition =
        sort === "oldest"
          ? or(
              gt(courseMaterial.createdAt, cursorDate),
              and(
                eq(courseMaterial.createdAt, cursorDate),
                gt(courseMaterial.id, decoded.id)
              )
            )
          : or(
              lt(courseMaterial.createdAt, cursorDate),
              and(
                eq(courseMaterial.createdAt, cursorDate),
                lt(courseMaterial.id, decoded.id)
              )
            )
      if (cursorCondition) {
        conditions.push(cursorCondition)
      }
    }

    const orderBy =
      sort === "oldest"
        ? [asc(courseMaterial.createdAt), asc(courseMaterial.id)]
        : [desc(courseMaterial.createdAt), desc(courseMaterial.id)]

    const query = db
      .select({
        id: courseMaterial.id,
        title: courseMaterial.title,
        courseMaterialType: courseMaterial.courseMaterialType,
        academicPeriod: courseMaterial.academicPeriod,
        createdAt: courseMaterial.createdAt,
        courseId: courseMaterial.courseId,
        courseCode: course.code,
        courseName: course.name,
        universityId: course.universityId,
        universityName: university.name,
        departmentId: course.departmentId,
      })
      .from(courseMaterial)
      .innerJoin(course, eq(courseMaterial.courseId, course.id))
      .innerJoin(university, eq(course.universityId, university.id))
      .orderBy(...orderBy)
      .limit(limit + 1)

    const rows =
      conditions.length > 0
        ? await query.where(and(...conditions))
        : await query

    const hasMore = rows.length > limit
    const items = hasMore ? rows.slice(0, limit) : rows
    const lastItem = items[items.length - 1]
    const nextCursor =
      hasMore && lastItem
        ? encodeKeysetCursor({
            createdAt: lastItem.createdAt,
            id: lastItem.id,
          })
        : null

    return ok({ items, nextCursor, hasMore })
  }

  async function get(
    courseMaterialId?: string
  ): Promise<Result<CourseMaterialDetail>> {
    if (!courseMaterialId) {
      return err("not_found", "Course material not found")
    }

    const [row] = await db
      .select({
        id: courseMaterial.id,
        title: courseMaterial.title,
        courseMaterialType: courseMaterial.courseMaterialType,
        academicPeriod: courseMaterial.academicPeriod,
        fileName: courseMaterial.fileName,
        mimeType: courseMaterial.mimeType,
        fileSize: courseMaterial.fileSize,
        createdAt: courseMaterial.createdAt,
        editedAt: courseMaterial.editedAt,
        courseId: courseMaterial.courseId,
        courseCode: course.code,
        courseName: course.name,
        universityId: course.universityId,
        universityName: university.name,
        departmentName: department.name,
        studentId: courseMaterial.userId,
        studentName: studentTable.name,
      })
      .from(courseMaterial)
      .innerJoin(course, eq(courseMaterial.courseId, course.id))
      .innerJoin(university, eq(course.universityId, university.id))
      .innerJoin(department, eq(course.departmentId, department.id))
      .innerJoin(studentTable, eq(courseMaterial.userId, studentTable.id))
      .where(eq(courseMaterial.id, courseMaterialId))
      .limit(1)

    if (!row) {
      return err("not_found", "Course material not found")
    }

    return ok(row)
  }

  async function update(
    input: UpdateCourseMaterialInput
  ): Promise<Result<CourseMaterialDetail>> {
    const courseMaterialId = input.courseMaterialId
    if (!courseMaterialId) {
      return err("not_found", "Course material not found")
    }

    const outcome = await db.transaction(async (tx): Promise<Result<void>> => {
      const [existing] = await tx
        .select({
          id: courseMaterial.id,
          title: courseMaterial.title,
          courseId: courseMaterial.courseId,
          userId: courseMaterial.userId,
          courseMaterialType: courseMaterial.courseMaterialType,
          academicPeriod: courseMaterial.academicPeriod,
        })
        .from(courseMaterial)
        .where(eq(courseMaterial.id, courseMaterialId))
        .for("update")

      if (!existing) {
        return err("not_found", "Course material not found")
      }

      if (existing.userId !== input.student.id) {
        return err(
          "forbidden",
          "Only the author can modify this course material"
        )
      }

      let nextTitle = existing.title
      if (input.title !== undefined) {
        nextTitle = input.title.trim()
        if (!nextTitle) {
          return err("validation", "Title is required")
        }
      }

      let nextCourseMaterialType = existing.courseMaterialType
      if (input.courseMaterialType !== undefined) {
        if (
          !courseMaterialTypeSchema.safeParse(input.courseMaterialType).success
        ) {
          return err("validation", "Invalid course material type")
        }
        nextCourseMaterialType = input.courseMaterialType
      }

      let nextAcademicPeriod = existing.academicPeriod
      if (input.academicPeriod !== undefined) {
        const parsedPeriod = academicPeriodSchema.safeParse(
          input.academicPeriod
        )
        if (!parsedPeriod.success) {
          return err("validation", "Invalid academic period")
        }
        nextAcademicPeriod = parsedPeriod.data
      }

      let nextCourseId = existing.courseId
      if (input.courseId !== undefined) {
        nextCourseId = input.courseId.trim()
        if (!nextCourseId) {
          return err("validation", "Course is required")
        }
      }

      const changed =
        nextTitle !== existing.title ||
        nextCourseId !== existing.courseId ||
        nextCourseMaterialType !== existing.courseMaterialType ||
        nextAcademicPeriod !== existing.academicPeriod

      if (!changed) {
        return ok(undefined)
      }

      if (nextCourseId !== existing.courseId) {
        const [existingCourse] = await tx
          .select({ id: course.id })
          .from(course)
          .where(eq(course.id, nextCourseId))
          .limit(1)
        if (!existingCourse) {
          return err("validation", "Course not found")
        }
      }

      await tx
        .update(courseMaterial)
        .set({
          title: nextTitle,
          courseId: nextCourseId,
          courseMaterialType: nextCourseMaterialType,
          academicPeriod: nextAcademicPeriod,
          editedAt: new Date(),
        })
        .where(eq(courseMaterial.id, courseMaterialId))

      return ok(undefined)
    })

    if (!outcome.ok) {
      return err(outcome.error.code, outcome.error.message)
    }

    return get(courseMaterialId)
  }

  async function remove(input: {
    student: StudentIdentity
    courseMaterialId?: string
  }): Promise<Result<void>> {
    const courseMaterialId = input.courseMaterialId
    if (!courseMaterialId) {
      return err("not_found", "Course material not found")
    }

    const deleted = await db.transaction(
      async (tx): Promise<Result<string>> => {
        const [existing] = await tx
          .select({
            id: courseMaterial.id,
            userId: courseMaterial.userId,
          })
          .from(courseMaterial)
          .where(eq(courseMaterial.id, courseMaterialId))
          .for("update")

        if (!existing) {
          return err("not_found", "Course material not found")
        }

        if (existing.userId !== input.student.id) {
          return err(
            "forbidden",
            "Only the author can delete this course material"
          )
        }

        const [row] = await tx
          .delete(courseMaterial)
          .where(eq(courseMaterial.id, courseMaterialId))
          .returning({ filePath: courseMaterial.filePath })

        if (!row) {
          return err("not_found", "Course material not found")
        }

        return ok(row.filePath)
      }
    )

    if (!deleted.ok) {
      return err(deleted.error.code, deleted.error.message)
    }

    try {
      await storage.delete(deleted.data)
    } catch (error) {
      console.error(
        "Failed to delete course material object from storage after deletion:",
        {
          courseMaterialId,
          storageKey: deleted.data,
          error,
        }
      )
    }

    return ok(undefined)
  }

  async function createReadUrl(
    courseMaterialId: string | undefined,
    disposition: "inline" | "attachment"
  ): Promise<Result<PresignedUrlResult>> {
    if (!courseMaterialId) {
      return err("not_found", "Course material not found")
    }

    const [row] = await db
      .select({
        filePath: courseMaterial.filePath,
        fileName: courseMaterial.fileName,
      })
      .from(courseMaterial)
      .where(eq(courseMaterial.id, courseMaterialId))
      .limit(1)

    if (!row) {
      return err("not_found", "Course material not found")
    }

    const url = await storage.getDownloadUrl(row.filePath, {
      expiresIn: READ_URL_TTL_SECONDS,
      disposition,
      fileName: row.fileName,
    })

    return ok({
      url,
      expiresAt: new Date(
        Date.now() + READ_URL_TTL_SECONDS * 1000
      ).toISOString(),
    })
  }

  function getPreviewUrl(
    courseMaterialId?: string
  ): Promise<Result<PresignedUrlResult>> {
    return createReadUrl(courseMaterialId, "inline")
  }

  function getDownloadUrl(
    courseMaterialId?: string
  ): Promise<Result<PresignedUrlResult>> {
    return createReadUrl(courseMaterialId, "attachment")
  }

  return {
    createUploadIntent,
    confirmUpload,
    list,
    get,
    update,
    remove,
    getPreviewUrl,
    getDownloadUrl,
  }
}

export type CourseMaterials = ReturnType<typeof createCourseMaterials>
