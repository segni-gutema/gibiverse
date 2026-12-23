import { access } from "node:fs/promises"
import path from "node:path"
import { eq } from "drizzle-orm"
import { describe, expect, it, onTestFinished, vi } from "vitest"
import db from "../../src/db/index.js"
import { courseMaterial } from "../../src/db/schema/course-material.js"
import { LocalStorage, type StorageProvider } from "../../src/storage/index.js"
import {
  createIsolatedCourseMaterialApp,
  createTempStorageDir,
  TEST_SIGNING_SECRET,
  trackCreatedCourseMaterial,
  uploadMaterialViaPresignedFlow,
} from "./course-material-helpers.js"
import {
  createAuthenticatedStudent,
  createTestScope,
  seedAcademicHierarchy,
  seedCourse,
} from "./fixtures.js"

const pdfBytes = Buffer.from("%PDF-1.4 course material mutation bytes")

type UploadedFixture = Awaited<ReturnType<typeof uploadFixtureMaterial>>

async function uploadFixtureMaterial(prefix: string) {
  const scope = createTestScope(prefix)
  const isolated = await createIsolatedCourseMaterialApp(`gibiverse-${prefix}-`)
  const { app, storage, storageDir } = isolated
  const academic = await seedAcademicHierarchy({
    scope,
    courseCodeTag: "MU",
  })
  const otherCourse = await seedCourse({
    scope,
    universityId: academic.universityId,
    departmentId: academic.departmentId,
    label: "other_course",
    name: "Other Mutation Course",
    codeTag: "OT",
  })
  const author = await createAuthenticatedStudent({
    scope,
    label: "author",
    name: "Author Student",
  })
  const peer = await createAuthenticatedStudent({
    scope,
    label: "peer",
    name: "Peer Student",
  })

  const { confirmRes } = await uploadMaterialViaPresignedFlow({
    app,
    cookie: author.cookie,
    title: "CS Midterm 2024",
    courseId: academic.courseId,
    courseMaterialType: "exam",
    academicPeriod: "2024/2025 semester 1",
    fileName: "Midterm 2024.pdf",
    mimeType: "application/pdf",
    data: pdfBytes,
  })
  expect(confirmRes.status).toBe(201)
  const created = (await confirmRes.json()) as { id: string }
  trackCreatedCourseMaterial(created.id)

  return {
    ...isolated,
    storage,
    storageDir,
    app,
    scope,
    academic,
    otherCourse,
    author,
    peer,
    courseMaterialId: created.id,
  }
}

async function patchMaterial(
  fx: UploadedFixture,
  body: Record<string, unknown>,
  cookie?: string
) {
  return fx.app.request(`/api/course-materials/${fx.courseMaterialId}`, {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  })
}

async function deleteMaterial(fx: UploadedFixture, cookie?: string) {
  return fx.app.request(`/api/course-materials/${fx.courseMaterialId}`, {
    method: "DELETE",
    headers: cookie ? { cookie } : {},
  })
}

class FailingCanonicalDeleteStorage extends LocalStorage {
  override async delete(key: string): Promise<void> {
    if (key.startsWith("course-materials/")) {
      throw new Error("Simulated storage delete failure")
    }
    return super.delete(key)
  }
}

describe("Course Material author-only PATCH and DELETE integration", () => {
  it("requires authentication for PATCH and DELETE", async () => {
    const fx = await uploadFixtureMaterial("cm_mut_unauth")

    const patchRes = await patchMaterial(fx, { title: "Unauthorized edit" })
    expect(patchRes.status).toBe(401)

    const deleteRes = await deleteMaterial(fx)
    expect(deleteRes.status).toBe(401)

    const detailRes = await fx.app.request(
      `/api/course-materials/${fx.courseMaterialId}`
    )
    expect(detailRes.status).toBe(200)
    const detail = (await detailRes.json()) as {
      title: string
      editedAt: string | null
    }
    expect(detail.title).toBe("CS Midterm 2024")
    expect(detail.editedAt).toBeNull()
  })

  it("returns 404 for missing Course Material on PATCH and DELETE", async () => {
    const fx = await uploadFixtureMaterial("cm_mut_missing")

    const patchRes = await fx.app.request(
      "/api/course-materials/does-not-exist",
      {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          cookie: fx.author.cookie,
        },
        body: JSON.stringify({ title: "Still missing" }),
      }
    )
    expect(patchRes.status).toBe(404)

    const deleteRes = await fx.app.request(
      "/api/course-materials/does-not-exist",
      {
        method: "DELETE",
        headers: { cookie: fx.author.cookie },
      }
    )
    expect(deleteRes.status).toBe(404)
  })

  it("forbids non-author PATCH and DELETE with 403 without changing the row or storage", async () => {
    const fx = await uploadFixtureMaterial("cm_mut_forbidden")

    const patchRes = await patchMaterial(
      fx,
      { title: "Stolen Title" },
      fx.peer.cookie
    )
    expect(patchRes.status).toBe(403)

    const deleteRes = await deleteMaterial(fx, fx.peer.cookie)
    expect(deleteRes.status).toBe(403)

    const detailRes = await fx.app.request(
      `/api/course-materials/${fx.courseMaterialId}`
    )
    expect(detailRes.status).toBe(200)
    const detail = (await detailRes.json()) as {
      title: string
      editedAt: string | null
    }
    expect(detail.title).toBe("CS Midterm 2024")
    expect(detail.editedAt).toBeNull()

    const [row] = await db
      .select({ filePath: courseMaterial.filePath })
      .from(courseMaterial)
      .where(eq(courseMaterial.id, fx.courseMaterialId))
    expect(row).toBeDefined()
    await expect(
      access(path.join(fx.storageDir, row!.filePath))
    ).resolves.toBeUndefined()
  })

  it("rejects invalid or empty PATCH payloads and unknown target courses", async () => {
    const fx = await uploadFixtureMaterial("cm_mut_validation")

    const emptyRes = await patchMaterial(fx, {}, fx.author.cookie)
    expect(emptyRes.status).toBe(400)
    expect((await emptyRes.json()) as { error: string }).toMatchObject({
      error: "At least one editable field is required",
    })

    const cases: Array<Record<string, unknown>> = [
      { title: "   " },
      { courseMaterialType: "not-a-type" },
      { academicPeriod: "2024/2025 fall" },
      { courseId: "  " },
      { courseId: "missing_course_id" },
    ]
    for (const body of cases) {
      const res = await patchMaterial(fx, body, fx.author.cookie)
      expect(res.status, `expected 400 for ${JSON.stringify(body)}`).toBe(400)
    }

    const detailRes = await fx.app.request(
      `/api/course-materials/${fx.courseMaterialId}`
    )
    const detail = (await detailRes.json()) as {
      title: string
      editedAt: string | null
    }
    expect(detail.title).toBe("CS Midterm 2024")
    expect(detail.editedAt).toBeNull()
  })

  it("updates metadata and targets a new Course while keeping uploaded file fields immutable", async () => {
    const fx = await uploadFixtureMaterial("cm_mut_update")

    const patchRes = await patchMaterial(
      fx,
      {
        title: "  Updated Title  ",
        courseMaterialType: "notes",
        academicPeriod: " 2025/2026 semester 2 ",
        courseId: fx.otherCourse.id,
        filePath: "course-materials/tampered/evil.pdf",
        fileName: "evil.pdf",
        mimeType: "text/plain",
        fileSize: 1,
      },
      fx.author.cookie
    )
    expect(patchRes.status).toBe(200)

    const updated = (await patchRes.json()) as {
      id: string
      title: string
      courseMaterialType: string
      academicPeriod: string
      courseId: string
      courseCode: string
      courseName: string
      universityId: string
      universityName: string
      departmentName: string
      fileName: string
      mimeType: string
      fileSize: number
      studentId: string
      studentName: string
      editedAt: string | null
    }
    expect(updated.id).toBe(fx.courseMaterialId)
    expect(updated.title).toBe("Updated Title")
    expect(updated.courseMaterialType).toBe("notes")
    expect(updated.academicPeriod).toBe("2025/2026 semester 2")
    expect(updated.courseId).toBe(fx.otherCourse.id)
    expect(updated.courseCode).toBe(fx.otherCourse.code)
    expect(updated.courseName).toBe(fx.otherCourse.name)
    expect(updated.universityId).toBe(fx.academic.universityId)
    expect(updated.universityName).toBe(fx.academic.universityName)
    expect(updated.departmentName).toBe(fx.academic.departmentName)
    expect(updated.fileName).toBe("Midterm 2024.pdf")
    expect(updated.mimeType).toBe("application/pdf")
    expect(updated.fileSize).toBe(pdfBytes.byteLength)
    expect(updated.studentId).toBe(fx.author.userId)
    expect(updated.studentName).toBe("Author Student")
    expect(updated.editedAt).toBeTruthy()

    const [row] = await db
      .select()
      .from(courseMaterial)
      .where(eq(courseMaterial.id, fx.courseMaterialId))
    expect(row?.title).toBe("Updated Title")
    expect(row?.fileName).toBe("Midterm 2024.pdf")
    expect(row?.mimeType).toBe("application/pdf")
    expect(row?.fileSize).toBe(pdfBytes.byteLength)
    expect(row?.filePath.startsWith("course-materials/")).toBe(true)
    expect(row?.editedAt).toBeInstanceOf(Date)

    await expect(
      access(path.join(fx.storageDir, row!.filePath))
    ).resolves.toBeUndefined()
  })

  it("does not set editedAt on no-op saves and leaves it untouched on later identical PATCH", async () => {
    const fx = await uploadFixtureMaterial("cm_mut_noop")

    const noopRes = await patchMaterial(
      fx,
      {
        title: "  CS Midterm 2024  ",
        courseMaterialType: "exam",
        academicPeriod: "2024/2025 semester 1",
        courseId: fx.academic.courseId,
      },
      fx.author.cookie
    )
    expect(noopRes.status).toBe(200)
    const noopBody = (await noopRes.json()) as { editedAt: string | null }
    expect(noopBody.editedAt).toBeNull()

    const [beforeEdit] = await db
      .select()
      .from(courseMaterial)
      .where(eq(courseMaterial.id, fx.courseMaterialId))
    expect(beforeEdit?.editedAt).toBeNull()

    const editRes = await patchMaterial(
      fx,
      { title: "Edited Title" },
      fx.author.cookie
    )
    expect(editRes.status).toBe(200)
    const editedBody = (await editRes.json()) as {
      editedAt: string | null
    }
    expect(editedBody.editedAt).toBeTruthy()

    const [afterEdit] = await db
      .select()
      .from(courseMaterial)
      .where(eq(courseMaterial.id, fx.courseMaterialId))
    expect(afterEdit?.editedAt).toBeInstanceOf(Date)

    const repeatedRes = await patchMaterial(
      fx,
      { title: "Edited Title" },
      fx.author.cookie
    )
    expect(repeatedRes.status).toBe(200)
    const repeatedBody = (await repeatedRes.json()) as {
      editedAt: string | null
    }
    expect(repeatedBody.editedAt).toBe(afterEdit!.editedAt!.toISOString())

    const [afterRepeat] = await db
      .select()
      .from(courseMaterial)
      .where(eq(courseMaterial.id, fx.courseMaterialId))
    expect(afterRepeat?.editedAt?.getTime()).toBe(
      afterEdit!.editedAt!.getTime()
    )
    expect(afterRepeat?.updatedAt?.getTime()).toBe(
      afterEdit!.updatedAt!.getTime()
    )
  })

  it("hard-deletes the row and removes the storage object for the author", async () => {
    const fx = await uploadFixtureMaterial("cm_mut_delete")

    const [row] = await db
      .select({ filePath: courseMaterial.filePath })
      .from(courseMaterial)
      .where(eq(courseMaterial.id, fx.courseMaterialId))
    expect(row).toBeDefined()
    const storagePath = path.join(fx.storageDir, row!.filePath)
    await expect(access(storagePath)).resolves.toBeUndefined()

    const deleteRes = await deleteMaterial(fx, fx.author.cookie)
    expect(deleteRes.status).toBe(204)

    const detailRes = await fx.app.request(
      `/api/course-materials/${fx.courseMaterialId}`
    )
    expect(detailRes.status).toBe(404)

    const [remaining] = await db
      .select()
      .from(courseMaterial)
      .where(eq(courseMaterial.id, fx.courseMaterialId))
    expect(remaining).toBeUndefined()

    await expect(access(storagePath)).rejects.toThrow()
    expect(await fx.storage.head(row!.filePath)).toBeNull()

    const repeatDelete = await deleteMaterial(fx, fx.author.cookie)
    expect(repeatDelete.status).toBe(404)
  })

  it("still returns 204 and logs a structured error when post-commit storage deletion fails", async () => {
    const storageDir = await createTempStorageDir(
      "gibiverse-cm-delete-failure-"
    )
    const failingStorage: StorageProvider = new FailingCanonicalDeleteStorage({
      basePath: storageDir,
      secret: TEST_SIGNING_SECRET,
    })
    const { app } = await createIsolatedCourseMaterialApp(
      "gibiverse-cm-delete-failure-",
      { storage: failingStorage }
    )

    const scope = createTestScope("cm_mut_delete_failure")
    const academic = await seedAcademicHierarchy({
      scope,
      courseCodeTag: "DF",
    })
    const author = await createAuthenticatedStudent({
      scope,
      label: "author",
    })
    const { confirmRes } = await uploadMaterialViaPresignedFlow({
      app,
      cookie: author.cookie,
      title: "Delete Failure Material",
      courseId: academic.courseId,
      courseMaterialType: "notes",
      academicPeriod: "2024/2025 semester 1",
      fileName: "failure.pdf",
      mimeType: "application/pdf",
      data: pdfBytes,
    })
    expect(confirmRes.status).toBe(201)
    const created = (await confirmRes.json()) as { id: string }
    trackCreatedCourseMaterial(created.id)

    const [row] = await db
      .select({ filePath: courseMaterial.filePath })
      .from(courseMaterial)
      .where(eq(courseMaterial.id, created.id))
    expect(row).toBeDefined()

    const errorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined)
    onTestFinished(() => {
      errorSpy.mockRestore()
    })

    const deleteRes = await app.request(`/api/course-materials/${created.id}`, {
      method: "DELETE",
      headers: { cookie: author.cookie },
    })
    expect(deleteRes.status).toBe(204)

    const [remaining] = await db
      .select()
      .from(courseMaterial)
      .where(eq(courseMaterial.id, created.id))
    expect(remaining).toBeUndefined()

    expect(errorSpy).toHaveBeenCalledWith(
      "Failed to delete course material object from storage after deletion:",
      expect.objectContaining({
        courseMaterialId: created.id,
        storageKey: row!.filePath,
      })
    )
  })
})
