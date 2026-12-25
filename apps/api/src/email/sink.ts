import type { EmailMessage, EmailProvider } from "./types.js"

export type CapturedEmail = EmailMessage & {
  sentAt: string
}

export class SinkEmailProvider implements EmailProvider {
  private readonly messages: CapturedEmail[] = []

  async send(message: EmailMessage): Promise<void> {
    this.messages.push({
      ...message,
      sentAt: new Date().toISOString(),
    })
  }

  getMessages(): CapturedEmail[] {
    return [...this.messages]
  }

  clear(): void {
    this.messages.length = 0
  }
}

export function isSinkEmailProvider(
  provider: EmailProvider
): provider is SinkEmailProvider {
  return provider instanceof SinkEmailProvider
}
