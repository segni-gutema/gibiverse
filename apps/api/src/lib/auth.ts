import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import defaultDb from "../db/index.js"
import * as schema from "../db/schema/index.js"
import {
  buildPasswordResetEmail,
  buildVerificationEmail,
  defaultEmailProvider,
  dispatchEmail,
  type EmailProvider,
} from "../email/index.js"
import { env } from "./env.js"
import type { Db } from "./result.js"

export type CreateAuthOptions = {
  db?: Db
  email?: EmailProvider
}

export function createAuth(options: CreateAuthOptions = {}) {
  const resolvedDb = options.db ?? defaultDb
  const resolvedEmail = options.email ?? defaultEmailProvider

  return betterAuth({
    database: drizzleAdapter(resolvedDb, {
      provider: "pg",
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
      },
    }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      resetPasswordTokenExpiresIn: 3600, // 1 hour
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        dispatchEmail(
          resolvedEmail,
          buildPasswordResetEmail({
            to: user.email,
            url,
            userName: user.name,
          })
        )
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: 86400, // 24 hours
      sendVerificationEmail: async ({ user, url }) => {
        dispatchEmail(
          resolvedEmail,
          buildVerificationEmail({
            to: user.email,
            url,
            userName: user.name,
          })
        )
      },
    },
    advanced: {
      trustedProxyHeaders: true,
    },
    trustedOrigins: env.betterAuth.trustedOrigins,
    baseURL: env.betterAuth.url,
    socialProviders: {
      google: {
        clientId: env.google.clientId,
        clientSecret: env.google.clientSecret,
      },
    },
    secret: env.betterAuth.secret,
  })
}

export const auth = createAuth()
