import type { EmailMessage, EmailProvider } from "./types.js"

export class ConsoleEmailProvider implements EmailProvider {
  async send(message: EmailMessage): Promise<void> {
    console.info(
      `[email:console] To: ${message.to}\nSubject: ${message.subject}\n${message.text}`
    )
  }
}
