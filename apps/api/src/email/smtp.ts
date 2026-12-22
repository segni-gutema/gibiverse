import crypto from "node:crypto"
import net from "node:net"
import { parseSenderAddress } from "./brevo.js"
import type { EmailMessage, EmailProvider } from "./types.js"

export type SmtpEmailProviderOptions = {
  host: string
  port: number
  from: string
  timeoutMs?: number
}

function sanitizeHeader(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim()
}

function dotStuff(content: string): string {
  return content
    .replace(/\r?\n/g, "\r\n")
    .split("\r\n")
    .map((line) => (line.startsWith(".") ? `.${line}` : line))
    .join("\r\n")
}

function formatMimeMessage(from: string, message: EmailMessage): string {
  const boundary = `gibiverse-${crypto.randomUUID()}`
  const headers = [
    `From: ${sanitizeHeader(from)}`,
    `To: ${sanitizeHeader(message.to)}`,
    `Subject: ${sanitizeHeader(message.subject)}`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ]
  const body = [
    `--${boundary}`,
    `Content-Type: text/plain; charset=utf-8`,
    `Content-Transfer-Encoding: 8bit`,
    ``,
    message.text,
    ``,
    `--${boundary}`,
    `Content-Type: text/html; charset=utf-8`,
    `Content-Transfer-Encoding: 8bit`,
    ``,
    message.html,
    ``,
    `--${boundary}--`,
  ]
  return dotStuff(`${headers.join("\r\n")}\r\n\r\n${body.join("\r\n")}`)
}

/**
 * Minimal zero-dependency RFC 5321 SMTP client for local Mailpit development.
 */
export class SmtpEmailProvider implements EmailProvider {
  private readonly host: string
  private readonly port: number
  private readonly from: string
  private readonly envelopeFrom: string
  private readonly timeoutMs: number

  constructor(options: SmtpEmailProviderOptions) {
    this.host = options.host
    this.port = options.port
    this.from = options.from
    this.envelopeFrom = parseSenderAddress(options.from).email
    this.timeoutMs = options.timeoutMs ?? 10_000
  }

  send(message: EmailMessage): Promise<void> {
    const mimeData = formatMimeMessage(this.from, message)

    return new Promise((resolve, reject) => {
      const socket = net.createConnection({
        host: this.host,
        port: this.port,
      })

      let settled = false
      let buffer = ""
      let step = 0

      const fail = (err: Error) => {
        if (settled) return
        settled = true
        socket.destroy()
        reject(err)
      }

      const succeed = () => {
        if (settled) return
        settled = true
        socket.end()
        resolve()
      }

      socket.setTimeout(this.timeoutMs, () => {
        fail(new Error(`SMTP connection timed out after ${this.timeoutMs}ms`))
      })

      socket.on("error", (err) => {
        fail(err instanceof Error ? err : new Error(String(err)))
      })

      socket.on("data", (chunk: Buffer) => {
        buffer += chunk.toString("utf8")
        const lines = buffer.split("\r\n")
        buffer = lines.pop() ?? ""

        for (const line of lines) {
          if (!line) continue
          // Multi-line SMTP responses have "-" after the 3-digit code.
          if (/^\d{3}-/.test(line)) continue

          const code = Number.parseInt(line.slice(0, 3), 10)
          if (Number.isNaN(code)) continue

          if (step === 0) {
            if (code !== 220) return fail(new Error(`SMTP greeting: ${line}`))
            step = 1
            socket.write("EHLO localhost\r\n")
          } else if (step === 1) {
            if (code !== 250) return fail(new Error(`SMTP EHLO: ${line}`))
            step = 2
            socket.write(`MAIL FROM:<${this.envelopeFrom}>\r\n`)
          } else if (step === 2) {
            if (code !== 250) return fail(new Error(`SMTP MAIL FROM: ${line}`))
            step = 3
            socket.write(`RCPT TO:<${message.to}>\r\n`)
          } else if (step === 3) {
            if (code !== 250 && code !== 251) {
              return fail(new Error(`SMTP RCPT TO: ${line}`))
            }
            step = 4
            socket.write("DATA\r\n")
          } else if (step === 4) {
            if (code !== 354) return fail(new Error(`SMTP DATA: ${line}`))
            step = 5
            socket.write(`${mimeData}\r\n.\r\n`)
          } else if (step === 5) {
            if (code !== 250) return fail(new Error(`SMTP body: ${line}`))
            step = 6
            socket.write("QUIT\r\n")
          } else if (step === 6) {
            succeed()
            return
          }
        }
      })
    })
  }
}
