import { client } from "@gibiverse/api-client"
import { validateAttachmentFile } from "@gibiverse/shared/validation"

export type UploadedAttachment = {
  uploadToken: string
  fileName: string
  mimeType: string
  fileSize: number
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

export async function uploadAttachment(
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadedAttachment> {
  const validation = validateAttachmentFile({
    name: file.name,
    size: file.size,
    type: file.type,
  })
  if (!validation.valid || !validation.normalizedMimeType) {
    throw new Error(validation.error ?? "Invalid Attachment")
  }

  const normalizedMimeType = validation.normalizedMimeType

  let intentRes: Response
  try {
    intentRes = await client.api.questions.attachments["upload-intent"].$post({
      json: {
        fileName: file.name,
        mimeType: normalizedMimeType,
        fileSize: file.size,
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

  try {
    await putFileToSignedUrl(
      intent.uploadUrl,
      file,
      normalizedMimeType,
      onProgress
    )
  } catch (error) {
    throw error instanceof Error
      ? error
      : new Error("Network error during upload")
  }

  return {
    uploadToken: intent.uploadToken,
    fileName: file.name,
    mimeType: normalizedMimeType,
    fileSize: file.size,
  }
}
