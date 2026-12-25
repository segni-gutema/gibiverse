import "dotenv/config"
import { z } from "zod"

const TEST_FALLBACK_AUTH_SECRET = "ci-test-secret-32-bytes-long-pad"
const TEST_FALLBACK_GOOGLE_CLIENT_ID = "ci-test-google-client-id"
const TEST_FALLBACK_GOOGLE_CLIENT_SECRET = "ci-test-google-client-secret"
const DEFAULT_DATABASE_URL =
  "postgresql://postgres:test@localhost:5432/gibiverse"
const DEFAULT_TRUSTED_ORIGINS = [
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:8787",
]

const emailProviderSchema = z.enum([
  "brevo",
  "resend",
  "smtp",
  "console",
  "sink",
])

export type EmailProviderName = z.infer<typeof emailProviderSchema>

const rawEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .optional()
    .default("development"),
  PORT: z.coerce.number().int().positive().optional().default(8787),
  DATABASE_URL: z.string().min(1).optional(),
  PGHOST: z.string().min(1).optional(),
  PGPORT: z.coerce.number().int().positive().optional().default(5432),
  PGUSER: z.string().min(1).optional().default("postgres"),
  PGPASSWORD: z.string().min(1).optional().default("test"),
  PGDATABASE: z.string().min(1).optional().default("gibiverse"),
  BETTER_AUTH_SECRET: z.string().min(1).optional(),
  BETTER_AUTH_URL: z.string().min(1).optional(),
  BETTER_AUTH_TRUSTED_ORIGINS: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
  STORAGE_PROVIDER: z.enum(["local", "s3"]).optional(),
  STORAGE_LOCAL_PATH: z.string().min(1).optional().default("./uploads"),
  S3_ENDPOINT: z.string().min(1).optional(),
  S3_BUCKET: z.string().min(1).optional(),
  S3_REGION: z.string().min(1).optional(),
  S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  EMAIL_PROVIDER: emailProviderSchema.optional(),
  EMAIL_FROM: z.string().min(1).optional(),
  BREVO_API_KEY: z.string().min(1).optional(),
  RESEND_API_KEY: z.string().min(1).optional(),
  SMTP_HOST: z.string().min(1).optional().default("localhost"),
  SMTP_PORT: z.coerce.number().int().positive().optional().default(1025),
})

export type ApiEnv = {
  nodeEnv: "development" | "test" | "production"
  isProduction: boolean
  port: number
  databaseUrl: string | undefined
  pg: {
    host: string
    port: number
    user: string
    password: string
    database: string
  }
  betterAuth: {
    secret: string
    url: string
    trustedOrigins: string[]
  }
  google: {
    clientId: string
    clientSecret: string
  }
  storage: {
    provider: "local" | "s3"
    localPath: string
    s3: {
      endpoint: string | undefined
      bucket: string | undefined
      region: string | undefined
      accessKeyId: string | undefined
      secretAccessKey: string | undefined
    }
  }
  email: {
    provider: EmailProviderName
    from: string
    brevoApiKey: string | undefined
    resendApiKey: string | undefined
    smtpHost: string
    smtpPort: number
  }
}

function emptyToUndefined(value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

function resolveSecret(
  name: string,
  value: string | undefined,
  fallback: string,
  isProduction: boolean
): string {
  if (!isProduction) {
    return value ?? fallback
  }
  if (!value || value === fallback) {
    throw new Error(
      `${name} must be set to a non-test value when NODE_ENV=production`
    )
  }
  return value
}

function assertHttpsNonWildcardOrigin(name: string, origin: string): void {
  if (origin.includes("*")) {
    throw new Error(
      `${name} must not contain wildcard origins when NODE_ENV=production`
    )
  }

  let parsedUrl: URL
  try {
    parsedUrl = new URL(origin)
  } catch {
    throw new Error(
      `${name} must be a valid HTTPS origin when NODE_ENV=production`
    )
  }

  if (parsedUrl.protocol !== "https:") {
    throw new Error(`${name} must use https:// when NODE_ENV=production`)
  }
}

/**
 * Parses and validates API environment variables.
 * Rejects missing or test-fallback secrets and non-HTTPS or wildcard auth
 * origins when NODE_ENV === "production".
 */
export function parseEnv(source: NodeJS.ProcessEnv = process.env): ApiEnv {
  const normalized = {
    NODE_ENV: emptyToUndefined(source.NODE_ENV),
    PORT: emptyToUndefined(source.PORT),
    DATABASE_URL: emptyToUndefined(source.DATABASE_URL),
    PGHOST: emptyToUndefined(source.PGHOST),
    PGPORT: emptyToUndefined(source.PGPORT),
    PGUSER: emptyToUndefined(source.PGUSER),
    PGPASSWORD: emptyToUndefined(source.PGPASSWORD),
    PGDATABASE: emptyToUndefined(source.PGDATABASE),
    BETTER_AUTH_SECRET: emptyToUndefined(source.BETTER_AUTH_SECRET),
    BETTER_AUTH_URL: emptyToUndefined(source.BETTER_AUTH_URL),
    BETTER_AUTH_TRUSTED_ORIGINS: emptyToUndefined(
      source.BETTER_AUTH_TRUSTED_ORIGINS
    ),
    GOOGLE_CLIENT_ID: emptyToUndefined(source.GOOGLE_CLIENT_ID),
    GOOGLE_CLIENT_SECRET: emptyToUndefined(source.GOOGLE_CLIENT_SECRET),
    STORAGE_PROVIDER: emptyToUndefined(source.STORAGE_PROVIDER),
    STORAGE_LOCAL_PATH: emptyToUndefined(source.STORAGE_LOCAL_PATH),
    S3_ENDPOINT: emptyToUndefined(source.S3_ENDPOINT),
    S3_BUCKET: emptyToUndefined(source.S3_BUCKET),
    S3_REGION: emptyToUndefined(source.S3_REGION),
    S3_ACCESS_KEY_ID: emptyToUndefined(source.S3_ACCESS_KEY_ID),
    S3_SECRET_ACCESS_KEY: emptyToUndefined(source.S3_SECRET_ACCESS_KEY),
    EMAIL_PROVIDER: emptyToUndefined(source.EMAIL_PROVIDER),
    EMAIL_FROM: emptyToUndefined(source.EMAIL_FROM),
    BREVO_API_KEY: emptyToUndefined(source.BREVO_API_KEY),
    RESEND_API_KEY: emptyToUndefined(source.RESEND_API_KEY),
    SMTP_HOST: emptyToUndefined(source.SMTP_HOST),
    SMTP_PORT: emptyToUndefined(source.SMTP_PORT),
  }

  const parsed = rawEnvSchema.parse(normalized)
  const isProduction = parsed.NODE_ENV === "production"

  if (isProduction && !parsed.DATABASE_URL && !normalized.PGHOST) {
    throw new Error(
      "DATABASE_URL (or PGHOST) must be set when NODE_ENV=production"
    )
  }

  const secret = resolveSecret(
    "BETTER_AUTH_SECRET",
    parsed.BETTER_AUTH_SECRET,
    TEST_FALLBACK_AUTH_SECRET,
    isProduction
  )

  const googleClientId = resolveSecret(
    "GOOGLE_CLIENT_ID",
    parsed.GOOGLE_CLIENT_ID,
    TEST_FALLBACK_GOOGLE_CLIENT_ID,
    isProduction
  )

  const googleClientSecret = resolveSecret(
    "GOOGLE_CLIENT_SECRET",
    parsed.GOOGLE_CLIENT_SECRET,
    TEST_FALLBACK_GOOGLE_CLIENT_SECRET,
    isProduction
  )

  if (isProduction && !parsed.BETTER_AUTH_URL) {
    throw new Error("BETTER_AUTH_URL must be set when NODE_ENV=production")
  }
  const betterAuthUrl = parsed.BETTER_AUTH_URL ?? "http://localhost:3000"
  if (isProduction) {
    assertHttpsNonWildcardOrigin("BETTER_AUTH_URL", betterAuthUrl)
  }

  const trustedOrigins = parsed.BETTER_AUTH_TRUSTED_ORIGINS
    ? parsed.BETTER_AUTH_TRUSTED_ORIGINS.split(",")
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0)
    : undefined

  if (isProduction) {
    if (!trustedOrigins || trustedOrigins.length === 0) {
      throw new Error(
        "BETTER_AUTH_TRUSTED_ORIGINS must be set when NODE_ENV=production"
      )
    }
    for (const origin of trustedOrigins) {
      assertHttpsNonWildcardOrigin("BETTER_AUTH_TRUSTED_ORIGINS", origin)
    }
  }

  const resolvedTrustedOrigins =
    trustedOrigins && trustedOrigins.length > 0
      ? trustedOrigins
      : DEFAULT_TRUSTED_ORIGINS

  const storageProvider =
    parsed.STORAGE_PROVIDER ?? (isProduction ? "s3" : "local")

  if (isProduction && storageProvider !== "s3") {
    throw new Error('STORAGE_PROVIDER must be "s3" when NODE_ENV=production')
  }

  if (isProduction && storageProvider === "s3") {
    const missing: string[] = []
    if (!parsed.S3_ENDPOINT) missing.push("S3_ENDPOINT")
    if (!parsed.S3_BUCKET) missing.push("S3_BUCKET")
    if (!parsed.S3_REGION) missing.push("S3_REGION")
    if (!parsed.S3_ACCESS_KEY_ID) missing.push("S3_ACCESS_KEY_ID")
    if (!parsed.S3_SECRET_ACCESS_KEY) missing.push("S3_SECRET_ACCESS_KEY")
    if (missing.length > 0) {
      throw new Error(
        `${missing.join(", ")} must be set when STORAGE_PROVIDER=s3 in production`
      )
    }
  }

  const emailProvider: EmailProviderName =
    parsed.EMAIL_PROVIDER ?? (isProduction ? "brevo" : "console")

  if (
    isProduction &&
    (emailProvider === "console" || emailProvider === "sink")
  ) {
    throw new Error(
      `EMAIL_PROVIDER cannot be "${emailProvider}" when NODE_ENV=production`
    )
  }

  if (isProduction && !parsed.EMAIL_FROM) {
    throw new Error("EMAIL_FROM must be set when NODE_ENV=production")
  }

  if (isProduction && emailProvider === "brevo" && !parsed.BREVO_API_KEY) {
    throw new Error(
      "BREVO_API_KEY must be set when EMAIL_PROVIDER=brevo in production"
    )
  }

  if (isProduction && emailProvider === "resend" && !parsed.RESEND_API_KEY) {
    throw new Error(
      "RESEND_API_KEY must be set when EMAIL_PROVIDER=resend in production"
    )
  }

  if (isProduction && emailProvider === "smtp" && !normalized.SMTP_HOST) {
    throw new Error(
      "SMTP_HOST must be set when EMAIL_PROVIDER=smtp in production"
    )
  }

  const databaseUrl =
    parsed.DATABASE_URL ??
    (normalized.PGHOST ? undefined : DEFAULT_DATABASE_URL)

  return {
    nodeEnv: parsed.NODE_ENV,
    isProduction,
    port: parsed.PORT,
    databaseUrl,
    pg: {
      host: parsed.PGHOST ?? "localhost",
      port: parsed.PGPORT,
      user: parsed.PGUSER,
      password: parsed.PGPASSWORD,
      database: parsed.PGDATABASE,
    },
    betterAuth: {
      secret,
      url: betterAuthUrl,
      trustedOrigins: resolvedTrustedOrigins,
    },
    google: {
      clientId: googleClientId,
      clientSecret: googleClientSecret,
    },
    storage: {
      provider: storageProvider,
      localPath: parsed.STORAGE_LOCAL_PATH,
      s3: {
        endpoint: parsed.S3_ENDPOINT,
        bucket: parsed.S3_BUCKET,
        region: parsed.S3_REGION,
        accessKeyId: parsed.S3_ACCESS_KEY_ID,
        secretAccessKey: parsed.S3_SECRET_ACCESS_KEY,
      },
    },
    email: {
      provider: emailProvider,
      from: parsed.EMAIL_FROM ?? "Gibiverse <no-reply@gibiverse.local>",
      brevoApiKey: parsed.BREVO_API_KEY,
      resendApiKey: parsed.RESEND_API_KEY,
      smtpHost: parsed.SMTP_HOST,
      smtpPort: parsed.SMTP_PORT,
    },
  }
}

export const env: ApiEnv = parseEnv()
