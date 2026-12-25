import type { EmailMessage, EmailProvider } from "./types.js"

export type BrevoEmailProviderOptions = {
  apiKey: string
  from: string
  fetchImpl?: typeof fetch
}

export type ParsedSender = {
  name?: string
  email: string
}

export function parseSenderAddress(from: string): ParsedSender {
  const trimmed = from.trim()
  const match = trimmed.match(/^(.+?)\s*<([^>]+)>$/)
  if (match && match[1] && match[2]) {
    const name = match[1].trim().replace(/^"(.*)"$/, "$1")
    return { name, email: match[2].trim() }
  }
  return { email: trimmed }
}

export class BrevoEmailProvider implements EmailProvider {
  private readonly apiKey: string
  private readonly sender: ParsedSender
  private readonly fetchImpl: typeof fetch

  constructor(options: BrevoEmailProviderOptions) {
    this.apiKey = options.apiKey
    this.sender = parseSenderAddress(options.from)
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch
  }

  async send(message: EmailMessage): Promise<void> {
    const res = await this.fetchImpl("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": this.apiKey,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: this.sender,
        to: [{ email: message.to }],
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text,
      }),
    })

    if (!res.ok) {
      const body = await res.text().catch(() => "")
      throw new Error(
        `Brevo email send failed (${res.status}): ${body || res.statusText}`
      )
    }
  }
}
