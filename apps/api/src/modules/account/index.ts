import crypto from "node:crypto"
import { verification } from "../../db/schema/auth.js"
import type { Db } from "../../lib/result.js"

const DELETE_ACCOUNT_TOKEN_TTL_MS = 60_000

export function createAccount(deps: { db: Db }) {
  const { db } = deps

  async function issueDeleteAccountToken(userId: string): Promise<string> {
    const token = crypto.randomBytes(16).toString("hex")
    await db.insert(verification).values({
      id: crypto.randomUUID(),
      identifier: `delete-account-${token}`,
      value: userId,
      expiresAt: new Date(Date.now() + DELETE_ACCOUNT_TOKEN_TTL_MS),
    })
    return token
  }

  return {
    issueDeleteAccountToken,
  }
}

export type AccountModule = ReturnType<typeof createAccount>
