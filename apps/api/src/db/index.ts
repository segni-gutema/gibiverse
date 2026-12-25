import pg from "pg"
import { defineRelations } from "drizzle-orm"
import { drizzle } from "drizzle-orm/node-postgres"
import { env } from "../lib/env.js"
import * as schema from "./schema/index.js"

const connectionString = env.databaseUrl

const poolConfig = {
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 15_000,
}

// Connect via standard TCP connection string if provided and not using URL-encoded
// Unix sockets; otherwise fall back to explicit connection parameters.
export const pool =
  connectionString && !connectionString.includes("%2F")
    ? new pg.Pool({ ...poolConfig, connectionString })
    : new pg.Pool({
        ...poolConfig,
        host: env.pg.host,
        port: env.pg.port,
        user: env.pg.user,
        password: env.pg.password,
        database: env.pg.database,
      })

pool.on("error", (err) => {
  console.error("Unexpected idle PostgreSQL client error:", err)
})

const relations = defineRelations(schema)

const db = drizzle({ client: pool, relations })

export default db
