import pg from "pg"
import { defineRelations } from "drizzle-orm"
import { drizzle } from "drizzle-orm/node-postgres"
import { env } from "../lib/env.js"
import * as schema from "./schema/index.js"

const connectionString = env.databaseUrl

// Connect via standard TCP connection string if provided and not using URL-encoded
// Unix sockets; otherwise fall back to explicit connection parameters.
export const pool =
  connectionString && !connectionString.includes("%2F")
    ? new pg.Pool({ connectionString })
    : new pg.Pool({
        host: env.pg.host,
        port: env.pg.port,
        user: env.pg.user,
        password: env.pg.password,
        database: env.pg.database,
      })

const relations = defineRelations(schema)

const db = drizzle({ client: pool, relations })

export default db
