import { client } from "@gibiverse/api-client"
import type { CourseMaterialType } from "@gibiverse/shared/types"
import { normalizeCourseMaterialMimeType } from "@gibiverse/shared/validation"

export type UploadCourseMaterialPayload = {
  file: File
  title: string
  courseId: string
  courseMaterialType: CourseMaterialType
  academicPeriod: string
}

export type UploadCourseMaterialResult = {
  id: string
  title: string
}

function putFileToSignedUrl(
  uploadUrl: string,
  file: File,
  contentType: string,
  onProgress?: (percent: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("PUT", uploadUrl)
    xhr.setRequestHeader("Content-Type", contentType)

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return
      const percent = Math.round((event.loaded / event.total) * 100)
      onProgress?.(percent)
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve()
        return
      }
      reject(new Error(`Upload failed (${xhr.status})`))
    }

    xhr.onerror = () => {
      reject(new Error("Network error during upload"))
    }

    xhr.send(file)
  })
}

async function readErrorMessage(res: Response, fallback: string) {
  try {
    const body = (await res.json()) as { error?: string }
    return body.error || fallback
  } catch {
    return fallback
  }
}

export async function uploadCourseMaterial(
  payload: UploadCourseMaterialPayload,
  onProgress?: (percent: number) => void
): Promise<UploadCourseMaterialResult> {
  const normalizedMimeType =
    normalizeCourseMaterialMimeType(payload.file.name, payload.file.type) ??
    payload.file.type

  let intentRes: Response
  try {
    intentRes = await client.api["course-materials"]["upload-intent"].$post({
      json: {
        title: payload.title,
        courseId: payload.courseId,
        courseMaterialType: payload.courseMaterialType,
        academicPeriod: payload.academicPeriod,
        fileName: payload.file.name,
        mimeType: normalizedMimeType,
        fileSize: payload.file.size,
      },
    })
  } catch {
    throw new Error("Network error during upload")
  }

  if (!intentRes.ok) {
    throw new Error(
      await readErrorMessage(intentRes, `Upload failed (${intentRes.status})`)
    )
  }

  const intent = await intentRes.json()

  await putFileToSignedUrl(
    intent.uploadUrl,
    payload.file,
    normalizedMimeType,
    onProgress
  )

  let confirmRes: Response
  try {
    confirmRes = await client.api["course-materials"].$post({
      json: {
        uploadToken: intent.uploadToken,
        title: payload.title,
        courseId: payload.courseId,
        courseMaterialType: payload.courseMaterialType,
        academicPeriod: payload.academicPeriod,
      },
    })
  } catch {
    throw new Error("Network error during upload")
  }

  if (!confirmRes.ok) {
    throw new Error(
      await readErrorMessage(confirmRes, `Upload failed (${confirmRes.status})`)
    )
  }

  return (await confirmRes.json()) as UploadCourseMaterialResult
}
