import type { EmailMessage } from "./types.js"

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

export function buildVerificationEmail(params: {
  to: string
  url: string
  userName?: string | null
}): EmailMessage {
  const greeting = params.userName?.trim()
    ? `Hi ${params.userName.trim()},`
    : "Hi,"
  const safeGreeting = escapeHtml(greeting)
  const safeUrl = escapeHtml(params.url)

  const subject = "Verify your Gibiverse email address"
  const text = [
    greeting,
    "",
    "Please verify your email address to activate your Gibiverse account.",
    `Verify email: ${params.url}`,
    "",
    "This link expires in 24 hours. If you did not create a Gibiverse account, you can safely ignore this email.",
  ].join("\n")

  const html = [
    `<p>${safeGreeting}</p>`,
    `<p>Please verify your email address to activate your Gibiverse account.</p>`,
    `<p><a href="${safeUrl}">Verify email address</a></p>`,
    `<p>Or copy and paste this link into your browser:<br />${safeUrl}</p>`,
    `<p>This link expires in 24 hours. If you did not create a Gibiverse account, you can safely ignore this email.</p>`,
  ].join("\n")

  return {
    to: params.to,
    subject,
    html,
    text,
  }
}
