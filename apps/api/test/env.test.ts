import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { parseEnv } from "../src/lib/env.js"

describe("parseEnv", () => {
  it("provides non-production defaults when env is empty", () => {
    const config = parseEnv({})

    assert.equal(config.nodeEnv, "development")
    assert.equal(config.isProduction, false)
    assert.equal(config.port, 8787)
    assert.equal(
      config.databaseUrl,
      "postgresql://postgres:test@localhost:5432/gibiverse"
    )
    assert.equal(config.betterAuth.secret, "ci-test-secret-32-bytes-long-pad")
    assert.equal(config.betterAuth.url, "http://localhost:3000")
    assert.deepEqual(config.betterAuth.trustedOrigins, [
      "http://localhost:3000",
      "http://localhost:3001",
      "http://localhost:8787",
    ])
    assert.equal(config.google.clientId, "ci-test-google-client-id")
    assert.equal(config.google.clientSecret, "ci-test-google-client-secret")
    assert.equal(config.storage.provider, "local")
    assert.equal(config.storage.localPath, "./uploads")
  })

  it("parses custom values and comma-separated trusted origins", () => {
    const config = parseEnv({
      NODE_ENV: "test",
      PORT: "9000",
      DATABASE_URL: "postgresql://user:pass@db.example.com:5432/prod",
      BETTER_AUTH_SECRET: "a-real-32-character-secret-value!",
      BETTER_AUTH_URL: "https://api.example.com",
      BETTER_AUTH_TRUSTED_ORIGINS:
        "https://app.example.com, https://admin.example.com",
      GOOGLE_CLIENT_ID: "real-google-id",
      GOOGLE_CLIENT_SECRET: "real-google-secret",
      STORAGE_PROVIDER: "s3",
      STORAGE_LOCAL_PATH: "/var/uploads",
    })

    assert.equal(config.nodeEnv, "test")
    assert.equal(config.isProduction, false)
    assert.equal(config.port, 9000)
    assert.equal(
      config.databaseUrl,
      "postgresql://user:pass@db.example.com:5432/prod"
    )
    assert.equal(config.betterAuth.secret, "a-real-32-character-secret-value!")
    assert.equal(config.betterAuth.url, "https://api.example.com")
    assert.deepEqual(config.betterAuth.trustedOrigins, [
      "https://app.example.com",
      "https://admin.example.com",
    ])
    assert.equal(config.google.clientId, "real-google-id")
    assert.equal(config.google.clientSecret, "real-google-secret")
    assert.equal(config.storage.provider, "s3")
    assert.equal(config.storage.localPath, "/var/uploads")
  })

  it("rejects missing or test fallback secrets in production", () => {
    assert.throws(
      () =>
        parseEnv({
          NODE_ENV: "production",
          DATABASE_URL: "postgresql://user:pass@db.example.com:5432/prod",
          GOOGLE_CLIENT_ID: "real-google-id",
          GOOGLE_CLIENT_SECRET: "real-google-secret",
        }),
      /BETTER_AUTH_SECRET/
    )

    assert.throws(
      () =>
        parseEnv({
          NODE_ENV: "production",
          DATABASE_URL: "postgresql://user:pass@db.example.com:5432/prod",
          BETTER_AUTH_SECRET: "ci-test-secret-32-bytes-long-pad",
          GOOGLE_CLIENT_ID: "real-google-id",
          GOOGLE_CLIENT_SECRET: "real-google-secret",
        }),
      /BETTER_AUTH_SECRET/
    )

    assert.throws(
      () =>
        parseEnv({
          NODE_ENV: "production",
          DATABASE_URL: "postgresql://user:pass@db.example.com:5432/prod",
          BETTER_AUTH_SECRET: "a-real-32-character-secret-value!",
          GOOGLE_CLIENT_ID: "ci-test-google-client-id",
          GOOGLE_CLIENT_SECRET: "real-google-secret",
        }),
      /GOOGLE_CLIENT_ID/
    )

    assert.throws(
      () =>
        parseEnv({
          NODE_ENV: "production",
          DATABASE_URL: "postgresql://user:pass@db.example.com:5432/prod",
          BETTER_AUTH_SECRET: "a-real-32-character-secret-value!",
          GOOGLE_CLIENT_ID: "real-google-id",
          GOOGLE_CLIENT_SECRET: "ci-test-google-client-secret",
        }),
      /GOOGLE_CLIENT_SECRET/
    )

    assert.throws(
      () =>
        parseEnv({
          NODE_ENV: "production",
          BETTER_AUTH_SECRET: "a-real-32-character-secret-value!",
          GOOGLE_CLIENT_ID: "real-google-id",
          GOOGLE_CLIENT_SECRET: "real-google-secret",
        }),
      /DATABASE_URL/
    )
  })

  it("accepts valid production configuration", () => {
    const config = parseEnv({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://user:pass@db.example.com:5432/prod",
      BETTER_AUTH_SECRET: "a-real-32-character-secret-value!",
      BETTER_AUTH_URL: "https://app.example.com",
      GOOGLE_CLIENT_ID: "real-google-id",
      GOOGLE_CLIENT_SECRET: "real-google-secret",
    })

    assert.equal(config.isProduction, true)
    assert.equal(config.betterAuth.secret, "a-real-32-character-secret-value!")
  })
})
