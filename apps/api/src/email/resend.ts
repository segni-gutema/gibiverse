import type { EmailMessage, EmailProvider } from "./types.js"

export type ResendEmailProviderOptions = {
  apiKey: string
  from: string
  fetchImpl?: typeof fetch
}

export class ResendEmailProvider implements EmailProvider {
  private readonly apiKey: string
  private readonly from: string
  private readonly fetchImpl: typeof fetch

  constructor(options: ResendEmailProviderOptions) {
    this.apiKey = options.apiKey
    this.from = options.from
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch
  }

  async send(message: EmailMessage): Promise<void> {
    const res = await this.fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: this.from,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
      }),
    })

    if (!res.ok) {
      const body = await res.text().catch(() => "")
      throw new Error(
        `Resend email send failed (${res.status}): ${body || res.statusText}`
      )
    }
  }
}
