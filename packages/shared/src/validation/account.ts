import { z } from "zod"
import {
  MAX_PASSWORD_LENGTH,
  MAX_USER_NAME_LENGTH,
  MIN_PASSWORD_LENGTH,
} from "../types/account"

export const setPasswordSchema = z.object({
  newPassword: z
    .string()
    .min(
      MIN_PASSWORD_LENGTH,
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`
    )
    .max(
      MAX_PASSWORD_LENGTH,
      `Password must be at most ${MAX_PASSWORD_LENGTH} characters long`
    ),
})

export type SetPasswordInput = z.infer<typeof setPasswordSchema>

export const updateNameSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Display name is required")
    .max(
      MAX_USER_NAME_LENGTH,
      `Display name must be at most ${MAX_USER_NAME_LENGTH} characters long`
    ),
})

export type UpdateNameInput = z.infer<typeof updateNameSchema>

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z
    .string()
    .min(
      MIN_PASSWORD_LENGTH,
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`
    )
    .max(
      MAX_PASSWORD_LENGTH,
      `Password must be at most ${MAX_PASSWORD_LENGTH} characters long`
    ),
})

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>

export const deleteAccountPasswordSchema = z.object({
  password: z.string().min(1, "Current password is required"),
})

export type DeleteAccountPasswordInput = z.infer<
  typeof deleteAccountPasswordSchema
>
