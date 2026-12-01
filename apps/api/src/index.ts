import dns from "node:dns"
import { serve } from "@hono/node-server"
import { app } from "./app.js"
import { env } from "./lib/env.js"

// Prioritize IPv4 to avoid ETIMEDOUT errors on networks with unreachable IPv6 routes
dns.setDefaultResultOrder("ipv4first")

const port = env.port

serve(
  {
    fetch: app.fetch,
    port,
  },
  (info) => {
    console.log(`Server is running on http://localhost:${info.port}`)
  }
)

export { app }
