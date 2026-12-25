import fs from "node:fs/promises"
import path from "node:path"
import { Pool } from "pg"
import { databaseUrl, storageLocalPath } from "./env.js"

let sharedPool: Pool | null = null

export function getDbPool(): Pool {
  if (!sharedPool) {
    sharedPool = new Pool({
      connectionString: databaseUrl,
    })
  }
  return sharedPool
}

export async function deleteStudentsByEmails(emails: string[]): Promise<void> {
  if (emails.length === 0) return
  const pool = getDbPool()
  const client = await pool.connect()
  const uploadedFilePaths: string[] = []
  try {
    await client.query("BEGIN")

    const { rows } = await client.query<{ id: string }>(
      'SELECT id FROM "user" WHERE email = ANY($1::text[])',
      [emails]
    )
    const userIds = rows.map((row) => row.id)

    if (userIds.length > 0) {
      const { rows: attachmentRows } = await client.query<{
        file_path: string
      }>(
        `SELECT file_path FROM qa_attachment
         WHERE question_id IN (
                 SELECT id FROM question WHERE user_id = ANY($1::text[])
               )
            OR answer_id IN (
                 SELECT id FROM answer
                 WHERE user_id = ANY($1::text[])
                    OR question_id IN (
                         SELECT id FROM question WHERE user_id = ANY($1::text[])
                       )
               )`,
        [userIds]
      )
      uploadedFilePaths.push(...attachmentRows.map((row) => row.file_path))

      await client.query(
        `UPDATE question
         SET accepted_answer_id = NULL
         WHERE accepted_answer_id IN (
           SELECT id FROM answer
           WHERE user_id = ANY($1::text[])
              OR question_id IN (
                   SELECT id FROM question WHERE user_id = ANY($1::text[])
                 )
         )`,
        [userIds]
      )

      await client.query(
        `DELETE FROM answer
         WHERE user_id = ANY($1::text[])
            OR question_id IN (
                 SELECT id FROM question WHERE user_id = ANY($1::text[])
               )`,
        [userIds]
      )

      await client.query(
        "DELETE FROM question WHERE user_id = ANY($1::text[])",
        [userIds]
      )

      const { rows: materialRows } = await client.query<{
        file_path: string
      }>(
        "SELECT file_path FROM course_material WHERE user_id = ANY($1::text[])",
        [userIds]
      )
      uploadedFilePaths.push(...materialRows.map((row) => row.file_path))

      await client.query(
        "DELETE FROM course_material WHERE user_id = ANY($1::text[])",
        [userIds]
      )

      await client.query('DELETE FROM "user" WHERE id = ANY($1::text[])', [
        userIds,
      ])
    }

    await client.query("COMMIT")
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }

  await removeUploadedFiles(uploadedFilePaths)
}

async function removeUploadedFiles(relativePaths: string[]): Promise<void> {
  if (relativePaths.length === 0) return
  const baseDir = path.resolve(storageLocalPath)

  await Promise.all(
    relativePaths.map(async (relPath) => {
      const targetPath = path.resolve(baseDir, relPath)
      if (!targetPath.startsWith(`${baseDir}${path.sep}`)) {
        return
      }
      await fs.rm(targetPath, { force: true }).catch(() => {})
      await fs.rm(`${targetPath}.meta.json`, { force: true }).catch(() => {})
      let parentDir = path.dirname(targetPath)
      while (
        parentDir !== baseDir &&
        parentDir.startsWith(`${baseDir}${path.sep}`)
      ) {
        try {
          await fs.rmdir(parentDir)
        } catch {
          break
        }
        parentDir = path.dirname(parentDir)
      }
    })
  )
}

export async function markStudentEmailVerified(email: string): Promise<void> {
  const pool = getDbPool()
  await pool.query(
    'UPDATE "user" SET email_verified = true WHERE lower(email) = lower($1)',
    [email]
  )
}

export async function closeDbPool(): Promise<void> {
  if (sharedPool) {
    await sharedPool.end()
    sharedPool = null
  }
}
