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
  let uploadedFilePaths: string[] = []
  try {
    await client.query("BEGIN")

    const { rows } = await client.query<{ id: string }>(
      'SELECT id FROM "user" WHERE email = ANY($1::text[])',
      [emails]
    )
    const userIds = rows.map((row) => row.id)

    if (userIds.length > 0) {
      await client.query(
        `DELETE FROM vote
         WHERE user_id = ANY($1::text[])
            OR (target_type = 'question' AND target_id IN (
                  SELECT id FROM question WHERE user_id = ANY($1::text[])
                ))
            OR (target_type = 'answer' AND target_id IN (
                  SELECT id FROM answer
                  WHERE user_id = ANY($1::text[])
                     OR question_id IN (
                          SELECT id FROM question WHERE user_id = ANY($1::text[])
                        )
                ))`,
        [userIds]
      )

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
      uploadedFilePaths = materialRows.map((row) => row.file_path)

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
      const parentDir = path.dirname(targetPath)
      if (parentDir !== baseDir) {
        await fs.rmdir(parentDir).catch(() => {})
      }
    })
  )
}

export async function closeDbPool(): Promise<void> {
  if (sharedPool) {
    await sharedPool.end()
    sharedPool = null
  }
}
