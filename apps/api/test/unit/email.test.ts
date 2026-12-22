import net from "node:net"
import { describe, expect, it, vi, onTestFinished } from "vitest"
import {
  BrevoEmailProvider,
  ConsoleEmailProvider,
  ResendEmailProvider,
  SinkEmailProvider,
  SmtpEmailProvider,
  buildPasswordResetEmail,
  buildVerificationEmail,
  createEmailProvider,
  dispatchEmail,
  isSinkEmailProvider,
  parseSenderAddress,
} from "../../src/email/index.js"

describe("parseSenderAddress", () => {
  it("parses display name and email address", () => {
    expect(parseSenderAddress("Gibiverse <no-reply@example.com>")).toEqual({
      name: "Gibiverse",
      email: "no-reply@example.com",
    })
    expect(parseSenderAddress('"Gibiverse Team" <hi@example.com>')).toEqual({
      name: "Gibiverse Team",
      email: "hi@example.com",
    })
  })

  it("parses bare email address", () => {
    expect(parseSenderAddress("no-reply@example.com")).toEqual({
      email: "no-reply@example.com",
    })
  })
})

describe("buildVerificationEmail", () => {
  it("formats html and text with escaped content and 24-hour note", () => {
    const msg = buildVerificationEmail({
      to: "student@example.edu",
      url: "https://app.example.com/api/auth/verify-email?token=abc&next=/",
      userName: "Alice <CS>",
    })

    expect(msg.to).toBe("student@example.edu")
    expect(msg.subject).toMatch(/verify/i)
    expect(msg.text).toContain("Hi Alice <CS>,")
    expect(msg.text).toContain("24 hours")
    expect(msg.text).toContain(
      "https://app.example.com/api/auth/verify-email?token=abc&next=/"
    )
    expect(msg.html).toContain("Hi Alice &lt;CS&gt;,")
    expect(msg.html).toContain(
      "https://app.example.com/api/auth/verify-email?token=abc&amp;next=/"
    )
  })
})

describe("buildPasswordResetEmail", () => {
  it("formats html and text with escaped content and 1-hour expiry note", () => {
    const msg = buildPasswordResetEmail({
      to: "student@example.edu",
      url: "https://app.example.com/api/auth/reset-password/tok123?callbackURL=%2Freset-password&foo=bar",
      userName: "Bob <EE>",
    })

    expect(msg.to).toBe("student@example.edu")
    expect(msg.subject).toMatch(/reset/i)
    expect(msg.text).toContain("Hi Bob <EE>,")
    expect(msg.text).toContain("1 hour")
    expect(msg.text).toContain(
      "https://app.example.com/api/auth/reset-password/tok123?callbackURL=%2Freset-password&foo=bar"
    )
    expect(msg.html).toContain("Hi Bob &lt;EE&gt;,")
    expect(msg.html).toContain(
      "https://app.example.com/api/auth/reset-password/tok123?callbackURL=%2Freset-password&amp;foo=bar"
    )
  })
})

describe("BrevoEmailProvider", () => {
  it("sends expected JSON payload and headers to Brevo HTTPS API", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response(JSON.stringify({ messageId: "msg-1" }), {
        status: 201,
      })
    })
    const provider = new BrevoEmailProvider({
      apiKey: "xkeysib-test",
      from: "Gibiverse <no-reply@example.com>",
      fetchImpl: fetchMock,
    })

    await provider.send({
      to: "student@example.edu",
      subject: "Test",
      html: "<p>Hi</p>",
      text: "Hi",
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe("https://api.brevo.com/v3/smtp/email")
    expect(init?.method).toBe("POST")
    expect(init?.headers).toEqual({
      "api-key": "xkeysib-test",
      "content-type": "application/json",
      accept: "application/json",
    })
    expect(JSON.parse(String(init?.body))).toEqual({
      sender: { name: "Gibiverse", email: "no-reply@example.com" },
      to: [{ email: "student@example.edu" }],
      subject: "Test",
      htmlContent: "<p>Hi</p>",
      textContent: "Hi",
    })
  })

  it("throws when Brevo returns a non-OK response", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response("Unauthorized", { status: 401 })
    })
    const provider = new BrevoEmailProvider({
      apiKey: "bad-key",
      from: "no-reply@example.com",
      fetchImpl: fetchMock,
    })

    await expect(
      provider.send({
        to: "student@example.edu",
        subject: "Test",
        html: "<p>Hi</p>",
        text: "Hi",
      })
    ).rejects.toThrow(/Brevo email send failed \(401\)/)
  })
})

describe("ResendEmailProvider", () => {
  it("sends expected JSON payload and Bearer header to Resend HTTPS API", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response(JSON.stringify({ id: "re-1" }), { status: 200 })
    })
    const provider = new ResendEmailProvider({
      apiKey: "re_test_key",
      from: "Gibiverse <no-reply@example.com>",
      fetchImpl: fetchMock,
    })

    await provider.send({
      to: "student@example.edu",
      subject: "Test",
      html: "<p>Hi</p>",
      text: "Hi",
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe("https://api.resend.com/emails")
    expect(init?.headers).toEqual({
      authorization: "Bearer re_test_key",
      "content-type": "application/json",
    })
    expect(JSON.parse(String(init?.body))).toEqual({
      from: "Gibiverse <no-reply@example.com>",
      to: ["student@example.edu"],
      subject: "Test",
      html: "<p>Hi</p>",
      text: "Hi",
    })
  })
})

describe("SinkEmailProvider", () => {
  it("captures and clears messages", async () => {
    const sink = new SinkEmailProvider()
    expect(isSinkEmailProvider(sink)).toBe(true)

    await sink.send({
      to: "a@example.edu",
      subject: "Hello",
      html: "<p>Hello</p>",
      text: "Hello",
    })

    const messages = sink.getMessages()
    expect(messages).toHaveLength(1)
    expect(messages[0]?.to).toBe("a@example.edu")
    expect(messages[0]?.sentAt).toBeTruthy()

    sink.clear()
    expect(sink.getMessages()).toHaveLength(0)
  })
})

describe("ConsoleEmailProvider", () => {
  it("logs formatted email via console.info", async () => {
    const spy = vi.spyOn(console, "info").mockImplementation(() => {})
    onTestFinished(() => spy.mockRestore())

    const provider = new ConsoleEmailProvider()
    await provider.send({
      to: "a@example.edu",
      subject: "Verify",
      html: "<p>Click</p>",
      text: "Click",
    })

    expect(spy).toHaveBeenCalledTimes(1)
    expect(String(spy.mock.calls[0]?.[0])).toContain("a@example.edu")
    expect(String(spy.mock.calls[0]?.[0])).toContain("Verify")
  })
})

describe("SmtpEmailProvider", () => {
  it("speaks SMTP commands to a local server", async () => {
    const receivedCommands: string[] = []
    let receivedData = ""
    let inData = false

    const server = net.createServer((socket) => {
      socket.write("220 localhost Mailpit ESMTP\r\n")
      let buf = ""
      socket.on("data", (chunk) => {
        buf += chunk.toString("utf8")
        if (inData) {
          const endIdx = buf.indexOf("\r\n.\r\n")
          if (endIdx !== -1) {
            receivedData = buf.slice(0, endIdx)
            buf = buf.slice(endIdx + 5)
            inData = false
            socket.write("250 OK queued\r\n")
          }
          return
        }
        const lines = buf.split("\r\n")
        buf = lines.pop() ?? ""
        for (const line of lines) {
          receivedCommands.push(line)
          if (line.startsWith("EHLO")) {
            socket.write("250-localhost\r\n250 OK\r\n")
          } else if (
            line.startsWith("MAIL FROM:") ||
            line.startsWith("RCPT TO:")
          ) {
            socket.write("250 OK\r\n")
          } else if (line === "DATA") {
            inData = true
            socket.write("354 End data with <CR><LF>.<CR><LF>\r\n")
          } else if (line === "QUIT") {
            socket.write("221 Bye\r\n")
            socket.end()
          }
        }
      })
    })

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
    onTestFinished(
      () => new Promise<void>((resolve) => server.close(() => resolve()))
    )

    const addr = server.address()
    const port = typeof addr === "object" && addr ? addr.port : 0

    const provider = new SmtpEmailProvider({
      host: "127.0.0.1",
      port,
      from: "Gibiverse <no-reply@example.com>",
    })

    await provider.send({
      to: "student@example.edu",
      subject: "Verify email",
      html: "<p>Hello</p>",
      text: "Hello\n.dotline",
    })

    expect(receivedCommands).toEqual([
      "EHLO localhost",
      "MAIL FROM:<no-reply@example.com>",
      "RCPT TO:<student@example.edu>",
      "DATA",
      "QUIT",
    ])
    expect(receivedData).toContain("Subject: Verify email")
    expect(receivedData).toContain("..dotline")
    expect(receivedData).toContain("<p>Hello</p>")
  })
})

describe("createEmailProvider & dispatchEmail", () => {
  it("constructs each provider variant", () => {
    const base = {
      from: "Gibiverse <no-reply@example.com>",
      brevoApiKey: "brevo-key",
      resendApiKey: "resend-key",
      smtpHost: "localhost",
      smtpPort: 1025,
    }

    expect(
      createEmailProvider({ ...base, provider: "console" })
    ).toBeInstanceOf(ConsoleEmailProvider)
    expect(createEmailProvider({ ...base, provider: "sink" })).toBeInstanceOf(
      SinkEmailProvider
    )
    expect(createEmailProvider({ ...base, provider: "brevo" })).toBeInstanceOf(
      BrevoEmailProvider
    )
    expect(createEmailProvider({ ...base, provider: "resend" })).toBeInstanceOf(
      ResendEmailProvider
    )
    expect(createEmailProvider({ ...base, provider: "smtp" })).toBeInstanceOf(
      SmtpEmailProvider
    )
  })

  it("dispatchEmail logs failures without throwing", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    onTestFinished(() => errSpy.mockRestore())

    dispatchEmail(
      {
        send: async () => {
          throw new Error("boom")
        },
      },
      {
        to: "a@example.edu",
        subject: "Fail test",
        html: "<p>x</p>",
        text: "x",
      }
    )

    await vi.waitFor(() => {
      expect(errSpy).toHaveBeenCalledTimes(1)
    })
  })
})
