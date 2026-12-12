import { Pool } from "pg"
import { databaseUrl } from "./env.js"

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
  await pool.query('DELETE FROM "user" WHERE email = ANY($1::text[])', [emails])
}

export async function closeDbPool(): Promise<void> {
  if (sharedPool) {
    await sharedPool.end()
    sharedPool = null
  }
}
