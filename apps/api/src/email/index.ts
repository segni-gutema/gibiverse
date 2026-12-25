import { env, type ApiEnv } from "../lib/env.js"
import { BrevoEmailProvider } from "./brevo.js"
import { ConsoleEmailProvider } from "./console.js"
import { ResendEmailProvider } from "./resend.js"
import { SinkEmailProvider } from "./sink.js"
import { SmtpEmailProvider } from "./smtp.js"
import type { EmailMessage, EmailProvider } from "./types.js"

export type { EmailMessage, EmailProvider } from "./types.js"
export type { CapturedEmail } from "./sink.js"
export { SinkEmailProvider, isSinkEmailProvider } from "./sink.js"
export { BrevoEmailProvider, parseSenderAddress } from "./brevo.js"
export { ResendEmailProvider } from "./resend.js"
export { SmtpEmailProvider } from "./smtp.js"
export { ConsoleEmailProvider } from "./console.js"
export {
  buildDeleteAccountEmail,
  buildPasswordResetEmail,
  buildVerificationEmail,
} from "./templates.js"

export function createEmailProvider(
  config: ApiEnv["email"] = env.email
): EmailProvider {
  switch (config.provider) {
    case "brevo": {
      if (!config.brevoApiKey) {
        throw new Error("BREVO_API_KEY is required when EMAIL_PROVIDER=brevo")
      }
      return new BrevoEmailProvider({
        apiKey: config.brevoApiKey,
        from: config.from,
      })
    }
    case "resend": {
      if (!config.resendApiKey) {
        throw new Error("RESEND_API_KEY is required when EMAIL_PROVIDER=resend")
      }
      return new ResendEmailProvider({
        apiKey: config.resendApiKey,
        from: config.from,
      })
    }
    case "smtp": {
      return new SmtpEmailProvider({
        host: config.smtpHost,
        port: config.smtpPort,
        from: config.from,
      })
    }
    case "sink": {
      return new SinkEmailProvider()
    }
    case "console":
    default: {
      return new ConsoleEmailProvider()
    }
  }
}

/**
 * Dispatches an email without blocking the HTTP request lifecycle to avoid
 * timing-based account enumeration. Send failures are logged server-side.
 */
export function dispatchEmail(
  provider: EmailProvider,
  message: EmailMessage
): void {
  void provider.send(message).catch((err: unknown) => {
    console.error("Failed to dispatch transactional email:", {
      to: message.to,
      subject: message.subject,
      error: err instanceof Error ? err.message : String(err),
    })
  })
}

export const defaultEmailProvider: EmailProvider = createEmailProvider()
