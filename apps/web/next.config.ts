import type { NextConfig } from "next"

const API_URL = process.env.API_URL || "http://localhost:8787"

const nextConfig: NextConfig = {
  transpilePackages: ["@gibiverse/ui", "@gibiverse/shared"],
  experimental: {
    agentUpgrade: "security",
    proxyTimeout: 120_000,
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${API_URL}/api/:path*`,
      },
    ]
  },
}

export default nextConfig
