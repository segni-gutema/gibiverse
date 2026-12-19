"use client"

import * as React from "react"
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Lock,
  Mail,
} from "lucide-react"
import { Badge } from "@gibiverse/ui/components/badge"
import { Button } from "@gibiverse/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@gibiverse/ui/components/dialog"
import { Input } from "@gibiverse/ui/components/input"
import { Label } from "@gibiverse/ui/components/label"
import { Textarea } from "@gibiverse/ui/components/textarea"
import type { PrototypeAccountMode, PrototypeUserState } from "./mock-data"

export type EditTarget =
  | { kind: "material"; id: string; value: string; subtitle: string }
  | { kind: "question"; id: string; value: string; subtitle: string }
  | { kind: "answer"; id: string; value: string; subtitle: string }

export type DeleteTarget = {
  kind: "material" | "question" | "answer"
  id: string
  title: string
  warning?: string
}

export function EditItemDialog({
  target,
  onClose,
  onSave,
}: {
  target: EditTarget | null
  onClose: () => void
  onSave: (target: EditTarget, nextValue: string) => void
}) {
  const [draft, setDraft] = React.useState(target?.value ?? "")
  const [prevTarget, setPrevTarget] = React.useState(target)
  if (target !== prevTarget) {
    setPrevTarget(target)
    setDraft(target?.value ?? "")
  }

  const kindLabel =
    target?.kind === "material"
      ? "Course Material"
      : target?.kind === "question"
        ? "Question"
        : "Answer"

  return (
    <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit {kindLabel} (Prototype Slot)</DialogTitle>
          <DialogDescription>
            {target?.subtitle ??
              "Exact editability rules are finalized in issue #140."}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (!target || !draft.trim()) return
            onSave(target, draft.trim())
            onClose()
          }}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="prototype-edit-field">
              {target?.kind === "answer" ? "Answer Body" : "Title"}
            </Label>
            {target?.kind === "answer" ? (
              <Textarea
                id="prototype-edit-field"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                rows={4}
              />
            ) : (
              <Input
                id="prototype-edit-field"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!draft.trim()}>
              Save Prototype Edit
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function DeleteItemDialog({
  target,
  onClose,
  onConfirm,
}: {
  target: DeleteTarget | null
  onClose: () => void
  onConfirm: (target: DeleteTarget) => void
}) {
  return (
    <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="size-4" />
            <span>Delete item?</span>
          </DialogTitle>
          <DialogDescription>
            You are removing{" "}
            <span className="font-medium text-foreground">{target?.title}</span>
            .{" "}
            {target?.warning ??
              "Deletion constraints and cascade rules are governed by issue #140."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Keep Item
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => {
              if (!target) return
              onConfirm(target)
              onClose()
            }}
          >
            Confirm Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function DeleteAccountDialog({
  open,
  user,
  onClose,
  onConfirm,
}: {
  open: boolean
  user: PrototypeUserState
  onClose: () => void
  onConfirm: () => void
}) {
  const [passwordConfirm, setPasswordConfirm] = React.useState("")
  const [emailSent, setEmailSent] = React.useState(false)
  const [prevOpen, setPrevOpen] = React.useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (!open) {
      setPasswordConfirm("")
      setEmailSent(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="size-4" />
            <span>Delete Account</span>
          </DialogTitle>
          <DialogDescription>
            Your authentication identity and credentials will be permanently
            deleted. Your uploaded Course Materials, Questions, and Answers will
            remain available under{" "}
            <span className="font-medium text-foreground">Deleted User</span>.
          </DialogDescription>
        </DialogHeader>

        {user.hasPassword ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              <Lock className="size-3.5 shrink-0" />
              <span>
                Credential confirmation: enter your current password to confirm.
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="delete-account-password">Current Password</Label>
              <Input
                id="delete-account-password"
                type="password"
                placeholder="Enter password to confirm"
                value={passwordConfirm}
                onChange={(event) => setPasswordConfirm(event.target.value)}
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground">
              <Mail className="mt-0.5 size-3.5 shrink-0" />
              <span>
                Passwordless Google OAuth account: Better Auth sends a
                verification link to{" "}
                <span className="font-medium text-foreground">
                  {user.email}
                </span>{" "}
                before deleting your account.
              </span>
            </div>
            {emailSent && (
              <p className="rounded-md bg-primary/10 px-3 py-2 text-xs font-medium text-primary">
                Demo verification email dispatched to {user.email}.
              </p>
            )}
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          {user.hasPassword ? (
            <Button
              type="button"
              variant="destructive"
              disabled={!passwordConfirm.trim()}
              onClick={() => {
                onConfirm()
                onClose()
              }}
            >
              Delete My Account
            </Button>
          ) : (
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (!emailSent) {
                  setEmailSent(true)
                } else {
                  onConfirm()
                  onClose()
                }
              }}
            >
              {emailSent ? "Simulate Link Clicked" : "Send Verification Email"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function AccountAuthModeSwitch({
  mode,
  onChange,
}: {
  mode: PrototypeAccountMode
  onChange: (mode: PrototypeAccountMode) => void
}) {
  const options: Array<{ value: PrototypeAccountMode; label: string }> = [
    { value: "both", label: "Password + Google" },
    { value: "credential", label: "Password Only" },
    { value: "google-only", label: "Google Only (No Password)" },
  ]

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-border bg-muted/40 px-3 py-2 text-xs">
      <div className="flex items-center gap-2">
        <Badge variant="outline" className="font-mono text-[10px]">
          Prototype State
        </Badge>
        <span className="text-muted-foreground">
          Simulate sign-in state to inspect conditional UI:
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <Button
            key={option.value}
            type="button"
            size="xs"
            variant={mode === option.value ? "default" : "outline"}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </Button>
        ))}
      </div>
    </div>
  )
}

export function PaginationBar({
  page,
  totalPages,
  totalItems,
  pageSize = 20,
  onPageChange,
}: {
  page: number
  totalPages: number
  totalItems: number
  pageSize?: number
  onPageChange: (nextPage: number) => void
}) {
  const start = totalItems === 0 ? 0 : (page - 1) * pageSize + 1
  const end = Math.min(page * pageSize, totalItems)

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
      <span>
        Showing <span className="font-medium text-foreground">{start}</span>–
        <span className="font-medium text-foreground">{end}</span> of{" "}
        <span className="font-medium text-foreground">{totalItems}</span> (20
        per page)
      </span>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft data-icon="inline-start" />
          Previous
        </Button>
        <span className="px-2 font-mono text-xs text-foreground">
          {page} / {totalPages}
        </span>
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight data-icon="inline-end" />
        </Button>
      </div>
    </div>
  )
}
