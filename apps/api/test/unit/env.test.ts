import { describe, expect, it } from "vitest"
import { parseEnv } from "../../src/lib/env.js"

describe("parseEnv", () => {
  it("provides non-production defaults when env is empty", () => {
    const config = parseEnv({})

    expect(config.nodeEnv).toBe("development")
    expect(config.isProduction).toBe(false)
    expect(config.port).toBe(8787)
    expect(config.databaseUrl).toBe(
      "postgresql://postgres:test@localhost:5432/gibiverse"
    )
    expect(config.betterAuth.secret).toBe("ci-test-secret-32-bytes-long-pad")
    expect(config.betterAuth.url).toBe("http://localhost:3000")
    expect(config.betterAuth.trustedOrigins).toEqual([
      "http://localhost:3000",
      "http://localhost:3001",
      "http://localhost:8787",
    ])
    expect(config.google.clientId).toBe("ci-test-google-client-id")
    expect(config.google.clientSecret).toBe("ci-test-google-client-secret")
    expect(config.storage.provider).toBe("local")
    expect(config.storage.localPath).toBe("./uploads")
    expect(config.email.provider).toBe("console")
    expect(config.email.from).toBe("Gibiverse <no-reply@gibiverse.local>")
    expect(config.email.smtpHost).toBe("localhost")
    expect(config.email.smtpPort).toBe(1025)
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

    expect(config.nodeEnv).toBe("test")
    expect(config.isProduction).toBe(false)
    expect(config.port).toBe(9000)
    expect(config.databaseUrl).toBe(
      "postgresql://user:pass@db.example.com:5432/prod"
    )
    expect(config.betterAuth.secret).toBe("a-real-32-character-secret-value!")
    expect(config.betterAuth.url).toBe("https://api.example.com")
    expect(config.betterAuth.trustedOrigins).toEqual([
      "https://app.example.com",
      "https://admin.example.com",
    ])
    expect(config.google.clientId).toBe("real-google-id")
    expect(config.google.clientSecret).toBe("real-google-secret")
    expect(config.storage.provider).toBe("s3")
    expect(config.storage.localPath).toBe("/var/uploads")
  })

  it("rejects missing or test fallback secrets in production", () => {
    const validProdBase = {
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://user:pass@db.example.com:5432/prod",
      BETTER_AUTH_URL: "https://app.example.com",
      BETTER_AUTH_TRUSTED_ORIGINS: "https://app.example.com",
    }

    expect(() =>
      parseEnv({
        ...validProdBase,
        GOOGLE_CLIENT_ID: "real-google-id",
        GOOGLE_CLIENT_SECRET: "real-google-secret",
      })
    ).toThrow(/BETTER_AUTH_SECRET/)

    expect(() =>
      parseEnv({
        ...validProdBase,
        BETTER_AUTH_SECRET: "ci-test-secret-32-bytes-long-pad",
        GOOGLE_CLIENT_ID: "real-google-id",
        GOOGLE_CLIENT_SECRET: "real-google-secret",
      })
    ).toThrow(/BETTER_AUTH_SECRET/)

    expect(() =>
      parseEnv({
        ...validProdBase,
        BETTER_AUTH_SECRET: "a-real-32-character-secret-value!",
        GOOGLE_CLIENT_ID: "ci-test-google-client-id",
        GOOGLE_CLIENT_SECRET: "real-google-secret",
      })
    ).toThrow(/GOOGLE_CLIENT_ID/)

    expect(() =>
      parseEnv({
        ...validProdBase,
        BETTER_AUTH_SECRET: "a-real-32-character-secret-value!",
        GOOGLE_CLIENT_ID: "real-google-id",
        GOOGLE_CLIENT_SECRET: "ci-test-google-client-secret",
      })
    ).toThrow(/GOOGLE_CLIENT_SECRET/)

    expect(() =>
      parseEnv({
        NODE_ENV: "production",
        BETTER_AUTH_URL: "https://app.example.com",
        BETTER_AUTH_TRUSTED_ORIGINS: "https://app.example.com",
        BETTER_AUTH_SECRET: "a-real-32-character-secret-value!",
        GOOGLE_CLIENT_ID: "real-google-id",
        GOOGLE_CLIENT_SECRET: "real-google-secret",
      })
    ).toThrow(/DATABASE_URL/)
  })

  it("rejects missing, non-HTTPS, wildcard, or invalid BETTER_AUTH_URL in production", () => {
    const validProdBase = {
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://user:pass@db.example.com:5432/prod",
      BETTER_AUTH_SECRET: "a-real-32-character-secret-value!",
      BETTER_AUTH_TRUSTED_ORIGINS: "https://app.example.com",
      GOOGLE_CLIENT_ID: "real-google-id",
      GOOGLE_CLIENT_SECRET: "real-google-secret",
    }

    expect(() => parseEnv(validProdBase)).toThrow(/BETTER_AUTH_URL/)
    expect(() =>
      parseEnv({ ...validProdBase, BETTER_AUTH_URL: "   " })
    ).toThrow(/BETTER_AUTH_URL/)
    expect(() =>
      parseEnv({
        ...validProdBase,
        BETTER_AUTH_URL: "http://app.example.com",
      })
    ).toThrow(/BETTER_AUTH_URL/)
    expect(() =>
      parseEnv({
        ...validProdBase,
        BETTER_AUTH_URL: "https://*.example.com",
      })
    ).toThrow(/BETTER_AUTH_URL/)
    expect(() =>
      parseEnv({
        ...validProdBase,
        BETTER_AUTH_URL: "not-a-url",
      })
    ).toThrow(/BETTER_AUTH_URL/)
  })

  it("rejects missing, non-HTTPS, wildcard, or invalid BETTER_AUTH_TRUSTED_ORIGINS in production", () => {
    const validProdBase = {
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://user:pass@db.example.com:5432/prod",
      BETTER_AUTH_SECRET: "a-real-32-character-secret-value!",
      BETTER_AUTH_URL: "https://app.example.com",
      GOOGLE_CLIENT_ID: "real-google-id",
      GOOGLE_CLIENT_SECRET: "real-google-secret",
    }

    expect(() => parseEnv(validProdBase)).toThrow(/BETTER_AUTH_TRUSTED_ORIGINS/)
    expect(() =>
      parseEnv({ ...validProdBase, BETTER_AUTH_TRUSTED_ORIGINS: " , , " })
    ).toThrow(/BETTER_AUTH_TRUSTED_ORIGINS/)
    expect(() =>
      parseEnv({
        ...validProdBase,
        BETTER_AUTH_TRUSTED_ORIGINS:
          "https://app.example.com, http://insecure.example.com",
      })
    ).toThrow(/BETTER_AUTH_TRUSTED_ORIGINS/)
    expect(() =>
      parseEnv({
        ...validProdBase,
        BETTER_AUTH_TRUSTED_ORIGINS: "https://*.vercel.app",
      })
    ).toThrow(/BETTER_AUTH_TRUSTED_ORIGINS/)
    expect(() =>
      parseEnv({
        ...validProdBase,
        BETTER_AUTH_TRUSTED_ORIGINS: "*",
      })
    ).toThrow(/BETTER_AUTH_TRUSTED_ORIGINS/)
    expect(() =>
      parseEnv({
        ...validProdBase,
        BETTER_AUTH_TRUSTED_ORIGINS: "not-a-valid-origin",
      })
    ).toThrow(/BETTER_AUTH_TRUSTED_ORIGINS/)
  })

  it("accepts valid production configuration", () => {
    const config = parseEnv({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://user:pass@db.example.com:5432/prod",
      BETTER_AUTH_SECRET: "a-real-32-character-secret-value!",
      BETTER_AUTH_URL: "https://app.example.com",
      BETTER_AUTH_TRUSTED_ORIGINS:
        "https://app.example.com, https://api.example.com",
      GOOGLE_CLIENT_ID: "real-google-id",
      GOOGLE_CLIENT_SECRET: "real-google-secret",
      STORAGE_PROVIDER: "s3",
      S3_ENDPOINT: "https://s3.us-west-004.backblazeb2.com",
      S3_BUCKET: "gibiverse-private",
      S3_REGION: "us-west-004",
      S3_ACCESS_KEY_ID: "key-id",
      S3_SECRET_ACCESS_KEY: "secret-key",
      EMAIL_PROVIDER: "brevo",
      EMAIL_FROM: "Gibiverse <no-reply@example.com>",
      BREVO_API_KEY: "xkeysib-real-key",
    })

    expect(config.isProduction).toBe(true)
    expect(config.betterAuth.secret).toBe("a-real-32-character-secret-value!")
    expect(config.betterAuth.url).toBe("https://app.example.com")
    expect(config.betterAuth.trustedOrigins).toEqual([
      "https://app.example.com",
      "https://api.example.com",
    ])
    expect(config.storage.provider).toBe("s3")
    expect(config.email.provider).toBe("brevo")
    expect(config.email.from).toBe("Gibiverse <no-reply@example.com>")
    expect(config.email.brevoApiKey).toBe("xkeysib-real-key")
  })

  it("validates email provider config in production", () => {
    const validProdBase = {
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://user:pass@db.example.com:5432/prod",
      BETTER_AUTH_SECRET: "a-real-32-character-secret-value!",
      BETTER_AUTH_URL: "https://app.example.com",
      BETTER_AUTH_TRUSTED_ORIGINS: "https://app.example.com",
      GOOGLE_CLIENT_ID: "real-google-id",
      GOOGLE_CLIENT_SECRET: "real-google-secret",
      STORAGE_PROVIDER: "s3",
      S3_ENDPOINT: "https://s3.us-west-004.backblazeb2.com",
      S3_BUCKET: "gibiverse-private",
      S3_REGION: "us-west-004",
      S3_ACCESS_KEY_ID: "key-id",
      S3_SECRET_ACCESS_KEY: "secret-key",
    }

    // Defaults to brevo in production and fails when EMAIL_FROM is missing
    expect(() => parseEnv(validProdBase)).toThrow(/EMAIL_FROM/)

    // Rejects console and sink in production
    expect(() =>
      parseEnv({
        ...validProdBase,
        EMAIL_PROVIDER: "console",
        EMAIL_FROM: "Gibiverse <no-reply@example.com>",
      })
    ).toThrow(/EMAIL_PROVIDER/)

    expect(() =>
      parseEnv({
        ...validProdBase,
        EMAIL_PROVIDER: "sink",
        EMAIL_FROM: "Gibiverse <no-reply@example.com>",
      })
    ).toThrow(/EMAIL_PROVIDER/)

    // Rejects missing BREVO_API_KEY when provider is brevo (explicit or default)
    expect(() =>
      parseEnv({
        ...validProdBase,
        EMAIL_FROM: "Gibiverse <no-reply@example.com>",
      })
    ).toThrow(/BREVO_API_KEY/)

    // Rejects missing RESEND_API_KEY when provider is resend
    expect(() =>
      parseEnv({
        ...validProdBase,
        EMAIL_PROVIDER: "resend",
        EMAIL_FROM: "Gibiverse <no-reply@example.com>",
      })
    ).toThrow(/RESEND_API_KEY/)

    // Accepts resend with RESEND_API_KEY
    const resendConfig = parseEnv({
      ...validProdBase,
      EMAIL_PROVIDER: "resend",
      EMAIL_FROM: "Gibiverse <no-reply@example.com>",
      RESEND_API_KEY: "re_real_key",
    })
    expect(resendConfig.email.provider).toBe("resend")
    expect(resendConfig.email.resendApiKey).toBe("re_real_key")
  })

  it("validates required S3_* env vars in production when STORAGE_PROVIDER=s3", () => {
    const validProdBase = {
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://user:pass@db.example.com:5432/prod",
      BETTER_AUTH_SECRET: "a-real-32-character-secret-value!",
      BETTER_AUTH_URL: "https://app.example.com",
      BETTER_AUTH_TRUSTED_ORIGINS: "https://app.example.com",
      GOOGLE_CLIENT_ID: "real-google-id",
      GOOGLE_CLIENT_SECRET: "real-google-secret",
      EMAIL_PROVIDER: "brevo",
      EMAIL_FROM: "Gibiverse <no-reply@example.com>",
      BREVO_API_KEY: "xkeysib-real-key",
      STORAGE_PROVIDER: "s3",
    }

    expect(() =>
      parseEnv({
        ...validProdBase,
        STORAGE_PROVIDER: "local",
      })
    ).toThrow(/STORAGE_PROVIDER/)

    expect(() => parseEnv(validProdBase)).toThrow(/S3_ENDPOINT/)

    expect(() =>
      parseEnv({
        ...validProdBase,
        S3_ENDPOINT: "https://s3.us-west-004.backblazeb2.com",
        S3_BUCKET: "gibiverse-private",
        S3_REGION: "us-west-004",
        S3_ACCESS_KEY_ID: "key-id",
      })
    ).toThrow(/S3_SECRET_ACCESS_KEY/)

    const fullS3 = parseEnv({
      ...validProdBase,
      S3_ENDPOINT: "https://s3.us-west-004.backblazeb2.com",
      S3_BUCKET: "gibiverse-private",
      S3_REGION: "us-west-004",
      S3_ACCESS_KEY_ID: "key-id",
      S3_SECRET_ACCESS_KEY: "secret-key",
    })
    expect(fullS3.storage.provider).toBe("s3")
    expect(fullS3.storage.s3.bucket).toBe("gibiverse-private")
    expect(fullS3.storage.s3.region).toBe("us-west-004")
  })
})
