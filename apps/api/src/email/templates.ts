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

export function buildPasswordResetEmail(params: {
  to: string
  url: string
  userName?: string | null
}): EmailMessage {
  const greeting = params.userName?.trim()
    ? `Hi ${params.userName.trim()},`
    : "Hi,"
  const safeGreeting = escapeHtml(greeting)
  const safeUrl = escapeHtml(params.url)

  const subject = "Reset your Gibiverse password"
  const text = [
    greeting,
    "",
    "We received a request to reset the password for your Gibiverse account.",
    `Reset password: ${params.url}`,
    "",
    "This link expires in 1 hour. If you did not request a password reset, you can safely ignore this email.",
  ].join("\n")

  const html = [
    `<p>${safeGreeting}</p>`,
    `<p>We received a request to reset the password for your Gibiverse account.</p>`,
    `<p><a href="${safeUrl}">Reset password</a></p>`,
    `<p>Or copy and paste this link into your browser:<br />${safeUrl}</p>`,
    `<p>This link expires in 1 hour. If you did not request a password reset, you can safely ignore this email.</p>`,
  ].join("\n")

  return {
    to: params.to,
    subject,
    html,
    text,
  }
}

export function buildDeleteAccountEmail(params: {
  to: string
  url: string
  userName?: string | null
}): EmailMessage {
  const greeting = params.userName?.trim()
    ? `Hi ${params.userName.trim()},`
    : "Hi,"
  const safeGreeting = escapeHtml(greeting)
  const safeUrl = escapeHtml(params.url)

  const subject = "Confirm deleting your Gibiverse account"
  const text = [
    greeting,
    "",
    "We received a request to permanently delete your Gibiverse account.",
    'Your Course Materials, Questions, and Answers will remain published under "Deleted User", while your login credentials and sessions will be removed.',
    `Confirm account deletion: ${params.url}`,
    "",
    "This link expires in 24 hours. If you did not request this, you can safely ignore this email and your account will remain active.",
  ].join("\n")

  const html = [
    `<p>${safeGreeting}</p>`,
    `<p>We received a request to permanently delete your Gibiverse account. Your Course Materials, Questions, and Answers will remain published under <strong>Deleted User</strong>, while your login credentials and sessions will be removed.</p>`,
    `<p><a href="${safeUrl}">Confirm account deletion</a></p>`,
    `<p>Or copy and paste this link into your browser:<br />${safeUrl}</p>`,
    `<p>This link expires in 24 hours. If you did not request this, you can safely ignore this email and your account will remain active.</p>`,
  ].join("\n")

  return {
    to: params.to,
    subject,
    html,
    text,
  }
}
